import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import {
  updateClarificationSlot,
  type ClarificationSlotStatus,
  type JsonValue,
} from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string; dimension: string }> };

const slotStatuses = new Set<ClarificationSlotStatus>(["MISSING", "PARTIAL", "CONFIRMED", "CONFLICTED", "NOT_APPLICABLE"]);

function parseSlotStatus(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value === "string" && slotStatuses.has(value as ClarificationSlotStatus)) return value as ClarificationSlotStatus;
  throw new ApiError("澄清槽位状态无效");
}

function parseConfidence(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  const confidence = Number(value);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) throw new ApiError("槽位可信度必须在 0 到 1 之间");
  return confidence;
}

function parseJsonValue(value: unknown): JsonValue | undefined {
  if (value === undefined) return undefined;
  try {
    if (JSON.stringify(value) === undefined) throw new Error("not-json");
    return value as JsonValue;
  } catch {
    throw new ApiError("槽位内容必须是可序列化 JSON");
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id, dimension } = await params;
    const body = await request.json();
    const session = await updateClarificationSlot(id, dimension, {
      status: parseSlotStatus(body.status),
      value: parseJsonValue(body.value),
      confidence: parseConfidence(body.confidence),
      source: typeof body.source === "string" && body.source.trim() ? body.source.trim() : undefined,
    });
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
