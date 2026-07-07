import { NextResponse } from "next/server";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { resolveClarificationConflict } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string; conflictId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id, conflictId } = await params;
    const body = await request.json();
    const session = await resolveClarificationConflict(id, conflictId, {
      action: requiredString(body.action, "处理动作"),
      reason: optionalString(body.reason),
    });
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
