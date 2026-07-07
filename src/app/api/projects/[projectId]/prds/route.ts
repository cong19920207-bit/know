import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requiredString } from "@/lib/api";
import { blocksToMarkdown, createDefaultBlock, markdownToInitialBlocks, normalizeBlocksForSave } from "@/lib/prd-blocks";
import { createPrdTemplateBlocks } from "@/lib/prd-templates";
import { blockCreateData } from "@/lib/prd-server";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const prds = await db.prdDocument.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: {
        versions: { orderBy: { version: "desc" }, take: 1 },
        requirementLinks: { include: { requirement: true } },
      },
    });
    return NextResponse.json(prds);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const requirementIds = Array.isArray(body.requirementIds) ? body.requirementIds.filter((id: unknown) => typeof id === "string") : [];
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const blocks = Array.isArray(body.blocks)
      ? normalizeBlocksForSave(body.blocks)
      : body.templateKey
        ? createPrdTemplateBlocks(body.templateKey, content)
        : content
          ? markdownToInitialBlocks(content)
          : [createDefaultBlock("paragraph", 0)];
    const versionContent = content || blocksToMarkdown(blocks);
    const prd = await db.prdDocument.create({
      data: {
        projectId,
        title: requiredString(body.title, "PRD 标题"),
        versions: { create: { version: 1, content: versionContent, blocksSnapshot: JSON.parse(JSON.stringify(blocks)) } },
        blocks: {
          create: blocks.map((block, index) => {
            const data = blockCreateData("", block, index);
            return {
              parentId: data.parentId,
              type: data.type,
              content: data.content,
              attrs: data.attrs,
              sortOrder: data.sortOrder,
              createdBy: data.createdBy,
              updatedBy: data.updatedBy,
            };
          }),
        },
        requirementLinks: { create: requirementIds.map((requirementId: string) => ({ requirementId })) },
      },
      include: { versions: true, blocks: { orderBy: { sortOrder: "asc" } }, requirementLinks: { include: { requirement: true } } },
    });
    return NextResponse.json(prd, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
