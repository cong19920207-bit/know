import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { simulatedRoleData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const profile = await db.userProfile.findUnique({
      where: { id },
      include: { simulatedRoles: { orderBy: { updatedAt: "desc" } } },
    });
    if (!profile) throw new ApiError("用户画像不存在", 404);
    return NextResponse.json(profile.simulatedRoles);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const profile = await db.userProfile.findUnique({ where: { id } });
    if (!profile) throw new ApiError("用户画像不存在", 404);
    const body = await request.json();
    const role = await db.simulatedRole.create({
      data: {
        projectId: profile.projectId,
        sourceProfileId: profile.id,
        sourceSegmentId: profile.sourceSegmentId,
        ...simulatedRoleData(body),
      },
    });
    return NextResponse.json(role, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
