import type {
  CandidateStatus,
  KnowledgeType,
  Prisma,
  RequirementClarificationConflictLevel,
  RequirementClarificationReadinessStatus,
  RequirementClarificationSessionStatus,
  RequirementClarificationSlotStatus,
  RequirementClarificationTurnRole,
  RequirementDecision,
  RequirementDecisionPackageStatus,
} from "@prisma/client";

export type ClarificationSlotStatus = "MISSING" | "PARTIAL" | "CONFIRMED" | "CONFLICTED" | "NOT_APPLICABLE";

export type ClarificationReadinessStatus =
  | "NEEDS_CONTEXT"
  | "NEEDS_EVIDENCE"
  | "NEEDS_CLARIFICATION"
  | "BLOCKED_BY_CONFLICT"
  | "READY_FOR_SYNTHESIS"
  | "READY_FOR_PRD"
  | "EXPERIMENT_FIRST"
  | "NOT_RECOMMENDED";

export const clarificationArtifactKinds = [
  "decision_package",
  "feature_design",
  "prd_input",
  "outline",
  "experiment_plan",
] as const;

export type ClarificationArtifactKind = (typeof clarificationArtifactKinds)[number];

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export const clarificationSlotLabels = {
  originalNeed: "需求原始表述",
  businessGoal: "商业目标",
  projectGoal: "项目目标",
  targetUsers: "目标用户",
  evidenceLedger: "证据账本",
  opportunitySpace: "机会空间",
  solutionSpace: "方案空间",
  featureScope: "功能范围",
  businessRules: "业务规则",
  metricsAcceptance: "指标验收",
  riskCompliance: "风险合规",
  knowledgeConsistency: "知识一致性",
  llmEvaluation: "LLM 评估",
};

export type ClarificationSlotDimension = keyof typeof clarificationSlotLabels;

export type ClarificationSlotState = {
  status: ClarificationSlotStatus;
  value?: JsonValue;
  confidence?: number | null;
  source?: string | null;
  isHardGate?: boolean;
};

export type ClarificationSlots = Record<ClarificationSlotDimension, ClarificationSlotState>;

export type ClarificationConflict = {
  conflictLevel?: string | null;
  resolvedAt?: string | Date | null;
};

export type CalculateClarificationReadinessInput = {
  useKnowledgeContext: boolean;
  manualContext?: string | null;
  hasContext?: boolean;
  slots: ClarificationSlots;
  conflicts?: ClarificationConflict[];
  riskTags?: string[];
};

export type CalculateClarificationReadinessResult = {
  status: ClarificationReadinessStatus;
  score: number;
  gaps: Array<ClarificationSlotDimension | "manualContext">;
  riskTags: string[];
};

export type GenerateFallbackQuestionsInput = {
  slots: ClarificationSlots;
  readinessStatus: ClarificationReadinessStatus;
  riskTags?: string[];
};

export type ClarificationFallbackQuestion = {
  id: string;
  dimension: ClarificationSlotDimension;
  question: string;
  why: string;
  helpText?: string;
  answerType: "free_text" | "single_choice_with_note" | "multi_choice_with_note";
  options: string[];
  blocksPrdUntilAnswered: boolean;
};

export type GenerateFallbackQuestionsResult = {
  roundGoal: string;
  questions: ClarificationFallbackQuestion[];
  expectedSlotUpdates: ClarificationSlotDimension[];
  fallbackIfSkipped: string;
};

export type MarkSkippedQuestionInput = {
  dimension: ClarificationSlotDimension;
  reason?: string | null;
};

export type CanHandoffToPrdInput = {
  readinessStatus: ClarificationReadinessStatus | string;
  computedReadinessStatus?: ClarificationReadinessStatus | string | null;
  sessionStatus?: RequirementClarificationSessionStatus | string | null;
  hasUnresolvedBlockingConflicts?: boolean;
};

export type CanHandoffToPrdResult = {
  allowed: boolean;
  reason?: string;
};

export type CanSynthesizeDecisionPackageInput = {
  readinessStatus: ClarificationReadinessStatus | string;
  computedReadinessStatus?: ClarificationReadinessStatus | string | null;
  sessionStatus?: RequirementClarificationSessionStatus | string | null;
  hasUnresolvedBlockingConflicts?: boolean;
};

export type CanSynthesizeClarificationArtifactInput = CanSynthesizeDecisionPackageInput & {
  kind: ClarificationArtifactKind | string;
};

export type ReadinessForConfirmedDecisionInput = {
  decision: RequirementDecision | string;
  currentReadinessStatus: RequirementClarificationReadinessStatus | ClarificationReadinessStatus | string;
  computedReadinessStatus?: RequirementClarificationReadinessStatus | ClarificationReadinessStatus | string | null;
};

export type UpdateClarificationSlotInput = {
  status?: ClarificationSlotStatus;
  value?: JsonValue;
  confidence?: number | null;
  source?: string | null;
};

export type PrdSourceRef = {
  type: "clarification_session" | "clarification_turn" | "clarification_source" | "clarification_slot";
  id: string;
};

export type BuildPrdSourceRefsInput = {
  sessionId?: string | null;
  turnIds?: string[];
  sourceIds?: string[];
  slotDimensions?: ClarificationSlotDimension[];
};

export type ClarificationWorkflowPhase =
  | "NEED_ANALYSIS"
  | "NEED_ANALYSIS_REVIEW"
  | "NEED_ANALYSIS_CONFIRMED"
  | "FUNCTION_DESIGN"
  | "FUNCTION_DESIGN_REVIEW"
  | "FUNCTION_DESIGN_CONFIRMED";

export type ClarificationRouteStatus =
  | "CURRENT"
  | "DEFERRED"
  | "EXPANDED"
  | "PAUSED"
  | "CONFIRMED"
  | "CONFLICT_PENDING"
  | "FOLLOW_UP";

export type ClarificationRouteKind =
  | "OBJECT_STATE"
  | "CORE_VALUE"
  | "DISPLAY_NOTIFICATION"
  | "CHANGE_EXCEPTION"
  | "OPERATIONS_ADMIN"
  | "DATA_REPORTING";

export type ClarificationTreeNodeStatus = "PENDING" | "CURRENT" | "CONFIRMED" | "PAUSED" | "CONFLICT_PENDING";

export type ClarificationTreeNode = {
  id: string;
  title: string;
  status: ClarificationTreeNodeStatus;
  summary?: string;
  validationNotes?: string[];
};

export type ClarificationRoute = {
  id: string;
  kind: ClarificationRouteKind;
  title: string;
  status: ClarificationRouteStatus;
  recommendationReason: string;
  deferredReason?: string;
  nodes: ClarificationTreeNode[];
};

export type ClarificationFollowUpPlan = {
  id: string;
  routeId: string;
  title: string;
  reason: string;
  impact: string;
  suggestedPriority: "P1" | "P2" | "EXTERNAL_CONFIRMATION";
};

export type ClarificationRouteTree = {
  confirmed: boolean;
  currentRouteId?: string;
  currentNodeId?: string;
  routes: ClarificationRoute[];
  followUpPlans: ClarificationFollowUpPlan[];
  changeLog: Array<{ action: string; routeId?: string; reason?: string; createdAt: string }>;
};

export type ClarificationReviewSection = {
  key: string;
  label: string;
  value: JsonValue;
  status: "CONFIRMED" | "PARTIAL" | "MISSING" | "UNCLEAR";
};

export type ClarificationReviewQuestionnaire = {
  title: string;
  phase: "NEED_ANALYSIS" | "FUNCTION_DESIGN";
  sections: ClarificationReviewSection[];
  conflicts: string[];
  unclearItems: Array<{ id: string; text: string; source: string }>;
};

export type ClarificationWorkflowState = {
  memoryScope: {
    projectId: string;
    sessionId: string;
  };
  phase: ClarificationWorkflowPhase;
  needAnalysis: {
    status: "IN_PROGRESS" | "REVIEW_READY" | "CONFIRMED";
    review?: ClarificationReviewQuestionnaire;
    confirmedRecord?: JsonValue;
  };
  functionDesign: {
    status: "NOT_STARTED" | "TREE_DRAFTED" | "TREE_CONFIRMED" | "IN_PROGRESS" | "REVIEW_READY" | "CONFIRMED";
    routeTree?: ClarificationRouteTree;
    review?: ClarificationReviewQuestionnaire;
    confirmedRecord?: JsonValue;
  };
};

export type RouteTreeChangeInput = {
  action: "SET_CURRENT_ROUTE" | "MARK_DEFERRED" | "MOVE_TO_FOLLOW_UP" | "RAISE_PRIORITY";
  routeId: string;
  reason: string;
};

export const hardGateClarificationDimensions: ClarificationSlotDimension[] = [
  "originalNeed",
  "businessGoal",
  "targetUsers",
  "evidenceLedger",
  "opportunitySpace",
  "featureScope",
];

export const prdGateClarificationDimensions: ClarificationSlotDimension[] = [
  "businessGoal",
  "targetUsers",
  "featureScope",
  "businessRules",
  "metricsAcceptance",
  "riskCompliance",
];

const allSlotDimensions = Object.keys(clarificationSlotLabels) as ClarificationSlotDimension[];
const hardGateSet = new Set<ClarificationSlotDimension>(hardGateClarificationDimensions);
const prdGateSet = new Set<ClarificationSlotDimension>(prdGateClarificationDimensions);
const computedRiskTags = new Set(["knowledge_not_checked", "blocking_conflict"]);
const decisionPackageReadyStatuses = new Set(["READY_FOR_SYNTHESIS", "READY_FOR_PRD"]);
const blockedTask5MutationStatuses = new Set(["PRD_DRAFT_CREATED", "ARCHIVED"]);
const fallbackQuestionDimensions: ClarificationSlotDimension[] = [
  "businessGoal",
  "targetUsers",
  "evidenceLedger",
  "featureScope",
  "originalNeed",
  "opportunitySpace",
  "businessRules",
  "metricsAcceptance",
  "riskCompliance",
];

const slotHelpText: Partial<Record<ClarificationSlotDimension, string>> = {
  originalNeed: "需求原始表述是你最初想解决的事情。可以先用自然语言描述，不需要一开始写成 PRD。",
  businessGoal: "商业目标是这个需求希望推动的业务结果，例如收入、转化、留存、活跃、降本或风控。可以先写方向，不需要一开始就有完整指标。",
  targetUsers: "目标用户是这个功能主要服务或影响的人群。可以是使用者、决策者、运营人员、管理员或外部客户。",
  evidenceLedger: "证据账本是支撑这个需求的依据清单，区分用户原话、行为数据、反馈、观点、假设和未知项，避免只凭感觉做判断。",
  opportunitySpace: "机会空间是这个需求可能解决的痛点、未满足场景或增长机会，用来判断是否值得继续做。",
  solutionSpace: "方案空间是可选解决路径的集合，通常要比较多个方案和“不做”选项。",
  featureScope: "功能范围说明本期做什么、不做什么，以及哪些内容可以后置，避免需求不断扩张。",
  businessRules: "业务规则描述权限、状态、异常、审批、配置、限制等约束，是后续设计和验收的基础。",
  metricsAcceptance: "指标验收说明怎样判断这个功能有效，例如转化、留存、效率、质量、风险或明确的验收条件。",
  riskCompliance: "风险合规记录隐私、财务、权限、安全、法务、舆情等风险，以及是否需要额外确认。",
  knowledgeConsistency: "知识一致性用于确认需求是否和现有 PRD、业务规则、接口或历史决策冲突。",
  llmEvaluation: "LLM 评估用于判断这个需求是否真的需要模型能力，以及模型行为、评测和降级方案是否清楚。",
};

