import { NextResponse } from "next/server";
import { EvidenceKind, RawMaterialType, UserInsightLlmTaskType, UserInsightStatus, UserProfileType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { generateUserInsightJson } from "@/lib/llm";
import { buildProfileGenerationPrompt } from "@/lib/user-insight-prompts";
import { llmRunBaseData, requireConfirmedLlmSnapshot } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function enumValue<T extends string>(value: unknown, allowed: Record<string, string>, fallback: T) {
  return typeof value === "string" && Object.values(allowed).includes(value.toUpperCase()) ? value.toUpperCase() as T : fallback;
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
    const segment = await db.userSegment.findUnique({
      where: { id },
      include: { model: true, sampleLinks: { include: { sample: { include: { rawMaterials: true, evidences: true } } } } },
    });
    if (!segment) throw new ApiError("用户群不存在", 404);
    const samples = segment.sampleLinks.map((link) => link.sample);
    const prompt = buildProfileGenerationPrompt({ segment, model: segment.model, samples });
    const output = await generateUserInsightJson("用户洞察画像生成", prompt);
    const profileOutput = output.profile && typeof output.profile === "object" ? output.profile as Record<string, unknown> : output as Record<string, unknown>;
    const run = await db.llmAnalysisRun.create({
      data: llmRunBaseData(
        segment.projectId,
        UserInsightLlmTaskType.PROFILE_GENERATION,
        { ...body, segmentIds: [segment.id], sampleIds: samples.map((sample) => sample.id), rawMaterialIds: samples.flatMap((sample) => sample.rawMaterials.map((item) => item.id)) },
        output,
        `从用户群 ${segment.name} 生成画像`,
      ),
    });
    const evidenceItems = Array.isArray(profileOutput.evidenceItems) ? profileOutput.evidenceItems as Record<string, unknown>[] : [];
    const profile = await db.userProfile.create({
      data: {
        projectId: segment.projectId,
        sourceSegmentId: segment.id,
        sourceModelId: segment.modelId,
        name: text(profileOutput.name) ?? `${segment.name}画像`,
        type: enumValue<UserProfileType>(profileOutput.type, UserProfileType, UserProfileType.RESEARCH),
        summary: text(profileOutput.summary),
        groupTraits: text(profileOutput.groupTraits),
        background: text(profileOutput.background),
        jtbd: text(profileOutput.jtbd),
        goals: text(profileOutput.goals),
        pains: text(profileOutput.pains),
        behaviors: text(profileOutput.behaviors),
        triggers: text(profileOutput.triggers),
        successCriteria: text(profileOutput.successCriteria),
        objections: text(profileOutput.objections),
        productImplications: text(profileOutput.productImplications),
        operationImplications: text(profileOutput.operationImplications),
        evidenceSummary: text(profileOutput.evidenceSummary),
        assumptions: text(profileOutput.assumptions),
        boundaries: text(profileOutput.boundaries),
        confidence: confidence(profileOutput.confidence),
        status: UserInsightStatus.NEEDS_REVIEW,
        llmRunId: run.id,
        evidences: evidenceItems.length ? {
          create: evidenceItems.map((item) => ({
            sourceType: enumValue<RawMaterialType>(item.sourceType, RawMaterialType, RawMaterialType.OTHER),
            sourceDescription: text(item.sourceDescription),
            quoteOrSummary: text(item.quoteOrSummary) ?? "LLM 生成证据摘要",
            supportedClaim: text(item.supportedClaim),
            evidenceKind: enumValue<EvidenceKind>(item.evidenceKind, EvidenceKind, EvidenceKind.FACT),
            confidence: confidence(item.confidence),
          })),
        } : undefined,
      },
      include: { evidences: true, sourceSegment: true, sourceModel: true },
    });
    return NextResponse.json({ llmRunId: run.id, profile }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
