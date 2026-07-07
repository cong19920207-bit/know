import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { createDefaultBlock, normalizeBlocksForSave, type PrdBlockDto } from "@/lib/prd-blocks";
import { createPrdTemplateBlocks } from "@/lib/prd-templates";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  const started = Date.now();
  let inputRef: string | undefined;
  try {
    const { id } = await params;
    inputRef = id;
    const prd = await db.prdDocument.findUnique({
      where: { id },
      include: {
        requirementLinks: { include: { requirement: true } },
        versions: { orderBy: { version: "desc" }, take: 1 },
      },
    });
    if (!prd) throw new ApiError("PRD 不存在", 404);
    const requirements = prd.requirementLinks.map((link) => link.requirement);
    const base = createPrdTemplateBlocks("standard", requirements.length
      ? `本 PRD 基于 ${requirements.map((item) => item.title).join("、")} 生成初稿。`
      : "本 PRD 基于当前项目上下文生成初稿。");
    const sourceRefs = requirements.map((item) => ({ type: "requirement", id: item.id, title: item.title }));
    const generated: PrdBlockDto[] = base.map((block) => ({
      ...block,
      attrs: { ...(block.attrs ?? {}), aiGenerated: true, sourceRefs },
    }));
    if (requirements.length) {
      const refBlock = createDefaultBlock("requirement_ref", generated.length);
      const first = requirements[0];
      refBlock.content = { requirementId: first.id, title: first.title, status: first.status };
      refBlock.attrs = { aiGenerated: true, sourceRefs };
      generated.splice(1, 0, refBlock);
    }
    const blocks = normalizeBlocksForSave(generated);
    await db.aiExecutionLog.create({
      data: {
        taskType: "prd_draft_generation",
        provider: "local-rule",
        model: "structured-template",
        promptVersion: "v1",
        inputRef,
        output: { count: blocks.length },
        durationMs: Date.now() - started,
      },
    });
    return NextResponse.json({ blocks });
  } catch (error) {
    await db.aiExecutionLog.create({
      data: {
        taskType: "prd_draft_generation",
        provider: "local-rule",
        model: "structured-template",
        promptVersion: "v1",
        inputRef,
        error: error instanceof Error ? error.message : "生成失败",
        durationMs: Date.now() - started,
      },
    }).catch(() => undefined);
    return jsonError(error);
  }
}