const fallbackQuestionOptions: Partial<Record<ClarificationSlotDimension, string[]>> = {
  businessGoal: ["提升收入/营收", "提升付费转化", "提升留存/活跃", "降低成本", "降低风险", "还不确定，先记录假设"],
  targetUsers: ["新用户", "高活跃用户", "付费用户", "运营/管理员", "外部客户", "还不确定，先记录假设"],
  evidenceLedger: ["用户原话/访谈", "行为数据/埋点", "客服/工单反馈", "运营/销售反馈", "竞品/市场参考", "暂时没有证据"],
  opportunitySpace: ["解决明确痛点", "提升关键体验", "减少流失/投诉", "打开增长机会", "验证一个假设", "还不确定"],
  solutionSpace: ["先做最小 MVP", "做完整自动化", "先人工/半自动", "复用已有能力", "暂时不做", "还不确定"],
  featureScope: ["只做 P0 核心流程", "先做人工/半自动", "包含后台配置", "包含数据报表", "明确暂不做部分", "还不确定"],
  businessRules: ["权限规则", "状态流转", "异常/回滚", "审核/审批", "配置规则", "暂无特殊规则"],
  metricsAcceptance: ["转化率/付费", "留存/活跃", "效率/成本", "质量/风险", "用户满意度", "暂时没有指标"],
  riskCompliance: ["隐私/数据风险", "财务/权益风险", "权限/安全风险", "合规/法务风险", "体验/舆情风险", "暂无明显风险"],
};

export const clarificationInclude = {
  requirement: { include: { module: true } },
  analysis: { include: { module: true } },
  turns: { orderBy: { turnIndex: "asc" as const } },
  slots: true,
  sources: { orderBy: { createdAt: "desc" as const } },
  conflicts: { orderBy: { createdAt: "desc" as const } },
  decisionPackages: { orderBy: { createdAt: "desc" as const } },
} satisfies Prisma.RequirementClarificationSessionInclude;

export type CreateClarificationSessionInput = {
  projectId: string;
  title?: string | null;
  initialMessage?: string | null;
  requirementId?: string | null;
  analysisId?: string | null;
  useKnowledgeContext?: boolean;
  manualContext?: string | null;
  selectedUserSegmentIds?: string[];
  selectedUserProfileIds?: string[];
  selectedSegmentationModelIds?: string[];
};

export function deriveClarificationTitleFromInitialMessage(initialMessage: string) {
  const firstLine = initialMessage
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .find(Boolean);
  const title = (firstLine || "新的需求澄清").replace(/[。！？；;，,]+$/u, "");
  return title.slice(0, 120);
}

export function createInitialOriginalNeedSlot(initialMessage: string): ClarificationSlotState {
  return {
    status: "PARTIAL",
    value: initialMessage,
    source: "initial_user_message",
    confidence: 0.7,
    isHardGate: true,
  };
}

export function defaultClarificationSlots(): ClarificationSlots {
  return allSlotDimensions.reduce((slots, dimension) => {
    slots[dimension] = {
      status: "MISSING",
      value: "",
      isHardGate: isBlockingGate(dimension),
    };
    return slots;
  }, {} as ClarificationSlots);
}

export function calculateClarificationReadiness(input: CalculateClarificationReadinessInput): CalculateClarificationReadinessResult {
  const riskTags = uniqueTags((input.riskTags ?? []).filter((tag) => !computedRiskTags.has(tag)));
  if (!input.useKnowledgeContext) riskTags.push("knowledge_not_checked");

  if ((input.conflicts ?? []).some(isUnresolvedBlockingConflict)) {
    riskTags.push("blocking_conflict");
    return {
      status: "BLOCKED_BY_CONFLICT",
      score: calculateScore(input.slots),
      gaps: ["knowledgeConsistency"],
      riskTags: uniqueTags(riskTags),
    };
  }

  if (!input.hasContext && !hasManualContext(input.manualContext) && !hasAnyValuedSlot(input.slots)) {
    return {
      status: "NEEDS_CONTEXT",
      score: 0,
      gaps: ["manualContext", "originalNeed"],
      riskTags: uniqueTags(riskTags),
    };
  }

  if (!isAtLeastPartial(input.slots.evidenceLedger)) {
    return {
      status: "NEEDS_EVIDENCE",
      score: calculateScore(input.slots),
      gaps: ["evidenceLedger"],
      riskTags: uniqueTags(riskTags),
    };
  }

  const hardGateGaps = hardGateClarificationDimensions.filter((dimension) => !isAtLeastPartial(input.slots[dimension]));
  if (hardGateGaps.length) {
    return {
      status: "NEEDS_CLARIFICATION",
      score: calculateScore(input.slots),
      gaps: hardGateGaps,
      riskTags: uniqueTags(riskTags),
    };
  }

  const prdGateGaps = prdGateClarificationDimensions.filter((dimension) => !isConfirmedOrNotApplicable(input.slots[dimension]));
  if (prdGateGaps.length) {
    return {
      status: "READY_FOR_SYNTHESIS",
      score: calculateScore(input.slots),
      gaps: prdGateGaps,
      riskTags: uniqueTags(riskTags),
    };
  }

  return {
    status: "READY_FOR_PRD",
    score: calculateScore(input.slots),
    gaps: [],
    riskTags: uniqueTags(riskTags),
  };
}

export function generateFallbackQuestions(input: GenerateFallbackQuestionsInput): GenerateFallbackQuestionsResult {
  const dimension = selectFallbackDimension(input.slots, input.readinessStatus);
  const label = clarificationSlotLabels[dimension];
  const blocksPrdUntilAnswered = isBlockingGate(dimension);
  const options = fallbackQuestionOptions[dimension] ?? [];

  return {
    roundGoal: `补齐${label}`,
    questions: [
      {
        id: `fallback-${dimension}`,
        dimension,
        question: `请补充「${label}」：当前已知信息是什么，还有哪些不确定点？`,
        why: `「${label}」会影响需求澄清能否进入 PRD 交接。`,
        helpText: slotHelpText[dimension],
        answerType: options.length ? "single_choice_with_note" : "free_text",
        options,
        blocksPrdUntilAnswered,
      },
    ],
    expectedSlotUpdates: [dimension],
    fallbackIfSkipped: `${label}将保持缺失或部分确认，后续产物会标记待确认。`,
  };
}

export function generateConversationalQuestion(input: {
  workflowState: ClarificationWorkflowState;
  slots: ClarificationSlots;
  readinessStatus: ClarificationReadinessStatus;
  riskTags: string[];
}) {
  if (input.workflowState.phase === "NEED_ANALYSIS_REVIEW" || input.workflowState.phase === "FUNCTION_DESIGN_REVIEW") {
    return { mode: "REVIEW_REQUIRED" as const, roundGoal: "请先确认当前阶段问卷", questions: [], expectedSlotUpdates: [], fallbackIfSkipped: "阶段问卷未确认，不能进入下一阶段。" };
  }
  if (input.workflowState.phase === "FUNCTION_DESIGN" && !input.workflowState.functionDesign.routeTree?.confirmed) {
    return { mode: "ROUTE_TREE_CONFIRMATION_REQUIRED" as const, roundGoal: "请先确认功能设计路线树", questions: [], expectedSlotUpdates: [], fallbackIfSkipped: "路线树未确认，不能进入小节点追问。" };
  }
  const fallback = generateFallbackQuestions({
    slots: input.slots,
    readinessStatus: input.readinessStatus,
    riskTags: input.riskTags,
  });
  return { mode: input.workflowState.phase === "FUNCTION_DESIGN" ? "FUNCTION_DESIGN" as const : "NEED_ANALYSIS" as const, ...fallback, questions: fallback.questions.slice(0, 1) };
}

export function assessAnswerRelevance(input: {
  content: string;
  latestQuestionDimension?: ClarificationSlotDimension | null;
  extractedDimensions: ClarificationSlotDimension[];
}) {
  const trimmed = input.content.trim();
  const answersCurrentOriginalNeed = input.latestQuestionDimension === "originalNeed" && trimmed.length >= 3;
  const answersCurrentDimension = input.latestQuestionDimension
    ? looksLikeAnswerToCurrentDimension(input.latestQuestionDimension, trimmed)
    : false;
  const relevant = input.extractedDimensions.length > 0 || answersCurrentOriginalNeed || answersCurrentDimension;
  return {
    relevant,
    suggestedAction: relevant ? "APPLY_TO_CURRENT_QUESTION" as const : "CONFIRM_AS_BACKGROUND" as const,
    message: relevant ? "" : "你补充的内容似乎没有直接回答当前问题。可以作为补充背景记录，或重新回答当前问题。",
  };
}

function looksLikeAnswerToCurrentDimension(dimension: ClarificationSlotDimension, text: string) {
  if (!text) return false;
  if (dimension === "businessGoal") {
    return /为了|目标|想|希望|提升|降低|增加|减少|活跃|留存|付费|转化|成本|风险|效率|增长|收入|营收|盈利|赚钱|挣钱|变现|收钱|business|goal|objective|revenue|retention|conversion|efficiency|cost|growth|risk|profit|monetization/i.test(text);
  }
  if (dimension === "evidenceLedger") {
    return /有|没有|暂无|数据|反馈|访谈|工单|记录|观察|原话|会议|老板|领导|证据|样本|日志|调研|问卷|evidence|data|feedback|interview|ticket|record|observation|quote|meeting|survey|research/i.test(text);
  }
  return false;
}

export function markSkippedQuestion(slots: ClarificationSlots, input: MarkSkippedQuestionInput): ClarificationSlots {
  const cloned = cloneSlots(slots);
  const previous = cloned[input.dimension] ?? {
    status: "MISSING",
    value: "",
    isHardGate: isBlockingGate(input.dimension),
  };
  const reason = input.reason?.trim();

  cloned[input.dimension] = {
    ...previous,
    status: isBlockingGate(input.dimension) ? "MISSING" : "PARTIAL",
    value: reason ? `skippedReason: ${reason}` : "skipped",
    confidence: null,
    source: "skipped",
    isHardGate: isBlockingGate(input.dimension),
  };

  return cloned;
}

export function canHandoffToPrd(input: CanHandoffToPrdInput): CanHandoffToPrdResult {
  if (input.sessionStatus === "PRD_DRAFT_CREATED") {
    return { allowed: false, reason: "session_status:PRD_DRAFT_CREATED" };
  }
  if (input.sessionStatus === "ARCHIVED") {
    return { allowed: false, reason: "session_status:ARCHIVED" };
  }
  if (input.hasUnresolvedBlockingConflicts) {
    return { allowed: false, reason: "unresolved_blocking_conflict" };
  }
  if (input.computedReadinessStatus && input.computedReadinessStatus !== "READY_FOR_PRD") {
    return { allowed: false, reason: `computed_readiness_status:${input.computedReadinessStatus}` };
  }
  if (input.readinessStatus === "READY_FOR_PRD") return { allowed: true };
  return {
    allowed: false,
    reason: `readiness_status:${input.readinessStatus}`,
  };
}

