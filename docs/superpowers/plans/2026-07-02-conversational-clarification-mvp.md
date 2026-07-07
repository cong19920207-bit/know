# Conversational Clarification MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a testable MVP for conversational requirement clarification: full Phase 1 need analysis, a visible Phase 2 function-design decision tree, and no formal Phase 3 PRD generation changes yet.

**Architecture:** Extend the existing requirement clarification domain instead of rebuilding it. Store project-scoped agent working memory in `RequirementClarificationSession.workflowState`, keep deterministic rule helpers in `src/lib/requirement-clarification.ts`, expose small Next route handlers for review and route-tree actions, and move the UX from the current modal into an independent chat-first page with a right-side decision-tree panel.

**Tech Stack:** Next.js 16 route handlers and app routes, React 19 client components, Prisma 7 with MySQL/MariaDB JSON column, existing Node script tests, existing `npm run lint`, existing clarification API scripts.

---

## Execution Scope

Implement only MVP 1:

- Phase 1 need analysis conversation, off-topic handling, conflict marking, review questionnaire, and confirmed need-analysis record.
- Phase 2 entry, initial route-tree draft, route-tree confirmation gate, visible right-side decision tree, one-current-route chat flow, node summary/check validation, route change preflight/review, and follow-up planning records.
- Project-scoped short-term conversation memory, working memory, and confirmed records.

Do not implement in this plan:

- Formal Phase 3 decision package / PRD redesign.
- Cross-project long-term memory.
- Knowledge-base conflict detection.
- Drag/drop decision-tree editing.
- Direct route-tree structure editing in the right panel.

## Current Code Facts

- Existing main UI: `src/app/workbench.tsx`.
- Existing clarification service: `src/lib/requirement-clarification.ts`.
- Existing CSS: `src/app/globals.css`.
- Existing Prisma models already include clarification session, turn, slot, source, conflict, and decision package.
- Existing API routes already include create/list/read, context, questions, answers, skip, slots, conflicts, synthesize, handoff PRD, and extract knowledge.
- Current UX is modal-based: `.clarification-modal` in `workbench.tsx`.
- Current fallback question generation can return multiple questions and still behaves like a question list.
- Current tests:
  - `npm run test:requirement-clarification`
  - `npm run test:requirement-clarification-api`
  - `npm run lint`

## Target File Map

- Modify: `prisma/schema.prisma`  
  Add `workflowState Json?` to `RequirementClarificationSession`.
- Create: `prisma/migrations/20260702090000_conversational_clarification_mvp/migration.sql`  
  Adds the session JSON column.
- Modify: `src/lib/requirement-clarification.ts`  
  Add workflow-state types and pure helpers for phase, memory, review, route tree, and change preflight.
- Modify: `scripts/test-requirement-clarification.mjs`  
  Add pure tests for phase completion, review generation, route tree, route change preflight, and project-scoped memory state.
- Create: `src/app/api/requirement-clarifications/[id]/review/route.ts`  
  Generate or confirm Phase 1 / Phase 2 review questionnaires.
- Create: `src/app/api/requirement-clarifications/[id]/route-tree/route.ts`  
  Generate, confirm, preflight, and apply Phase 2 route-tree actions.
- Modify: `src/app/api/requirement-clarifications/[id]/answers/route.ts`  
  Record conversational answer and return updated session; ensure answer handling updates `workflowState`.
- Modify: `src/app/api/requirement-clarifications/[id]/questions/route.ts`  
  Generate exactly one current question based on workflow state.
- Create: `src/app/clarifications/[id]/page.tsx`  
  Independent page wrapper for a clarification session.
- Create: `src/app/clarifications/[id]/clarification-client.tsx`  
  Chat-first UI, left session list, right memory/decision-tree panel.
- Modify: `src/app/workbench.tsx`  
  Make clarification cards open the independent page; keep create-session entry.
- Modify: `src/app/globals.css`  
  Add page-level clarification layout, chat bubbles, option chips, route tree panel, review panel, and mobile drawer styles.
- Modify: `scripts/test-requirement-clarification-api.mjs`  
  Add API acceptance for review and route-tree endpoints, without testing formal PRD generation as a new flow.

## VibeCoding / Codex Master Prompt

Use this prompt when handing the work to Codex:

```text
You are working in D:\AI\产品流程\knowledge-workbench.

Read and follow:
- docs/superpowers/specs/2026-07-01-conversational-clarification-workflow-prd.md
- docs/superpowers/plans/2026-07-02-conversational-clarification-mvp.md

Implement the plan task by task. Do not redesign Phase 3 PRD generation. Do not add cross-project long-term memory. Do not add drag/drop decision-tree editing. Keep memory scoped to the current app project.

Before each task:
- Read the exact files listed in that task.
- Preserve unrelated user changes.
- Add or update tests first where the task has tests.

After each task:
- Run the listed verification commands.
- Report pass/fail with command output summary.
- Commit only the files from that task if the user explicitly asks for commits; otherwise leave changes unstaged.
```

