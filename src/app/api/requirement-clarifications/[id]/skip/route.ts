import { NextResponse } from "next/server";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { skipClarificationQuestion } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const session = await skipClarificationQuestion(
      id,
      requiredString(body.dimension, "问题维度"),
      requiredString(body.reason, "跳过原因"),
    );
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
