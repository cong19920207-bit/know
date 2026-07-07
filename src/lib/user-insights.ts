export const USER_SAMPLE_TYPES = ["END_USER", "CUSTOMER", "DECISION_MAKER", "OPERATOR", "OPERATION_TARGET", "AFFECTED_USER"] as const;
export type UserSampleType = typeof USER_SAMPLE_TYPES[number];

export const RAW_MATERIAL_TYPES = ["INTERVIEW", "SURVEY", "SUPPORT_TICKET", "OPERATION_NOTE", "SALES_FEEDBACK", "BEHAVIOR_EXPORT", "OTHER"] as const;
export type RawMaterialType = typeof RAW_MATERIAL_TYPES[number];

export const SEGMENT_SOURCES = ["MANUAL", "RULE", "STATIC_SAMPLE", "LLM_CLUSTER", "ALGORITHM_CANDIDATE"] as const;
export type SegmentSource = typeof SEGMENT_SOURCES[number];

export const USER_INSIGHT_STATUSES = ["DRAFT", "NEEDS_REVIEW", "CONFIRMED", "ARCHIVED"] as const;
export type UserInsightStatus = typeof USER_INSIGHT_STATUSES[number];

export const USER_INSIGHT_LLM_TASK_TYPES = ["SEGMENT_SUGGESTION", "CLUSTERING", "PROFILE_GENERATION", "ROLE_GENERATION", "ROLE_SIMULATION"] as const;
export type UserInsightLlmTaskType = typeof USER_INSIGHT_LLM_TASK_TYPES[number];

export const EVIDENCE_KINDS = ["FACT", "QUOTE", "DATA", "OPINION", "ASSUMPTION", "UNKNOWN"] as const;
export type EvidenceKind = typeof EVIDENCE_KINDS[number];

export const SEGMENTATION_RELATION_TYPES = ["EXCLUSIVE", "OVERLAPPING", "MATRIX"] as const;
export type SegmentationRelationType = typeof SEGMENTATION_RELATION_TYPES[number];

export const SEGMENT_ASSIGNMENT_SOURCES = ["MANUAL", "RULE", "LLM", "IMPORT"] as const;
export type SegmentAssignmentSource = typeof SEGMENT_ASSIGNMENT_SOURCES[number];

export const USER_PROFILE_TYPES = ["RESEARCH", "OPERATION", "DECISION_MAKER", "OPERATOR", "AFFECTED_USER"] as const;
export type UserProfileType = typeof USER_PROFILE_TYPES[number];

export const SIMULATED_ROLE_TYPES = ["TYPICAL_ROLE", "EDGE_ROLE", "NEGATIVE_ROLE", "DECISION_ROLE"] as const;
export type SimulatedRoleType = typeof SIMULATED_ROLE_TYPES[number];

export const userSampleTypeLabels: Record<UserSampleType, string> = {
  END_USER: "终端用户",
  CUSTOMER: "客户",
  DECISION_MAKER: "决策人",
  OPERATOR: "使用人",
  OPERATION_TARGET: "运营对象",
  AFFECTED_USER: "受影响人",
};

export const rawMaterialTypeLabels: Record<RawMaterialType, string> = {
  INTERVIEW: "访谈",
  SURVEY: "问卷",
  SUPPORT_TICKET: "客服记录",
  OPERATION_NOTE: "运营备注",
  SALES_FEEDBACK: "销售反馈",
  BEHAVIOR_EXPORT: "行为数据摘录",
  OTHER: "其他",
};

export const segmentSourceLabels: Record<SegmentSource, string> = {
  MANUAL: "手工归纳",
  RULE: "规则分群",
  STATIC_SAMPLE: "静态样本分群",
  LLM_CLUSTER: "LLM 辅助聚类",
  ALGORITHM_CANDIDATE: "算法候选分群",
};

export const userInsightStatusLabels: Record<UserInsightStatus, string> = {
  DRAFT: "草稿",
  NEEDS_REVIEW: "待确认",
  CONFIRMED: "已确认",
  ARCHIVED: "已废弃",
};

export const userInsightLlmTaskLabels: Record<UserInsightLlmTaskType, string> = {
  SEGMENT_SUGGESTION: "分层建议",
  CLUSTERING: "分群归纳",
  PROFILE_GENERATION: "画像生成",
  ROLE_GENERATION: "典型角色生成",
  ROLE_SIMULATION: "角色模拟",
};

export const evidenceKindLabels: Record<EvidenceKind, string> = {
  FACT: "事实",
  QUOTE: "原话",
  DATA: "数据",
  OPINION: "观点",
  ASSUMPTION: "假设",
  UNKNOWN: "未知项",
};

export const segmentationRelationTypeLabels: Record<SegmentationRelationType, string> = {
  EXCLUSIVE: "互斥",
  OVERLAPPING: "可重叠",
  MATRIX: "矩阵交叉",
};

export const segmentAssignmentSourceLabels: Record<SegmentAssignmentSource, string> = {
  MANUAL: "人工",
  RULE: "规则",
  LLM: "LLM",
  IMPORT: "导入",
};

