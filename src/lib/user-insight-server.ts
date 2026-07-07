import {
  EvidenceKind,
  Prisma,
  RawMaterialType,
  SegmentAssignmentSource,
  SegmentSource,
  SegmentationRelationType,
  SimulatedRoleType,
  UserInsightLlmTaskType,
  UserInsightStatus,
  UserProfileType,
  UserSampleType,
} from "@prisma/client";
import { ApiError, optionalString, requiredString } from "@/lib/api";
import { db } from "@/lib/db";
import { normalizeConfidence } from "@/lib/user-insights";

type StringEnum = Record<string, string>;
// Route handlers validate required fields at runtime, then pass normalized data to Prisma.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LooseData = any;

export function optionalText(value: unknown) {
  return optionalString(value);
}

export function requiredText(value: unknown, label: string) {
  return requiredString(value, label);
}

export function optionalJson(value: unknown) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value === "string") return value.trim() || null;
  return value;
}

export function pickEnum<T extends string>(
  value: unknown,
  enumObject: StringEnum,
  label: string,
  fallback?: T,
) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string") throw new ApiError(`${label}不合法`);
  const normalized = value.trim().toUpperCase();
  if (!Object.values(enumObject).includes(normalized)) throw new ApiError(`${label}不在允许范围内`);
  return normalized as T;
}

export function confidence(value: unknown) {
  return normalizeConfidence(value);
}

export async function ensureProject(projectId: string) {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) throw new ApiError("项目不存在", 404);
  return project;
}

export function sampleData(body: Record<string, unknown>, partial = false): LooseData {
  return {
    ...(body.sampleCode !== undefined || !partial ? { sampleCode: requiredText(body.sampleCode, "样本编号") } : {}),
    ...(body.displayName !== undefined || !partial ? { displayName: requiredText(body.displayName, "样本名称") } : {}),
    ...(body.sampleType !== undefined || !partial ? { sampleType: pickEnum<UserSampleType>(body.sampleType, UserSampleType, "样本类型") } : {}),
    ...(body.attributes !== undefined ? { attributes: optionalJson(body.attributes) } : {}),
    ...(body.behaviorSummary !== undefined ? { behaviorSummary: optionalText(body.behaviorSummary) } : {}),
    ...(body.jobs !== undefined ? { jobs: optionalText(body.jobs) } : {}),
    ...(body.goals !== undefined ? { goals: optionalText(body.goals) } : {}),
    ...(body.pains !== undefined ? { pains: optionalText(body.pains) } : {}),
    ...(body.quotes !== undefined ? { quotes: optionalText(body.quotes) } : {}),
    ...(body.sourceType !== undefined ? { sourceType: pickEnum<RawMaterialType>(body.sourceType, RawMaterialType, "来源类型", undefined) } : {}),
    ...(body.sourceDescription !== undefined ? { sourceDescription: optionalText(body.sourceDescription) } : {}),
    ...(body.allowLlmContext !== undefined ? { allowLlmContext: Boolean(body.allowLlmContext) } : {}),
    ...(body.status !== undefined ? { status: pickEnum<UserInsightStatus>(body.status, UserInsightStatus, "状态", undefined) } : {}),
  };
}

export function segmentationModelData(body: Record<string, unknown>, partial = false): LooseData {
  return {
    ...(body.name !== undefined || !partial ? { name: requiredText(body.name, "模型名称") } : {}),
    ...(body.purpose !== undefined || !partial ? { purpose: requiredText(body.purpose, "模型目的") } : {}),
    ...(body.method !== undefined || !partial ? { method: requiredText(body.method, "分层方法") } : {}),
    ...(body.scope !== undefined || !partial ? { scope: requiredText(body.scope, "适用范围") } : {}),
    ...(body.relationType !== undefined ? { relationType: pickEnum<SegmentationRelationType>(body.relationType, SegmentationRelationType, "分层关系", undefined) } : {}),
    ...(body.updateCycle !== undefined ? { updateCycle: optionalText(body.updateCycle) } : {}),
    ...(body.evidenceRequirements !== undefined ? { evidenceRequirements: optionalText(body.evidenceRequirements) } : {}),
    ...(body.qualityCriteria !== undefined || !partial ? { qualityCriteria: requiredText(body.qualityCriteria, "质量门槛") } : {}),
    ...(body.confidence !== undefined ? { confidence: confidence(body.confidence) } : {}),
    ...(body.status !== undefined ? { status: pickEnum<UserInsightStatus>(body.status, UserInsightStatus, "状态", undefined) } : {}),
  };
}

