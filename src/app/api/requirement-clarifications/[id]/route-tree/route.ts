import { NextRequest, NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import {
  applyClarificationRouteTreeChange,
  confirmClarificationRouteTree,
  generateClarificationRouteTree,
  preflightClarificationRouteTreeChange,
} from "@/lib/requirement-clarification";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const action = String(body.action ?? "generate");
    const result =
      action === "confirm" ? await confirmClarificationRouteTree(id) :
        action === "preflight-change" ? await preflightClarificationRouteTreeChange(id, body.change) :
          action === "apply-change" ? await applyClarificationRouteTreeChange(id, body.change) :
            await generateClarificationRouteTree(id);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
