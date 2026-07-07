import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { ChangeType, ConflictStatus, DocumentStatus, KnowledgeStatus, KnowledgeType, Prisma, ReviewStatus, VectorIndexStatus } from "@prisma/client";
import { ApiError, optionalString, requiredString } from "@/lib/api";
import { createChunks } from "@/lib/chunking";
import { db } from "@/lib/db";
import { indexChunks, indexKnowledge } from "@/lib/indexing";
import {
  buildKnowledgeUpdateDraft,
  buildKnowledgeUpdateSnapshot,
  computeKnowledgeUpdateStats,
  type KnowledgeUpdateDraft,
  type MatchedKnowledge,
  type UploadedKnowledgePoint,
} from "@/lib/knowledge-update-analysis";
import { buildVersionTraceMetadata } from "@/lib/knowledge-trace";
import { extractKnowledge, type ExtractedKnowledge } from "@/lib/llm";
import { parseDocumentFile } from "@/lib/parsing";
import { retrieveProjectKnowledge, type RetrievalSource } from "@/lib/retrieval";
import { hashBuffer, saveUploadBuffer } from "@/lib/storage";

const supportedUploads = new Set([".docx", ".pdf", ".md", ".png", ".jpg", ".jpeg", ".webp"]);
const applyableChangeTypes = new Set<ChangeType>([ChangeType.ADD, ChangeType.MODIFY, ChangeType.REPLACE, ChangeType.DEPRECATE, ChangeType.RESTORE]);

function jsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function knowledgeType(value: string) {
  return Object.values(KnowledgeType).includes(value as KnowledgeType) ? value as KnowledgeType : KnowledgeType.OTHER;
}

function changeType(value: string) {
  return Object.values(ChangeType).includes(value as ChangeType) ? value as ChangeType : ChangeType.MODIFY;
}

function sectionPath(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function isKnowledgeUpdateChangeSet(changeSet: { baseSnapshot: unknown }) {
  const snapshot = changeSet.baseSnapshot as { source?: unknown } | null;
  return snapshot?.source === "knowledge_update_upload";
}

function retrievalToMatchedKnowledge(source: RetrievalSource): MatchedKnowledge {
  return {
    id: source.id,
    title: source.title,
    knowledgeType: source.knowledgeType ?? "OTHER",
    status: source.status,
    currentVersion: source.currentVersion,
    content: source.content,
    sourceChunks: source.sourceChunks?.map((chunk) => ({
      chunkId: chunk.chunkId,
      documentName: chunk.documentName,
      chunkIndex: chunk.chunkIndex,
      sectionPath: chunk.sectionPath,
      content: chunk.content,
      quote: chunk.quote,
    })),
    retrievalScore: source.retrievalScore,
    score: source.score,
  };
}

function queryForPoint(point: UploadedKnowledgePoint) {
  return `${point.sectionPath?.join(" ") ?? ""} ${point.title} ${point.content} ${point.sourceText}`.trim();
}

function queryTerms(text: string) {
  const words = text.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const chinesePairs = Array.from(text.matchAll(/[\u4e00-\u9fa5]{2}/gu)).map((match) => match[0]);
  return Array.from(new Set([...words, ...chinesePairs])).slice(0, 16);
}

async function fallbackRelatedKnowledge(projectId: string, point: UploadedKnowledgePoint, limit: number): Promise<MatchedKnowledge[]> {
  const terms = queryTerms(queryForPoint(point));
  const rows = await db.knowledge.findMany({
    where: { projectId, status: KnowledgeStatus.CONFIRMED },
    include: {
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        include: { sources: { include: { chunk: { include: { document: true } } } } },
      },
    },
    take: 100,
  });

  return rows
    .map((item) => {
      const version = item.versions[0];
      const sourceChunks = (version?.sources ?? []).map((source) => ({
        chunkId: source.chunkId,
        documentName: source.chunk.document.logicalName,
        chunkIndex: source.chunk.chunkIndex,
        sectionPath: sectionPath(source.chunk.sectionPath),
        content: source.chunk.content,
        quote: source.quote,
      }));
      const haystack = `${item.title} ${version?.content ?? ""} ${sourceChunks.map((chunk) => `${chunk.sectionPath.join(" ")} ${chunk.content ?? ""}`).join(" ")}`;
      const termScore = terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
      const typeScore = point.knowledgeType === item.knowledgeType ? 1 : 0;
      const score = termScore + typeScore;
      return {
        id: item.id,
        title: item.title,
        knowledgeType: item.knowledgeType,
        status: item.status,
        currentVersion: version?.version ?? item.currentVersion,
        content: version?.content ?? "",
        sourceChunks,
        retrievalScore: score / Math.max(terms.length + 1, 1),
        score,
      } satisfies MatchedKnowledge;
    })
    .filter((item) => (item.score ?? 0) > 0)
    .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))
    .slice(0, limit);
}

