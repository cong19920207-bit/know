import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { applyApprovedKnowledgeUpdateSet } from "@/lib/knowledge-update-server";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    return NextResponse.json(await applyApprovedKnowledgeUpdateSet(id));
  } catch (error) {
    return jsonError(error);
  }
}
