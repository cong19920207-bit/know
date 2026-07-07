import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { indexChunks } from "@/lib/indexing";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const chunks = await db.documentChunk.findMany({ where: { documentId: id }, select: { id: true } });
    if (!chunks.length) throw new ApiError("该文档没有 Chunk");
    await indexChunks(chunks.map((chunk) => chunk.id));
    return NextResponse.json(await db.documentChunk.findMany({ where: { documentId: id }, orderBy: { chunkIndex: "asc" } }));
  } catch (error) {
    return jsonError(error);
  }
}