export async function findRelatedKnowledgeForUpdatePoint(projectId: string, point: UploadedKnowledgePoint, limit = 5) {
  try {
    const sources = await retrieveProjectKnowledge({
      projectId,
      query: queryForPoint(point),
      type: "knowledge",
      limit,
      candidateLimit: Math.max(limit * 4, 20),
      minScore: 0.28,
    });
    if (sources.length) return sources.map(retrievalToMatchedKnowledge);
  } catch {
    // Vector retrieval is optional for local workflows; database fallback keeps analysis usable.
  }
  return fallbackRelatedKnowledge(projectId, point, limit);
}

async function latestDocumentVersion(documentId: string) {
  return db.document.findUnique({
    where: { id: documentId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
}

async function ensureParsedDocumentVersion(documentVersionId: string) {
  const version = await db.documentVersion.findUnique({
    where: { id: documentVersionId },
    include: { document: true },
  });
  if (!version) throw new ApiError("文档版本不存在", 404);
  if (version.status === DocumentStatus.PARSED && version.rawText) return version;

  await db.$transaction([
    db.document.update({ where: { id: version.documentId }, data: { status: DocumentStatus.PARSING } }),
    db.documentVersion.update({ where: { id: version.id }, data: { status: DocumentStatus.PARSING, parseError: null } }),
  ]);

  try {
    const rawText = await parseDocumentFile(version.filePath);
    await db.$transaction([
      db.document.update({ where: { id: version.documentId }, data: { status: DocumentStatus.PARSED } }),
      db.documentVersion.update({ where: { id: version.id }, data: { status: DocumentStatus.PARSED, rawText, parseError: null } }),
    ]);
    return db.documentVersion.findUniqueOrThrow({ where: { id: version.id }, include: { document: true } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "解析失败";
    await db.$transaction([
      db.document.update({ where: { id: version.documentId }, data: { status: DocumentStatus.FAILED } }),
      db.documentVersion.update({ where: { id: version.id }, data: { status: DocumentStatus.FAILED, parseError: message } }),
    ]).catch(() => undefined);
    throw error;
  }
}

async function ensureChunksForDocumentVersion(documentVersionId: string) {
  const version = await db.documentVersion.findUnique({
    where: { id: documentVersionId },
    include: { document: true },
  });
  if (!version) throw new ApiError("文档版本不存在", 404);
  if (!version.rawText) throw new ApiError("请先完成文档解析");

  const existing = await db.documentChunk.findMany({
    where: { documentVersionId: version.id },
    orderBy: { chunkIndex: "asc" },
  });
  if (existing.length) {
    await indexChunks(existing.filter((chunk) => chunk.indexStatus !== VectorIndexStatus.INDEXED).map((chunk) => chunk.id));
    return db.documentChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: "asc" } });
  }

  const drafts = createChunks(version.rawText);
  if (!drafts.length) throw new ApiError("文档没有可生成的 Chunk");
  await db.documentChunk.createMany({
    data: drafts.map((draft) => ({
      projectId: version.document.projectId,
      documentId: version.documentId,
      documentVersionId: version.id,
      chunkIndex: draft.chunkIndex,
      sectionPath: draft.sectionPath,
      sourceType: draft.sourceType,
      content: draft.content,
      contentHash: createHash("sha256").update(draft.content).digest("hex"),
      tokenCount: draft.tokenCount,
    })),
  });
  const chunks = await db.documentChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: "asc" } });
  await indexChunks(chunks.map((chunk) => chunk.id));
  return db.documentChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: "asc" } });
}

