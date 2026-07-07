import assert from "node:assert/strict";
import * as clarification from "../src/lib/requirement-clarification.ts";
import {
  calculateClarificationReadiness,
  clarificationSlotLabels,
  defaultClarificationSlots,
  generateFallbackQuestions,
  markSkippedQuestion,
  canHandoffToPrd,
  buildPrdSourceRefs,
  canSynthesizeClarificationArtifact,
} from "../src/lib/requirement-clarification.ts";

const baseSlots = defaultClarificationSlots();
const gateDimensions = ["originalNeed", "businessGoal", "targetUsers", "evidenceLedger", "opportunitySpace", "featureScope", "businessRules", "metricsAcceptance", "riskCompliance"];
const confirmedSlots = Object.fromEntries(Object.keys(clarificationSlotLabels).map((dimension) => [
  dimension,
  { status: "CONFIRMED", value: `${dimension}-value`, isHardGate: gateDimensions.includes(dimension) },
]));

assert.equal(Object.keys(clarificationSlotLabels).length, 13);
assert.deepEqual(Object.keys(baseSlots), Object.keys(clarificationSlotLabels));
for (const dimension of gateDimensions) assert.equal(baseSlots[dimension].isHardGate, true);
for (const dimension of Object.keys(baseSlots).filter((key) => !gateDimensions.includes(key))) {
  assert.equal(baseSlots[dimension].isHardGate, false);
}

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "",
    slots: baseSlots,
    conflicts: [],
    riskTags: [],
  }).status,
  "NEEDS_CONTEXT",
);

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "",
    hasContext: true,
    slots: baseSlots,
    conflicts: [],
    riskTags: [],
  }).status,
  "NEEDS_EVIDENCE",
);

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "",
    slots: baseSlots,
    conflicts: [{ conflictLevel: "BLOCKING", resolvedAt: null }],
    riskTags: [],
  }).status,
  "BLOCKED_BY_CONFLICT",
);

assert.deepEqual(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "已有手工上下文。",
    slots: {
      ...baseSlots,
      evidenceLedger: { status: "PARTIAL", value: "运营观察", isHardGate: true },
    },
    conflicts: [],
    riskTags: ["knowledge_not_checked", "blocking_conflict", "manual_risk"],
  }).riskTags,
  ["manual_risk"],
);

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: false,
    manualContext: "老板要求先评估勋章系统对内容生产的影响。",
    slots: {
      ...baseSlots,
      originalNeed: { status: "PARTIAL", value: "勋章系统", isHardGate: true },
      businessGoal: { status: "PARTIAL", value: "提升内容生产", isHardGate: true },
      targetUsers: { status: "PARTIAL", value: "内容创作者", isHardGate: true },
      evidenceLedger: { status: "PARTIAL", value: "老板观点，缺用户证据", isHardGate: true },
      opportunitySpace: { status: "PARTIAL", value: "激励发帖评论", isHardGate: true },
      featureScope: { status: "PARTIAL", value: "P0 只做发帖评论勋章", isHardGate: true },
    },
    conflicts: [],
    riskTags: [],
  }).riskTags.includes("knowledge_not_checked"),
  true,
);

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "已经补齐硬门槛，但 PRD 门槛还需要确认。",
    slots: {
      ...baseSlots,
      originalNeed: { status: "PARTIAL", value: "勋章系统", isHardGate: true },
      businessGoal: { status: "PARTIAL", value: "提升活跃", isHardGate: true },
      targetUsers: { status: "PARTIAL", value: "活跃用户", isHardGate: true },
      evidenceLedger: { status: "PARTIAL", value: "运营观察", isHardGate: true },
      opportunitySpace: { status: "PARTIAL", value: "激励互动", isHardGate: true },
      featureScope: { status: "PARTIAL", value: "MVP", isHardGate: true },
    },
    conflicts: [],
    riskTags: [],
  }).status,
  "READY_FOR_SYNTHESIS",
);

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "所有 PRD 门槛已确认。",
    slots: confirmedSlots,
    conflicts: [],
    riskTags: [],
  }).status,
  "READY_FOR_PRD",
);

assert.equal(
  calculateClarificationReadiness({
    useKnowledgeContext: true,
    manualContext: "已有积分系统规则可能冲突。",
    slots: {
      ...baseSlots,
      originalNeed: { status: "PARTIAL", value: "勋章系统", isHardGate: true },
      businessGoal: { status: "PARTIAL", value: "提升活跃", isHardGate: true },
      targetUsers: { status: "PARTIAL", value: "活跃用户", isHardGate: true },
      evidenceLedger: { status: "PARTIAL", value: "运营观察", isHardGate: true },
      opportunitySpace: { status: "PARTIAL", value: "激励互动", isHardGate: true },
      featureScope: { status: "PARTIAL", value: "MVP", isHardGate: true },
    },
    conflicts: [{ conflictLevel: "BLOCKING", resolvedAt: null }],
    riskTags: [],
  }).status,
  "BLOCKED_BY_CONFLICT",
);