export function canSynthesizeDecisionPackage(input: CanSynthesizeDecisionPackageInput): CanHandoffToPrdResult {
  if (input.sessionStatus && blockedTask5MutationStatuses.has(input.sessionStatus)) {
    return { allowed: false, reason: `session_status:${input.sessionStatus}` };
  }
  if (input.hasUnresolvedBlockingConflicts) {
    return { allowed: false, reason: "unresolved_blocking_conflict" };
  }
  if (!decisionPackageReadyStatuses.has(input.readinessStatus)) {
    return { allowed: false, reason: `readiness_status:${input.readinessStatus}` };
  }
  if (input.computedReadinessStatus && !decisionPackageReadyStatuses.has(input.computedReadinessStatus)) {
    return { allowed: false, reason: `computed_readiness_status:${input.computedReadinessStatus}` };
  }
  return { allowed: true };
}

export function canSynthesizeClarificationArtifact(input: CanSynthesizeClarificationArtifactInput): CanHandoffToPrdResult {
  if (input.kind === "decision_package") return canSynthesizeDecisionPackage(input);
  if (input.sessionStatus && blockedTask5MutationStatuses.has(input.sessionStatus)) {
    return { allowed: false, reason: `session_status:${input.sessionStatus}` };
  }
  if (input.hasUnresolvedBlockingConflicts) {
    return { allowed: false, reason: "unresolved_blocking_conflict" };
  }

  const readiness = input.computedReadinessStatus ?? input.readinessStatus;
  if (readiness === "BLOCKED_BY_CONFLICT") return { allowed: false, reason: "computed_readiness_status:BLOCKED_BY_CONFLICT" };
  if (readiness === "NEEDS_CONTEXT") return { allowed: false, reason: `computed_readiness_status:${readiness}` };

  if (input.kind === "prd_input") {
    return readiness === "READY_FOR_PRD"
      ? { allowed: true }
      : { allowed: false, reason: `computed_readiness_status:${readiness}` };
  }

  if (input.kind === "feature_design") {
    return decisionPackageReadyStatuses.has(readiness)
      ? { allowed: true }
      : { allowed: false, reason: `computed_readiness_status:${readiness}` };
  }

  return { allowed: true };
}

export function readinessForConfirmedDecision(input: ReadinessForConfirmedDecisionInput): RequirementClarificationReadinessStatus {
  const decisionReadiness = readinessForDecision(input.decision);
  if (decisionReadiness === "READY_FOR_PRD" && input.computedReadinessStatus !== "READY_FOR_PRD") {
    return (input.computedReadinessStatus ?? input.currentReadinessStatus) as RequirementClarificationReadinessStatus;
  }
  return decisionReadiness;
}

export function buildPrdSourceRefs(input: BuildPrdSourceRefsInput): PrdSourceRef[] {
  const refs: PrdSourceRef[] = [];

  if (input.sessionId) refs.push({ type: "clarification_session", id: input.sessionId });
  for (const id of input.turnIds ?? []) refs.push({ type: "clarification_turn", id });
  for (const id of input.sourceIds ?? []) refs.push({ type: "clarification_source", id });
  for (const id of input.slotDimensions ?? []) refs.push({ type: "clarification_slot", id });

  return refs;
}

export function defaultClarificationWorkflowState(input: { projectId: string; sessionId: string }): ClarificationWorkflowState {
  return {
    memoryScope: { projectId: input.projectId, sessionId: input.sessionId },
    phase: "NEED_ANALYSIS",
    needAnalysis: { status: "IN_PROGRESS" },
    functionDesign: { status: "NOT_STARTED" },
  };
}

function reviewValue(slots: ClarificationSlots, dimension: ClarificationSlotDimension): JsonValue {
  const value = slots[dimension]?.value;
  if (value === undefined || value === null) return "";
  return value as JsonValue;
}

function reviewStatus(slots: ClarificationSlots, dimension: ClarificationSlotDimension): ClarificationReviewSection["status"] {
  const status = slots[dimension]?.status;
  if (status === "CONFIRMED" || status === "NOT_APPLICABLE") return "CONFIRMED";
  if (status === "PARTIAL") return "PARTIAL";
  if (status === "CONFLICTED") return "UNCLEAR";
  return "MISSING";
}

export function buildNeedAnalysisReview(input: {
  slots: ClarificationSlots;
  unresolvedConflicts: Array<{ description?: string | null }>;
  unclearItems: Array<{ id: string; text: string; source: string }>;
}): ClarificationReviewQuestionnaire {
  const dimensions: ClarificationSlotDimension[] = [
    "originalNeed",
    "businessGoal",
    "projectGoal",
    "targetUsers",
    "evidenceLedger",
    "opportunitySpace",
    "riskCompliance",
  ];
  return {
    title: "需求分析确认问卷",
    phase: "NEED_ANALYSIS",
    sections: dimensions.map((dimension) => ({
      key: dimension,
      label: clarificationSlotLabels[dimension],
      value: reviewValue(input.slots, dimension),
      status: reviewStatus(input.slots, dimension),
    })),
    conflicts: input.unresolvedConflicts.map((conflict) => conflict.description ?? "未命名冲突"),
    unclearItems: input.unclearItems,
  };
}

export function buildFunctionDesignReviewFromState(state: ClarificationWorkflowState): ClarificationReviewQuestionnaire {
  const tree = state.functionDesign.routeTree;
  return {
    title: "功能设计确认问卷",
    phase: "FUNCTION_DESIGN",
    sections: [
      {
        key: "routeTree",
        label: "路线树",
        value: tree ? tree.routes.map((route) => ({ title: route.title, status: route.status })) : [],
        status: tree?.confirmed ? "CONFIRMED" : "PARTIAL",
      },
      {
        key: "followUpPlans",
        label: "后续规划",
        value: tree ? tree.followUpPlans : [],
        status: tree?.followUpPlans.length ? "PARTIAL" : "CONFIRMED",
      },
    ],
    conflicts: [],
    unclearItems: [],
  };
}

export function generateFunctionDesignRouteTree(input: {
  needAnalysisRecord: { goal?: string; targetUsers?: string; opportunity?: string };
}): ClarificationRouteTree {
  const now = new Date().toISOString();
  const routes: ClarificationRoute[] = [
    {
      id: "route-object-state",
      kind: "OBJECT_STATE",
      title: "业务对象与状态",
      status: "CURRENT",
      recommendationReason: "对象和状态是后续流程、规则、展示和异常判断的基础。",
      nodes: [
        { id: "node-object-definition", title: "核心业务对象定义", status: "CURRENT" },
        { id: "node-state-lifecycle", title: "对象状态与状态流转", status: "PENDING" },
      ],
    },
    {
      id: "route-core-value",
      kind: "CORE_VALUE",
      title: "核心价值路线",
      status: "DEFERRED",
      recommendationReason: `围绕阶段一目标「${input.needAnalysisRecord.goal ?? "未明确目标"}」确认功能如何产生价值。`,
      deferredReason: "需先确认业务对象与状态。",
      nodes: [
        { id: "node-trigger", title: "触发方式", status: "PENDING" },
        { id: "node-result", title: "结果与反馈", status: "PENDING" },
        { id: "node-exception", title: "主流程异常", status: "PENDING" },
      ],
    },
    {
      id: "route-display-notification",
      kind: "DISPLAY_NOTIFICATION",
      title: "展示 / 通知",
      status: "DEFERRED",
      recommendationReason: "展示和通知依赖对象状态、主流程结果和用户目标。",
      deferredReason: "已识别，稍后确认，可随时展开或切换。",
      nodes: [
        { id: "node-display-surface", title: "展示位置", status: "PENDING" },
        { id: "node-notification", title: "通知方式", status: "PENDING" },
      ],
    },
    {
      id: "route-change-exception",
      kind: "CHANGE_EXCEPTION",
      title: "变更 / 异常",
      status: "DEFERRED",
      recommendationReason: "变更和异常会影响复杂度和风险，需在主流程后校验。",
      deferredReason: "已识别，稍后确认，可能影响 P0 范围。",
      nodes: [
        { id: "node-revoke", title: "撤销 / 回滚", status: "PENDING" },
        { id: "node-expire", title: "过期 / 失效", status: "PENDING" },
      ],
    },
    {
      id: "route-operations-admin",
      kind: "OPERATIONS_ADMIN",
      title: "后台配置 / 运营管理",
      status: "DEFERRED",
      recommendationReason: "后台能力容易扩大范围，适合在 P0 切分前评估。",
      deferredReason: "已识别，稍后确认，可能进入后续规划。",
      nodes: [
        { id: "node-admin-config", title: "配置入口", status: "PENDING" },
        { id: "node-permission", title: "权限与审核", status: "PENDING" },
      ],
    },
    {
      id: "route-data-reporting",
      kind: "DATA_REPORTING",
      title: "数据统计 / 报表",
      status: "DEFERRED",
      recommendationReason: "数据统计用于验收和复盘，通常不先于主流程确认。",
      deferredReason: "已识别，稍后确认。",
      nodes: [
        { id: "node-metrics", title: "指标口径", status: "PENDING" },
        { id: "node-reporting", title: "报表需求", status: "PENDING" },
      ],
    },
  ];
  return { confirmed: false, currentRouteId: "route-object-state", currentNodeId: "node-object-definition", routes, followUpPlans: [], changeLog: [{ action: "GENERATE_TREE", createdAt: now }] };
}

export function preflightRouteTreeChange(tree: ClarificationRouteTree, change: RouteTreeChangeInput) {
  const route = tree.routes.find((item) => item.id === change.routeId);
  const impacts: string[] = [];
  if (!route) impacts.push("目标路线不存在，不能执行变更。");
  if (change.action === "MOVE_TO_FOLLOW_UP") {
    impacts.push("该路线将不进入当前 P0，需写入后续规划。");
    impacts.push("需要确认它是否影响当前 P0 范围和明确不做。");
  }
  if (change.action === "SET_CURRENT_ROUTE") {
    impacts.push("当前主线会切换，需要保存或暂停正在确认的小节点。");
  }
  if (route?.kind === "OPERATIONS_ADMIN") {
    impacts.push("后台配置可能影响运营手动处理、权限和审核规则。");
  }
  return {
    requiresUserConfirmation: change.action !== "MARK_DEFERRED",
    impacts,
    recommendedAction: impacts.length ? "先向用户确认变更，再执行并复核受影响问题。" : "可以直接更新导航状态。",
  };
}