async function documentVersionForUpload(projectId: string, file: File) {
  const extension = path.extname(file.name).toLowerCase();
  if (!supportedUploads.has(extension)) throw new ApiError("仅支持 DOCX、PDF、Markdown 和常见图片格式");

  const buffer = Buffer.from(await file.arrayBuffer());
  const fileHash = hashBuffer(buffer);
  const existingVersion = await db.documentVersion.findFirst({
    where: { fileHash, document: { projectId } },
    include: { document: true },
    orderBy: { createdAt: "desc" },
  });
  if (existingVersion) return existingVersion;

  const documentId = randomUUID();
  const stored = await saveUploadBuffer(file.name, buffer, projectId, documentId, 1);
  await db.document.create({
    data: {
      id: documentId,
      projectId,
      logicalName: file.name,
      fileType: extension.slice(1),
      versions: {
        create: { version: 1, fileName: stored.fileName, filePath: stored.filePath, fileHash: stored.fileHash },
      },
    },
  });
  const document = await latestDocumentVersion(documentId);
  const version = document?.versions[0];
  if (!document || !version) throw new ApiError("上传资料保存失败");
  return { ...version, document };
}

async function documentVersionFromRequest(projectId: string, request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError("请选择上传资料");
    return documentVersionForUpload(projectId, file);
  }

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const documentVersionId = requiredString(body.documentVersionId, "文档版本 ID");
  const version = await db.documentVersion.findFirst({
    where: { id: documentVersionId, document: { projectId } },
    include: { document: true },
  });
  if (!version) throw new ApiError("文档版本不存在或不属于当前项目", 404);
  return version;
}

function existingPendingKnowledgeUpdate(documentVersionId: string) {
  return db.knowledgeChangeSet.findFirst({
    where: { documentVersionId, status: ReviewStatus.PENDING },
    orderBy: { createdAt: "desc" },
    include: { items: true, conflicts: true, reviewActions: true },
  }).then((changeSet) => changeSet && isKnowledgeUpdateChangeSet(changeSet) ? changeSet : null);
}

function extractedToPoint(item: ExtractedKnowledge, chunksById: Map<string, { id: string; content: string; sectionPath: unknown }>): UploadedKnowledgePoint {
  const sourceChunkId = item.sourceChunkIds[0];
  const chunk = chunksById.get(sourceChunkId);
  return {
    title: item.title,
    content: item.content,
    knowledgeType: item.knowledgeType,
    confidence: item.confidence,
    sourceChunkId,
    sourceText: chunk?.content ?? item.content,
    sectionPath: sectionPath(chunk?.sectionPath),
  };
}

