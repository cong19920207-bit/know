import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { ensureProject, segmentationModelData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

const includeCounts = { _count: { select: { segments: true, profiles: true } } };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const rows = await db.segmentationModel.findMany({
      where: { projectId },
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
    const { projectId } = await params;
    await ensureProject(projectId);
    const body = await request.json();
    const model = await db.segmentationModel.create({
      data: { projectId, ...segmentationModelData(body) },
      include: includeCounts,
    });
    return NextResponse.json(model, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