export function applyRouteTreeChange(tree: ClarificationRouteTree, change: RouteTreeChangeInput): ClarificationRouteTree {
  const next: ClarificationRouteTree = {
    ...tree,
    routes: tree.routes.map((route) => ({ ...route, nodes: route.nodes.map((node) => ({ ...node })) })),
    followUpPlans: [...tree.followUpPlans],
    changeLog: [...tree.changeLog, { action: change.action, routeId: change.routeId, reason: change.reason, createdAt: new Date().toISOString() }],
  };
  const route = next.routes.find((item) => item.id === change.routeId);
  if (!route) return next;
  if (change.action === "SET_CURRENT_ROUTE") {
    next.routes = next.routes.map((item) => ({
      ...item,
      status: item.id === change.routeId ? "CURRENT" : item.status === "CURRENT" ? "PAUSED" : item.status,
    }));
    next.currentRouteId = change.routeId;
    next.currentNodeId = route.nodes.find((node) => node.status !== "CONFIRMED")?.id ?? route.nodes[0]?.id;
  }
  if (change.action === "MOVE_TO_FOLLOW_UP") {
    route.status = "FOLLOW_UP";
    next.followUpPlans.push({
      id: `follow-up-${change.routeId}`,
      routeId: change.routeId,
      title: route.title,
      reason: change.reason,
      impact: "不进入当前 P0，但保留为后续规划并在确认问卷中展示。",
      suggestedPriority: route.kind === "OPERATIONS_ADMIN" ? "P1" : "P2",
    });
  }
  if (change.action === "MARK_DEFERRED") route.status = "DEFERRED";
  if (change.action === "RAISE_PRIORITY") route.deferredReason = "用户要求提高优先级，完成当前小节点后优先处理。";
  return next;
}

function parseWorkflowState(session: { id: string; projectId: string; workflowState?: Prisma.JsonValue | null }): ClarificationWorkflowState {
  if (session.workflowState && typeof session.workflowState === "object" && !Array.isArray(session.workflowState)) {
    const state = session.workflowState as unknown as ClarificationWorkflowState;
    if (state.memoryScope?.projectId === session.projectId && state.memoryScope?.sessionId === session.id) return state;
  }
  return defaultClarificationWorkflowState({ projectId: session.projectId, sessionId: session.id });
}

async function updateWorkflowState(id: string, state: ClarificationWorkflowState) {
  const db = await getDb();
  return db.requirementClarificationSession.update({
    where: { id },
    data: { workflowState: jsonValue(state) },
    include: clarificationInclude,
  });
}

export async function createClarificationSession(input: CreateClarificationSessionInput) {
  const db = await getDb();
  await validateClarificationProjectScope(db, input);
  const initialMessage = input.initialMessage?.trim() ?? "";
  const title = input.title?.trim() || (initialMessage ? deriveClarificationTitleFromInitialMessage(initialMessage) : "");
  if (!title) await throwApiError("请输入要澄清的需求想法");
  const initialOriginalNeedSlot = initialMessage ? createInitialOriginalNeedSlot(initialMessage) : null;

  const session = await writeWithTurnIndexRetry(async () => db.$transaction(async (tx) => {
    const created = await tx.requirementClarificationSession.create({
      data: {
        projectId: input.projectId,
        title,
        requirementId: input.requirementId || null,
        analysisId: input.analysisId || null,
        useKnowledgeContext: input.useKnowledgeContext ?? true,
        manualContext: input.manualContext || null,
        selectedUserSegmentIds: input.selectedUserSegmentIds?.length ? jsonValue(input.selectedUserSegmentIds) : undefined,
        selectedUserProfileIds: input.selectedUserProfileIds?.length ? jsonValue(input.selectedUserProfileIds) : undefined,
        selectedSegmentationModelIds: input.selectedSegmentationModelIds?.length ? jsonValue(input.selectedSegmentationModelIds) : undefined,
        slots: {
          create: Object.entries(defaultClarificationSlots()).map(([dimension, slot]) => {
            const nextSlot = dimension === "originalNeed" && initialOriginalNeedSlot ? initialOriginalNeedSlot : slot;
            return {
              dimension,
              value: jsonValue(nextSlot.value ?? ""),
              confidence: nextSlot.confidence ?? null,
              status: nextSlot.status as RequirementClarificationSlotStatus,
              isHardGate: Boolean(nextSlot.isHardGate),
              source: nextSlot.source ?? "pending",
            };
          }),
        },
      },
      include: clarificationInclude,
    });

    await tx.requirementClarificationSession.update({
      where: { id: created.id },
      data: {
        workflowState: jsonValue(defaultClarificationWorkflowState({
          projectId: input.projectId,
          sessionId: created.id,
        })),
      },
    });

    if (initialMessage) {
      await tx.requirementClarificationTurn.create({
        data: {
          sessionId: created.id,
          turnIndex: await nextTurnIndex(tx, created.id),
          role: "USER" as RequirementClarificationTurnRole,
          content: initialMessage,
          structuredExtraction: jsonValue({
            relevance: "INITIAL_NEED",
            appliedSlot: "originalNeed",
          }),
          readinessBefore: "NEEDS_CONTEXT",
        },
      });
    }

    return created;
  }));

  const refreshed = await refreshSessionReadiness(session.id);
  if (initialMessage && refreshed) return generateClarificationQuestions(session.id);
  return refreshed;
}

export async function readClarificationSession(id: string) {
  const db = await getDb();
  return db.requirementClarificationSession.findUnique({
    where: { id },
    include: clarificationInclude,
  });
}

export async function refreshSessionReadiness(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;

  const slots = buildClarificationSlotsFromSession(session);

  const result = calculateClarificationReadiness({
    useKnowledgeContext: session.useKnowledgeContext,
    manualContext: session.manualContext,
    hasContext: session.sources.some((source) => source.includedInContext),
    slots,
    conflicts: session.conflicts.map((conflict) => ({
      conflictLevel: conflict.conflictLevel,
      resolvedAt: conflict.resolvedAt,
    })),
    riskTags: jsonStringArray(session.riskTags),
  });

  const db = await getDb();
  return db.requirementClarificationSession.update({
    where: { id },
    data: {
      readinessStatus: result.status as RequirementClarificationReadinessStatus,
      readinessScore: result.score,
      riskTags: jsonValue(result.riskTags),
    },
    include: clarificationInclude,
  });
}

export async function updateClarificationSlot(
  id: string,
  dimension: string,
  input: UpdateClarificationSlotInput,
) {
  if (!isClarificationSlotDimension(dimension)) await throwApiError("澄清槽位维度无效");
  const slotDimension = dimension as ClarificationSlotDimension;
  const session = await readClarificationSession(id);
  if (!session) return null;
  if (session.sessionStatus === "ARCHIVED" || session.sessionStatus === "PRD_DRAFT_CREATED") {
    await throwApiError("当前澄清会话已结束，不能更新槽位", 409);
  }

  const currentSlot = buildClarificationSlotsFromSession(session)[slotDimension];
  const nextStatus = input.status ?? currentSlot.status;
  const nextValue = input.value !== undefined ? input.value : currentSlot.value;
  if (nextStatus === "CONFIRMED" && !hasSlotValue(nextValue)) {
    await throwApiError("确认槽位前需要先补充槽位内容");
  }

  const nextSlot: ClarificationSlotState = {
    status: nextStatus,
    value: nextStatus === "NOT_APPLICABLE" && !hasSlotValue(nextValue) ? "not_applicable" : nextValue,
    confidence: input.confidence ?? (nextStatus === "CONFIRMED" || nextStatus === "NOT_APPLICABLE" ? 1 : currentSlot.confidence ?? null),
    source: input.source ?? (nextStatus === "CONFIRMED" || nextStatus === "NOT_APPLICABLE" ? "manual_confirmation" : currentSlot.source ?? "manual_update"),
    isHardGate: isBlockingGate(slotDimension),
  };

  const db = await getDb();
  await upsertClarificationSlotSafely(db, id, slotDimension, nextSlot, { allowConfirmedOverwrite: true });
  return refreshSessionReadiness(id);
}

export async function generateClarificationQuestions(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  if (isTerminalSessionStatus(session.sessionStatus)) await throwApiError("当前澄清会话已结束，不能继续生成问题");

  const payload = generateConversationalQuestion({
    workflowState: parseWorkflowState(session),
    slots: buildClarificationSlotsFromSession(session),
    readinessStatus: session.readinessStatus as ClarificationReadinessStatus,
    riskTags: jsonStringArray(session.riskTags),
  });
  const firstQuestion = payload.questions[0];

  const db = await getDb();
  await writeWithTurnIndexRetry(async () => db.$transaction(async (tx) => {
    await tx.requirementClarificationTurn.create({
      data: {
        sessionId: id,
        turnIndex: await nextTurnIndex(tx, id),
        role: "ASSISTANT" as RequirementClarificationTurnRole,
        content: JSON.stringify(payload),
        questionDimension: firstQuestion?.dimension ?? null,
        questionWhy: firstQuestion?.why ?? null,
        readinessBefore: session.readinessStatus,
        readinessAfter: session.readinessStatus,
      },
    });
    await updateSessionStatusAfterTurn(tx, id, session.sessionStatus, "ASKING");
    return null;
  }));

  return readClarificationSession(id);
}

export function extractSlotsFromAnswer(content: string) {
  const text = content.trim();
  const updates: Partial<Record<ClarificationSlotDimension, ClarificationSlotState>> = {};
  if (!text) return updates;

  const addUpdate = (dimension: ClarificationSlotDimension, confidence = 0.6) => {
    updates[dimension] = {
      status: "PARTIAL",
      value: text,
      source: "user_answer",
      confidence,
      isHardGate: isBlockingGate(dimension),
    };
  };

  if (/活跃|留存|付费|转化|成本|风险|效率|内容生产|增长|收入|营收|盈利|赚钱|挣钱|变现|收钱|商业目标|业务目标|business|goal|objective|revenue|retention|conversion|efficiency|cost|growth|risk|activation|engagement|monetization|profit/i.test(text)) {
    addUpdate("businessGoal");
  }
  if (/用户|会员|创作者|运营|管理员|客户|新人|老用户|角色|人群|画像|target\s*user|persona|member|creator|operator|admin|customer|new user|existing user|audience/i.test(text)) {
    addUpdate("targetUsers");
  }
  if (/数据|反馈|访谈|工单|记录|观察|原话|会议|老板|领导|证据|样本|日志|调研|问卷|evidence|data|feedback|interview|ticket|record|observation|quote|meeting|survey|research|boss|stakeholder/i.test(text)) {
    const weakEvidence = /老板|领导|感觉|猜测|主观|boss|stakeholder|opinion|assumption/i.test(text);
    addUpdate("evidenceLedger", weakEvidence ? 0.4 : 0.6);
  }
  if (/p0|范围|不做|先不|必须|本期|一期|二期|mvp|scope|out of scope|non-goal|must|must-have|won't|not do|phase|v1/i.test(text)) {
    addUpdate("featureScope");
  }
  if (/规则|权限|状态|异常|撤销|发放|审核|配置|审批|流程|对象|校验|限制|rule|permission|status|exception|rollback|grant|issue|review|approval|config|workflow|validation|limit/i.test(text)) {
    addUpdate("businessRules");
  }
  if (/指标|验收|埋点|通过|成功|复盘|留存率|转化率|acceptance|metric|kpi|tracking|instrumentation|success|review|retention rate|conversion rate|measure/i.test(text)) {
    addUpdate("metricsAcceptance");
  }
  if (/机会|痛点|问题|阻塞|卡点|收益|场景|需求点|opportunity|pain|problem|blocker|friction|scenario|job to be done|jtbd/i.test(text)) {
    addUpdate("opportunitySpace");
  }

  return updates;
}