export async function createKnowledgeUpdateChangeSet(documentVersionId: string) {
  const existing = await existingPendingKnowledgeUpdate(documentVersionId);
  if (existing) return existing;

  const parsedVersion = await ensureParsedDocumentVersion(documentVersionId);
  const chunks = await ensureChunksForDocumentVersion(parsedVersion.id);
  const chunksById = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const extracted: ExtractedKnowledge[] = [];
  for (let start = 0; start < chunks.length; start += 10) {
    extracted.push(...await extractKnowledge(chunks.slice(start, start + 10)));
  }
  if (!extracted.length) throw new ApiError("未识别到可沉淀知识");

  const points = extracted.map((item) => extractedToPoint(item, chunksById));
  const drafts: KnowledgeUpdateDraft[] = [];
  for (const point of points) {
    const matches = await findRelatedKnowledgeForUpdatePoint(parsedVersion.document.projectId, point);
    drafts.push(buildKnowledgeUpdateDraft(point, matches));
  }
  const stats = computeKnowledgeUpdateStats(drafts);
  const snapshot = buildKnowledgeUpdateSnapshot({
    documentVersionId: parsedVersion.id,
    documentTitle: parsedVersion.document.logicalName,
    points,
    drafts,
  });

  return db.$transaction(async (tx) => {
    const created = await tx.knowledgeChangeSet.create({
      data: {
        projectId: parsedVersion.document.projectId,
        documentVersionId: parsedVersion.id,
        title: `知识库更新：${parsedVersion.document.logicalName}`,
        summary: `从上传资料抽取 ${stats.extractedItems} 个知识点，生成 ${stats.add + stats.modify + stats.replace + stats.deprecate} 个审核项。`,
        baseSnapshot: jsonValue(snapshot),
        reviewActions: {
          create: {
            action: "GENERATE_FROM_KNOWLEDGE_UPDATE_UPLOAD",
            payload: jsonValue({ documentVersionId: parsedVersion.id, stats }),
          },
        },
      },
    });
    const createdItemIds: string[] = [];
    for (const draft of drafts) {
      if (draft.changeType === "NO_CHANGE") continue;
      const item = await tx.knowledgeChangeItem.create({
        data: {
          changeSetId: created.id,
          knowledgeId: draft.knowledgeId,
          changeType: changeType(draft.changeType),
          knowledgeType: draft.knowledgeType,
          title: draft.title,
          contentBefore: draft.contentBefore,
          contentAfter: draft.contentAfter,
          confidence: draft.confidence,
        },
      });
      createdItemIds.push(item.id);
      if (draft.reviewSignal === "NEEDS_REVIEW") {
        const multipleMatches = (draft.evidence.candidateOldKnowledge?.length ?? 0) > 1;
        await tx.knowledgeConflict.create({
          data: {
            changeSetId: created.id,
            changeItemId: item.id,
            currentKnowledgeId: draft.knowledgeId,
            conflictType: multipleMatches ? "MULTIPLE_KNOWLEDGE_MATCHES" : "NEEDS_ORIGINAL_TEXT_REVIEW",
            description: draft.reason,
            severity: draft.knowledgeId ? "MEDIUM" : "HIGH",
          },
        });
      }
    }
    let itemIndex = 0;
    const snapshotWithIds = {
      ...snapshot,
      items: snapshot.items.map((item) => item.changeType === "NO_CHANGE"
        ? { ...item, itemId: null }
        : { ...item, itemId: createdItemIds[itemIndex++] ?? null }),
    };
    await tx.knowledgeChangeSet.update({
      where: { id: created.id },
      data: { baseSnapshot: jsonValue(snapshotWithIds) },
    });
    return tx.knowledgeChangeSet.findUnique({
      where: { id: created.id },
      include: { items: true, conflicts: true, reviewActions: true },
    });
  });
}

export async function analyzeKnowledgeUpdateRequest(projectId: string, request: Request) {
  const version = await documentVersionFromRequest(projectId, request);
  return createKnowledgeUpdateChangeSet(version.id);
}

export async function listKnowledgeUpdateSets(projectId: string) {
  const rows = await db.knowledgeChangeSet.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    include: { items: true, conflicts: true, reviewActions: true },
  });
  return rows.filter(isKnowledgeUpdateChangeSet);
}

export async function getKnowledgeUpdateSet(changeSetId: string) {
  const changeSet = await db.knowledgeChangeSet.findUnique({
    where: { id: changeSetId },
    include: { items: { orderBy: { createdAt: "asc" } }, conflicts: true, reviewActions: true, documentVersion: { include: { document: true } } },
  });
  if (!changeSet) throw new ApiError("知识库更新记录不存在", 404);
  return changeSet;
}

