import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import {
  clarificationArtifactKinds,
  synthesizeClarificationArtifact,
  type ClarificationArtifactKind,
} from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

function parseArtifactKind(value: unknown): ClarificationArtifactKind {
  if (typeof value === "string" && clarificationArtifactKinds.includes(value as ClarificationArtifactKind)) {
    return value as ClarificationArtifactKind;
  }
  throw new ApiError("产物类型无效");
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const result = await synthesizeClarificationArtifact(id, parseArtifactKind(body.kind));
    if (!result) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
