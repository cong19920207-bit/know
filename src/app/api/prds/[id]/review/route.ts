import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { normalizeBlocksForSave } from "@/lib/prd-blocks";
import { summarizePrdRisk } from "@/lib/prd-readiness";
import { ensurePrdBlocks, toPrdBlockDto } from "@/lib/prd-server";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const started = Date.now();
  let inputRef: string | undefined;
  try {
    const { id } = await params;
    inputRef = id;
    const body = await request.json().catch(() => ({}));
    const prd = await ensurePrdBlocks(id);
    if (!prd) throw new ApiError("PRD 不存在", 404);
    const blocks = Array.isArray(body.blocks) ? normalizeBlocksForSave(body.blocks) : prd.blocks.map(toPrdBlockDto);
    const issues = summarizePrdRisk(blocks).map((issue) => {
      if (issue.blockId) return issue;
      const matched = blocks.find((block) => issue.message.includes("章节") ? block.type === "heading" : block.type !== "divider");
      return { ...issue, blockId: matched?.id };
    });
    await db.aiExecutionLog.create({
      data: {
        taskType: "prd_review",
        provider: "local-rule",
        model: "readiness-check",
        promptVersion: "v1",
        inputRef,
        output: { count: issues.length },
        durationMs: Date.now() - started,
      },
    });
    return NextResponse.json({ issues });
  } catch (error) {
    await db.aiExecutionLog.create({
      data: {
        taskType: "prd_review",
        provider: "local-rule",
        model: "readiness-check",
        promptVersion: "v1",
        inputRef,
        error: error instanceof Error ? error.message : "检查失败",
        durationMs: Date.now() - started,
      },
    }).catch(() => undefined);
    return jsonError(error);
  }
}