export async function reviewKnowledgeUpdateItem(id: string, body: Record<string, unknown>) {
  const status = typeof body.status === "string" && Object.values(ReviewStatus).includes(body.status as ReviewStatus)
    ? body.status as ReviewStatus
    : null;
  return db.$transaction(async (tx) => {
    const current = await tx.knowledgeChangeItem.findUnique({
      where: { id },
      include: { changeSet: true, conflicts: true },
    });
    if (!current) throw new ApiError("变更项不存在", 404);
    if (current.changeSet.status === ReviewStatus.APPROVED) throw new ApiError("已应用的变更包不可再修改", 400);
    if (current.status !== ReviewStatus.PENDING) throw new ApiError("已审核的变更项不可再修改", 400);

    const openConflicts = current.conflicts.filter((conflict) => conflict.status === ConflictStatus.OPEN);
    if (status === ReviewStatus.APPROVED && openConflicts.length) {
      throw new ApiError("存在未解决冲突，不能批准", 400);
    }
    const nextChangeType = typeof body.changeType === "string" ? changeType(body.changeType) : null;
    const nextKnowledgeId = typeof body.knowledgeId === "string" ? body.knowledgeId.trim() : null;
    const selectedTargetKnowledge = Boolean(nextKnowledgeId);
    const convertedToAdd = nextChangeType === ChangeType.ADD;
    const rejected = status === ReviewStatus.REJECTED;
    const resolveOpenConflicts = openConflicts.length > 0 && (selectedTargetKnowledge || convertedToAdd || rejected);

    const item = await tx.knowledgeChangeItem.update({
      where: { id },
      data: {
        ...(typeof body.title === "string" ? { title: body.title.trim() } : {}),
        ...(typeof body.contentAfter === "string" ? { contentAfter: body.contentAfter.trim() } : {}),
        ...(typeof body.contentBefore === "string" ? { contentBefore: body.contentBefore.trim() || null } : {}),
        ...(convertedToAdd ? { knowledgeId: null } : {}),
        ...(typeof body.knowledgeId === "string" && !convertedToAdd ? { knowledgeId: body.knowledgeId.trim() || null } : {}),
        ...(typeof body.knowledgeType === "string" ? { knowledgeType: body.knowledgeType } : {}),
        ...(nextChangeType ? { changeType: nextChangeType } : {}),
        ...(status ? { status } : {}),
      },
    });
    if (resolveOpenConflicts) {
      const resolution = selectedTargetKnowledge
        ? "人工选择目标旧知识"
        : convertedToAdd
          ? "人工改为新增知识"
          : "人工拒绝变更项";
      await tx.knowledgeConflict.updateMany({
        where: { changeItemId: id, status: ConflictStatus.OPEN },
        data: {
          status: ConflictStatus.RESOLVED_MANUAL,
          resolvedAt: new Date(),
          resolution,
          ...(nextKnowledgeId ? { currentKnowledgeId: nextKnowledgeId } : {}),
        },
      });
    }
    await tx.reviewAction.create({
      data: {
        changeSetId: item.changeSetId,
        action: status === ReviewStatus.APPROVED ? "APPROVE_CHANGE_ITEM" : status === ReviewStatus.REJECTED ? "REJECT_CHANGE_ITEM" : "EDIT_CHANGE_ITEM",
        payload: jsonValue({ itemId: id, fields: Object.keys(body) }),
      },
    }).catch(() => undefined);
    return item;
  });
}

function snapshotItems(changeSet: { baseSnapshot: unknown }) {
  const snapshot = changeSet.baseSnapshot as { items?: unknown[] } | null;
  return Array.isArray(snapshot?.items) ? snapshot.items as Array<Record<string, unknown>> : [];
}

function snapshotItemForItem(changeSet: { baseSnapshot: unknown }, itemId: string, index: number) {
  const items = snapshotItems(changeSet);
  return items.find((item) => item.itemId === itemId) ?? items.filter((item) => item.changeType !== "NO_CHANGE")[index] ?? null;
}

function sourceChunkIdsForItem(changeSet: { baseSnapshot: unknown }, itemId: string, index: number) {
  const matched = snapshotItemForItem(changeSet, itemId, index);
  const evidence = matched?.evidence as { newSource?: { chunkId?: unknown } } | undefined;
  const chunkId = evidence?.newSource?.chunkId;
  return typeof chunkId === "string" && chunkId ? [chunkId] : [];
}

function reasonForChangeItem(changeSet: { baseSnapshot: unknown }, item: { id: string; title: string; changeType: ChangeType }, index: number) {
  const matched = snapshotItemForItem(changeSet, item.id, index);
  const reason = typeof matched?.reason === "string" ? matched.reason.trim() : "";
  return reason || `${item.changeType} 变更项「${item.title}」已应用。`;
}

function traceMetadataForChangeItem(input: {
  changeSet: { id: string; documentVersionId: string | null; baseSnapshot: unknown };
  item: { id: string; title: string; changeType: ChangeType };
  index: number;
  appliedAt: Date;
}) {
  return buildVersionTraceMetadata({
    source: "knowledge_change_set",
    changeSetId: input.changeSet.id,
    changeItemId: input.item.id,
    documentVersionId: input.changeSet.documentVersionId,
    changeType: input.item.changeType,
    reason: reasonForChangeItem(input.changeSet, input.item, input.index),
    appliedBy: "local-user",
    appliedAt: input.appliedAt.toISOString(),
  });
}

