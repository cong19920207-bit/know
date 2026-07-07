import { NextResponse } from "next/server";
import { RequirementClarificationSessionStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { readClarificationSession, refreshSessionReadiness } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

function parseSessionStatus(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value === "string" && Object.values(RequirementClarificationSessionStatus).includes(value as RequirementClarificationSessionStatus)) {
    return value as RequirementClarificationSessionStatus;
  }
  throw new ApiError("澄清会话状态不合法");
}

function parseOptionalBoolean(value: unknown, label: string) {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  throw new ApiError(`${label}必须是布尔值`);
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const session = await readClarificationSession(id);
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await readClarificationSession(id);
    if (!existing) throw new ApiError("澄清会话不存在", 404);

    const sessionStatus = parseSessionStatus(body.sessionStatus);
    const useKnowledgeContext = parseOptionalBoolean(body.useKnowledgeContext, "是否使用知识库");
    const contextInputsChanged = body.manualContext !== undefined || useKnowledgeContext !== undefined;
    const data = {
      ...(body.title !== undefined ? { title: requiredString(body.title, "澄清会话标题") } : {}),
      ...(body.manualContext !== undefined ? { manualContext: optionalString(body.manualContext) } : {}),
      ...(useKnowledgeContext !== undefined ? { useKnowledgeContext } : {}),
      ...(contextInputsChanged ? { sessionStatus: RequirementClarificationSessionStatus.DRAFT } : sessionStatus ? { sessionStatus } : {}),
    };

    await db.$transaction(async (tx) => {
      if (Object.keys(data).length) await tx.requirementClarificationSession.update({ where: { id }, data });
      if (contextInputsChanged) {
        await tx.requirementClarificationSource.deleteMany({ where: { sessionId: id } });
        await tx.requirementClarificationConflict.deleteMany({ where: { sessionId: id, resolvedAt: null } });
      }
    });

    const session = await refreshSessionReadiness(id);
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