export async function recordClarificationAnswer(id: string, content: string, options: { recordAsBackground?: boolean } = {}) {
  const session = await readClarificationSession(id);
  if (!session) return null;

  const updates = extractSlotsFromAnswer(content);
  const latestQuestionDimension = latestAssistantQuestionDimension(session);
  const extractedDimensions = Object.keys(updates).filter(isClarificationSlotDimension);
  const relevance = assessAnswerRelevance({ content, latestQuestionDimension, extractedDimensions });
  if (relevance.relevant && !extractedDimensions.length && latestQuestionDimension) {
    updates[latestQuestionDimension] = {
      status: "PARTIAL",
      value: content,
      source: "user_answer",
      confidence: 0.5,
      isHardGate: isBlockingGate(latestQuestionDimension),
    };
  }
  const db = await getDb();
  if (options.recordAsBackground || !relevance.relevant) {
    await writeWithTurnIndexRetry(async () => db.$transaction(async (tx) => {
      await tx.requirementClarificationTurn.create({
        data: {
          sessionId: id,
          turnIndex: await nextTurnIndex(tx, id),
          role: "USER" as RequirementClarificationTurnRole,
          content,
          structuredExtraction: jsonValue(options.recordAsBackground
            ? {
              relevance: "BACKGROUND",
              suggestedAction: "RECORDED_AS_BACKGROUND",
              originalContent: content,
            }
            : {
              relevance: "OFF_TOPIC",
              suggestedAction: relevance.suggestedAction,
              originalContent: content,
              message: relevance.message,
            }),
          readinessBefore: session.readinessStatus,
          readinessAfter: session.readinessStatus,
        },
      });
      await updateSessionStatusAfterTurn(tx, id, session.sessionStatus, "ASKING");
      return null;
    }));
    return readClarificationSession(id);
  }

  const turn = await writeWithTurnIndexRetry(async () => db.$transaction(async (tx) => {
    const createdTurn = await tx.requirementClarificationTurn.create({
      data: {
        sessionId: id,
        turnIndex: await nextTurnIndex(tx, id),
        role: "USER" as RequirementClarificationTurnRole,
        content,
        readinessBefore: session.readinessStatus,
      },
    });

    for (const [dimension, slot] of Object.entries(updates)) {
      await upsertClarificationSlotSafely(tx, id, dimension, slot);
    }

    await updateSessionStatusAfterTurn(tx, id, session.sessionStatus, "ASKING");

    return createdTurn;
  }));

  const refreshed = await refreshSessionReadinessAfterTurn(id);
  if (!refreshed) return null;
  const state = parseWorkflowState(refreshed);
  const unclearItems = Object.keys(updates).length
    ? []
    : [{ id: `unclear-${turn.id}`, text: content, source: "answer" }];
  const nextState: ClarificationWorkflowState = {
    ...state,
    needAnalysis: {
      ...state.needAnalysis,
      status: state.needAnalysis.status === "CONFIRMED" ? "CONFIRMED" : "IN_PROGRESS",
    },
  };
  if (unclearItems.length) {
    nextState.needAnalysis.review = state.needAnalysis.review
      ? { ...state.needAnalysis.review, unclearItems: [...state.needAnalysis.review.unclearItems, ...unclearItems] }
      : undefined;
  }
  await updateWorkflowState(id, nextState);
  await db.requirementClarificationTurn.update({
    where: { id: turn.id },
    data: { readinessAfter: refreshed.readinessStatus },
  });

  return readClarificationSession(id);
}

export async function generateClarificationReview(id: string, phase: "NEED_ANALYSIS" | "FUNCTION_DESIGN") {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const state = parseWorkflowState(session);
  const review = phase === "NEED_ANALYSIS"
    ? buildNeedAnalysisReview({
      slots: buildClarificationSlotsFromSession(session),
      unresolvedConflicts: (session.conflicts ?? []).filter((conflict) => !conflict.resolvedAt),
      unclearItems: state.needAnalysis.review?.unclearItems ?? [],
    })
    : buildFunctionDesignReviewFromState(state);

  const nextState: ClarificationWorkflowState = phase === "NEED_ANALYSIS"
    ? { ...state, phase: "NEED_ANALYSIS_REVIEW", needAnalysis: { ...state.needAnalysis, status: "REVIEW_READY", review } }
    : { ...state, phase: "FUNCTION_DESIGN_REVIEW", functionDesign: { ...state.functionDesign, status: "REVIEW_READY", review } };

  const updated = await updateWorkflowState(id, nextState);
  return { session: updated, review };
}

export async function confirmClarificationReview(id: string, phase: "NEED_ANALYSIS" | "FUNCTION_DESIGN", record: JsonValue) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const state = parseWorkflowState(session);
  const nextState: ClarificationWorkflowState = phase === "NEED_ANALYSIS"
    ? {
      ...state,
      phase: "NEED_ANALYSIS_CONFIRMED",
      needAnalysis: { ...state.needAnalysis, status: "CONFIRMED", confirmedRecord: record },
      functionDesign: state.functionDesign.status === "NOT_STARTED" ? { ...state.functionDesign, status: "TREE_DRAFTED" } : state.functionDesign,
    }
    : {
      ...state,
      phase: "FUNCTION_DESIGN_CONFIRMED",
      functionDesign: { ...state.functionDesign, status: "CONFIRMED", confirmedRecord: record },
    };
  const updated = await updateWorkflowState(id, nextState);
  return { session: updated, record };
}

export async function generateClarificationRouteTree(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const state = parseWorkflowState(session);
  const confirmedRecord = state.needAnalysis.confirmedRecord && typeof state.needAnalysis.confirmedRecord === "object"
    ? state.needAnalysis.confirmedRecord as Record<string, unknown>
    : {};
  const routeTree = generateFunctionDesignRouteTree({
    needAnalysisRecord: {
      goal: String(confirmedRecord.businessGoal ?? confirmedRecord.goal ?? ""),
      targetUsers: String(confirmedRecord.targetUsers ?? ""),
      opportunity: String(confirmedRecord.opportunitySpace ?? confirmedRecord.opportunity ?? ""),
    },
  });
  const nextState: ClarificationWorkflowState = {
    ...state,
    phase: "FUNCTION_DESIGN",
    functionDesign: { ...state.functionDesign, status: "TREE_DRAFTED", routeTree },
  };
  const updated = await updateWorkflowState(id, nextState);
  return { session: updated, routeTree };
}

export async function confirmClarificationRouteTree(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const state = parseWorkflowState(session);
  const routeTree = state.functionDesign.routeTree ?? generateFunctionDesignRouteTree({ needAnalysisRecord: {} });
  const nextTree = { ...routeTree, confirmed: true };
  const nextState: ClarificationWorkflowState = {
    ...state,
    phase: "FUNCTION_DESIGN",
    functionDesign: { ...state.functionDesign, status: "TREE_CONFIRMED", routeTree: nextTree },
  };
  const updated = await updateWorkflowState(id, nextState);
  return { session: updated, routeTree: nextTree };
}

export async function preflightClarificationRouteTreeChange(id: string, change: RouteTreeChangeInput) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const state = parseWorkflowState(session);
  const tree = state.functionDesign.routeTree ?? generateFunctionDesignRouteTree({ needAnalysisRecord: {} });
  return { session, preflight: preflightRouteTreeChange(tree, change) };
}

export async function applyClarificationRouteTreeChange(id: string, change: RouteTreeChangeInput) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const state = parseWorkflowState(session);
  const tree = state.functionDesign.routeTree ?? generateFunctionDesignRouteTree({ needAnalysisRecord: {} });
  const nextTree = applyRouteTreeChange(tree, change);
  const nextState: ClarificationWorkflowState = {
    ...state,
    functionDesign: { ...state.functionDesign, status: nextTree.confirmed ? "TREE_CONFIRMED" : "TREE_DRAFTED", routeTree: nextTree },
  };
  const updated = await updateWorkflowState(id, nextState);
  return { session: updated, routeTree: nextTree };
}

export async function skipClarificationQuestion(id: string, dimension: string, reason: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;

  const knownDimension = isClarificationSlotDimension(dimension) ? dimension : null;
  const skippedSlots = knownDimension
    ? markSkippedQuestion(buildClarificationSlotsFromSession(session), { dimension: knownDimension, reason })
    : null;
  const skippedSlot: ClarificationSlotState = knownDimension
    ? skippedSlots![knownDimension]
    : {
      status: "MISSING",
      value: { skippedReason: reason },
      confidence: null,
      source: "skipped",
      isHardGate: false,
    };

  const db = await getDb();
  const turn = await writeWithTurnIndexRetry(async () => db.$transaction(async (tx) => {
    const createdTurn = await tx.requirementClarificationTurn.create({
      data: {
        sessionId: id,
        turnIndex: await nextTurnIndex(tx, id),
        role: "USER" as RequirementClarificationTurnRole,
        content: `skipped:${dimension}`,
        questionDimension: dimension,
        skippedReason: reason,
        readinessBefore: session.readinessStatus,
      },
    });

    if (knownDimension) await upsertClarificationSlotSafely(tx, id, knownDimension, skippedSlot);
    await updateSessionStatusAfterTurn(tx, id, session.sessionStatus, "ASKING");

    return createdTurn;
  }));

  const refreshed = await refreshSessionReadinessAfterTurn(id);
  if (!refreshed) return null;
  await db.requirementClarificationTurn.update({
    where: { id: turn.id },
    data: { readinessAfter: refreshed.readinessStatus },
  });

  return readClarificationSession(id);
}

export async function resolveClarificationConflict(
  id: string,
  conflictId: string,
  input: { action: string; reason?: string | null },
) {
  const session = await readClarificationSession(id);
  if (!session) return null;

  const db = await getDb();
  const result = await db.requirementClarificationConflict.updateMany({
    where: { id: conflictId, sessionId: id },
    data: {
      action: input.action,
      reason: input.reason || null,
      resolvedAt: new Date(),
    },
  });
  if (!result.count) await throwApiError("澄清冲突不存在", 404);

  return refreshSessionReadinessAfterTurn(id);
}

