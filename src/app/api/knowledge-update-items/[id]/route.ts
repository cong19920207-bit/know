import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { reviewKnowledgeUpdateItem } from "@/lib/knowledge-update-server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    return NextResponse.json(await reviewKnowledgeUpdateItem(id, body));
  } catch (error) {
    return jsonError(error);
  }
}
