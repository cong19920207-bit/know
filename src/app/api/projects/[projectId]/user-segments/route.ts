import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { ensureProject } from "@/lib/user-insight-server";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const rows = await db.userSegment.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: {
        model: true,
        sampleLinks: { include: { sample: true } },
        profiles: true,
        _count: { select: { sampleLinks: true, profiles: true } },
      },
    });
    return NextResponse.json(rows);
  } catch (error) {
    return jsonError(error);
  }
}