---

### Task 1: Baseline Safety And Current Behavior

**Files:**
- Read: `docs/superpowers/specs/2026-07-01-conversational-clarification-workflow-prd.md`
- Read: `src/lib/requirement-clarification.ts`
- Read: `src/app/workbench.tsx`
- Read: `scripts/test-requirement-clarification.mjs`
- Read: `scripts/test-requirement-clarification-api.mjs`

- [ ] **Step 1: Inspect git state**

Run:

```powershell
git -c safe.directory='D:/AI/产品流程/knowledge-workbench' -C 'D:\AI\产品流程\knowledge-workbench' status --short
```

Expected: output may include existing untracked docs. Do not delete, reset, or overwrite unrelated files.

- [ ] **Step 2: Run current pure clarification tests**

Run:

```powershell
npm run test:requirement-clarification
```

Expected: existing pure tests pass before changes. If they fail, stop and diagnose before implementing this plan.

- [ ] **Step 3: Run lint baseline**

Run:

```powershell
npm run lint
```

Expected: lint passes, or existing failures are documented with exact files before changes.

- [ ] **Step 4: Record implementation note**

Create a short scratch note in the Codex response, not in repo files:

```text
Baseline:
- test:requirement-clarification: PASS/FAIL
- lint: PASS/FAIL
- existing dirty files relevant to this work:
```

## Codex Task Prompt

```text
Task 1 only. Establish baseline. Do not edit files. Run git status, npm run test:requirement-clarification, and npm run lint. Summarize results and blockers.
```

---

### Task 2: Add Project-Scoped Workflow State Schema

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260702090000_conversational_clarification_mvp/migration.sql`

- [ ] **Step 1: Add `workflowState` to Prisma model**

In `prisma/schema.prisma`, inside `model RequirementClarificationSession`, add this field after `summary`:

```prisma
  workflowState                Json?
```

Expected model excerpt:

```prisma
  riskTags                     Json?
  summary                      String?                                 @db.LongText
  workflowState                Json?
  createdAt                    DateTime                                @default(now())
```

- [ ] **Step 2: Add migration SQL**

Create `prisma/migrations/20260702090000_conversational_clarification_mvp/migration.sql`:

```sql
ALTER TABLE `RequirementClarificationSession`
  ADD COLUMN `workflowState` JSON NULL;
