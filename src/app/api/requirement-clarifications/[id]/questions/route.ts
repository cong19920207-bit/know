import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { generateClarificationQuestions } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const session = await generateClarificationQuestions(id);
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
