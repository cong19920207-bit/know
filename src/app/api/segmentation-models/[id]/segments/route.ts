import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { userSegmentData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

const includeCounts = { _count: { select: { sampleLinks: true, profiles: true } } };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const model = await db.segmentationModel.findUnique({ where: { id } });
    if (!model) throw new ApiError("分层模型不存在", 404);
    const rows = await db.userSegment.findMany({
      where: { modelId: id },
      orderBy: { updatedAt: "desc" },
      include: includeCounts,
    });
    return NextResponse.json(rows);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const model = await db.segmentationModel.findUnique({ where: { id } });
    if (!model) throw new ApiError("分层模型不存在", 404);
    const body = await request.json();
    const segment = await db.userSegment.create({
      data: { projectId: model.projectId, modelId: model.id, ...userSegmentData(body) },
      include: includeCounts,
    });
    return NextResponse.json(segment, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