```

- [ ] **Step 3: Generate Prisma client**

Run:

```powershell
npm run db:generate
```

Expected: Prisma client generation succeeds and recognizes `workflowState`.

- [ ] **Step 4: Run pure tests**

Run:

```powershell
npm run test:requirement-clarification
```

Expected: existing tests still pass.

## Codex Task Prompt

```text
Task 2 only. Add RequirementClarificationSession.workflowState Json? and the exact migration SQL from the plan. Run npm run db:generate and npm run test:requirement-clarification. Do not change application logic yet.
```

---

### Task 3: Add Workflow-State Domain Types And Pure Helpers

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Modify: `scripts/test-requirement-clarification.mjs`

**Development target:** The service can represent Phase 1 and Phase 2 working memory without relying on invisible LLM memory.

- [ ] **Step 1: Add failing tests**

Append to `scripts/test-requirement-clarification.mjs`:

```js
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
```

Run:

```powershell
npm run test:requirement-clarification
```

Expected: fails because the new helper functions do not exist.

- [ ] **Step 2: Add exported types**

In `src/lib/requirement-clarification.ts`, after existing `BuildPrdSourceRefsInput`, add:

```ts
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
```

- [ ] **Step 3: Add pure helper implementations**

Add these functions near existing pure helpers:

```ts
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
```

- [ ] **Step 4: Run tests**

Run:

```powershell
npm run test:requirement-clarification
```

Expected: tests pass.

## Codex Task Prompt

```text
Task 3 only. Add workflow-state domain types and pure helpers to src/lib/requirement-clarification.ts. Add the exact tests from the plan first, verify they fail, implement helpers, then verify npm run test:requirement-clarification passes. Keep memory scoped by projectId/sessionId.
```

---

### Task 4: Persist Workflow State In Existing Service

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Modify: `scripts/test-requirement-clarification-api.mjs`

**Development target:** Every session has project-scoped workflow state, and conversational answers update working memory without changing Phase 3 output behavior.

- [ ] **Step 1: Add service helpers**

In `src/lib/requirement-clarification.ts`, add helpers near DB service functions:

```ts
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
```

- [ ] **Step 2: Initialize workflow state when creating a session**

In `createClarificationSession`, after session creation and before return, update `workflowState`:

```ts
await tx.requirementClarificationSession.update({
  where: { id: session.id },
  data: {
    workflowState: jsonValue(defaultClarificationWorkflowState({
      projectId: input.projectId,
      sessionId: session.id,
    })),
  },
});
```

Use the exact variable names in the existing function. If the existing function returns from `db.$transaction`, set `workflowState` inside the same transaction before returning the session.

- [ ] **Step 3: Update answer recording**

In `recordClarificationAnswer`, after `refreshSessionReadinessAfterTurn(id)`, update workflow state:

```ts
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
```

Keep the existing slot extraction behavior. This task does not require LLM relevance detection; it only creates a visible place for unclear items.

- [ ] **Step 4: Add API acceptance checks**

In `scripts/test-requirement-clarification-api.mjs`, after session creation:

```js
assert.equal(session.workflowState.memoryScope.projectId, project.id);
assert.equal(session.workflowState.memoryScope.sessionId, session.id);
assert.equal(session.workflowState.phase, "NEED_ANALYSIS");
```

After the first answer:

```js
assert.equal(firstAnswer.workflowState.memoryScope.projectId, project.id);
assert.ok(["NEED_ANALYSIS", "NEED_ANALYSIS_REVIEW", "NEED_ANALYSIS_CONFIRMED"].includes(firstAnswer.workflowState.phase));
```

- [ ] **Step 5: Run verification**

Run:

```powershell
npm run test:requirement-clarification
```

If dev server and DB are running, run:

```powershell
npm run test:requirement-clarification-api
```

Expected: pure tests pass; API test passes when infrastructure is available.

## Codex Task Prompt

```text
Task 4 only. Persist workflowState for clarification sessions using existing Prisma session model. Initialize workflowState on create, preserve project-scoped memory, and update working memory after answers without changing PRD handoff behavior. Add API assertions for workflowState if the API script is runnable.
```

---

### Task 5: Add Review Questionnaire API

**Files:**
- Create: `src/app/api/requirement-clarifications/[id]/review/route.ts`
- Modify: `src/lib/requirement-clarification.ts`
- Modify: `scripts/test-requirement-clarification-api.mjs`

**Development target:** LLM/system can say “可以生成确认问卷”, but only user confirmation marks the phase complete.

- [ ] **Step 1: Add service functions**

In `src/lib/requirement-clarification.ts`, export:

```ts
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
```

Also add `buildFunctionDesignReviewFromState`:

```ts
export function buildFunctionDesignReviewFromState(state: ClarificationWorkflowState): ClarificationReviewQuestionnaire {
  const tree = state.functionDesign.routeTree;
  return {
    title: "功能设计确认问卷",
    phase: "FUNCTION_DESIGN",
    sections: [
      {
        key: "routeTree",
        label: "路线树",
        value: tree ? jsonValue(tree.routes.map((route) => ({ title: route.title, status: route.status }))) : [],
        status: tree?.confirmed ? "CONFIRMED" : "PARTIAL",
      },
      {
        key: "followUpPlans",
        label: "后续规划",
        value: tree ? jsonValue(tree.followUpPlans) : [],
        status: tree?.followUpPlans.length ? "PARTIAL" : "CONFIRMED",
      },
    ],
    conflicts: [],
    unclearItems: [],
  };
}
```

- [ ] **Step 2: Add route handler**

Create `src/app/api/requirement-clarifications/[id]/review/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { confirmClarificationReview, generateClarificationReview } from "@/lib/requirement-clarification";
import { ApiError, jsonError } from "@/lib/http";

