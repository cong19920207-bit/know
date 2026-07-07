import { NextResponse } from "next/server";
import { KnowledgeType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { prdBlocksToKnowledgeSegments } from "@/lib/prd-knowledge";
import { ensurePrdBlocks, toPrdBlockDto } from "@/lib/prd-server";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  const started = Date.now();
  let inputRef: string | undefined;
  try {
    const { id } = await params;
    inputRef = id;
    const prd = await ensurePrdBlocks(id);
    if (!prd) throw new ApiError("PRD 不存在", 404);
    const segments = prdBlocksToKnowledgeSegments(prd.blocks.map(toPrdBlockDto));
    if (!segments.length) throw new ApiError("PRD 暂无可抽取内容");
    const candidates = await db.$transaction(async (tx) => {
      const created = [];
      for (const segment of segments.slice(0, 8)) {
        created.push(await tx.candidateKnowledge.create({
          data: {
            projectId: prd.projectId,
            knowledgeType: KnowledgeType.OTHER,
            title: segment.headingPath.at(-1) || prd.title,
            content: segment.text,
            confidence: 0.75,
            aiOutput: {
              source: "prd",
              prdId: prd.id,
              version: prd.currentVersion,
              blockId: segment.blockId,
              headingPath: segment.headingPath,
            },
          },
        }));
      }
      return created;
    });
    await db.aiExecutionLog.create({
      data: {
        taskType: "prd_knowledge_extraction",
        provider: "local-rule",
        model: "segment-extract",
        promptVersion: "v1",
        inputRef,
        output: { count: candidates.length },
        durationMs: Date.now() - started,
      },
    });
    return NextResponse.json(candidates, { status: 201 });
  } catch (error) {
    await db.aiExecutionLog.create({
      data: {
        taskType: "prd_knowledge_extraction",
        provider: "local-rule",
        model: "segment-extract",
        promptVersion: "v1",
        inputRef,
        error: error instanceof Error ? error.message : "抽取失败",
        durationMs: Date.now() - started,
      },
    }).catch(() => undefined);
    return jsonError(error);
  }
}
