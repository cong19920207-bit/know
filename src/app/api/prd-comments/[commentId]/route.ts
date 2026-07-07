import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError, requiredString } from "@/lib/api";

type Context = { params: Promise<{ commentId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { commentId } = await params;
    const body = await request.json();
    const current = await db.prdComment.findUnique({ where: { id: commentId } });
    if (!current) throw new ApiError("评论不存在", 404);
    const status = body.status === "RESOLVED" ? "RESOLVED" : body.status === "REOPENED" ? "OPEN" : body.status === "OPEN" ? "OPEN" : current.status;
    const comment = await db.prdComment.update({
      where: { id: commentId },
      data: {
        ...(body.content !== undefined ? { content: requiredString(body.content, "评论内容") } : {}),
        status,
        resolvedBy: status === "RESOLVED" ? "local-user" : null,
        resolvedAt: status === "RESOLVED" ? new Date() : null,
      },
    });
    return NextResponse.json(comment);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { commentId } = await params;
    await db.prdComment.delete({ where: { id: commentId } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