assert.equal(
  generateFallbackQuestions({
    slots: baseSlots,
    readinessStatus: "NEEDS_CONTEXT",
    riskTags: [],
  }).questions[0].dimension,
  "businessGoal",
);

assert.deepEqual(
  generateFallbackQuestions({
    slots: baseSlots,
    readinessStatus: "NEEDS_CONTEXT",
    riskTags: [],
  }).questions[0],
  {
    id: "fallback-businessGoal",
    dimension: "businessGoal",
    question: "请补充「商业目标」：当前已知信息是什么，还有哪些不确定点？",
    why: "「商业目标」会影响需求澄清能否进入 PRD 交接。",
    helpText: "商业目标是这个需求希望推动的业务结果，例如收入、转化、留存、活跃、降本或风控。可以先写方向，不需要一开始就有完整指标。",
    answerType: "single_choice_with_note",
    options: ["提升收入/营收", "提升付费转化", "提升留存/活跃", "降低成本", "降低风险", "还不确定，先记录假设"],
    blocksPrdUntilAnswered: true,
  },
);

assert.equal(
  generateFallbackQuestions({
    slots: {
      ...baseSlots,
      evidenceLedger: { status: "MISSING", value: "", isHardGate: true },
    },
    readinessStatus: "NEEDS_EVIDENCE",
    riskTags: [],
  }).questions[0].helpText.includes("用户原话"),
  true,
);

assert.equal(
  clarification.extractSlotsFromAnswer("赚钱").businessGoal?.status,
  "PARTIAL",
);

assert.equal(
  clarification.assessAnswerRelevance({
    content: "为了赚钱",
    latestQuestionDimension: "businessGoal",
    extractedDimensions: [],
  }).relevant,
  true,
);

assert.deepEqual(
  Object.keys(generateFallbackQuestions({
    slots: baseSlots,
    readinessStatus: "NEEDS_CONTEXT",
    riskTags: [],
  })),
  ["roundGoal", "questions", "expectedSlotUpdates", "fallbackIfSkipped"],
);

assert.equal(
  generateFallbackQuestions({
    slots: baseSlots,
    readinessStatus: "NEEDS_CONTEXT",
    riskTags: [],
  }).questions[0].id,
  "fallback-businessGoal",
);

assert.equal(
  generateFallbackQuestions({
    slots: { ...confirmedSlots, originalNeed: { status: "MISSING", value: "", isHardGate: true } },
    readinessStatus: "NEEDS_CLARIFICATION",
    riskTags: [],
  }).questions[0].dimension,
  "originalNeed",
);

assert.equal(
  generateFallbackQuestions({
    slots: { ...confirmedSlots, opportunitySpace: { status: "MISSING", value: "", isHardGate: true } },
    readinessStatus: "NEEDS_CLARIFICATION",
    riskTags: [],
  }).questions[0].dimension,
  "opportunitySpace",
);

assert.equal(
  generateFallbackQuestions({
    slots: { ...confirmedSlots, riskCompliance: { status: "MISSING", value: "", isHardGate: true } },
    readinessStatus: "READY_FOR_SYNTHESIS",
    riskTags: [],
  }).questions[0].dimension,
  "riskCompliance",
);

assert.equal(
  generateFallbackQuestions({
    slots: {
      ...baseSlots,
      originalNeed: { status: "PARTIAL", value: "勋章系统", isHardGate: true },
    },
    readinessStatus: "NEEDS_EVIDENCE",
    riskTags: [],
  }).questions[0].dimension,
  "evidenceLedger",
);

const skipped = markSkippedQuestion(baseSlots, {
  dimension: "businessGoal",
  reason: "暂时没有目标",
});
assert.equal(skipped.businessGoal.status, "MISSING");
assert.equal(skipped.businessGoal.source, "skipped");
assert.equal(skipped.businessGoal.value, "skippedReason: 暂时没有目标");

const confidenceSlots = {
  ...confirmedSlots,
  businessGoal: { status: "CONFIRMED", value: "提升活跃", confidence: 0.9, isHardGate: true },
};
const skippedWithConfidence = markSkippedQuestion(confidenceSlots, {
  dimension: "businessGoal",
  reason: "先不确定目标",
});
assert.equal(skippedWithConfidence.businessGoal.confidence, null);
assert.equal(confidenceSlots.businessGoal.confidence, 0.9);

