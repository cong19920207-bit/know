import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError, requiredString } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const prd = await db.prdDocument.findUnique({ where: { id } });
    if (!prd) throw new ApiError("PRD 不存在", 404);
    const comments = await db.prdComment.findMany({ where: { prdId: id }, orderBy: { createdAt: "desc" } });
    return NextResponse.json(comments);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const prd = await db.prdDocument.findUnique({ where: { id } });
    if (!prd) throw new ApiError("PRD 不存在", 404);
    if (body.blockId) {
      const block = await db.prdBlock.findFirst({ where: { id: body.blockId, prdId: id } });
      if (!block) throw new ApiError("Block 不存在", 404);
    }
    const comment = await db.prdComment.create({
      data: {
        prdId: id,
        blockId: typeof body.blockId === "string" && body.blockId ? body.blockId : null,
        range: body.range == null ? undefined : JSON.parse(JSON.stringify(body.range)),
        content: requiredString(body.content, "评论内容"),
        createdBy: "local-user",
      },
    });
    return NextResponse.json(comment, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
