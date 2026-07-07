import { NextResponse } from "next/server";
import { SegmentSource, UserInsightLlmTaskType, UserInsightStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { generateUserInsightJson } from "@/lib/llm";
import { buildClusterPrompt } from "@/lib/user-insight-prompts";
import { llmRunBaseData, requireConfirmedLlmSnapshot } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

function selectedIds(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && !!item.trim()) : [];
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function confidence(value: unknown) {
  const number = Number(value);
  return Number.isNaN(number) ? null : Math.max(0, Math.min(1, number));
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    requireConfirmedLlmSnapshot(body);
    const model = await db.segmentationModel.findUnique({ where: { id }, include: { project: true } });
    if (!model) throw new ApiError("分层模型不存在", 404);
    const sampleIds = selectedIds(body.sampleIds);
    const samples = await db.userSample.findMany({
      where: { projectId: model.projectId, allowLlmContext: true, ...(sampleIds.length ? { id: { in: sampleIds } } : {}) },
      include: { rawMaterials: { where: { allowLlmContext: true } }, evidences: true },
      orderBy: { updatedAt: "desc" },
      take: sampleIds.length ? undefined : 80,
    });
    if (!samples.length) throw new ApiError("没有可用于 LLM 聚类的样本");
    const prompt = buildClusterPrompt({ model, samples });
    const output = await generateUserInsightJson("用户洞察分群聚类", prompt);
    const run = await db.llmAnalysisRun.create({
      data: llmRunBaseData(
        model.projectId,
        UserInsightLlmTaskType.CLUSTERING,
        { ...body, sampleIds: samples.map((sample) => sample.id), rawMaterialIds: samples.flatMap((sample) => sample.rawMaterials.map((item) => item.id)) },
        output,
        `基于分层模型 ${model.name} 和 ${samples.length} 个样本生成候选用户群`,
      ),
    });
    const candidates = Array.isArray(output.segments) ? output.segments as Record<string, unknown>[] : [];
    if (!candidates.length) throw new ApiError("LLM 未返回候选用户群");
    const sampleByCode = new Map(samples.map((sample) => [sample.sampleCode, sample.id]));
    const sampleById = new Map(samples.map((sample) => [sample.id, sample.id]));
    const created = await db.$transaction(candidates.map((candidate) => {
      const linkedSampleIds = [
        ...(Array.isArray(candidate.sampleIds) ? candidate.sampleIds : []),
        ...(Array.isArray(candidate.sampleCodes) ? candidate.sampleCodes.map((code) => sampleByCode.get(String(code))) : []),
      ].filter((item): item is string => typeof item === "string" && sampleById.has(item));
      return db.userSegment.create({
        data: {
          projectId: model.projectId,
          modelId: model.id,
          name: text(candidate.name) ?? "LLM 候选用户群",
          sourceType: SegmentSource.LLM_CLUSTER,
          definitionRules: text(candidate.definitionRules) ?? "LLM 基于样本归纳，待人工补充规则",
          representativeTraits: text(candidate.representativeTraits),
          evidenceSummary: text(candidate.evidenceSummary),
          jobs: text(candidate.jobs),
          pains: text(candidate.pains),
          opportunities: text(candidate.opportunities),
          operationStrategy: text(candidate.operationStrategy),
          requirementStrategy: text(candidate.requirementStrategy),
          risks: text(candidate.risks),
          sizeEstimate: text(candidate.sizeEstimate),
          confidence: confidence(candidate.confidence),
          status: UserInsightStatus.NEEDS_REVIEW,
          llmRunId: run.id,
          sampleLinks: linkedSampleIds.length ? {
            createMany: { data: Array.from(new Set(linkedSampleIds)).map((sampleId) => ({ sampleId, assignedBy: "LLM" as const, matchReason: text(candidate.evidenceSummary) })) },
          } : undefined,
        },
        include: { sampleLinks: true, _count: { select: { sampleLinks: true, profiles: true } } },
      });
    }));
    return NextResponse.json({ llmRunId: run.id, segments: created }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
