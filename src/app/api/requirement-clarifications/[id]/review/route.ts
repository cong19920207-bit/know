import { NextRequest, NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { confirmClarificationReview, generateClarificationReview } from "@/lib/requirement-clarification";

function parsePhase(value: unknown) {
  if (value === "FUNCTION_DESIGN") return "FUNCTION_DESIGN" as const;
  return "NEED_ANALYSIS" as const;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const phase = parsePhase(body.phase);
    const action = body.action === "confirm" ? "confirm" : "generate";
    const result = action === "confirm"
      ? await confirmClarificationReview(id, phase, body.record ?? body.review ?? {})
      : await generateClarificationReview(id, phase);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
