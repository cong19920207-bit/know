import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getKnowledgeUpdateSet } from "@/lib/knowledge-update-server";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    return NextResponse.json(await getKnowledgeUpdateSet(id));
  } catch (error) {
    return jsonError(error);
  }
}
