import { NextResponse } from "next/server";
import { UserInsightStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { userProfileData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

const detailInclude = {
  sourceSegment: { include: { model: true } },
  sourceModel: true,
  evidences: { orderBy: { createdAt: "desc" as const } },
  simulatedRoles: { orderBy: { updatedAt: "desc" as const } },
  roleSimulations: { orderBy: { createdAt: "desc" as const } },
  _count: { select: { evidences: true, simulatedRoles: true, roleSimulations: true } },
};

function assertConfirmable(profile: {
  jtbd?: string | null;
  pains?: string | null;
  behaviors?: string | null;
  evidenceSummary?: string | null;
  boundaries?: string | null;
}) {
  if (!profile.jtbd || !profile.pains || !profile.behaviors || !profile.evidenceSummary || !profile.boundaries) {
    throw new ApiError("画像必须包含 JTBD、痛点、行为特征、证据摘要和适用边界，才能标记为已确认");
  }
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const profile = await db.userProfile.findUnique({ where: { id }, include: detailInclude });
    if (!profile) throw new ApiError("用户画像不存在", 404);
    return NextResponse.json(profile);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await db.userProfile.findUnique({ where: { id } });
    if (!existing) throw new ApiError("用户画像不存在", 404);
    const data = userProfileData(body, true);
    const next = { ...existing, ...data };
    if (next.status === UserInsightStatus.CONFIRMED) assertConfirmable(next);
    const profile = await db.userProfile.update({ where: { id }, data, include: detailInclude });
    return NextResponse.json(profile);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.userProfile.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Record to delete does not exist")) {
      return jsonError(new ApiError("用户画像不存在", 404));
    }
    return jsonError(error);
  }
}
