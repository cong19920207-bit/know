import { ChangeType, KnowledgeStatus, KnowledgeType, Prisma, ReviewStatus } from "@prisma/client";
import { ApiError } from "@/lib/api";
import { buildChangeItemDraft, buildChangeSetSnapshot, extractImpactTerms, type ChangeItemDraft, type MatchedKnowledge, type PrdLogicSegment } from "@/lib/knowledge-change-analysis";
import { buildPrdChangeSegments } from "@/lib/prd-change-analysis";
import { prdBlocksToKnowledgeSegments } from "@/lib/prd-knowledge";
import { ensurePrdBlocks, toPrdBlockDto } from "@/lib/prd-server";
import { retrieveProjectKnowledge, type RetrievalSource } from "@/lib/retrieval";
import { db } from "@/lib/db";
import { indexKnowledge } from "@/lib/indexing";

function jsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function knowledgeType(value: string) {
  return Object.values(KnowledgeType).includes(value as KnowledgeType) ? value as KnowledgeType : KnowledgeType.OTHER;
}

function changeType(value: string) {
  return Object.values(ChangeType).includes(value as ChangeType) ? value as ChangeType : ChangeType.MODIFY;
}

function retrievalToMatchedKnowledge(source: RetrievalSource): MatchedKnowledge {
  return {
    id: source.id,
    title: source.title,
    knowledgeType: source.knowledgeType ?? "OTHER",
    status: source.status,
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

function segmentQuery(segment: PrdLogicSegment) {
  return `${segment.headingPath.join(" ")} ${segment.title ?? ""} ${segment.text}`.trim();
}

async function fallbackRelatedKnowledge(projectId: string, segment: PrdLogicSegment, limit: number): Promise<MatchedKnowledge[]> {
  const query = segmentQuery(segment);
  const terms = extractImpactTerms(query);
  if (!terms.length) return [];
  const rows = await db.knowledge.findMany({
    where: { projectId, status: KnowledgeStatus.CONFIRMED },
    include: {
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        include: { sources: { include: { chunk: { include: { document: true } } } } },
      },
    },
    take: 80,
  });
  return rows
    .map((item) => {
      const version = item.versions[0];
      const sourceChunks = (version?.sources ?? []).map((source) => ({
        chunkId: source.chunkId,
        documentName: source.chunk.document.logicalName,
        chunkIndex: source.chunk.chunkIndex,
        sectionPath: Array.isArray(source.chunk.sectionPath)
          ? source.chunk.sectionPath.filter((part): part is string => typeof part === "string")
          : [],
        content: source.chunk.content,
        quote: source.quote,
      }));
      const haystack = `${item.title} ${version?.content ?? ""} ${sourceChunks.map((chunk) => `${chunk.sectionPath.join(" ")} ${chunk.content ?? ""}`).join(" ")}`;
      const termScore = terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
      const typeScore = segment.knowledgeType && segment.knowledgeType === item.knowledgeType ? 1 : 0;
      const score = termScore + typeScore;
      return {
        id: item.id,
        title: item.title,
        knowledgeType: item.knowledgeType,
        status: item.status,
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

export async function findRelatedKnowledgeForPrdSegment(projectId: string, segment: PrdLogicSegment, limit = 5) {
  const query = segmentQuery(segment);
  try {
    const sources = await retrieveProjectKnowledge({
      projectId,
      query,
      type: "knowledge",
      limit,
      candidateLimit: Math.max(limit * 4, 20),
      minScore: 0.28,
    });
    if (sources.length) return sources.map(retrievalToMatchedKnowledge);
  } catch {
    // Local fallback keeps PRD change analysis usable when vector services are not configured.
  }
  return fallbackRelatedKnowledge(projectId, segment, limit);
}

export async function createPrdChangeSet(prdId: string) {
  const prd = await ensurePrdBlocks(prdId);
  if (!prd) throw new ApiError("PRD 不存在", 404);
  const segments = buildPrdChangeSegments(prdBlocksToKnowledgeSegments(prd.blocks.map(toPrdBlockDto)));
  if (!segments.length) throw new ApiError("PRD 暂无可分析的变更内容");

  const drafts: ChangeItemDraft[] = [];
  for (const segment of segments) {
    const matches = await findRelatedKnowledgeForPrdSegment(prd.projectId, segment);
    drafts.push(buildChangeItemDraft(segment, matches));
  }
  const snapshot = buildChangeSetSnapshot({
    prdId: prd.id,
    prdVersion: prd.currentVersion,
    segments,
    drafts,
  });

  const changeSet = await db.$transaction(async (tx) => {
    const created = await tx.knowledgeChangeSet.create({
      data: {
        projectId: prd.projectId,
        title: `PRD 变更分析：${prd.title}`,
        summary: `从 PRD v${prd.currentVersion} 生成 ${drafts.length} 个变更项；命中旧知识的项目使用新旧原文进入人工审核。`,
        baseSnapshot: jsonValue(snapshot),
        reviewActions: {
          create: {
            action: "GENERATE_FROM_PRD",
            payload: jsonValue({ prdId: prd.id, prdVersion: prd.currentVersion, itemCount: drafts.length }),
          },
        },
      },
    });
    for (const draft of drafts) {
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
      if (draft.reviewSignal === "NEEDS_REVIEW") {
        await tx.knowledgeConflict.create({
          data: {
            changeSetId: created.id,
            changeItemId: item.id,
            currentKnowledgeId: draft.knowledgeId,
            conflictType: "NEEDS_ORIGINAL_TEXT_REVIEW",
            description: draft.reason,
            severity: draft.knowledgeId ? "MEDIUM" : "HIGH",
          },
        });
      }
    }
    return tx.knowledgeChangeSet.findUnique({
      where: { id: created.id },
      include: { items: true, conflicts: true, reviewActions: true },
    });
  });

  return changeSet;
}

export async function reviewChangeItem(id: string, body: Record<string, unknown>) {
  return db.knowledgeChangeItem.update({
    where: { id },
    data: {
      ...(typeof body.title === "string" ? { title: body.title.trim() } : {}),
      ...(typeof body.contentAfter === "string" ? { contentAfter: body.contentAfter.trim() } : {}),
      ...(typeof body.contentBefore === "string" ? { contentBefore: body.contentBefore.trim() || null } : {}),
      ...(typeof body.knowledgeId === "string" ? { knowledgeId: body.knowledgeId.trim() || null } : {}),
      ...(typeof body.knowledgeType === "string" ? { knowledgeType: body.knowledgeType } : {}),
      ...(typeof body.changeType === "string" ? { changeType: changeType(body.changeType) } : {}),
      ...(typeof body.status === "string" && Object.values(ReviewStatus).includes(body.status as ReviewStatus)
        ? { status: body.status as ReviewStatus }
        : {}),
    },
  });
}

async function createKnowledgeFromChangeItem(tx: Prisma.TransactionClient, item: {
  id: string;
  changeSetId: string;
  knowledgeType: string;
  title: string;
  contentAfter: string | null;
}, projectId: string, status = KnowledgeStatus.CONFIRMED, supersedesId?: string | null) {
  return tx.knowledge.create({
    data: {
      projectId,
      stableKey: `change-item:${item.id}`,
      knowledgeType: knowledgeType(item.knowledgeType),
      status,
      title: item.title,
      supersedesId: supersedesId ?? null,
      versions: {
        create: {
          version: 1,
          title: item.title,
          content: item.contentAfter ?? "",
          status,
          createdBy: "local-user",
          changeItemId: item.id,
          metadata: jsonValue({ source: "knowledge_change_set", changeSetId: item.changeSetId }),
        },
      },
    },
  });
}

export async function applyApprovedChangeSet(id: string) {
  const changeSet = await db.knowledgeChangeSet.findUnique({
    where: { id },
    include: { items: { orderBy: { createdAt: "asc" } } },
  });
  if (!changeSet) throw new ApiError("更新建议不存在", 404);
  if (changeSet.status === ReviewStatus.APPROVED) throw new ApiError("该更新建议已经应用");
  const approvedItems = changeSet.items.filter((item) => item.status === ReviewStatus.APPROVED);
  if (!approvedItems.length) throw new ApiError("请先审核并批准至少一个变更项");

  const changedKnowledgeIds: string[] = [];
  await db.$transaction(async (tx) => {
    for (const item of approvedItems) {
      if (item.changeType === ChangeType.ADD) {
        const created = await tx.knowledge.create({
          data: {
            projectId: changeSet.projectId,
            stableKey: `change-item:${item.id}`,
            knowledgeType: knowledgeType(item.knowledgeType),
            status: KnowledgeStatus.CONFIRMED,
            title: item.title,
            versions: {
              create: {
                version: 1,
                title: item.title,
                content: item.contentAfter ?? "",
                status: KnowledgeStatus.CONFIRMED,
                createdBy: "local-user",
                changeItemId: item.id,
                metadata: jsonValue({ source: "knowledge_change_set", changeSetId: changeSet.id }),
              },
            },
          },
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
            metadata: jsonValue({ source: "knowledge_change_set", changeSetId: changeSet.id }),
          },
        });
        changedKnowledgeIds.push(current.id);
      } else if (item.changeType === ChangeType.REPLACE) {
        const oldKnowledgeId = item.knowledgeId ?? null;
        if (oldKnowledgeId) {
          await tx.knowledge.update({ where: { id: oldKnowledgeId }, data: { status: KnowledgeStatus.HISTORICAL_REFERENCE } });
        }
        const created = await createKnowledgeFromChangeItem(tx, item, changeSet.projectId, KnowledgeStatus.CONFIRMED, oldKnowledgeId);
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
            metadata: jsonValue({ source: "knowledge_change_set", changeSetId: changeSet.id }),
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
