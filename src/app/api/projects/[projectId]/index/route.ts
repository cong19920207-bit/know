import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { indexChunks, indexKnowledge } from "@/lib/indexing";
import { deleteProjectPoints } from "@/lib/qdrant";

type Context = { params: Promise<{ projectId: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const chunks = await db.documentChunk.findMany({ where: { projectId }, select: { id: true } });
    const knowledge = await db.knowledge.findMany({ where: { projectId }, select: { id: true } });
    await deleteProjectPoints("document_chunks", projectId);
    await deleteProjectPoints("formal_knowledge", projectId);
    await indexChunks(chunks.map((chunk) => chunk.id));
    for (const item of knowledge) await indexKnowledge(item.id);
    return NextResponse.json({ chunks: chunks.length, knowledge: knowledge.length });
  } catch (error) {
    return jsonError(error);
  }
}
