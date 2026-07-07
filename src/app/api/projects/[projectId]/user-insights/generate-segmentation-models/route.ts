import { NextResponse } from "next/server";
import { UserInsightLlmTaskType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { generateUserInsightJson } from "@/lib/llm";
import { buildSegmentationSuggestionPrompt } from "@/lib/user-insight-prompts";
import { ensureProject, llmRunBaseData, requireConfirmedLlmSnapshot } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

function selectedIds(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && !!item.trim()) : [];
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const project = await ensureProject(projectId);
    const body = await request.json();
    requireConfirmedLlmSnapshot(body);
    const sampleIds = selectedIds(body.sampleIds);
    const samples = await db.userSample.findMany({
      where: { projectId, allowLlmContext: true, ...(sampleIds.length ? { id: { in: sampleIds } } : {}) },
      include: { rawMaterials: { where: { allowLlmContext: true } }, evidences: true },
      orderBy: { updatedAt: "desc" },
      take: sampleIds.length ? undefined : 50,
    });
    if (!samples.length) throw new ApiError("当前项目没有可用于 LLM 的用户样本");
    const prompt = buildSegmentationSuggestionPrompt({ project, samples });
    const output = await generateUserInsightJson("用户洞察分层建议", prompt);
    const run = await db.llmAnalysisRun.create({
      data: llmRunBaseData(
        projectId,
        UserInsightLlmTaskType.SEGMENT_SUGGESTION,
        { ...body, sampleIds: samples.map((sample) => sample.id), rawMaterialIds: samples.flatMap((sample) => sample.rawMaterials.map((item) => item.id)) },
        output,
        `基于 ${samples.length} 个样本生成分层模型建议`,
      ),
    });
    return NextResponse.json({ llmRunId: run.id, suggestions: output });
  } catch (error) {
    return jsonError(error);
  }
}
