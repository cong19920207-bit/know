import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { extractClarificationKnowledgeCandidates } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const result = await extractClarificationKnowledgeCandidates(id);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    if ("error" in result && result.error) throw new ApiError(result.error);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