assert.equal(
  canHandoffToPrd({ readinessStatus: "NEEDS_EVIDENCE" }).allowed,
  false,
);
assert.equal(
  canHandoffToPrd({ readinessStatus: "READY_FOR_PRD" }).allowed,
  true,
);
assert.equal(
  canHandoffToPrd({ readinessStatus: "READY_FOR_PRD", sessionStatus: "PRD_DRAFT_CREATED" }).allowed,
  false,
);
assert.equal(
  canHandoffToPrd({ readinessStatus: "READY_FOR_PRD", sessionStatus: "ARCHIVED" }).allowed,
  false,
);
assert.equal(
  canHandoffToPrd({ readinessStatus: "READY_FOR_PRD", hasUnresolvedBlockingConflicts: true }).allowed,
  false,
);
assert.equal(
  canHandoffToPrd({ readinessStatus: "READY_FOR_PRD", computedReadinessStatus: "READY_FOR_SYNTHESIS" }).allowed,
  false,
);
assert.equal(typeof clarification.canSynthesizeDecisionPackage, "function");
assert.equal(typeof clarification.readinessForConfirmedDecision, "function");
assert.equal(
  clarification.canSynthesizeDecisionPackage({ readinessStatus: "NEEDS_EVIDENCE" }).allowed,
  false,
);
assert.equal(
  clarification.canSynthesizeDecisionPackage({ readinessStatus: "READY_FOR_SYNTHESIS" }).allowed,
  true,
);
assert.equal(
  clarification.canSynthesizeDecisionPackage({
    readinessStatus: "READY_FOR_PRD",
    computedReadinessStatus: "BLOCKED_BY_CONFLICT",
    hasUnresolvedBlockingConflicts: true,
  }).allowed,
  false,
);
assert.equal(
  clarification.canSynthesizeDecisionPackage({ readinessStatus: "READY_FOR_PRD", sessionStatus: "ARCHIVED" }).allowed,
  false,
);
assert.equal(typeof canSynthesizeClarificationArtifact, "function");
assert.equal(
  canSynthesizeClarificationArtifact({
    kind: "feature_design",
    readinessStatus: "NEEDS_EVIDENCE",
    computedReadinessStatus: "NEEDS_EVIDENCE",
  }).allowed,
  false,
);
assert.equal(
  canSynthesizeClarificationArtifact({
    kind: "feature_design",
    readinessStatus: "READY_FOR_SYNTHESIS",
    computedReadinessStatus: "READY_FOR_SYNTHESIS",
  }).allowed,
  true,
);
assert.equal(
  canSynthesizeClarificationArtifact({
    kind: "prd_input",
    readinessStatus: "READY_FOR_SYNTHESIS",
    computedReadinessStatus: "READY_FOR_SYNTHESIS",
  }).allowed,
  false,
);
assert.equal(
  canSynthesizeClarificationArtifact({
    kind: "prd_input",
    readinessStatus: "READY_FOR_PRD",
    computedReadinessStatus: "READY_FOR_PRD",
  }).allowed,
  true,
);
assert.equal(
  canSynthesizeClarificationArtifact({
    kind: "experiment_plan",
    readinessStatus: "NEEDS_CLARIFICATION",
    computedReadinessStatus: "NEEDS_CLARIFICATION",
    hasUnresolvedBlockingConflicts: true,
  }).allowed,
  false,
);
assert.equal(
  clarification.readinessForConfirmedDecision({
    decision: "DO",
    currentReadinessStatus: "READY_FOR_SYNTHESIS",
    computedReadinessStatus: "READY_FOR_SYNTHESIS",
  }),
  "READY_FOR_SYNTHESIS",
);
assert.equal(
  clarification.readinessForConfirmedDecision({
    decision: "DO",
    currentReadinessStatus: "READY_FOR_PRD",
    computedReadinessStatus: "READY_FOR_PRD",
  }),
  "READY_FOR_PRD",
);
assert.equal(
  clarification.readinessForConfirmedDecision({
    decision: "DO",
    currentReadinessStatus: "READY_FOR_PRD",
    computedReadinessStatus: "READY_FOR_SYNTHESIS",
  }),
  "READY_FOR_SYNTHESIS",
);

assert.deepEqual(
  buildPrdSourceRefs({
    sessionId: "session-1",
    turnIds: ["turn-1"],
    sourceIds: ["source-1"],
    slotDimensions: ["businessGoal"],
  }),
  [{ type: "clarification_session", id: "session-1" }, { type: "clarification_turn", id: "turn-1" }, { type: "clarification_source", id: "source-1" }, { type: "clarification_slot", id: "businessGoal" }],
);

