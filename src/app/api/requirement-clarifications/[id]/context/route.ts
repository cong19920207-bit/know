import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { assembleClarificationContext } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const session = await assembleClarificationContext(id);
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
