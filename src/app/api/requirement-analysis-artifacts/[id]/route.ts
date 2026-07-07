import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requiredString } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const artifact = await db.requirementAnalysisArtifact.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: requiredString(body.title, "产物标题") } : {}),
        ...(body.content !== undefined ? { content: requiredString(body.content, "产物正文") } : {}),
        ...(body.structured !== undefined && body.structured !== null ? { structured: body.structured } : {}),
      },
    });
    return NextResponse.json(artifact);
  } catch (error) {
    return jsonError(error);
  }
}
