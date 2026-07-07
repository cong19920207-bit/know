import { NextResponse } from "next/server";
import { PrdStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { markdownToInitialBlocks } from "@/lib/prd-blocks";
import { blockCreateData, ensurePrdBlocks, publishPrd, readPrd, replacePrdBlocks } from "@/lib/prd-server";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const prd = await ensurePrdBlocks(id);
    if (!prd) throw new ApiError("PRD 不存在", 404);
    return NextResponse.json(prd);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const current = await readPrd(id);
    if (!current) throw new ApiError("PRD 不存在", 404);
    if (body.action === "publish") {
      const published = await publishPrd(id, typeof body.summary === "string" ? body.summary : undefined);
      if (!published) throw new ApiError("PRD 不存在", 404);
      return NextResponse.json(published);
    }
    const requirementIds = Array.isArray(body.requirementIds) ? body.requirementIds.filter((value: unknown) => typeof value === "string") : null;
    const content = body.content === undefined ? null : requiredString(body.content, "PRD 正文");
    const contentBlocks = content ? markdownToInitialBlocks(content) : null;
    const status = Object.values(PrdStatus).includes(body.status) ? body.status as PrdStatus : undefined;
    await db.$transaction(async (tx) => {
      if (requirementIds) {
        await tx.prdRequirement.deleteMany({ where: { prdId: id } });
        await tx.prdRequirement.createMany({ data: requirementIds.map((requirementId: string) => ({ prdId: id, requirementId })) });
      }
      if (contentBlocks) {
        await tx.prdBlock.deleteMany({ where: { prdId: id } });
        await tx.prdBlock.createMany({ data: contentBlocks.map((block, index) => blockCreateData(id, block, index)) });
      }
      return tx.prdDocument.update({
        where: { id },
        data: {
          ...(body.title !== undefined ? { title: requiredString(body.title, "PRD 标题") } : {}),
          ...(status ? { status } : {}),
          ...(content ? { currentVersion: { increment: 1 }, versions: { create: { version: current.currentVersion + 1, content, blocksSnapshot: JSON.parse(JSON.stringify(contentBlocks)) } } } : {}),
        },
      });
    });
    if (Array.isArray(body.blocks)) await replacePrdBlocks(id, body.blocks);
    return NextResponse.json(await readPrd(id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.prdDocument.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