export function userSegmentData(body: Record<string, unknown>, partial = false): LooseData {
  return {
    ...(body.name !== undefined || !partial ? { name: requiredText(body.name, "用户群名称") } : {}),
    ...(body.sourceType !== undefined ? { sourceType: pickEnum<SegmentSource>(body.sourceType, SegmentSource, "分群来源", undefined) } : {}),
    ...(body.definitionRules !== undefined || !partial ? { definitionRules: requiredText(body.definitionRules, "定义规则") } : {}),
    ...(body.representativeTraits !== undefined ? { representativeTraits: optionalText(body.representativeTraits) } : {}),
    ...(body.evidenceSummary !== undefined ? { evidenceSummary: optionalText(body.evidenceSummary) } : {}),
    ...(body.jobs !== undefined ? { jobs: optionalText(body.jobs) } : {}),
    ...(body.pains !== undefined ? { pains: optionalText(body.pains) } : {}),
    ...(body.opportunities !== undefined ? { opportunities: optionalText(body.opportunities) } : {}),
    ...(body.operationStrategy !== undefined ? { operationStrategy: optionalText(body.operationStrategy) } : {}),
    ...(body.requirementStrategy !== undefined ? { requirementStrategy: optionalText(body.requirementStrategy) } : {}),
    ...(body.risks !== undefined ? { risks: optionalText(body.risks) } : {}),
    ...(body.sizeEstimate !== undefined ? { sizeEstimate: optionalText(body.sizeEstimate) } : {}),
    ...(body.confidence !== undefined ? { confidence: confidence(body.confidence) } : {}),
    ...(body.status !== undefined ? { status: pickEnum<UserInsightStatus>(body.status, UserInsightStatus, "状态", undefined) } : {}),
    ...(body.llmRunId !== undefined ? { llmRunId: optionalText(body.llmRunId) } : {}),
  };
}

export function userProfileData(body: Record<string, unknown>, partial = false): LooseData {
  return {
    ...(body.name !== undefined || !partial ? { name: requiredText(body.name, "画像名称") } : {}),
    ...(body.type !== undefined ? { type: pickEnum<UserProfileType>(body.type, UserProfileType, "画像类型", undefined) } : {}),
    ...(body.summary !== undefined ? { summary: optionalText(body.summary) } : {}),
    ...(body.groupTraits !== undefined ? { groupTraits: optionalText(body.groupTraits) } : {}),
    ...(body.background !== undefined ? { background: optionalText(body.background) } : {}),
    ...(body.jtbd !== undefined ? { jtbd: optionalText(body.jtbd) } : {}),
    ...(body.goals !== undefined ? { goals: optionalText(body.goals) } : {}),
    ...(body.pains !== undefined ? { pains: optionalText(body.pains) } : {}),
    ...(body.behaviors !== undefined ? { behaviors: optionalText(body.behaviors) } : {}),
    ...(body.triggers !== undefined ? { triggers: optionalText(body.triggers) } : {}),
    ...(body.successCriteria !== undefined ? { successCriteria: optionalText(body.successCriteria) } : {}),
    ...(body.objections !== undefined ? { objections: optionalText(body.objections) } : {}),
    ...(body.productImplications !== undefined ? { productImplications: optionalText(body.productImplications) } : {}),
    ...(body.operationImplications !== undefined ? { operationImplications: optionalText(body.operationImplications) } : {}),
    ...(body.evidenceSummary !== undefined ? { evidenceSummary: optionalText(body.evidenceSummary) } : {}),
    ...(body.assumptions !== undefined ? { assumptions: optionalText(body.assumptions) } : {}),
    ...(body.boundaries !== undefined ? { boundaries: optionalText(body.boundaries) } : {}),
    ...(body.confidence !== undefined ? { confidence: confidence(body.confidence) } : {}),
    ...(body.status !== undefined ? { status: pickEnum<UserInsightStatus>(body.status, UserInsightStatus, "状态", undefined) } : {}),
    ...(body.llmRunId !== undefined ? { llmRunId: optionalText(body.llmRunId) } : {}),
  };
}

