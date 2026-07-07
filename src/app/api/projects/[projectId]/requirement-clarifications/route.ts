import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { createClarificationSession } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ projectId: string }> };

function stringArray(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new ApiError("选择项必须是数组");
  return [...new Set(value.map((item) => requiredString(item, "选择项")))];
}

function optionalBoolean(value: unknown, label: string) {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  throw new ApiError(`${label}必须是布尔值`);
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const sessions = await db.requirementClarificationSession.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: {
        requirement: true,
        analysis: true,
        decisionPackages: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    return NextResponse.json(sessions);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const requirementId = optionalString(body.requirementId);
    const analysisId = optionalString(body.analysisId);

    const session = await createClarificationSession({
      projectId,
      title: optionalString(body.title),
      initialMessage: optionalString(body.initialMessage),
      requirementId,
      analysisId,
      useKnowledgeContext: optionalBoolean(body.useKnowledgeContext, "是否使用知识库"),
      manualContext: optionalString(body.manualContext),
      selectedUserSegmentIds: stringArray(body.selectedUserSegmentIds),
      selectedUserProfileIds: stringArray(body.selectedUserProfileIds),
      selectedSegmentationModelIds: stringArray(body.selectedSegmentationModelIds),
    });

    return NextResponse.json(session, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
