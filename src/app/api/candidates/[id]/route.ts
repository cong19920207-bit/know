import { NextResponse } from "next/server";
import { KnowledgeType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, requiredString } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const candidate = await db.candidateKnowledge.findUnique({
      where: { id },
      include: { sources: { include: { chunk: { include: { document: true } } } }, confirmedKnowledge: true },
    });
    if (!candidate) throw new ApiError("候选知识不存在", 404);
    return NextResponse.json(candidate);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    return NextResponse.json(await db.candidateKnowledge.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: requiredString(body.title, "知识标题") } : {}),
        ...(body.content !== undefined ? { content: requiredString(body.content, "知识正文") } : {}),
        ...(body.knowledgeType && Object.values(KnowledgeType).includes(body.knowledgeType) ? { knowledgeType: body.knowledgeType } : {}),
      },
    }));
  } catch (error) {
    return jsonError(error);
  }
}