export async function assembleClarificationContext(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;

  const db = await getDb();
  const sourceRows: Prisma.RequirementClarificationSourceCreateManyInput[] = [];
  const conflictRows: Prisma.RequirementClarificationConflictCreateManyInput[] = [];

  if (session.manualContext?.trim()) {
    sourceRows.push({
      sessionId: id,
      sourceType: "manual",
      title: "手工补充信息",
      excerpt: session.manualContext,
      relevance: 1,
      metadata: jsonValue({ source: "manualContext" }),
    });
  }

  const insightRows = await buildSelectedInsightSourceRows(db, session);
  sourceRows.push(...insightRows);
  const selectedInsightSummary = insightRows
    .map((source) => `${source.title}\n${source.excerpt ?? ""}`)
    .join("\n\n");

  if (session.useKnowledgeContext) {
    const { retrieveRequirementProjectContext } = await import("@/lib/requirement-context");
    const context = await retrieveRequirementProjectContext({
      projectId: session.projectId,
      title: session.title,
      moduleName: session.analysis?.moduleName ?? session.requirement?.module?.name ?? "未指定模块",
      sourceOptions: session.analysis?.sourceOptions ?? [],
      typeOptions: session.analysis?.typeOptions ?? [],
      targetVersion: session.requirement?.targetVersion ?? session.analysis?.targetVersion ?? null,
      urgency: session.analysis?.urgency ?? "中",
      supplemental: [session.manualContext, selectedInsightSummary].filter(Boolean).join("\n\n") || null,
      answers: session.analysis?.answers ?? {},
      includeHistory: true,
    });

    const sources = [...context.currentKnowledge, ...context.documentEvidence].slice(0, 12);
    sourceRows.push(...sources.map((source) => ({
      sessionId: id,
      sourceType: source.kind,
      sourceId: source.id,
      title: source.title,
      excerpt: source.content,
      relevance: source.score,
      metadata: jsonValue({
        status: source.status,
        matchedStrategies: source.matchedStrategies,
        retrievalScore: source.retrievalScore,
        knowledgeType: source.knowledgeType,
        documentName: source.documentName,
        sectionPath: source.sectionPath,
      }),
    })));

    const resolvedConflictKeys = new Set(session.conflicts
      .filter((conflict) => conflict.resolvedAt)
      .map((conflict) => `${conflict.sourceType}:${conflict.sourceId ?? ""}`));
    const blockingSources = context.conflictCandidates.filter((source) =>
      source.status
      && source.status !== "CONFIRMED"
      && !resolvedConflictKeys.has(`${source.kind}:${source.id ?? ""}`));
    conflictRows.push(...blockingSources.map((source) => ({
      sessionId: id,
      sourceType: source.kind,
      sourceId: source.id,
      conflictLevel: "BLOCKING" as RequirementClarificationConflictLevel,
      description: `命中非当前确认状态知识：${source.title}`,
    })));
  }

  await db.$transaction(async (tx) => {
    await tx.requirementClarificationSource.deleteMany({ where: { sessionId: id } });
    await tx.requirementClarificationConflict.deleteMany({ where: { sessionId: id, resolvedAt: null } });
    if (sourceRows.length) {
      await tx.requirementClarificationSource.createMany({ data: sourceRows });
    }
    if (conflictRows.length) {
      await tx.requirementClarificationConflict.createMany({ data: conflictRows });
    }
    await tx.requirementClarificationSession.update({
      where: { id },
      data: { sessionStatus: "CONTEXT_READY" as RequirementClarificationSessionStatus },
    });
  });

  return refreshSessionReadiness(id);
}

export function sessionMarkdown(session: ClarificationSessionRecord) {
  const snapshot = buildClarificationSnapshot(session);
  const summaryLine = session.summary?.trim()
    ? `- Summary: ${compactMarkdownValue(session.summary)}`
    : null;
  const rows = allSlotDimensions.map((dimension) => {
    const slot = snapshot.slots[dimension];
    return [
      dimension,
      slot.status,
      slot.confidence == null ? "-" : slot.confidence.toFixed(2),
      slot.source || "-",
      formatMarkdownTableCell(slot.value),
    ];
  });

  return [
    `# ${session.title}`,
    "",
    `- Session status: ${session.sessionStatus}`,
    `- Readiness: ${session.readinessStatus} (${session.readinessScore.toFixed(2)})`,
    `- Computed readiness: ${snapshot.readiness.status} (${snapshot.readiness.score.toFixed(2)})`,
    `- Risk tags: ${snapshot.riskTags.length ? snapshot.riskTags.join(", ") : "None"}`,
    summaryLine,
    "",
    "## Slots",
    "",
    "| Dimension | Status | Confidence | Source | Value |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.join(" | ")} |`),
    "",
    "## Gaps And Pending Confirmations",
    "",
    ...formatMarkdownList("Gaps", snapshot.gaps),
    ...formatMarkdownList("Pending confirmations", snapshot.pendingConfirmations),
  ].filter((line): line is string => line !== null).join("\n");
}

export async function synthesizeClarificationArtifact(id: string, kind: ClarificationArtifactKind) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  if (session.sessionStatus === "ARCHIVED") await throwApiError("当前澄清会话已归档，不能继续生成产物", 409);

  const db = await getDb();
  const artifactGate = canSynthesizeClarificationArtifact({
    ...buildDecisionPackageGateInput(session),
    kind,
  });
  if (!artifactGate.allowed) {
    await throwApiError(`当前澄清不能生成产物：${formatClarificationGateReason(artifactGate.reason)}`, 409);
  }

  const markdown = sessionMarkdown(session);
  const sourceRefs = buildClarificationSourceRefs(session);
  const structured = buildClarificationStructuredArtifact(session, kind, sourceRefs);

  if (kind === "decision_package") {
    const result = await db.$transaction(async (tx) => {
      const locked = await tx.requirementClarificationSession.updateMany({
        where: {
          id,
          sessionStatus: { not: "ARCHIVED" as RequirementClarificationSessionStatus },
        },
        data: { sessionStatus: "DECISION_REVIEW" as RequirementClarificationSessionStatus },
      });
      if (!locked.count) await throwApiError("当前澄清会话已归档，不能继续生成决策包", 409);

      const existingDraft = await tx.requirementDecisionPackage.findFirst({
        where: { sessionId: id, status: "DRAFT" as RequirementDecisionPackageStatus },
        orderBy: { createdAt: "desc" },
      });
      if (existingDraft) {
        await tx.requirementDecisionPackage.updateMany({
          where: {
            sessionId: id,
            status: "DRAFT" as RequirementDecisionPackageStatus,
            id: { not: existingDraft.id },
          },
          data: { status: "ARCHIVED" as RequirementDecisionPackageStatus },
        });
      }
      const packageData = {
        analysisId: session.analysisId ?? null,
        decision: decisionForReadiness(session.readinessStatus) as RequirementDecision,
        title: `${session.title} decision package`,
        content: markdown,
        structured: jsonValue(structured),
        status: "DRAFT" as RequirementDecisionPackageStatus,
      };
      const artifact = existingDraft
        ? await tx.requirementDecisionPackage.update({
          where: { id: existingDraft.id },
          data: packageData,
        })
        : await tx.requirementDecisionPackage.create({
          data: {
            ...packageData,
            sessionId: id,
          },
        });
      const updatedSession = await tx.requirementClarificationSession.findUniqueOrThrow({
        where: { id },
        include: clarificationInclude,
      });
      return { session: updatedSession, artifact };
    });
    return result;
  }

  const artifact = await writeWithTurnIndexRetry(async () => db.$transaction(async (tx) => {
    const createdTurn = await tx.requirementClarificationTurn.create({
      data: {
        sessionId: id,
        turnIndex: await nextTurnIndex(tx, id),
        role: "ASSISTANT" as RequirementClarificationTurnRole,
        content: markdown,
        structuredExtraction: jsonValue(structured),
        sourceRefs: jsonValue(sourceRefs),
        readinessBefore: session.readinessStatus,
        readinessAfter: session.readinessStatus,
      },
    });
    await updateSessionStatusAfterTurn(tx, id, session.sessionStatus, "SYNTHESIZING" as RequirementClarificationSessionStatus);
    return createdTurn;
  }));

  return { session: await readClarificationSession(id), artifact };
}

export async function confirmDecisionPackage(id: string) {
  const db = await getDb();
  const current = await db.requirementDecisionPackage.findUnique({ where: { id } });
  if (!current) return null;
  if (current.status === "ARCHIVED") await throwApiError("该决策包已归档，不能确认", 409);

  const session = await readClarificationSession(current.sessionId);
  if (!session) return null;
  const decisionGateInput = buildDecisionPackageGateInput(session);
  const decisionGate = canSynthesizeDecisionPackage(decisionGateInput);
  if (!decisionGate.allowed) {
    await throwApiError(`当前澄清不能确认决策包：${formatClarificationGateReason(decisionGate.reason)}`, 409);
  }
  const nextReadiness = readinessForConfirmedDecision({
    decision: current.decision,
    currentReadinessStatus: session.readinessStatus,
    computedReadinessStatus: decisionGateInput.computedReadinessStatus,
  });

  return db.$transaction(async (tx) => {
    await tx.requirementDecisionPackage.updateMany({
      where: {
        sessionId: current.sessionId,
        id: { not: id },
        status: { in: ["DRAFT", "CONFIRMED"] as RequirementDecisionPackageStatus[] },
      },
      data: { status: "ARCHIVED" as RequirementDecisionPackageStatus },
    });
    await tx.requirementDecisionPackage.update({
      where: { id },
      data: {
        status: "CONFIRMED" as RequirementDecisionPackageStatus,
        confirmedAt: current.confirmedAt ?? new Date(),
      },
    });
    return tx.requirementClarificationSession.update({
      where: { id: current.sessionId },
      data: {
        readinessStatus: nextReadiness,
        sessionStatus: "DECISION_REVIEW" as RequirementClarificationSessionStatus,
      },
      include: clarificationInclude,
    });
  });
}

export async function handoffClarificationToPrd(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const snapshot = buildClarificationSnapshot(session);

  const handoffGate = canHandoffToPrd({
    readinessStatus: session.readinessStatus,
    computedReadinessStatus: snapshot.readiness.status,
    sessionStatus: session.sessionStatus,
    hasUnresolvedBlockingConflicts: hasUnresolvedBlockingConflicts(session),
  });
  if (!handoffGate.allowed) {
    return {
      error: `当前澄清不能承接为 PRD：${formatClarificationGateReason(handoffGate.reason)}`,
      session,
    };
  }

  const [{ createPrdTemplateBlocks }, { blockCreateData }] = await Promise.all([
    import("@/lib/prd-templates"),
    import("@/lib/prd-server"),
  ]);
  const sourceRefs = buildClarificationSourceRefs(session);
  const markdown = sessionMarkdown(session);
  const blocks = createPrdTemplateBlocks("standard", markdown).map((block) => ({
    ...block,
    attrs: {
      ...(block.attrs ?? {}),
      sourceRefs,
      clarificationSessionId: id,
    },
  }));

  const db = await getDb();
  return db.$transaction(async (tx) => {
    const locked = await tx.requirementClarificationSession.updateMany({
      where: {
        id,
        readinessStatus: "READY_FOR_PRD" as RequirementClarificationReadinessStatus,
        sessionStatus: {
          notIn: ["PRD_DRAFT_CREATED", "ARCHIVED"] as RequirementClarificationSessionStatus[],
        },
      },
      data: { sessionStatus: "PRD_DRAFT_CREATED" as RequirementClarificationSessionStatus },
    });
    if (!locked.count) {
      await throwApiError("该澄清会话已经创建过 PRD 草稿，或状态已变化，请刷新后重试。", 409);
    }

    const prd = await tx.prdDocument.create({
      data: {
        projectId: session.projectId,
        title: prdTitleForClarification(session.title),
        currentVersion: 1,
        versions: {
          create: {
            version: 1,
            content: markdown,
            blocksSnapshot: jsonValue(blocks),
          },
        },
        blocks: {
          create: blocks.map((block, index) => {
            const data = blockCreateData("", block, index);
            return {
              parentId: data.parentId,
              type: data.type,
              content: data.content,
              attrs: data.attrs,
              sortOrder: data.sortOrder,
              createdBy: data.createdBy,
              updatedBy: data.updatedBy,
            };
          }),
        },
        requirementLinks: session.requirementId
          ? { create: [{ requirementId: session.requirementId }] }
          : undefined,
      },
      include: {
        versions: true,
        blocks: { orderBy: { sortOrder: "asc" } },
        requirementLinks: { include: { requirement: true } },
      },
    });
    const updatedSession = await tx.requirementClarificationSession.findUniqueOrThrow({
      where: { id },
      include: clarificationInclude,
    });
    return { prd, session: updatedSession };
  });
}

