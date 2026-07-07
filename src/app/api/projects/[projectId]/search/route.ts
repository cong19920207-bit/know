import { NextResponse } from "next/server";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { retrieveProjectKnowledge } from "@/lib/retrieval";

type Context = { params: Promise<{ projectId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const query = requiredString(body.query, "搜索内容");
    const type = body.type === "chunks" ? "chunks" : "knowledge";
    const results = await retrieveProjectKnowledge({
      projectId,
      query,
      type,
      candidateLimit: body.candidateLimit,
      minScore: body.minScore,
      limit: body.limit,
      rewriteMode: body.rewriteMode,
      includeHistory: body.includeHistory === true,
    });
    return NextResponse.json(results);
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError(new ApiError("请求格式无效"));
    return jsonError(error);
  }
}
