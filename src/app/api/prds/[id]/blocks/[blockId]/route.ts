import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { createDefaultBlock, isPrdBlockType, normalizeBlockContent } from "@/lib/prd-blocks";
import { blockCreateData } from "@/lib/prd-server";

type Context = { params: Promise<{ id: string; blockId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id, blockId } = await params;
    const body = await request.json();
    const block = await db.prdBlock.findFirst({ where: { id: blockId, prdId: id } });
    if (!block) throw new ApiError("Block 不存在", 404);
    const type = body.type === undefined ? block.type : body.type;
    if (!isPrdBlockType(type)) throw new ApiError("非法 block type", 400);
    const updated = await db.prdBlock.update({
      where: { id: blockId },
      data: {
        type,
        ...(body.content !== undefined ? { content: JSON.parse(JSON.stringify(normalizeBlockContent(type, body.content))) } : {}),
        ...(body.attrs !== undefined ? { attrs: body.attrs == null ? undefined : JSON.parse(JSON.stringify(body.attrs)) } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: Number(body.sortOrder) } : {}),
        ...(body.parentId !== undefined ? { parentId: typeof body.parentId === "string" && body.parentId ? body.parentId : null } : {}),
        updatedBy: "local-user",
      },
    });
    await db.prdDocument.update({ where: { id }, data: { updatedAt: new Date() } });
    return NextResponse.json(updated);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id, blockId } = await params;
    const block = await db.prdBlock.findFirst({ where: { id: blockId, prdId: id } });
    if (!block) throw new ApiError("Block 不存在", 404);
    await db.$transaction(async (tx) => {
      await tx.prdBlock.delete({ where: { id: blockId } });
      const remaining = await tx.prdBlock.count({ where: { prdId: id } });
      if (remaining === 0) {
        const fallback = createDefaultBlock("paragraph", 0);
        await tx.prdBlock.create({ data: blockCreateData(id, fallback, 0) });
      }
      await tx.prdDocument.update({ where: { id }, data: { updatedAt: new Date() } });
    });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
