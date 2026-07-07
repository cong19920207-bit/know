import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { optionalText, segmentAssignedBy } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

function sampleIdsFrom(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && !!item.trim()).map((item) => item.trim()) : [];
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const segment = await db.userSegment.findUnique({ where: { id } });
    if (!segment) throw new ApiError("用户群不存在", 404);
    const body = await request.json();
    const sampleIds = sampleIdsFrom(body.sampleIds);
    if (!sampleIds.length) throw new ApiError("请选择要加入的样本");
    const samples = await db.userSample.findMany({ where: { id: { in: sampleIds }, projectId: segment.projectId }, select: { id: true } });
    if (samples.length !== new Set(sampleIds).size) throw new ApiError("部分样本不存在或不属于当前项目");
    await db.segmentSample.createMany({
      data: samples.map((sample) => ({
        segmentId: segment.id,
        sampleId: sample.id,
        matchReason: optionalText(body.matchReason),
        assignedBy: segmentAssignedBy(body.assignedBy),
      })),
      skipDuplicates: true,
    });
    const detail = await db.userSegment.findUnique({
      where: { id },
      include: { sampleLinks: { include: { sample: true } }, _count: { select: { sampleLinks: true } } },
    });
    return NextResponse.json(detail, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const sampleIds = sampleIdsFrom(body.sampleIds);
    if (!sampleIds.length) throw new ApiError("请选择要移出的样本");
    await db.segmentSample.deleteMany({ where: { segmentId: id, sampleId: { in: sampleIds } } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