function parsePhase(value: unknown) {
  if (value === "FUNCTION_DESIGN") return "FUNCTION_DESIGN" as const;
  return "NEED_ANALYSIS" as const;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const phase = parsePhase(body.phase);
    const action = body.action === "confirm" ? "confirm" : "generate";
    const result = action === "confirm"
      ? await confirmClarificationReview(id, phase, body.record ?? body.review ?? {})
      : await generateClarificationReview(id, phase);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 3: Update API test**

In `scripts/test-requirement-clarification-api.mjs`, after the first answer, add:

```js
const needReview = await request(`/api/requirement-clarifications/${session.id}/review`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({ phase: "NEED_ANALYSIS", action: "generate" }),
});
assert.equal(needReview.review.title, "需求分析确认问卷");
assert.equal(needReview.session.workflowState.phase, "NEED_ANALYSIS_REVIEW");

const confirmedNeed = await request(`/api/requirement-clarifications/${session.id}/review`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({ phase: "NEED_ANALYSIS", action: "confirm", record: needReview.review }),
});
assert.equal(confirmedNeed.session.workflowState.phase, "NEED_ANALYSIS_CONFIRMED");
```

- [ ] **Step 4: Run verification**

Run:

```powershell
npm run test:requirement-clarification
```

If dev server and DB are running:

```powershell
npm run test:requirement-clarification-api
```

## Codex Task Prompt

```text
Task 5 only. Add the review API and service functions. The key rule: LLM/system can generate a review, but phase completion only happens after POST action=confirm. Do not create PRD output here.
```

---

### Task 6: Add Route Tree API

**Files:**
- Create: `src/app/api/requirement-clarifications/[id]/route-tree/route.ts`
- Modify: `src/lib/requirement-clarification.ts`
- Modify: `scripts/test-requirement-clarification-api.mjs`

**Development target:** Phase 2 starts with a visible route-tree draft that users confirm before route-level questioning.

- [ ] **Step 1: Add service functions**

In `src/lib/requirement-clarification.ts`, export:

```ts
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
```

- [ ] **Step 2: Add route handler**

Create `src/app/api/requirement-clarifications/[id]/route-tree/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import {
  applyClarificationRouteTreeChange,
  confirmClarificationRouteTree,
  generateClarificationRouteTree,
  preflightClarificationRouteTreeChange,
} from "@/lib/requirement-clarification";
import { ApiError, jsonError } from "@/lib/http";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const action = String(body.action ?? "generate");
    const result =
      action === "confirm" ? await confirmClarificationRouteTree(id) :
      action === "preflight-change" ? await preflightClarificationRouteTreeChange(id, body.change) :
      action === "apply-change" ? await applyClarificationRouteTreeChange(id, body.change) :
      await generateClarificationRouteTree(id);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 3: Update API test**

After `confirmedNeed`, add:

```js
const routeTreeDraft = await request(`/api/requirement-clarifications/${session.id}/route-tree`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({ action: "generate" }),
});
assert.equal(routeTreeDraft.routeTree.confirmed, false);
assert.ok(routeTreeDraft.routeTree.routes.length >= 4);

const routeTreeConfirmed = await request(`/api/requirement-clarifications/${session.id}/route-tree`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({ action: "confirm" }),
});
assert.equal(routeTreeConfirmed.routeTree.confirmed, true);

const operationsRoute = routeTreeConfirmed.routeTree.routes.find((route) => route.kind === "OPERATIONS_ADMIN");
const preflight = await request(`/api/requirement-clarifications/${session.id}/route-tree`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({
    action: "preflight-change",
    change: { action: "MOVE_TO_FOLLOW_UP", routeId: operationsRoute.id, reason: "P0 不做后台配置" },
  }),
});
assert.equal(preflight.preflight.requiresUserConfirmation, true);

const applied = await request(`/api/requirement-clarifications/${session.id}/route-tree`, {
  method: "POST",
  headers: jsonHeaders,
  body: JSON.stringify({
    action: "apply-change",
    change: { action: "MOVE_TO_FOLLOW_UP", routeId: operationsRoute.id, reason: "P0 不做后台配置" },
  }),
});
assert.equal(applied.routeTree.followUpPlans.length, 1);
```

- [ ] **Step 4: Run verification**

Run:

```powershell
npm run test:requirement-clarification
```

If dev server and DB are running:

```powershell
npm run test:requirement-clarification-api
```

## Codex Task Prompt

```text
Task 6 only. Add the route-tree API. The tree must be generated from confirmed Phase 1 state, confirmed by the user before route questioning, and changed only through preflight + apply. Do not add drag/drop UI or direct tree editing.
```

---

### Task 7: Make Question Generation Conversational

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Modify: `src/app/api/requirement-clarifications/[id]/questions/route.ts`
- Modify: `scripts/test-requirement-clarification.mjs`

**Development target:** The backend returns one current question at a time and respects phase gates.

- [ ] **Step 1: Add pure test for one-question behavior**

Append:

```js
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
```

- [ ] **Step 2: Add helper**

In `src/lib/requirement-clarification.ts`:

```ts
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
```

- [ ] **Step 3: Update `generateClarificationQuestions`**

In existing `generateClarificationQuestions`, replace `generateFallbackQuestions(...)` with:

```ts
const payload = generateConversationalQuestion({
  workflowState: parseWorkflowState(session),
  slots: buildClarificationSlotsFromSession(session),
  readinessStatus: session.readinessStatus as ClarificationReadinessStatus,
  riskTags: jsonStringArray(session.riskTags),
});
```

If `payload.questions.length === 0`, still create an assistant turn with the payload so the UI can explain why questioning is paused.

- [ ] **Step 4: Run verification**

Run:

```powershell
npm run test:requirement-clarification
```

## Codex Task Prompt

```text
Task 7 only. Make question generation conversational: exactly one current question when allowed, and explicit pause payloads when review or route-tree confirmation is required. Preserve existing route handler shape.
```

---

### Task 8: Build Independent Clarification Page

**Files:**
- Create: `src/app/clarifications/[id]/page.tsx`
- Create: `src/app/clarifications/[id]/clarification-client.tsx`
- Modify: `src/app/workbench.tsx`
- Modify: `src/app/globals.css`

**Development target:** Opening a clarification session navigates to a page, not a modal.

- [ ] **Step 1: Create page wrapper**

Create `src/app/clarifications/[id]/page.tsx`:

```tsx
import ClarificationClient from "./clarification-client";

