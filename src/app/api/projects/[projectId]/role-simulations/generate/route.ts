import { NextResponse } from "next/server";
import { UserInsightLlmTaskType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { generateUserInsightJson } from "@/lib/llm";
import { buildRoleSimulationPrompt } from "@/lib/user-insight-prompts";
import { ensureProject, llmRunBaseData, requireConfirmedLlmSnapshot, roleSimulationData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const body = await request.json();
    requireConfirmedLlmSnapshot(body);
    const profileId = typeof body.profileId === "string" ? body.profileId : "";
    const segmentId = typeof body.segmentId === "string" ? body.segmentId : "";
    const simulatedRoleId = typeof body.simulatedRoleId === "string" && body.simulatedRoleId.trim() ? body.simulatedRoleId.trim() : null;
    const [profile, segment, role] = await Promise.all([
      db.userProfile.findFirst({ where: { id: profileId, projectId }, include: { sourceModel: true } }),
      db.userSegment.findFirst({ where: { id: segmentId, projectId }, include: { model: true } }),
      simulatedRoleId ? db.simulatedRole.findFirst({ where: { id: simulatedRoleId, projectId } }) : Promise.resolve(null),
    ]);
    if (!profile) throw new ApiError("请选择当前项目下的画像");
    if (!segment) throw new ApiError("请选择当前项目下的用户群");
    if (simulatedRoleId && !role) throw new ApiError("典型角色不存在或不属于当前项目");
    const prompt = buildRoleSimulationPrompt({ profile, segment, model: segment.model, role, scenario: body });
    const output = await generateUserInsightJson("用户洞察角色模拟", prompt);
    const simulationOutput = output.simulation && typeof output.simulation === "object" ? output.simulation as Record<string, unknown> : output;
    const run = await db.llmAnalysisRun.create({
      data: llmRunBaseData(
        projectId,
        UserInsightLlmTaskType.ROLE_SIMULATION,
        { ...body, profileIds: [profile.id], segmentIds: [segment.id] },
        output,
        `基于画像 ${profile.name} 和用户群 ${segment.name} 生成角色模拟`,
      ),
    });
    const simulationData = roleSimulationData({ ...body, output: simulationOutput, llmRunId: run.id });
    const simulation = await db.roleSimulation.create({
      data: {
        projectId,
        profileId: profile.id,
        segmentId: segment.id,
        simulatedRoleId,
        segmentationModelIds: Array.isArray(body.segmentationModelIds) ? body.segmentationModelIds : [segment.modelId],
        ...simulationData,
        scenarioType: simulationData.scenarioType ?? "角色模拟",
      },
      include: { profile: true, segment: { include: { model: true } }, simulatedRole: true },
    });
    return NextResponse.json({ llmRunId: run.id, simulation }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
