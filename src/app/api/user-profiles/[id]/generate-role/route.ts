import { NextResponse } from "next/server";
import { SimulatedRoleType, UserInsightLlmTaskType, UserInsightStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { generateUserInsightJson } from "@/lib/llm";
import { buildRoleGenerationPrompt } from "@/lib/user-insight-prompts";
import { llmRunBaseData, requireConfirmedLlmSnapshot } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function roleType(value: unknown, fallback: SimulatedRoleType) {
  return typeof value === "string" && Object.values(SimulatedRoleType).includes(value.toUpperCase() as SimulatedRoleType)
    ? value.toUpperCase() as SimulatedRoleType
    : fallback;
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
    const profile = await db.userProfile.findUnique({ where: { id }, include: { sourceSegment: true, sourceModel: true } });
    if (!profile) throw new ApiError("用户画像不存在", 404);
    const requestedRoleType = roleType(body.roleType, SimulatedRoleType.TYPICAL_ROLE);
    const prompt = buildRoleGenerationPrompt({ profile, segment: profile.sourceSegment, model: profile.sourceModel, role: { roleType: requestedRoleType } });
    const output = await generateUserInsightJson("用户洞察典型角色生成", prompt);
    const roleOutput = output.role && typeof output.role === "object" ? output.role as Record<string, unknown> : output as Record<string, unknown>;
    const run = await db.llmAnalysisRun.create({
      data: llmRunBaseData(
        profile.projectId,
        UserInsightLlmTaskType.ROLE_GENERATION,
        { ...body, profileIds: [profile.id], segmentIds: profile.sourceSegmentId ? [profile.sourceSegmentId] : [] },
        output,
        `从画像 ${profile.name} 生成典型角色`,
      ),
    });
    const role = await db.simulatedRole.create({
      data: {
        projectId: profile.projectId,
        sourceProfileId: profile.id,
        sourceSegmentId: profile.sourceSegmentId,
        name: text(roleOutput.name) ?? `${profile.name}典型角色`,
        roleType: roleType(roleOutput.roleType, requestedRoleType),
        description: text(roleOutput.description),
        goals: text(roleOutput.goals),
        pains: text(roleOutput.pains),
        likelyQuestions: text(roleOutput.likelyQuestions),
        likelyObjections: text(roleOutput.likelyObjections),
        acceptanceConditions: text(roleOutput.acceptanceConditions),
        validationQuestions: text(roleOutput.validationQuestions),
        confidence: confidence(roleOutput.confidence),
        status: UserInsightStatus.NEEDS_REVIEW,
        llmRunId: run.id,
      },
    });
    return NextResponse.json({ llmRunId: run.id, role }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
