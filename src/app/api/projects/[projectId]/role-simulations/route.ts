import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { ensureProject, roleSimulationData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

const includeDetail = { profile: true, segment: { include: { model: true } }, simulatedRole: true };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const rows = await db.roleSimulation.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      include: includeDetail,
    });
    return NextResponse.json(rows);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const body = await request.json();
    const profileId = typeof body.profileId === "string" ? body.profileId : "";
    const segmentId = typeof body.segmentId === "string" ? body.segmentId : "";
    const simulatedRoleId = typeof body.simulatedRoleId === "string" && body.simulatedRoleId.trim() ? body.simulatedRoleId.trim() : null;
    const [profile, segment, role] = await Promise.all([
      db.userProfile.findFirst({ where: { id: profileId, projectId } }),
      db.userSegment.findFirst({ where: { id: segmentId, projectId } }),
      simulatedRoleId ? db.simulatedRole.findFirst({ where: { id: simulatedRoleId, projectId } }) : Promise.resolve(null),
    ]);
    if (!profile) throw new ApiError("请选择当前项目下的画像");
    if (!segment) throw new ApiError("请选择当前项目下的用户群");
    if (simulatedRoleId && !role) throw new ApiError("典型角色不存在或不属于当前项目");
    const simulationData = roleSimulationData(body);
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
      include: includeDetail,
    });
    return NextResponse.json(simulation, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
