import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { deletePoints } from "@/lib/qdrant";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const document = await db.document.findUnique({
      where: { id },
      include: {
        versions: { orderBy: { version: "desc" } },
        chunks: { orderBy: { chunkIndex: "asc" } },
      },
    });
    if (!document) throw new ApiError("文档不存在", 404);
    return NextResponse.json(document);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const logicalName = typeof body.logicalName === "string" ? body.logicalName.trim() : "";
    if (!logicalName) throw new ApiError("文档名称不能为空");
    return NextResponse.json(await db.document.update({ where: { id }, data: { logicalName } }));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const sourceCount = await db.knowledgeSource.count({ where: { chunk: { documentId: id } } });
    if (sourceCount) throw new ApiError("该文档已被正式知识引用，不能删除");
    const chunks = await db.documentChunk.findMany({ where: { documentId: id }, select: { id: true } });
    await db.document.delete({ where: { id } });
    await deletePoints("document_chunks", chunks.map((chunk) => chunk.id)).catch(() => undefined);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