export async function extractClarificationKnowledgeCandidates(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  if (session.sessionStatus === "ARCHIVED") await throwApiError("当前澄清会话已归档，不能抽取候选知识", 409);

  const confirmedPackage = session.decisionPackages.find((item) => item.status === "CONFIRMED");
  if (!confirmedPackage) {
    return {
      error: "请先确认需求决策包，再抽取候选知识。",
      session,
    };
  }

  const db = await getDb();
  const sourceRefs = [
    ...buildClarificationSourceRefs(session),
    { type: "requirement_decision_package", id: confirmedPackage.id },
  ];
  const candidate = await db.$transaction(async (tx) => {
    const locked = await tx.requirementClarificationSession.updateMany({
      where: {
        id,
        sessionStatus: { not: "ARCHIVED" as RequirementClarificationSessionStatus },
      },
      data: { updatedAt: new Date() },
    });
    if (!locked.count) await throwApiError("当前澄清会话已归档，不能抽取候选知识", 409);

    const existingCandidates = await tx.candidateKnowledge.findMany({
      where: {
        projectId: session.projectId,
        knowledgeType: "DECISION" as KnowledgeType,
        status: "PENDING_CONFIRM" as CandidateStatus,
      },
      orderBy: { createdAt: "desc" },
    });
    const existingCandidate = existingCandidates.find((item) =>
      isClarificationCandidateForDecisionPackage(item.aiOutput, confirmedPackage.id));
    if (existingCandidate) return existingCandidate;

    return tx.candidateKnowledge.create({
      data: {
        projectId: session.projectId,
        knowledgeType: "DECISION" as KnowledgeType,
        status: "PENDING_CONFIRM" as CandidateStatus,
        title: confirmedPackage.title,
        content: confirmedPackage.content,
        confidence: 0.7,
        aiOutput: jsonValue({
          source: "requirement_clarification",
          sessionId: session.id,
          decisionPackageId: confirmedPackage.id,
          decision: confirmedPackage.decision,
          readinessStatus: session.readinessStatus,
          clarificationSourceRefs: sourceRefs,
          sourceRefs,
        }),
      },
    });
  });

  return { candidate, session };
}

async function buildSelectedInsightSourceRows(
  db: DbClient,
  session: NonNullable<Awaited<ReturnType<typeof readClarificationSession>>>,
): Promise<Prisma.RequirementClarificationSourceCreateManyInput[]> {
  const segmentIds = jsonStringArray(session.selectedUserSegmentIds);
  const profileIds = jsonStringArray(session.selectedUserProfileIds);
  const modelIds = jsonStringArray(session.selectedSegmentationModelIds);

  const [segments, profiles, models] = await Promise.all([
    segmentIds.length
      ? db.userSegment.findMany({ where: { id: { in: segmentIds }, projectId: session.projectId } })
      : Promise.resolve([]),
    profileIds.length
      ? db.userProfile.findMany({ where: { id: { in: profileIds }, projectId: session.projectId } })
      : Promise.resolve([]),
    modelIds.length
      ? db.segmentationModel.findMany({ where: { id: { in: modelIds }, projectId: session.projectId } })
      : Promise.resolve([]),
  ]);

  return [
    ...segments.map((segment) => ({
      sessionId: session.id,
      sourceType: "user_segment",
      sourceId: segment.id,
      title: `用户群：${segment.name}`,
      excerpt: compactLines([segment.definitionRules, segment.evidenceSummary, segment.requirementStrategy, segment.opportunities, segment.risks]),
      relevance: 0.9,
      metadata: jsonValue({ source: "selectedUserSegment", modelId: segment.modelId }),
    })),
    ...profiles.map((profile) => ({
      sessionId: session.id,
      sourceType: "user_profile",
      sourceId: profile.id,
      title: `用户画像：${profile.name}`,
      excerpt: compactLines([profile.summary, profile.jtbd, profile.pains, profile.productImplications, profile.evidenceSummary, profile.boundaries]),
      relevance: 0.9,
      metadata: jsonValue({ source: "selectedUserProfile", sourceSegmentId: profile.sourceSegmentId, sourceModelId: profile.sourceModelId }),
    })),
    ...models.map((model) => ({
      sessionId: session.id,
      sourceType: "segmentation_model",
      sourceId: model.id,
      title: `分层模型：${model.name}`,
      excerpt: compactLines([model.purpose, model.method, model.scope, model.evidenceRequirements, model.qualityCriteria]),
      relevance: 0.75,
      metadata: jsonValue({ source: "selectedSegmentationModel" }),
    })),
  ];
}

function compactLines(values: Array<string | null | undefined>) {
  const text = values.map((value) => value?.trim()).filter(Boolean).join("\n");
  return text || null;
}

function buildClarificationSnapshot(session: ClarificationSessionRecord) {
  const slots = buildClarificationSlotsFromSession(session);
  const readiness = calculateClarificationReadiness({
    useKnowledgeContext: session.useKnowledgeContext,
    manualContext: session.manualContext,
    hasContext: session.sources.some((source) => source.includedInContext),
    slots,
    conflicts: session.conflicts.map((conflict) => ({
      conflictLevel: conflict.conflictLevel,
      resolvedAt: conflict.resolvedAt,
    })),
    riskTags: jsonStringArray(session.riskTags),
  });
  const pendingConfirmations = prdGateClarificationDimensions
    .filter((dimension) => !isConfirmedOrNotApplicable(slots[dimension]));

  return {
    slots,
    readiness,
    riskTags: readiness.riskTags,
    gaps: readiness.gaps.map((gap) => String(gap)),
    pendingConfirmations,
  };
}

function buildDecisionPackageGateInput(session: ClarificationSessionRecord): CanSynthesizeDecisionPackageInput {
  const snapshot = buildClarificationSnapshot(session);
  return {
    readinessStatus: session.readinessStatus,
    computedReadinessStatus: snapshot.readiness.status,
    sessionStatus: session.sessionStatus,
    hasUnresolvedBlockingConflicts: hasUnresolvedBlockingConflicts(session),
  };
}

function hasUnresolvedBlockingConflicts(session: Pick<ClarificationSessionRecord, "conflicts">) {
  return session.conflicts.some((conflict) => isUnresolvedBlockingConflict({
    conflictLevel: conflict.conflictLevel,
    resolvedAt: conflict.resolvedAt,
  }));
}

function formatClarificationGateReason(reason: string | undefined) {
  if (!reason) return "状态不满足";
  if (reason === "unresolved_blocking_conflict") return "存在未解决的阻塞冲突";
  if (reason === "session_status:PRD_DRAFT_CREATED") return "该会话已经创建过 PRD 草稿";
  if (reason === "session_status:ARCHIVED") return "该会话已归档";
  if (reason.startsWith("computed_readiness_status:")) return `当前槽位计算状态为 ${reason.slice("computed_readiness_status:".length)}`;
  if (reason.startsWith("readiness_status:")) return `当前 readiness 为 ${reason.slice("readiness_status:".length)}`;
  if (reason.startsWith("session_status:")) return `当前会话状态为 ${reason.slice("session_status:".length)}`;
  return reason;
}

function isClarificationCandidateForDecisionPackage(aiOutput: unknown, decisionPackageId: string) {
  const output = jsonObject(aiOutput);
  return output?.source === "requirement_clarification" && output.decisionPackageId === decisionPackageId;
}

function buildClarificationStructuredArtifact(
  session: ClarificationSessionRecord,
  artifactKind: ClarificationArtifactKind,
  sourceRefs: PrdSourceRef[],
) {
  const snapshot = buildClarificationSnapshot(session);
  return {
    artifactKind,
    readiness: {
      status: session.readinessStatus,
      score: session.readinessScore,
      computedStatus: snapshot.readiness.status,
      computedScore: snapshot.readiness.score,
    },
    riskTags: snapshot.riskTags,
    gaps: snapshot.gaps,
    pendingConfirmations: snapshot.pendingConfirmations,
    slots: snapshot.slots,
    sourceRefs,
  };
}

function buildClarificationSourceRefs(session: ClarificationSessionRecord) {
  return buildPrdSourceRefs({
    sessionId: session.id,
    turnIds: session.turns.slice(-12).map((turn) => turn.id),
    sourceIds: session.sources.map((source) => source.id),
    slotDimensions: allSlotDimensions,
  });
}

function decisionForReadiness(readinessStatus: string): RequirementDecision {
  if (readinessStatus === "NEEDS_EVIDENCE") return "EVIDENCE_NEEDED" as RequirementDecision;
  if (readinessStatus === "EXPERIMENT_FIRST") return "EXPERIMENT_FIRST" as RequirementDecision;
  if (readinessStatus === "NOT_RECOMMENDED") return "REJECT" as RequirementDecision;
  return "DO" as RequirementDecision;
}

function readinessForDecision(decision: string): RequirementClarificationReadinessStatus {
  if (decision === "EXPERIMENT_FIRST") return "EXPERIMENT_FIRST" as RequirementClarificationReadinessStatus;
  if (decision === "REJECT" || decision === "PAUSE") return "NOT_RECOMMENDED" as RequirementClarificationReadinessStatus;
  if (decision === "EVIDENCE_NEEDED") return "NEEDS_EVIDENCE" as RequirementClarificationReadinessStatus;
  return "READY_FOR_PRD" as RequirementClarificationReadinessStatus;
}

function prdTitleForClarification(title: string) {
  return /\bprd\b/i.test(title) ? title : `${title} PRD`;
}

function formatMarkdownList(label: string, items: string[]) {
  return [
    `### ${label}`,
    "",
    ...(items.length ? items.map((item) => `- ${item}`) : ["- None"]),
    "",
  ];
}

function formatMarkdownTableCell(value: JsonValue | undefined) {
  return compactMarkdownValue(value).replace(/\|/g, "\\|");
}

function compactMarkdownValue(value: unknown, maxLength = 360) {
  if (value === undefined || value === null) return "-";
  const raw = typeof value === "string" ? value : JSON.stringify(value);
  const text = (raw ?? "").replace(/\r?\n/g, "<br>").replace(/\s+/g, " ").trim();
  if (!text) return "-";
  return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
}

function jsonStringArray(value: unknown) {
  return uniqueStrings(value);
}

function uniqueStrings(value: unknown) {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === "string" && !!item.trim()).map((item) => item.trim()))]
    : [];
}