const initialWorkflow = clarification.defaultClarificationWorkflowState({
  projectId: "project-1",
  sessionId: "session-1",
});
assert.equal(initialWorkflow.memoryScope.projectId, "project-1");
assert.equal(initialWorkflow.phase, "NEED_ANALYSIS");
assert.equal(initialWorkflow.needAnalysis.status, "IN_PROGRESS");
assert.equal(initialWorkflow.functionDesign.status, "NOT_STARTED");

const needReview = clarification.buildNeedAnalysisReview({
  slots: {
    ...confirmedSlots,
    featureScope: { status: "MISSING", value: "", isHardGate: true },
    businessRules: { status: "MISSING", value: "", isHardGate: true },
  },
  unresolvedConflicts: [],
  unclearItems: [{ id: "unclear-1", text: "证据样本量不清楚", source: "answer" }],
});
assert.equal(needReview.title, "需求分析确认问卷");
assert.equal(needReview.sections.some((section) => section.key === "featureScope"), false);
assert.equal(needReview.sections.some((section) => section.key === "businessRules"), false);
assert.equal(needReview.unclearItems.length, 1);

const tree = clarification.generateFunctionDesignRouteTree({
  needAnalysisRecord: {
    goal: "提升新用户 7 日留存",
    targetUsers: "注册 7 天内的新用户",
    opportunity: "缺少阶段性反馈和持续激励",
  },
});
assert.equal(tree.confirmed, false);
assert.equal(tree.routes[0].kind, "OBJECT_STATE");
assert.equal(tree.routes[1].kind, "CORE_VALUE");
assert.equal(tree.routes.some((route) => route.status === "DEFERRED"), true);

const preflight = clarification.preflightRouteTreeChange(tree, {
  action: "MOVE_TO_FOLLOW_UP",
  routeId: tree.routes.find((route) => route.kind === "OPERATIONS_ADMIN").id,
  reason: "P0 不做后台配置",
});
assert.equal(preflight.requiresUserConfirmation, true);
assert.ok(preflight.impacts.some((impact) => impact.includes("P0")));

const changedTree = clarification.applyRouteTreeChange(tree, {
  action: "MOVE_TO_FOLLOW_UP",
  routeId: tree.routes.find((route) => route.kind === "OPERATIONS_ADMIN").id,
  reason: "P0 不做后台配置",
});
assert.equal(changedTree.followUpPlans.length, 1);
assert.equal(changedTree.followUpPlans[0].reason, "P0 不做后台配置");

const conversationalQuestion = clarification.generateConversationalQuestion({
  workflowState: initialWorkflow,
  slots: baseSlots,
  readinessStatus: "NEEDS_CONTEXT",
  riskTags: [],
});
assert.equal(conversationalQuestion.questions.length, 1);
assert.equal(conversationalQuestion.questions[0].dimension, "businessGoal");
assert.equal(conversationalQuestion.mode, "NEED_ANALYSIS");

const blockedByReviewQuestion = clarification.generateConversationalQuestion({
  workflowState: { ...initialWorkflow, phase: "NEED_ANALYSIS_REVIEW", needAnalysis: { ...initialWorkflow.needAnalysis, status: "REVIEW_READY" } },
  slots: confirmedSlots,
  readinessStatus: "READY_FOR_SYNTHESIS",
  riskTags: [],
});
assert.equal(blockedByReviewQuestion.mode, "REVIEW_REQUIRED");
assert.equal(blockedByReviewQuestion.questions.length, 0);

const relevance = clarification.assessAnswerRelevance({
  content: "我们下周可能要改首页 Banner。",
  latestQuestionDimension: "businessGoal",
  extractedDimensions: [],
});
assert.equal(relevance.relevant, false);
assert.equal(relevance.suggestedAction, "CONFIRM_AS_BACKGROUND");

const originalNeedRelevance = clarification.assessAnswerRelevance({
  content: "Badge loop",
  latestQuestionDimension: "originalNeed",
  extractedDimensions: [],
});
assert.equal(originalNeedRelevance.relevant, true);
assert.equal(originalNeedRelevance.suggestedAction, "APPLY_TO_CURRENT_QUESTION");

const initialMessage = "我想做一个会员勋章体系，用来提升创作者发布活跃。\n现在只有一个模糊想法。";
assert.equal(
  clarification.deriveClarificationTitleFromInitialMessage(initialMessage),
  "我想做一个会员勋章体系，用来提升创作者发布活跃",
);
assert.deepEqual(
  clarification.createInitialOriginalNeedSlot(initialMessage),
  {
    status: "PARTIAL",
    value: initialMessage,
    source: "initial_user_message",
    confidence: 0.7,
    isHardGate: true,
  },
);

console.log(JSON.stringify({ passed: ["readiness", "fallback-questions", "skip", "prd-guard", "source-refs", "agent-start"] }, null, 2));
