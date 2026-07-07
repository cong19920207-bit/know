import { NextResponse } from "next/server";
import { UserInsightStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { userSegmentData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

const detailInclude = {
  model: true,
  sampleLinks: {
    orderBy: { createdAt: "desc" as const },
    include: { sample: true },
  },
  profiles: { orderBy: { updatedAt: "desc" as const } },
  _count: { select: { sampleLinks: true, profiles: true } },
};

function assertConfirmable(segment: {
  definitionRules?: string | null;
  evidenceSummary?: string | null;
  operationStrategy?: string | null;
  requirementStrategy?: string | null;
}) {
  if (!segment.definitionRules || !segment.evidenceSummary || (!segment.operationStrategy && !segment.requirementStrategy)) {
    throw new ApiError("用户群必须有定义规则、证据摘要和可行动策略，才能标记为已确认");
  }
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const segment = await db.userSegment.findUnique({ where: { id }, include: detailInclude });
    if (!segment) throw new ApiError("用户群不存在", 404);
    return NextResponse.json(segment);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await db.userSegment.findUnique({ where: { id } });
    if (!existing) throw new ApiError("用户群不存在", 404);
    const data = userSegmentData(body, true);
    const next = { ...existing, ...data };
    if (next.status === UserInsightStatus.CONFIRMED) assertConfirmable(next);
    const segment = await db.userSegment.update({ where: { id }, data, include: detailInclude });
    return NextResponse.json(segment);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.userSegment.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Record to delete does not exist")) {
      return jsonError(new ApiError("用户群不存在", 404));
    }
    return jsonError(error);
  }
}