async function createKnowledgeFromChangeItem(tx: Prisma.TransactionClient, input: {
  item: {
    id: string;
    changeSetId: string;
    changeType: ChangeType;
    knowledgeType: string;
    title: string;
    contentAfter: string | null;
  };
  projectId: string;
  documentVersionId: string | null;
  status?: KnowledgeStatus;
  supersedesId?: string | null;
  sourceChunkIds: string[];
  traceMetadata: ReturnType<typeof buildVersionTraceMetadata>;
}) {
  const status = input.status ?? KnowledgeStatus.CONFIRMED;
  return tx.knowledge.create({
    data: {
      projectId: input.projectId,
      stableKey: `change-item:${input.item.id}`,
      knowledgeType: knowledgeType(input.item.knowledgeType),
      status,
      title: input.item.title,
      supersedesId: input.supersedesId ?? null,
      versions: {
        create: {
          version: 1,
          title: input.item.title,
          content: input.item.contentAfter ?? "",
          status,
          createdBy: "local-user",
          changeItemId: input.item.id,
          metadata: jsonValue(input.traceMetadata),
          sources: { create: input.sourceChunkIds.map((chunkId) => ({ chunkId })) },
        },
      },
    },
  });
}

export async function applyApprovedKnowledgeUpdateSet(id: string) {
  const changeSet = await db.knowledgeChangeSet.findUnique({
    where: { id },
    include: { items: { orderBy: { createdAt: "asc" } }, conflicts: true },
  });
  if (!changeSet) throw new ApiError("更新建议不存在", 404);
  if (changeSet.status === ReviewStatus.APPROVED) throw new ApiError("该更新建议已经应用");
  const approvedItems = changeSet.items.filter((item) => item.status === ReviewStatus.APPROVED);
  if (!approvedItems.length) throw new ApiError("请先审核并批准至少一个变更项");
  const unsupported = approvedItems.filter((item) => !applyableChangeTypes.has(item.changeType));
  if (unsupported.length) throw new ApiError(`存在不支持应用的变更类型：${unsupported.map((item) => item.title).join("、")}`);
  const openConflictItemIds = new Set(changeSet.conflicts.filter((conflict) => conflict.status === ConflictStatus.OPEN && conflict.changeItemId).map((conflict) => conflict.changeItemId));
  const blocked = approvedItems.filter((item) => openConflictItemIds.has(item.id));
  if (blocked.length) throw new ApiError(`存在未解决冲突，不能应用：${blocked.map((item) => item.title).join("、")}`);

  const changedKnowledgeIds: string[] = [];
  const appliedAt = new Date();
  await db.$transaction(async (tx) => {
    for (const [index, item] of approvedItems.entries()) {
      const sourceChunkIds = sourceChunkIdsForItem(changeSet, item.id, index);
      const traceMetadata = traceMetadataForChangeItem({ changeSet, item, index, appliedAt });
      if (item.changeType === ChangeType.ADD) {
        const created = await createKnowledgeFromChangeItem(tx, {
          item,
          projectId: changeSet.projectId,
          documentVersionId: changeSet.documentVersionId,
          sourceChunkIds,
          traceMetadata,
        });
        changedKnowledgeIds.push(created.id);
      } else if (item.changeType === ChangeType.MODIFY || item.changeType === ChangeType.RESTORE) {
        if (!item.knowledgeId) throw new ApiError(`变更项「${item.title}」缺少目标知识`);
        const current = await tx.knowledge.findUnique({
          where: { id: item.knowledgeId },
          include: { versions: { orderBy: { version: "desc" }, take: 1 } },
        });
        if (!current) throw new ApiError(`目标知识不存在：${item.title}`);
        const nextVersion = current.currentVersion + 1;
        await tx.knowledge.update({
          where: { id: current.id },
          data: {
            title: item.title,
            knowledgeType: knowledgeType(item.knowledgeType),
            status: KnowledgeStatus.CONFIRMED,
            currentVersion: nextVersion,
          },
        });
        await tx.knowledgeVersion.create({
          data: {
            knowledgeId: current.id,
            version: nextVersion,
            title: item.title,
            content: item.contentAfter ?? current.versions[0]?.content ?? "",
            status: KnowledgeStatus.CONFIRMED,
            createdBy: "local-user",
            changeItemId: item.id,
            metadata: jsonValue(traceMetadata),
            sources: { create: sourceChunkIds.map((chunkId) => ({ chunkId })) },
          },
        });
        changedKnowledgeIds.push(current.id);
      } else if (item.changeType === ChangeType.REPLACE) {
        const oldKnowledgeId = item.knowledgeId ?? null;
        if (oldKnowledgeId) {
          const current = await tx.knowledge.findUnique({
            where: { id: oldKnowledgeId },
            include: { versions: { orderBy: { version: "desc" }, take: 1 } },
          });
          if (!current) throw new ApiError(`目标知识不存在：${item.title}`);
          const nextVersion = current.currentVersion + 1;
          await tx.knowledge.update({
            where: { id: oldKnowledgeId },
            data: { status: KnowledgeStatus.HISTORICAL_REFERENCE, currentVersion: nextVersion },
          });
          await tx.knowledgeVersion.create({
            data: {
              knowledgeId: oldKnowledgeId,
              version: nextVersion,
              title: current.title,
              content: current.versions[0]?.content ?? item.contentBefore ?? "",
              status: KnowledgeStatus.HISTORICAL_REFERENCE,
              createdBy: "local-user",
              changeItemId: item.id,
              metadata: jsonValue(traceMetadata),
              sources: { create: sourceChunkIds.map((chunkId) => ({ chunkId })) },
            },
          });
          changedKnowledgeIds.push(oldKnowledgeId);
        }
        const created = await createKnowledgeFromChangeItem(tx, {
          item,
          projectId: changeSet.projectId,
          documentVersionId: changeSet.documentVersionId,
          supersedesId: oldKnowledgeId,
          sourceChunkIds,
          traceMetadata,
        });
        changedKnowledgeIds.push(created.id);
      } else if (item.changeType === ChangeType.DEPRECATE) {
        if (!item.knowledgeId) throw new ApiError(`废弃变更项「${item.title}」缺少目标知识`);
        const current = await tx.knowledge.findUnique({
          where: { id: item.knowledgeId },
          include: { versions: { orderBy: { version: "desc" }, take: 1 } },
        });
        if (!current) throw new ApiError(`目标知识不存在：${item.title}`);
        const nextVersion = current.currentVersion + 1;
        await tx.knowledge.update({
          where: { id: current.id },
          data: { status: KnowledgeStatus.DEPRECATED, currentVersion: nextVersion },
        });
        await tx.knowledgeVersion.create({
          data: {
            knowledgeId: current.id,
            version: nextVersion,
            title: item.title,
            content: item.contentAfter ?? current.versions[0]?.content ?? "",
            status: KnowledgeStatus.DEPRECATED,
            createdBy: "local-user",
            changeItemId: item.id,
            metadata: jsonValue(traceMetadata),
            sources: { create: sourceChunkIds.map((chunkId) => ({ chunkId })) },
          },
        });
        changedKnowledgeIds.push(current.id);
      }
    }
    await tx.knowledgeChangeSet.update({
      where: { id },
      data: {
        status: ReviewStatus.APPROVED,
        reviewedAt: new Date(),
        reviewActions: {
          create: {
            action: "APPLY_APPROVED_ITEMS",
            payload: jsonValue({ itemIds: approvedItems.map((item) => item.id), changedKnowledgeIds }),
          },
        },
      },
    });
  });

  await Promise.all(changedKnowledgeIds.map((knowledgeId) => indexKnowledge(knowledgeId).catch(() => undefined)));
  return db.knowledgeChangeSet.findUnique({
    where: { id },
    include: { items: true, conflicts: true, reviewActions: true },
  });
}

export async function createManualKnowledgeChangeSet(projectId: string, body: Record<string, unknown>) {
  const items = Array.isArray(body.items) ? body.items : [];
  return db.knowledgeChangeSet.create({
    data: {
      projectId,
      documentVersionId: optionalString(body.documentVersionId),
      title: requiredString(body.title, "更新建议标题"),
      summary: optionalString(body.summary),
      items: {
        create: items.map((item: Record<string, unknown>) => ({
          changeType: typeof item.changeType === "string" ? changeType(item.changeType) : ChangeType.MODIFY,
          knowledgeId: optionalString(item.knowledgeId),
          knowledgeType: requiredString(item.knowledgeType, "知识类型"),
          title: requiredString(item.title, "更新项标题"),
          contentBefore: optionalString(item.contentBefore),
          contentAfter: optionalString(item.contentAfter),
          confidence: typeof item.confidence === "number" ? item.confidence : null,
        })),
      },
    },
    include: { items: true },
  });
}