export const userProfileTypeLabels: Record<UserProfileType, string> = {
  RESEARCH: "研究画像",
  OPERATION: "运营画像",
  DECISION_MAKER: "决策人画像",
  OPERATOR: "使用人画像",
  AFFECTED_USER: "受影响人画像",
};

export const simulatedRoleTypeLabels: Record<SimulatedRoleType, string> = {
  TYPICAL_ROLE: "代表性角色",
  EDGE_ROLE: "边缘角色",
  NEGATIVE_ROLE: "反对角色",
  DECISION_ROLE: "决策角色",
};

export const RAW_MATERIAL_ALLOWED_EXTENSIONS = [
  "txt",
  "md",
  "pdf",
  "docx",
  "csv",
  "xlsx",
  "png",
  "jpg",
  "jpeg",
  "webp",
] as const;

export const RAW_MATERIAL_ACCEPT = RAW_MATERIAL_ALLOWED_EXTENSIONS.map((extension) => `.${extension}`).join(",");
export const RAW_MATERIAL_MAX_FILE_SIZE_MB = 50;
export const RAW_MATERIAL_MAX_FILE_SIZE_BYTES = RAW_MATERIAL_MAX_FILE_SIZE_MB * 1024 * 1024;
export const RAW_MATERIAL_MAX_FILES_PER_SAMPLE = 10;

export const USER_SAMPLE_CSV_FIELDS = [
  "sampleCode",
  "displayName",
  "sampleType",
  "attributes",
  "behaviorSummary",
  "jobs",
  "goals",
  "pains",
  "quotes",
  "sourceType",
  "sourceDescription",
  "rawMaterialTitle",
  "rawMaterialContent",
] as const;

export const USER_SAMPLE_REQUIRED_CSV_FIELDS = ["sampleCode", "displayName", "sampleType"] as const;

export const csvSampleTypeAliases: Record<string, UserSampleType> = {
  end_user: "END_USER",
  customer: "CUSTOMER",
  decision_maker: "DECISION_MAKER",
  operator: "OPERATOR",
  operation_target: "OPERATION_TARGET",
  affected_user: "AFFECTED_USER",
  "终端用户": "END_USER",
  "客户": "CUSTOMER",
  "决策人": "DECISION_MAKER",
  "使用人": "OPERATOR",
  "运营对象": "OPERATION_TARGET",
  "受影响人": "AFFECTED_USER",
};

export const csvRawMaterialTypeAliases: Record<string, RawMaterialType> = {
  interview: "INTERVIEW",
  survey: "SURVEY",
  support_ticket: "SUPPORT_TICKET",
  operation_note: "OPERATION_NOTE",
  sales_feedback: "SALES_FEEDBACK",
  behavior_export: "BEHAVIOR_EXPORT",
  other: "OTHER",
  "访谈": "INTERVIEW",
  "问卷": "SURVEY",
  "客服记录": "SUPPORT_TICKET",
  "运营记录": "OPERATION_NOTE",
  "运营备注": "OPERATION_NOTE",
  "销售反馈": "SALES_FEEDBACK",
  "行为数据": "BEHAVIOR_EXPORT",
  "行为数据摘录": "BEHAVIOR_EXPORT",
  "人工录入": "OTHER",
  "其他": "OTHER",
};

export type LlmConfirmationSnapshotInput = {
  taskType: UserInsightLlmTaskType;
  samples?: Array<{ id?: string; rawMaterials?: unknown[] }>;
  rawMaterials?: unknown[];
  fieldScope?: string[];
};

export function buildLlmConfirmationSnapshot(input: LlmConfirmationSnapshotInput) {
  const samples = input.samples ?? [];
  const nestedRawMaterialCount = samples.reduce((total, sample) => total + (sample.rawMaterials?.length ?? 0), 0);
  const rawMaterialCount = input.rawMaterials?.length ?? nestedRawMaterialCount;
  return {
    taskType: input.taskType,
    taskLabel: userInsightLlmTaskLabels[input.taskType],
    sampleCount: samples.length,
    rawMaterialCount,
    fieldScope: input.fieldScope ?? [
      "样本基础字段",
      "行为摘要",
      "任务与目标",
      "痛点与原话",
      "原始资料内容或摘要",
      "证据账本",
    ],
    confirmedAt: new Date().toISOString(),
    riskNotice: "本次会把选中的真实业务用户样本和原始资料发送给 LLM，请确认范围无误。",
  };
}

export function normalizeEnumValue<T extends string>(
  value: unknown,
  allowed: readonly T[] | Record<string, string>,
  fallback?: T,
) {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toUpperCase();
  const allowedValues = Array.isArray(allowed) ? allowed : Object.keys(allowed);
  return allowedValues.includes(normalized as T) ? normalized as T : fallback;
}

export function normalizeConfidence(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (Number.isNaN(number)) return null;
  return Math.max(0, Math.min(1, number));
}

export function extensionFromName(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

export function isAllowedRawMaterialExtension(extension: string) {
  return RAW_MATERIAL_ALLOWED_EXTENSIONS.includes(extension.toLowerCase() as typeof RAW_MATERIAL_ALLOWED_EXTENSIONS[number]);
}
