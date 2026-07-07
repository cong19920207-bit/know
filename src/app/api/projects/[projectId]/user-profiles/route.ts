import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { ensureProject, userProfileData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

const includeList = {
  sourceSegment: true,
  sourceModel: true,
  _count: { select: { evidences: true, simulatedRoles: true, roleSimulations: true } },
};

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const rows = await db.userProfile.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: includeList,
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
    const sourceSegmentId = typeof body.sourceSegmentId === "string" && body.sourceSegmentId.trim() ? body.sourceSegmentId.trim() : null;
    const sourceSegment = sourceSegmentId
      ? await db.userSegment.findFirst({ where: { id: sourceSegmentId, projectId }, include: { model: true } })
      : null;
    const data = userProfileData({ ...body, name: body.name || (sourceSegment ? `${sourceSegment.name}画像` : body.name) });
    const profile = await db.userProfile.create({
      data: {
        projectId,
        sourceSegmentId: sourceSegment?.id,
        sourceModelId: sourceSegment?.modelId ?? (typeof body.sourceModelId === "string" ? body.sourceModelId : null),
        ...data,
      },
      include: includeList,
    });
    return NextResponse.json(profile, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