export default async function ClarificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClarificationClient sessionId={id} />;
}
```

- [ ] **Step 2: Create client skeleton**

Create `src/app/clarifications/[id]/clarification-client.tsx`:

```tsx
"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, GitBranch, HelpCircle, ListTree, Send, Sparkles } from "lucide-react";

type Row = Record<string, any>;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `${response.status} ${response.statusText}`);
  return data;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function parseAssistantPayload(turn: Row | undefined) {
  if (!turn?.content || turn.role !== "ASSISTANT") return null;
  try { return JSON.parse(turn.content); } catch { return null; }
}

export default function ClarificationClient({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<Row | null>(null);
  const [sessions, setSessions] = useState<Row[]>([]);
  const [draft, setDraft] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [treeOpen, setTreeOpen] = useState(false);

  const assistantPayload = useMemo(() => {
    const assistant = [...(session?.turns ?? [])].reverse().find((turn: Row) => turn.role === "ASSISTANT");
    return parseAssistantPayload(assistant);
  }, [session]);

  const routeTree = session?.workflowState?.functionDesign?.routeTree;

  const refresh = async () => {
    const next = await api<Row>(`/api/requirement-clarifications/${sessionId}`);
    setSession(next);
    if (next.projectId) {
      const list = await api<Row[]>(`/api/projects/${next.projectId}/requirement-clarifications`);
      setSessions(list);
    }
  };

  useEffect(() => { void refresh(); }, [sessionId]);

  const postSessionAction = async (url: string, body?: unknown) => {
    const result = await api<Row>(url, body === undefined ? { method: "POST" } : json(body));
    setSession(result.session ?? result);
    return result;
  };

  const submitAnswer = async (event: FormEvent) => {
    event.preventDefault();
    const content = [selectedOptions.join("；"), draft.trim()].filter(Boolean).join("\n");
    if (!content.trim()) return;
    await postSessionAction(`/api/requirement-clarifications/${sessionId}/answers`, { content });
    setDraft("");
    setSelectedOptions([]);
    await postSessionAction(`/api/requirement-clarifications/${sessionId}/questions`);
  };

  if (!session) return <main className="clarification-shell"><p>加载中...</p></main>;

  return <main className="clarification-shell">
    <aside className="clarification-session-list">
      <a className="quiet-link" href="/"><ArrowLeft size={16}/>返回工作台</a>
      <h2>需求澄清</h2>
      {sessions.map((item) => <a key={item.id} className={item.id === sessionId ? "active" : ""} href={`/clarifications/${item.id}`}>
        <b>{item.title}</b>
        <small>{item.sessionStatus} · {Math.round((item.readinessScore ?? 0) * 100)}%</small>
      </a>)}
    </aside>

    <section className="clarification-chat-panel">
      <header className="clarification-page-header">
        <div>
          <small>{session.workflowState?.phase ?? "NEED_ANALYSIS"}</small>
          <h1>{session.title}</h1>
        </div>
        <div className="clarification-header-actions">
          <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/context`)}><Sparkles size={16}/>刷新上下文</button>
          <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/questions`)}><HelpCircle size={16}/>下一问</button>
          <button type="button" className="mobile-only" onClick={() => setTreeOpen(true)}><ListTree size={16}/>决策树</button>
        </div>
      </header>

      <div className="clarification-message-list">
        {(session.turns ?? []).map((turn: Row) => <article key={turn.id} className={`clarification-message ${turn.role === "USER" ? "user" : "assistant"}`}>
          <b>{turn.role === "USER" ? "你" : "AI"}</b>
          <p>{turn.role === "ASSISTANT" ? (parseAssistantPayload(turn)?.roundGoal ?? turn.content) : turn.content}</p>
        </article>)}
      </div>

      <form className="clarification-composer" onSubmit={submitAnswer}>
        {(assistantPayload?.questions?.[0]?.options ?? []).length > 0 && <div className="clarification-option-row">
          {assistantPayload.questions[0].options.map((option: string) => <button
            type="button"
            key={option}
            className={selectedOptions.includes(option) ? "selected" : ""}
            onClick={() => setSelectedOptions((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option])}
          >{option}</button>)}
        </div>}
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="补充说明，或回答当前问题"/>
        <button className="primary"><Send size={16}/>发送回答</button>
      </form>
    </section>

    <aside className={`clarification-tree-panel ${treeOpen ? "open" : ""}`}>
      <header>
        <h2>进度与决策树</h2>
        <button type="button" className="mobile-only" onClick={() => setTreeOpen(false)}>关闭</button>
      </header>
      <section>
        <b>当前阶段</b>
        <p>{session.workflowState?.phase ?? "NEED_ANALYSIS"}</p>
      </section>
      <section>
        <b>需求分析</b>
        <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/review`, { phase: "NEED_ANALYSIS", action: "generate" })}>生成确认问卷</button>
        {session.workflowState?.needAnalysis?.review && <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/review`, { phase: "NEED_ANALYSIS", action: "confirm", record: session.workflowState.needAnalysis.review })}><Check size={14}/>确认阶段一</button>}
      </section>
      <section>
        <b>功能设计路线树</b>
        {!routeTree && <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/route-tree`, { action: "generate" })}><GitBranch size={14}/>生成路线树</button>}
        {routeTree && !routeTree.confirmed && <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/route-tree`, { action: "confirm" })}><Check size={14}/>确认路线树</button>}
        <div className="clarification-route-tree">
          {(routeTree?.routes ?? []).map((route: Row) => <div key={route.id} className={`route ${route.status?.toLowerCase()}`}>
            <div><b>{route.title}</b><small>{route.status}</small></div>
            <p>{route.deferredReason || route.recommendationReason}</p>
            <ul>{(route.nodes ?? []).map((node: Row) => <li key={node.id}>{node.status} · {node.title}</li>)}</ul>
          </div>)}
        </div>
      </section>
      <section>
        <b>后续规划</b>
        {(routeTree?.followUpPlans ?? []).map((plan: Row) => <p key={plan.id}>{plan.title}：{plan.reason}</p>)}
      </section>
    </aside>
  </main>;
}
```

- [ ] **Step 3: Update workbench card open action**

In `RequirementClarificationsModule`, replace the card open button:

```tsx
<div className="row-actions"><a className="button-like" href={`/clarifications/${item.id}`}><Eye size={13}/>打开</a></div>
```

Keep the existing modal code temporarily if removing it would be risky, but card open must navigate to the page.

- [ ] **Step 4: Add CSS**

Append to `src/app/globals.css`:

```css
.clarification-shell{display:grid;grid-template-columns:260px minmax(0,1fr) 330px;min-height:100vh;background:#f6f8f5;color:#1f2a20}
.clarification-session-list{display:flex;flex-direction:column;gap:8px;padding:18px;border-right:1px solid #e1e7df;background:#fff}
.clarification-session-list a{display:grid;gap:4px;padding:9px;border:1px solid transparent;border-radius:8px;color:inherit;text-decoration:none}
.clarification-session-list a.active{border-color:#b9d2b8;background:#f0f6ef}
.quiet-link{display:flex!important;grid-template-columns:auto 1fr!important;align-items:center;gap:6px}
.clarification-chat-panel{display:grid;grid-template-rows:auto minmax(0,1fr) auto;min-height:100vh}
.clarification-page-header{display:flex;justify-content:space-between;gap:16px;align-items:center;padding:18px 22px;border-bottom:1px solid #e1e7df;background:#fff}
.clarification-page-header h1{margin:0;font-size:22px}
.clarification-header-actions{display:flex;flex-wrap:wrap;gap:8px}
.clarification-message-list{display:flex;flex-direction:column;gap:12px;overflow:auto;padding:22px}
.clarification-message{max-width:min(720px,88%);padding:12px 14px;border:1px solid #dde6da;border-radius:8px;background:#fff}
.clarification-message.user{align-self:flex-end;background:#eaf3e8}
.clarification-message p{margin:6px 0 0;white-space:pre-wrap;line-height:1.65}
.clarification-composer{display:grid;gap:10px;padding:16px 22px;border-top:1px solid #e1e7df;background:#fff}
.clarification-composer textarea{min-height:92px}
.clarification-option-row{display:flex;flex-wrap:wrap;gap:8px}
.clarification-option-row button.selected{border-color:#4d7f54;background:#e8f4e7;color:#244a28}
.clarification-tree-panel{display:flex;flex-direction:column;gap:14px;overflow:auto;padding:18px;border-left:1px solid #e1e7df;background:#fff}
.clarification-tree-panel section{display:grid;gap:8px;padding:12px;border:1px solid #e4eae2;border-radius:8px;background:#fbfcfa}
.clarification-route-tree{display:grid;gap:8px}
.clarification-route-tree .route{display:grid;gap:6px;padding:10px;border:1px solid #e2e8df;border-radius:8px;background:#fff}
.clarification-route-tree .route.current{border-color:#7ba77d;background:#f0f7ef}
.clarification-route-tree .route.follow_up{border-style:dashed}
.clarification-route-tree .route p{margin:0;color:#667165;font-size:13px;line-height:1.5}
.clarification-route-tree .route ul{margin:0;padding-left:18px;color:#526052;font-size:13px}
.mobile-only{display:none}
.button-like{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:7px 10px;border:1px solid #d5dfd2;border-radius:7px;background:#fff;color:inherit;text-decoration:none;font-weight:700}
@media(max-width:1080px){.clarification-shell{grid-template-columns:220px minmax(0,1fr)}.clarification-tree-panel{position:fixed;inset:0 0 0 auto;width:min(390px,92vw);transform:translateX(100%);transition:transform .18s ease;z-index:20}.clarification-tree-panel.open{transform:translateX(0)}.mobile-only{display:inline-flex}}
@media(max-width:760px){.clarification-shell{grid-template-columns:1fr}.clarification-session-list{display:none}.clarification-page-header{align-items:flex-start;flex-direction:column}.clarification-message{max-width:100%}}
```

- [ ] **Step 5: Run verification**

Run:

```powershell
npm run lint
```

Expected: lint passes.

## Codex Task Prompt

```text
Task 8 only. Build the independent /clarifications/[id] page and route current workbench card opens to it. Keep UI operational and focused; right side is visible progress/decision tree, not an editor. Run npm run lint.
```

---

### Task 9: Add Off-Topic Confirmation UX

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Modify: `src/app/clarifications/[id]/clarification-client.tsx`
- Modify: `scripts/test-requirement-clarification.mjs`

**Development target:** If user input does not update any relevant slot, the system asks how to record it instead of treating it as the current answer.

- [ ] **Step 1: Add pure helper and test**

Append test:

```js
const relevance = clarification.assessAnswerRelevance({
  content: "我们下周可能要改首页 Banner。",
  latestQuestionDimension: "businessGoal",
  extractedDimensions: [],
});
assert.equal(relevance.relevant, false);
assert.equal(relevance.suggestedAction, "CONFIRM_AS_BACKGROUND");
```

Add helper:

```ts
export function assessAnswerRelevance(input: {
  content: string;
  latestQuestionDimension?: ClarificationSlotDimension | null;
  extractedDimensions: ClarificationSlotDimension[];
}) {
  const relevant = input.extractedDimensions.length > 0 || Boolean(input.latestQuestionDimension && input.content.trim().length >= 16);
  return {
    relevant,
    suggestedAction: relevant ? "APPLY_TO_CURRENT_QUESTION" as const : "CONFIRM_AS_BACKGROUND" as const,
    message: relevant ? "" : "你补充的内容似乎没有直接回答当前问题。可以作为补充背景记录，或重新回答当前问题。",
  };
}
```

- [ ] **Step 2: Use helper in answer recording**

In `recordClarificationAnswer`, after extracting `updates`, call `assessAnswerRelevance`. If irrelevant, create a user turn with `structuredExtraction`:

```ts
structuredExtraction: jsonValue({
  relevance: "OFF_TOPIC",
  suggestedAction: "CONFIRM_AS_BACKGROUND",
  originalContent: content,
}),
```

Do not update current slot when irrelevant unless the request body later includes an explicit `recordAsBackground` flag.

- [ ] **Step 3: Add UI prompt**

In `clarification-client.tsx`, when the latest user turn has `structuredExtraction.relevance === "OFF_TOPIC"`, show:

```tsx
<article className="clarification-message assistant">
  <b>需要确认</b>
  <p>你刚才的补充似乎没有直接回答当前问题。要把它作为补充背景记录吗？</p>
  <div className="clarification-option-row">
    <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/answers`, { content: latestOffTopic.originalContent, recordAsBackground: true })}>作为补充背景记录</button>
    <button type="button" onClick={() => setDraft(latestOffTopic.originalContent)}>重新编辑回答</button>
  </div>
</article>
```

Use actual variable names from the component. If easier, compute `latestOffTopic` with `useMemo`.

- [ ] **Step 4: Run verification**

Run:

```powershell
npm run test:requirement-clarification
npm run lint
```

## Codex Task Prompt

```text
Task 9 only. Add off-topic answer detection and confirmation UX. Do not silently update the current slot when no relevant slot was extracted. The user must confirm whether to record it as background.
```

---

### Task 10: Final API And UI Acceptance

**Files:**
- Modify: `scripts/test-requirement-clarification-api.mjs`
- No new product code unless required by failing acceptance.

**Testing target:** The MVP supports the intended loop before Phase 3.

- [ ] **Step 1: Ensure API test covers these assertions**

The final API script must verify:

```js
assert.equal(session.workflowState.phase, "NEED_ANALYSIS");
assert.equal(needReview.review.title, "需求分析确认问卷");
assert.equal(confirmedNeed.session.workflowState.phase, "NEED_ANALYSIS_CONFIRMED");
assert.equal(routeTreeDraft.routeTree.confirmed, false);
assert.equal(routeTreeConfirmed.routeTree.confirmed, true);
assert.equal(preflight.preflight.requiresUserConfirmation, true);
assert.equal(applied.routeTree.followUpPlans.length, 1);
```

Do not add new assertions for redesigned Phase 3 PRD generation in this plan.

- [ ] **Step 2: Run final pure verification**

Run:

```powershell
npm run db:generate
npm run test:requirement-clarification
npm run lint
```

Expected:

- Prisma client generation succeeds.
- Pure clarification tests pass.
- Lint passes.

- [ ] **Step 3: Run API acceptance when dev server is available**

Start app:

```powershell
npm run dev
```

In another shell:

```powershell
npm run test:requirement-clarification-api
```

Expected:

- Project is created.
- Clarification session is created.
- Workflow state is project scoped.
- Need analysis review is generated and confirmed.
- Function design route tree is generated and confirmed.
- Route tree change preflight returns impact.
- Route moved to follow-up planning.
- Existing decision-package/PRD checks still pass if the script still contains them; do not expand Phase 3.

- [ ] **Step 4: Manual UI smoke test**

Run:

```powershell
npm run dev
```

Open the app and verify:

- Workbench clarification card opens `/clarifications/[id]`.
- Page has left session list, middle chat, right progress/decision-tree panel.
- Phase 1 can generate one question.
- Selecting options only fills draft/selected state; sending happens only on submit.
- Phase 1 review can be generated and confirmed.
- Phase 2 route tree can be generated and confirmed.
- Deferred routes show explanation: "已识别，稍后确认，可随时展开或切换".
- Route tree is not draggable and has no free-edit controls.
- Moving a route to follow-up requires preflight/confirmation and appears in follow-up planning.
- Phase 3 formal PRD flow is not redesigned as part of this MVP.

## Codex Task Prompt

```text
Task 10 only. Run final verification and fix only issues directly blocking the MVP acceptance in this plan. Do not add new features. Report commands, pass/fail, and any unverified items.
```

---

## Development Goals

- Replace modal-first clarification with an independent conversational page.
- Make Phase 1 fully usable end to end.
- Make Phase 2 visible and testable through route-tree draft, confirmation, and follow-up planning.
- Keep memory scoped to the current project and visible to the user.
- Preserve existing P0 clarification API and PRD handoff behavior.

## Testing Goals

- Pure tests prove deterministic business rules:
  - project-scoped workflow state
  - Phase 1 review excludes function-design fields
  - route tree default ordering
  - route change preflight and follow-up planning
  - conversational one-question generation
  - off-topic detection
- API tests prove persistence and route behavior:
  - session initializes `workflowState`
  - review generation/confirmation updates phase
  - route-tree generation/confirmation updates function-design state
  - route-tree preflight/apply records follow-up planning
- UI smoke proves user experience:
  - independent page
  - chat-first center
  - visible right decision tree
  - no drag/drop editing
  - Phase 3 left untouched

## Completion Criteria

The MVP is complete when:

- `npm run db:generate` passes.
- `npm run test:requirement-clarification` passes.
- `npm run lint` passes.
- `npm run test:requirement-clarification-api` passes in an environment with app server and DB running, or the blocker is explicitly documented.
- Manual smoke test confirms the independent page and visible decision tree.
- No implementation task adds cross-project memory, drag/drop tree editing, or redesigned Phase 3 PRD generation.

## Self-Review

Spec coverage:

- Independent page: Task 8.
- Phase 1 conversation and review: Tasks 4, 5, 7, 9.
- Phase 2 route tree and visible progress: Tasks 3, 6, 8.
- Tree change preflight/review: Tasks 3 and 6.
- Project-scoped memory: Tasks 2, 3, 4.
- Follow-up planning: Tasks 3, 6, 8.
- Stage 3 deferred: scope, Task 10, and completion criteria.

Placeholder scan:

- This plan intentionally avoids unfinished placeholder markers and vague instruction text.
- Each task lists files, exact commands, expected outcomes, and a Codex prompt.

Risk notes:

- `workflowState Json?` requires a migration. If the local DB is not available, `db:generate` can still verify Prisma client shape, but API acceptance must wait for DB availability.
- `workbench.tsx` is already large. If edits become brittle, Task 8 may keep the new page self-contained and only change the card link in `workbench.tsx`.
- Current answer extraction is regex based. MVP keeps this deterministic; LLM extraction can be improved later after UX is validated.