type DbClient = Awaited<ReturnType<typeof getDb>>;
type ClarificationDbClient = DbClient | Prisma.TransactionClient;
export type ClarificationSessionRecord = NonNullable<Awaited<ReturnType<typeof readClarificationSession>>>;

async function getDb() {
  const { db } = await import("@/lib/db");
  return db;
}

async function nextTurnIndex(db: ClarificationDbClient, sessionId: string) {
  const latest = await db.requirementClarificationTurn.findFirst({
    where: { sessionId },
    orderBy: { turnIndex: "desc" },
    select: { turnIndex: true },
  });
  return (latest?.turnIndex ?? 0) + 1;
}

async function writeWithTurnIndexRetry<T>(operation: () => Promise<T>) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isUniqueTurnIndexConflict(error) || attempt === 2) throw error;
    }
  }
  throw new Error("写入澄清轮次失败");
}

function isUniqueTurnIndexConflict(error: unknown) {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && (error as { code?: unknown }).code === "P2002";
}

function buildClarificationSlotsFromSession(session: Pick<ClarificationSessionRecord, "slots">) {
  const slots = defaultClarificationSlots();
  for (const slot of session.slots) {
    if (!isClarificationSlotDimension(slot.dimension)) continue;
    slots[slot.dimension] = {
      status: slot.status,
      value: toClarificationJsonValue(slot.value),
      confidence: slot.confidence ?? undefined,
      source: slot.source,
      isHardGate: slot.isHardGate,
    };
  }
  return slots;
}

async function upsertClarificationSlot(
  db: ClarificationDbClient,
  sessionId: string,
  dimension: string,
  slot: ClarificationSlotState,
) {
  await db.requirementClarificationSlot.upsert({
    where: { sessionId_dimension: { sessionId, dimension } },
    create: {
      sessionId,
      dimension,
      value: jsonValue(slot.value ?? ""),
      confidence: slot.confidence ?? null,
      source: slot.source ?? "pending",
      status: slot.status as RequirementClarificationSlotStatus,
      isHardGate: Boolean(slot.isHardGate),
    },
    update: {
      value: jsonValue(slot.value ?? ""),
      confidence: slot.confidence ?? null,
      source: slot.source ?? "pending",
      status: slot.status as RequirementClarificationSlotStatus,
      isHardGate: Boolean(slot.isHardGate),
    },
  });
}

async function upsertClarificationSlotSafely(
  db: ClarificationDbClient,
  sessionId: string,
  dimension: string,
  slot: ClarificationSlotState,
  options: { allowConfirmedOverwrite?: boolean } = {},
) {
  const existing = await db.requirementClarificationSlot.findUnique({
    where: { sessionId_dimension: { sessionId, dimension } },
    select: { status: true, confidence: true },
  });
  const isProtected = existing?.status === "CONFIRMED" || existing?.status === "NOT_APPLICABLE";
  if (isProtected && !options.allowConfirmedOverwrite) return;
  if (slot.source === "skipped" && existing && (existing.status !== "MISSING" || existing.confidence !== null)) return;
  if (existing && existing.confidence !== null && slot.confidence !== null && slot.confidence !== undefined && existing.confidence > slot.confidence) return;
  await upsertClarificationSlot(db, sessionId, dimension, slot);
}

async function updateSessionStatusAfterTurn(
  db: ClarificationDbClient,
  id: string,
  currentStatus: string,
  nextStatus: RequirementClarificationSessionStatus,
) {
  if (isTerminalSessionStatus(currentStatus)) return;
  await db.requirementClarificationSession.updateMany({
    where: {
      id,
      sessionStatus: {
        notIn: ["PRD_DRAFT_CREATED", "ARCHIVED"] as RequirementClarificationSessionStatus[],
      },
    },
    data: { sessionStatus: nextStatus },
  });
}

async function refreshSessionReadinessAfterTurn(id: string) {
  const refreshed = await refreshSessionReadiness(id);
  if (!refreshed) return null;

  const sessionStatus = sessionStatusAfterTurn(refreshed.readinessStatus, refreshed.sessionStatus);
  if (sessionStatus === refreshed.sessionStatus) return refreshed;

  const db = await getDb();
  await db.requirementClarificationSession.updateMany({
    where: {
      id,
      sessionStatus: {
        notIn: ["PRD_DRAFT_CREATED", "ARCHIVED"] as RequirementClarificationSessionStatus[],
      },
    },
    data: { sessionStatus: sessionStatus as RequirementClarificationSessionStatus },
  });
  return readClarificationSession(id);
}

function sessionStatusAfterTurn(readinessStatus: string, currentStatus: string) {
  if (isTerminalSessionStatus(currentStatus)) {
    return currentStatus;
  }
  if (readinessStatus === "READY_FOR_SYNTHESIS" || readinessStatus === "READY_FOR_PRD") {
    return "SYNTHESIZING";
  }
  return "ASKING";
}

function isTerminalSessionStatus(status: string) {
  return status === "PRD_DRAFT_CREATED" || status === "ARCHIVED";
}

function latestAssistantQuestionDimension(session: Pick<ClarificationSessionRecord, "turns">) {
  const latestAssistantTurn = [...session.turns].reverse().find((turn) => turn.role === "ASSISTANT" && turn.questionDimension);
  return latestAssistantTurn?.questionDimension && isClarificationSlotDimension(latestAssistantTurn.questionDimension)
    ? latestAssistantTurn.questionDimension
    : null;
}

async function validateClarificationProjectScope(
  db: DbClient,
  input: CreateClarificationSessionInput,
) {
  const selectedSegmentIds = uniqueStrings(input.selectedUserSegmentIds);
  const selectedProfileIds = uniqueStrings(input.selectedUserProfileIds);
  const selectedModelIds = uniqueStrings(input.selectedSegmentationModelIds);
  const [requirement, analysis, segmentCount, profileCount, modelCount] = await Promise.all([
    input.requirementId
      ? db.requirement.findFirst({
        where: { id: input.requirementId, projectId: input.projectId },
        select: { id: true },
      })
      : Promise.resolve(null),
    input.analysisId
      ? db.requirementAnalysis.findFirst({
        where: { id: input.analysisId, projectId: input.projectId },
        select: { id: true },
      })
      : Promise.resolve(null),
    selectedSegmentIds.length
      ? db.userSegment.count({ where: { id: { in: selectedSegmentIds }, projectId: input.projectId } })
      : Promise.resolve(0),
    selectedProfileIds.length
      ? db.userProfile.count({ where: { id: { in: selectedProfileIds }, projectId: input.projectId } })
      : Promise.resolve(0),
    selectedModelIds.length
      ? db.segmentationModel.count({ where: { id: { in: selectedModelIds }, projectId: input.projectId } })
      : Promise.resolve(0),
  ]);

  if (input.requirementId && !requirement) await throwApiError("关联需求不属于当前项目");
  if (input.analysisId && !analysis) await throwApiError("关联需求分析不属于当前项目");
  if (segmentCount !== selectedSegmentIds.length) await throwApiError("选择的用户群不属于当前项目");
  if (profileCount !== selectedProfileIds.length) await throwApiError("选择的用户画像不属于当前项目");
  if (modelCount !== selectedModelIds.length) await throwApiError("选择的分层模型不属于当前项目");
}

function jsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function toClarificationJsonValue(value: unknown): JsonValue | undefined {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}

function jsonObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function isClarificationSlotDimension(value: string): value is ClarificationSlotDimension {
  return Object.prototype.hasOwnProperty.call(clarificationSlotLabels, value);
}

async function throwApiError(message: string, status?: number): Promise<never> {
  const { ApiError } = await import("@/lib/api");
  throw new ApiError(message, status);
}

function isBlockingGate(dimension: ClarificationSlotDimension) {
  return hardGateSet.has(dimension) || prdGateSet.has(dimension);
}

function hasManualContext(value: string | null | undefined) {
  return Boolean(value?.trim());
}

function hasAnyValuedSlot(slots: ClarificationSlots) {
  return allSlotDimensions.some((dimension) => {
    const slot = slots[dimension];
    return hasSlotValue(slot?.value) && slot.status !== "MISSING";
  });
}

function hasSlotValue(value: JsonValue | undefined) {
  if (typeof value === "string") return Boolean(value.trim());
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") return Object.keys(value).length > 0;
  return value !== null && value !== undefined;
}

function isAtLeastPartial(slot: ClarificationSlotState | undefined) {
  return slot?.status === "PARTIAL" || slot?.status === "CONFIRMED" || slot?.status === "NOT_APPLICABLE";
}

function isConfirmedOrNotApplicable(slot: ClarificationSlotState | undefined) {
  return slot?.status === "CONFIRMED" || slot?.status === "NOT_APPLICABLE";
}

function isInsufficientForFallback(slot: ClarificationSlotState | undefined, readinessStatus: ClarificationReadinessStatus) {
  if (readinessStatus === "READY_FOR_SYNTHESIS") return !isConfirmedOrNotApplicable(slot);
  return !isAtLeastPartial(slot);
}

function selectFallbackDimension(slots: ClarificationSlots, readinessStatus: ClarificationReadinessStatus) {
  if (readinessStatus === "NEEDS_EVIDENCE" && !isAtLeastPartial(slots.evidenceLedger)) return "evidenceLedger";
  if (readinessStatus === "NEEDS_CLARIFICATION") {
    const hardGateGap = fallbackQuestionDimensions.find((dimension) => hardGateSet.has(dimension) && !isAtLeastPartial(slots[dimension]));
    if (hardGateGap) return hardGateGap;
  }
  if (readinessStatus === "READY_FOR_SYNTHESIS") {
    const prdGateGap = fallbackQuestionDimensions.find((dimension) => prdGateSet.has(dimension) && !isConfirmedOrNotApplicable(slots[dimension]));
    if (prdGateGap) return prdGateGap;
  }
  return fallbackQuestionDimensions.find((candidate) => isInsufficientForFallback(slots[candidate], readinessStatus)) ?? "businessGoal";
}

function isUnresolvedBlockingConflict(conflict: ClarificationConflict) {
  return conflict.conflictLevel === "BLOCKING" && !conflict.resolvedAt;
}

function calculateScore(slots: ClarificationSlots) {
  const scorableSlots = allSlotDimensions
    .map((dimension) => slots[dimension])
    .filter((slot) => slot?.status !== "NOT_APPLICABLE");
  if (!scorableSlots.length) return 0;
  const total = scorableSlots.reduce((sum, slot) => sum + slotScore(slot), 0);
  return Number((total / scorableSlots.length).toFixed(2));
}

function slotScore(slot: ClarificationSlotState | undefined) {
  if (slot?.status === "CONFIRMED") return 1;
  if (slot?.status === "PARTIAL") return 0.5;
  return 0;
}

function cloneSlots(slots: ClarificationSlots): ClarificationSlots {
  return allSlotDimensions.reduce((cloned, dimension) => {
    cloned[dimension] = { ...slots[dimension] };
    return cloned;
  }, {} as ClarificationSlots);
}

function uniqueTags(tags: string[]) {
  return [...new Set(tags.filter(Boolean))];
}
