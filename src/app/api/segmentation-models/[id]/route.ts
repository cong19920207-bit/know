import { NextResponse } from "next/server";
import { UserInsightStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { segmentationModelData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

const detailInclude = {
  segments: {
    orderBy: { updatedAt: "desc" as const },
    include: { _count: { select: { sampleLinks: true, profiles: true } } },
  },
  profiles: { orderBy: { updatedAt: "desc" as const } },
  _count: { select: { segments: true, profiles: true } },
};

function assertConfirmable(model: { purpose?: string | null; method?: string | null; scope?: string | null; qualityCriteria?: string | null }) {
  if (!model.purpose || !model.method || !model.scope || !model.qualityCriteria) {
    throw new ApiError("分层模型必须有目的、方法、适用范围和质量门槛，才能标记为已确认");
  }
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const model = await db.segmentationModel.findUnique({ where: { id }, include: detailInclude });
    if (!model) throw new ApiError("分层模型不存在", 404);
    return NextResponse.json(model);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await db.segmentationModel.findUnique({ where: { id } });
    if (!existing) throw new ApiError("分层模型不存在", 404);
    const data = segmentationModelData(body, true);
    const next = { ...existing, ...data };
    if (next.status === UserInsightStatus.CONFIRMED) assertConfirmable(next);
    const model = await db.segmentationModel.update({ where: { id }, data, include: detailInclude });
    return NextResponse.json(model);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.segmentationModel.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Record to delete does not exist")) {
      return jsonError(new ApiError("分层模型不存在", 404));
    }
    return jsonError(error);
  }
}
