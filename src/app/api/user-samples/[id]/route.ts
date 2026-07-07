import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { sampleData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

const detailInclude = {
  rawMaterials: { orderBy: { createdAt: "desc" as const } },
  evidences: { orderBy: { createdAt: "desc" as const }, include: { rawMaterial: true } },
  segmentLinks: {
    orderBy: { createdAt: "desc" as const },
    include: { segment: { include: { model: true } } },
  },
  _count: { select: { rawMaterials: true, segmentLinks: true, evidences: true } },
};

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const sample = await db.userSample.findUnique({ where: { id }, include: detailInclude });
    if (!sample) throw new ApiError("用户样本不存在", 404);
    return NextResponse.json(sample);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const sample = await db.userSample.update({
      where: { id },
      data: sampleData(body, true),
      include: detailInclude,
    });
    return NextResponse.json(sample);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Record to update not found")) {
      return jsonError(new ApiError("用户样本不存在", 404));
    }
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      return jsonError(new ApiError("同一项目内样本编号不能重复"));
    }
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.userSample.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Record to delete does not exist")) {
      return jsonError(new ApiError("用户样本不存在", 404));
    }
    return jsonError(error);
  }
}