export function simulatedRoleData(body: Record<string, unknown>, partial = false): LooseData {
  return {
    ...(body.name !== undefined || !partial ? { name: requiredText(body.name, "角色名称") } : {}),
    ...(body.roleType !== undefined ? { roleType: pickEnum<SimulatedRoleType>(body.roleType, SimulatedRoleType, "角色类型", undefined) } : {}),
    ...(body.description !== undefined ? { description: optionalText(body.description) } : {}),
    ...(body.goals !== undefined ? { goals: optionalText(body.goals) } : {}),
    ...(body.pains !== undefined ? { pains: optionalText(body.pains) } : {}),
    ...(body.likelyQuestions !== undefined ? { likelyQuestions: optionalText(body.likelyQuestions) } : {}),
    ...(body.likelyObjections !== undefined ? { likelyObjections: optionalText(body.likelyObjections) } : {}),
    ...(body.acceptanceConditions !== undefined ? { acceptanceConditions: optionalText(body.acceptanceConditions) } : {}),
    ...(body.validationQuestions !== undefined ? { validationQuestions: optionalText(body.validationQuestions) } : {}),
    ...(body.confidence !== undefined ? { confidence: confidence(body.confidence) } : {}),
    ...(body.status !== undefined ? { status: pickEnum<UserInsightStatus>(body.status, UserInsightStatus, "状态", undefined) } : {}),
    ...(body.llmRunId !== undefined ? { llmRunId: optionalText(body.llmRunId) } : {}),
  };
}

export function roleSimulationData(body: Record<string, unknown>, partial = false): LooseData {
  return {
    ...(body.scenarioType !== undefined || !partial ? { scenarioType: requiredText(body.scenarioType, "场景类型") } : {}),
    ...(body.scenarioDescription !== undefined ? { scenarioDescription: optionalText(body.scenarioDescription) } : {}),
    ...(body.goal !== undefined ? { goal: optionalText(body.goal) } : {}),
    ...(body.constraints !== undefined ? { constraints: optionalText(body.constraints) } : {}),
    ...(body.purpose !== undefined ? { purpose: optionalText(body.purpose) } : {}),
    ...(body.output !== undefined ? { output: jsonValue(optionalJson(body.output)) } : {}),
    ...(body.evidenceNotes !== undefined ? { evidenceNotes: optionalText(body.evidenceNotes) } : {}),
    ...(body.assumptionNotes !== undefined ? { assumptionNotes: optionalText(body.assumptionNotes) } : {}),
    ...(body.llmRunId !== undefined ? { llmRunId: optionalText(body.llmRunId) } : {}),
  };
}

export function evidenceCreateData(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const quoteOrSummary = optionalText(body.quoteOrSummary);
  if (!quoteOrSummary) return null;
  return {
    sourceType: pickEnum<RawMaterialType>(body.sourceType, RawMaterialType, "证据来源", undefined),
    sourceDescription: optionalText(body.sourceDescription),
    quoteOrSummary,
    evidenceKind: pickEnum<EvidenceKind>(body.evidenceKind, EvidenceKind, "证据类型", EvidenceKind.FACT),
    timeRange: optionalText(body.timeRange),
    confidence: confidence(body.confidence),
  };
}

export function requireConfirmedLlmSnapshot(body: Record<string, unknown>) {
  if (!body.confirmationSnapshot || typeof body.confirmationSnapshot !== "object") {
    throw new ApiError("调用 LLM 前必须提供确认快照");
  }
  return body.confirmationSnapshot;
}

function jsonArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

function jsonValue(value: unknown) {
  return (value ?? Prisma.JsonNull) as Prisma.InputJsonValue;
}

export function llmRunBaseData(
  projectId: string,
  taskType: UserInsightLlmTaskType,
  body: Record<string, unknown>,
  output: unknown,
  inputSummary: string,
) {
  return {
    projectId,
    taskType,
    provider: process.env.DEEPSEEK_BASE_URL ? "deepseek-compatible" : "deepseek",
    model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
    promptVersion: "user-insights-p0-v1",
    inputSampleIds: jsonArray(body.sampleIds),
    inputRawMaterialIds: jsonArray(body.rawMaterialIds),
    inputSegmentIds: jsonArray(body.segmentIds),
    inputProfileIds: jsonArray(body.profileIds),
    inputSummary,
    confirmedBeforeSend: true,
    confirmationSnapshot: jsonValue(requireConfirmedLlmSnapshot(body)),
    output: jsonValue(output),
    status: UserInsightStatus.NEEDS_REVIEW,
    confirmedAt: new Date(),
  };
}

export function segmentAssignedBy(value: unknown) {
  return pickEnum<SegmentAssignmentSource>(value, SegmentAssignmentSource, "归属来源", SegmentAssignmentSource.MANUAL);
}
