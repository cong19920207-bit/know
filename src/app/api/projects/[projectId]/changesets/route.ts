import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { createManualKnowledgeChangeSet } from "@/lib/knowledge-update-server";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    return NextResponse.json(await db.knowledgeChangeSet.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      include: { items: true, conflicts: true, reviewActions: true },
    }));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const changeSet = await createManualKnowledgeChangeSet(projectId, body);
    return NextResponse.json(changeSet, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
