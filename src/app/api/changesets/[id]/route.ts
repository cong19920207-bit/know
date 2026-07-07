import { NextResponse } from "next/server";
import { ReviewStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, optionalString, requiredString } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    return NextResponse.json(await db.knowledgeChangeSet.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: requiredString(body.title, "更新建议标题") } : {}),
        ...(body.summary !== undefined ? { summary: optionalString(body.summary) } : {}),
        ...(body.status && Object.values(ReviewStatus).includes(body.status) ? { status: body.status, reviewedAt: new Date() } : {}),
      },
    }));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.knowledgeChangeSet.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
