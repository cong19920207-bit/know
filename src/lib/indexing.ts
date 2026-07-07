import { VectorIndexStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { embedText } from "@/lib/embedding";
import { upsertPoint } from "@/lib/qdrant";
import { searchableText } from "@/lib/text";

function sectionPathText(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").join(" / ") : "";
}

export async function indexChunk(chunkId: string) {
  const chunk = await db.documentChunk.findUnique({ where: { id: chunkId } });
  if (!chunk) throw new Error("Chunk 不存在");
  await db.documentChunk.update({
    where: { id: chunkId },
    data: { indexStatus: VectorIndexStatus.INDEXING, indexError: null },
  });
  try {
    const vector = await embedText(searchableText(sectionPathText(chunk.sectionPath), chunk.content));
    await upsertPoint("document_chunks", {
      id: chunk.id,
      vector,
      payload: {
        projectId: chunk.projectId,
        documentId: chunk.documentId,
        documentVersionId: chunk.documentVersionId,
        chunkId: chunk.id,
        chunkIndex: chunk.chunkIndex,
        sectionPath: chunk.sectionPath,
        sourceType: chunk.sourceType,
      },
    });
    await db.documentChunk.update({
      where: { id: chunk.id },
      data: { qdrantPointId: chunk.id, indexStatus: VectorIndexStatus.INDEXED, indexError: null },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "向量索引失败";
    await db.documentChunk.update({
      where: { id: chunk.id },
      data: { indexStatus: VectorIndexStatus.FAILED, indexError: message },
    });
  }
}

export async function indexChunks(chunkIds: string[]) {
  for (const chunkId of chunkIds) await indexChunk(chunkId);
}

export async function indexKnowledge(knowledgeId: string) {
  const knowledge = await db.knowledge.findUnique({
    where: { id: knowledgeId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const version = knowledge?.versions[0];
  if (!knowledge || !version) throw new Error("正式知识不存在");
  await db.knowledgeVersion.update({
    where: { id: version.id },
    data: { indexStatus: VectorIndexStatus.INDEXING, indexError: null },
  });
  try {
    const vector = await embedText(searchableText(version.title, version.content));
    await upsertPoint("formal_knowledge", {
      id: knowledge.id,
      vector,
      payload: {
        projectId: knowledge.projectId,
        knowledgeId: knowledge.id,
        versionId: version.id,
        knowledgeType: knowledge.knowledgeType,
        knowledgeStatus: knowledge.status,
        currentVersion: knowledge.currentVersion,
      },
    });
    await db.knowledgeVersion.update({
      where: { id: version.id },
      data: { qdrantPointId: knowledge.id, indexStatus: VectorIndexStatus.INDEXED, indexError: null },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "向量索引失败";
    await db.knowledgeVersion.update({
      where: { id: version.id },
      data: { indexStatus: VectorIndexStatus.FAILED, indexError: message },
    });
  }
}
