import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { analyzeKnowledgeUpdateRequest, listKnowledgeUpdateSets } from "@/lib/knowledge-update-server";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    return NextResponse.json(await listKnowledgeUpdateSets(projectId));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    return NextResponse.json(await analyzeKnowledgeUpdateRequest(projectId, request), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
