import { NextResponse } from "next/server";
import { CandidateStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const status = new URL(request.url).searchParams.get("status");
    const candidates = await db.candidateKnowledge.findMany({
      where: {
        projectId,
        ...(status && Object.values(CandidateStatus).includes(status as CandidateStatus) ? { status: status as CandidateStatus } : {}),
      },
      orderBy: { updatedAt: "desc" },
      include: { sources: { include: { chunk: { include: { document: { include: { module: true } } } } } } },
    });
    return NextResponse.json(candidates);
  } catch (error) {
    return jsonError(error);
  }
}
