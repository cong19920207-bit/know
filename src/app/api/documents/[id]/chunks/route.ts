import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { VectorIndexStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { createChunks } from "@/lib/chunking";
import { getCleanedTextForChunking } from "@/lib/document-cleaning";
import { indexChunks } from "@/lib/indexing";
import { deletePoints } from "@/lib/qdrant";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const document = await db.document.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    const version = document?.versions[0];
    if (!document || !version) throw new ApiError("文档不存在", 404);
    let chunkInput = "";
    try {
      chunkInput = getCleanedTextForChunking(version);
    } catch (error) {
      throw new ApiError(error instanceof Error ? error.message : "请先完成文档清洗并确认");
    }
    const drafts = createChunks(chunkInput);
    if (!drafts.length) throw new ApiError("文档没有可生成的 Chunk");
    const draftHashes = drafts.map((draft) => createHash("sha256").update(draft.content).digest("hex"));
    const existingChunks = await db.documentChunk.findMany({
      where: { documentVersionId: version.id },
      orderBy: { chunkIndex: "asc" },
    });
    const unchanged = existingChunks.length === drafts.length
      && existingChunks.every((chunk, index) => (
        chunk.chunkIndex === drafts[index].chunkIndex
        && chunk.contentHash === draftHashes[index]
        && chunk.content === drafts[index].content
      ));
    if (unchanged) {
      const staleIndexIds = existingChunks
        .filter((chunk) => chunk.indexStatus !== VectorIndexStatus.INDEXED)
        .map((chunk) => chunk.id);
      await indexChunks(staleIndexIds);
      return NextResponse.json(await db.documentChunk.findMany({
        where: { documentVersionId: version.id },
        orderBy: { chunkIndex: "asc" },
      }));
    }
    const protectedSources = await db.knowledgeSource.count({ where: { chunk: { documentVersionId: version.id } } });
    const processedCandidates = await db.candidateKnowledge.count({
      where: { documentVersionId: version.id, status: { not: "PENDING_CONFIRM" } },
    });
    if (protectedSources || processedCandidates) {
      throw new ApiError("该文档的 Chunk 已被正式知识或已处置候选引用，不能直接重建");
    }
    const chunks = await db.$transaction(async (tx) => {
      await tx.candidateKnowledge.deleteMany({ where: { documentVersionId: version.id, status: "PENDING_CONFIRM" } });
      await tx.documentChunk.deleteMany({ where: { documentVersionId: version.id } });
      await tx.documentChunk.createMany({
        data: drafts.map((draft, index) => ({
          projectId: document.projectId,
          documentId: document.id,
          documentVersionId: version.id,
          chunkIndex: draft.chunkIndex,
          sectionPath: draft.sectionPath,
          sourceType: draft.sourceType,
          content: draft.content,
          contentHash: draftHashes[index],
          tokenCount: draft.tokenCount,
        })),
      });
      return tx.documentChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: "asc" } });
    });
    await deletePoints("document_chunks", existingChunks.map((chunk) => chunk.id)).catch(() => undefined);
    await indexChunks(chunks.map((chunk) => chunk.id));
    const indexed = await db.documentChunk.findMany({ where: { documentVersionId: version.id }, orderBy: { chunkIndex: "asc" } });
    return NextResponse.json(indexed, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
