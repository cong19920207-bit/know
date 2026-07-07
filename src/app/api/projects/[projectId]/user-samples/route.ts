import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { ensureProject, evidenceCreateData, sampleData } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

const sampleInclude = {
  rawMaterials: { orderBy: { createdAt: "desc" as const } },
  evidences: { orderBy: { createdAt: "desc" as const } },
  _count: { select: { rawMaterials: true, segmentLinks: true, evidences: true } },
};

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const rows = await db.userSample.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: sampleInclude,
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
    const evidence = evidenceCreateData(body.initialEvidence);
    const sample = await db.userSample.create({
      data: {
        projectId,
        ...sampleData(body),
        evidences: evidence ? { create: evidence } : undefined,
      },
      include: sampleInclude,
    });
    return NextResponse.json(sample, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      return jsonError(new ApiError("同一项目内样本编号不能重复"));
    }
    return jsonError(error);
  }
}
