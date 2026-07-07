# Requirement Clarification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full P0「需求澄清」workflow inside the existing `knowledge-workbench` app, from session creation through multi-round clarification, readiness gates, PRD handoff, and candidate knowledge extraction.

**Architecture:** Add a dedicated clarification domain to Prisma and `src/lib`, then expose it through Next route handlers and a new `workbench.tsx` tab. Keep business rules and readiness calculation in small service modules so the UI remains mostly rendering and API orchestration. Reuse existing requirement context retrieval, PRD block creation, AI execution logs, and candidate knowledge review flow.

**Tech Stack:** Next.js route handlers, React client workbench, Prisma 7 with MariaDB, existing DeepSeek JSON LLM wrapper, local Node script tests using `node --experimental-strip-types`.

---

## File Map

- Create: `src/lib/requirement-clarification.ts`  
  Domain types, labels, slot definitions, readiness calculation, next-question fallback, synthesis helpers, PRD block builders, and candidate knowledge source metadata.
- Create: `scripts/test-requirement-clarification.mjs`  
  Pure-function tests for readiness gates, next-question fallback, skip behavior, and PRD handoff guards.
- Modify: `prisma/schema.prisma`  
  Add clarification enums, models, project/requirement/analysis relations, and candidate metadata-friendly fields already available through `aiOutput`.
- Create: `prisma/migrations/20260628170000_requirement_clarification_p0/migration.sql`  
  SQL migration for the new tables, enums represented as VARCHAR-compatible MySQL enum columns, indexes, and foreign keys.
- Modify: `src/lib/llm.ts`  
  Add generated artifact functions for clarification next questions, slot extraction, decision package, feature design, PRD input, and knowledge extraction.
- Modify: `src/lib/prompt-debug.ts`  
  Add prompt builders for the clarification LLM tasks, keeping JSON output contracts explicit.
- Create: `src/app/api/projects/[projectId]/requirement-clarifications/route.ts`  
  List and create sessions.
- Create: `src/app/api/requirement-clarifications/[id]/route.ts`  
  Read and patch a session.
- Create: `src/app/api/requirement-clarifications/[id]/context/route.ts`  
  Refresh context sources and conflicts.
- Create: `src/app/api/requirement-clarifications/[id]/questions/route.ts`  
  Generate the next 1-3 questions.
- Create: `src/app/api/requirement-clarifications/[id]/answers/route.ts`  
  Record an answer, update slots, and recalculate readiness.
- Create: `src/app/api/requirement-clarifications/[id]/skip/route.ts`  
  Record a skipped question and downgrade affected slots.
- Create: `src/app/api/requirement-clarifications/[id]/conflicts/[conflictId]/resolve/route.ts`  
  Resolve conflicts and recalculate readiness.
- Create: `src/app/api/requirement-clarifications/[id]/synthesize/route.ts`  
  Generate decision packages, feature design, PRD input, outline, or experiment plan.
- Create: `src/app/api/requirement-decision-packages/[id]/confirm/route.ts`  
  Confirm a decision package and move readiness to the correct terminal/handoff state.
- Create: `src/app/api/requirement-clarifications/[id]/handoff-prd/route.ts`  
  Create formal `PrdDocument` and `PrdBlock` records only when allowed.
- Create: `src/app/api/requirement-clarifications/[id]/extract-knowledge/route.ts`  
  Create `CandidateKnowledge` rows from confirmed artifacts with `clarificationSourceRefs`.
- Modify: `src/app/workbench.tsx`  
  Add the `clarifications` tab, `RequirementClarificationsModule`, session detail UI, and entry buttons from related modules.
- Modify: `src/app/globals.css`  
  Add small layout classes for the clarification detail grid if existing card/table classes are not enough.
- Modify: `package.json`  
  Add `test:requirement-clarification`.

---

### Task 1: Prisma Schema And Migration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260628170000_requirement_clarification_p0/migration.sql`
- Run: `npm run db:generate`

- [ ] **Step 1: Add clarification enums to `prisma/schema.prisma`**

Add these enums after `RequirementAnalysisArtifactType`:

```prisma
enum RequirementClarificationSessionStatus {
  DRAFT
  CONTEXT_READY
  ASKING
  SYNTHESIZING
  DECISION_REVIEW
  PRD_DRAFT_CREATED
  ARCHIVED
}

enum RequirementClarificationReadinessStatus {
  NEEDS_CONTEXT
  NEEDS_EVIDENCE
  NEEDS_CLARIFICATION
  BLOCKED_BY_CONFLICT
  READY_FOR_SYNTHESIS
  READY_FOR_PRD
  EXPERIMENT_FIRST
  NOT_RECOMMENDED
}

enum RequirementClarificationSlotStatus {
  MISSING
  PARTIAL
  CONFIRMED
  CONFLICTED
  NOT_APPLICABLE
}

enum RequirementClarificationTurnRole {
  SYSTEM
  ASSISTANT
  USER
}

enum RequirementDecision {
  DO
  PAUSE
  EVIDENCE_NEEDED
  EXPERIMENT_FIRST
  REJECT
}

enum RequirementDecisionPackageStatus {
  DRAFT
  CONFIRMED
  ARCHIVED
}

enum RequirementClarificationConflictLevel {
  BLOCKING
  NON_BLOCKING
}
```

- [ ] **Step 2: Add relations to existing models**

In `Project`, add:

```prisma
  clarificationSessions RequirementClarificationSession[]
```

In `Requirement`, add:

```prisma
  clarificationSessions RequirementClarificationSession[]
```

In `RequirementAnalysis`, add:

```prisma
  clarificationSessions RequirementClarificationSession[]
```

In `AiExecutionLog`, add:

```prisma
  clarificationTurns RequirementClarificationTurn[]
```

- [ ] **Step 3: Add new models to `prisma/schema.prisma`**

Place these models after `RequirementAnalysisArtifact`:

```prisma
model RequirementClarificationSession {
  id                           String                                  @id @default(cuid())
  projectId                    String
  requirementId                String?
  analysisId                   String?
  title                        String
  sessionStatus                RequirementClarificationSessionStatus   @default(DRAFT)
  readinessStatus              RequirementClarificationReadinessStatus @default(NEEDS_CONTEXT)
  readinessScore               Float                                   @default(0)
  useKnowledgeContext          Boolean                                 @default(true)
  manualContext                String?                                 @db.LongText
  selectedUserSegmentIds       Json?
  selectedUserProfileIds       Json?
  selectedSegmentationModelIds Json?
  businessGoal                 String?                                 @db.Text
  projectGoal                  String?                                 @db.Text
  featureGoal                  String?                                 @db.Text
  riskTags                     Json?
  summary                      String?                                 @db.LongText
  createdAt                    DateTime                                @default(now())
  updatedAt                    DateTime                                @updatedAt

  project                      Project                                 @relation(fields: [projectId], references: [id], onDelete: Cascade)
  requirement                  Requirement?                            @relation(fields: [requirementId], references: [id], onDelete: SetNull)
  analysis                     RequirementAnalysis?                    @relation(fields: [analysisId], references: [id], onDelete: SetNull)
  turns                        RequirementClarificationTurn[]
  slots                        RequirementClarificationSlot[]
  sources                      RequirementClarificationSource[]
  conflicts                    RequirementClarificationConflict[]
  decisionPackages             RequirementDecisionPackage[]

  @@index([projectId, sessionStatus, updatedAt])
  @@index([projectId, readinessStatus, updatedAt])
  @@index([requirementId])
  @@index([analysisId])
}

model RequirementClarificationTurn {
  id                   String                         @id @default(cuid())
  sessionId            String
  turnIndex            Int
  role                 RequirementClarificationTurnRole
  content              String                         @db.LongText
  questionDimension    String?
  questionWhy          String?                        @db.Text
  structuredExtraction Json?
  sourceRefs           Json?
  readinessBefore      String?
  readinessAfter       String?
  skippedReason        String?                        @db.Text
  aiExecutionLogId     String?
  createdAt            DateTime                       @default(now())

  session              RequirementClarificationSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  aiExecutionLog       AiExecutionLog?                 @relation(fields: [aiExecutionLogId], references: [id], onDelete: SetNull)

  @@unique([sessionId, turnIndex])
  @@index([sessionId, createdAt])
  @@index([aiExecutionLogId])
}

model RequirementClarificationSlot {
  id         String                              @id @default(cuid())
  sessionId  String
  dimension  String
  value      Json?
  confidence Float?
  source     String                              @default("pending")
  status     RequirementClarificationSlotStatus  @default(MISSING)
  isHardGate Boolean                             @default(false)
  updatedAt  DateTime                            @updatedAt

  session    RequirementClarificationSession     @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, dimension])
  @@index([sessionId, status])
}

model RequirementClarificationSource {
  id                String                          @id @default(cuid())
  sessionId         String
  sourceType        String
  sourceId          String?
  title             String
  excerpt           String?                         @db.LongText
  relevance         Float?
  includedInContext Boolean                         @default(true)
  metadata          Json?
  createdAt         DateTime                        @default(now())

  session           RequirementClarificationSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@index([sessionId, sourceType])
  @@index([sourceId])
}

model RequirementClarificationConflict {
  id            String                                @id @default(cuid())
  sessionId     String
  sourceType    String
  sourceId      String?
  conflictLevel RequirementClarificationConflictLevel @default(NON_BLOCKING)
  description   String                                @db.Text
  action        String?
  reason        String?                               @db.Text
  resolvedAt    DateTime?
  createdAt     DateTime                              @default(now())

  session       RequirementClarificationSession       @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@index([sessionId, conflictLevel, resolvedAt])
  @@index([sourceId])
}

model RequirementDecisionPackage {
  id          String                           @id @default(cuid())
  sessionId   String
  analysisId  String?
  decision    RequirementDecision
  title       String
  content     String                           @db.LongText
  structured  Json?
  status      RequirementDecisionPackageStatus @default(DRAFT)
  confirmedAt DateTime?
  createdAt   DateTime                         @default(now())

  session     RequirementClarificationSession  @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@index([sessionId, status, createdAt])
  @@index([analysisId])
}
```

- [ ] **Step 4: Create migration SQL**

Run:

```powershell
npm run db:migrate -- --create-only --name requirement_clarification_p0
```

Expected: Prisma creates a migration under `prisma/migrations/..._requirement_clarification_p0/`.

If Prisma refuses because the database is unavailable, create `prisma/migrations/20260628170000_requirement_clarification_p0/migration.sql` manually with the SQL generated by Prisma after the DB is available. Do not hand-write partial SQL that differs from Prisma's schema semantics.

- [ ] **Step 5: Generate Prisma client**

Run:

```powershell
npm run db:generate
```

Expected: `prisma generate` completes without schema errors.

- [ ] **Step 6: Commit**

```powershell
git add prisma/schema.prisma prisma/migrations
git commit -m "feat: add requirement clarification schema"
```

---

### Task 2: Pure Domain Service And Tests

**Files:**
- Create: `src/lib/requirement-clarification.ts`
- Create: `scripts/test-requirement-clarification.mjs`
- Modify: `package.json`

- [ ] **Step 1: Add test script to `package.json`**

Add this entry to `scripts`:

```json
"test:requirement-clarification": "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types scripts/test-requirement-clarification.mjs"
```

- [ ] **Step 2: Write failing tests**

Create `scripts/test-requirement-clarification.mjs`:

```js
import assert from "node:assert/strict";
import {
  calculateClarificationReadiness,
  defaultClarificationSlots,
  generateFallbackQuestions,
  markSkippedQuestion,
  canHandoffToPrd,
  buildPrdSourceRefs,
} from "../src/lib/requirement-clarification.ts";

const baseSlots = defaultClarificationSlots();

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

const skipped = markSkippedQuestion(baseSlots, {
  dimension: "businessGoal",
  reason: "暂时没有目标",
});
assert.equal(skipped.businessGoal.status, "MISSING");

assert.equal(
  canHandoffToPrd({ readinessStatus: "NEEDS_EVIDENCE" }).allowed,
  false,
);
assert.equal(
  canHandoffToPrd({ readinessStatus: "READY_FOR_PRD" }).allowed,
  true,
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

console.log(JSON.stringify({ passed: ["readiness", "fallback-questions", "skip", "prd-guard", "source-refs"] }, null, 2));
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```powershell
npm run test:requirement-clarification
```

Expected: fails because `src/lib/requirement-clarification.ts` does not exist.

- [ ] **Step 4: Implement `src/lib/requirement-clarification.ts`**

Create:

```ts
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

export type ClarificationSlotState = {
  status: ClarificationSlotStatus;
  value?: unknown;
  confidence?: number;
  source?: string;
  isHardGate?: boolean;
};

export type ClarificationSlots = Record<string, ClarificationSlotState>;

export const clarificationSlotLabels: Record<string, string> = {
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

const hardGateDimensions = ["originalNeed", "businessGoal", "targetUsers", "evidenceLedger", "opportunitySpace", "featureScope"];
const prdGateDimensions = ["businessGoal", "targetUsers", "featureScope", "businessRules", "metricsAcceptance", "riskCompliance"];

export function defaultClarificationSlots(): ClarificationSlots {
  return Object.fromEntries(Object.keys(clarificationSlotLabels).map((dimension) => [
    dimension,
    { status: "MISSING", isHardGate: hardGateDimensions.includes(dimension) || prdGateDimensions.includes(dimension) },
  ]));
}

function hasMeaningfulContext(input: { manualContext?: string | null; slots: ClarificationSlots }) {
  return Boolean(input.manualContext?.trim()) || Object.values(input.slots).some((slot) => slot.status !== "MISSING" && slot.value);
}

function slotAtLeastPartial(slot?: ClarificationSlotState) {
  return slot?.status === "PARTIAL" || slot?.status === "CONFIRMED" || slot?.status === "NOT_APPLICABLE";
}

function slotConfirmed(slot?: ClarificationSlotState) {
  return slot?.status === "CONFIRMED" || slot?.status === "NOT_APPLICABLE";
}

export function calculateClarificationReadiness(input: {
  useKnowledgeContext: boolean;
  manualContext?: string | null;
  slots: ClarificationSlots;
  conflicts: Array<{ conflictLevel: string; resolvedAt?: Date | string | null }>;
  riskTags: string[];
}) {
  const riskTags = new Set(input.riskTags);
  const blockingConflict = input.conflicts.some((conflict) => conflict.conflictLevel === "BLOCKING" && !conflict.resolvedAt);
  if (!input.useKnowledgeContext) riskTags.add("knowledge_not_checked");
  if (!hasMeaningfulContext(input)) return { status: "NEEDS_CONTEXT" as ClarificationReadinessStatus, score: 0, riskTags: [...riskTags], gaps: ["manualContext", "originalNeed"] };
  if (blockingConflict) return { status: "BLOCKED_BY_CONFLICT" as ClarificationReadinessStatus, score: 0, riskTags: [...riskTags, "blocking_conflict"], gaps: ["knowledgeConsistency"] };

  const synthesisGaps = hardGateDimensions.filter((dimension) => !slotAtLeastPartial(input.slots[dimension]));
  const evidence = input.slots.evidenceLedger;
  if (!slotAtLeastPartial(evidence)) return { status: "NEEDS_EVIDENCE" as ClarificationReadinessStatus, score: 0.25, riskTags: [...riskTags, "evidence_missing"], gaps: ["evidenceLedger"] };
  if (synthesisGaps.length) return { status: "NEEDS_CLARIFICATION" as ClarificationReadinessStatus, score: 0.45, riskTags: [...riskTags], gaps: synthesisGaps };

  const prdGaps = prdGateDimensions.filter((dimension) => !slotConfirmed(input.slots[dimension]));
  const scoredSlots = Object.values(input.slots).filter((slot) => slot.status !== "NOT_APPLICABLE");
  const score = scoredSlots.length
    ? scoredSlots.reduce((total, slot) => total + (slot.status === "CONFIRMED" ? 1 : slot.status === "PARTIAL" ? 0.5 : 0), 0) / scoredSlots.length
    : 0;

  if (prdGaps.length) return { status: "READY_FOR_SYNTHESIS" as ClarificationReadinessStatus, score, riskTags: [...riskTags], gaps: prdGaps };
  return { status: "READY_FOR_PRD" as ClarificationReadinessStatus, score, riskTags: [...riskTags], gaps: [] };
}

export function generateFallbackQuestions(input: { slots: ClarificationSlots; readinessStatus: ClarificationReadinessStatus; riskTags: string[] }) {
  const firstMissing = ["businessGoal", "targetUsers", "evidenceLedger", "featureScope", "businessRules", "metricsAcceptance"].find((dimension) => !slotAtLeastPartial(input.slots[dimension])) ?? "businessGoal";
  const questionByDimension: Record<string, string> = {
    businessGoal: "这个需求最想推动哪个业务结果？",
    targetUsers: "这个需求主要服务哪类用户或角色？",
    evidenceLedger: "目前有什么用户原话、数据、运营记录或业务反馈支持这个需求？",
    featureScope: "本期 P0 必须做什么，明确不做什么？",
    businessRules: "这个需求涉及哪些对象、状态、权限、规则和异常？",
    metricsAcceptance: "上线后用哪些指标和验收标准证明方向正确？",
  };
  return {
    roundGoal: `补齐${clarificationSlotLabels[firstMissing]}`,
    questions: [{
      id: `fallback-${firstMissing}`,
      dimension: firstMissing,
      question: questionByDimension[firstMissing],
      why: "这是当前进入下一阶段的关键缺口。",
      answerType: "free_text",
      options: [],
      blocksPrdUntilAnswered: hardGateDimensions.includes(firstMissing) || prdGateDimensions.includes(firstMissing),
    }],
    expectedSlotUpdates: [firstMissing],
    fallbackIfSkipped: `${clarificationSlotLabels[firstMissing]}将保持缺失或部分确认，后续产物会标记待确认。`,
  };
}

export function markSkippedQuestion(slots: ClarificationSlots, input: { dimension: string; reason?: string }) {
  return {
    ...slots,
    [input.dimension]: {
      ...(slots[input.dimension] ?? { isHardGate: false }),
      status: hardGateDimensions.includes(input.dimension) || prdGateDimensions.includes(input.dimension) ? "MISSING" as const : "PARTIAL" as const,
      source: "skipped",
      value: input.reason ? { skippedReason: input.reason } : undefined,
    },
  };
}

export function canHandoffToPrd(input: { readinessStatus: ClarificationReadinessStatus }) {
  if (input.readinessStatus !== "READY_FOR_PRD") return { allowed: false, reason: "只有 READY_FOR_PRD 状态可以创建正式 PRD。" };
  return { allowed: true };
}

export function buildPrdSourceRefs(input: { sessionId: string; turnIds?: string[]; sourceIds?: string[]; slotDimensions?: string[] }) {
  return [
    { type: "clarification_session", id: input.sessionId },
    ...(input.turnIds ?? []).map((id) => ({ type: "clarification_turn", id })),
    ...(input.sourceIds ?? []).map((id) => ({ type: "clarification_source", id })),
    ...(input.slotDimensions ?? []).map((id) => ({ type: "clarification_slot", id })),
  ];
}
```

- [ ] **Step 5: Run tests to verify pass**

Run:

```powershell
npm run test:requirement-clarification
```

Expected: JSON output contains `readiness`, `fallback-questions`, `skip`, `prd-guard`, and `source-refs`.

- [ ] **Step 6: Commit**

```powershell
git add package.json scripts/test-requirement-clarification.mjs src/lib/requirement-clarification.ts
git commit -m "feat: add requirement clarification readiness rules"
```

---

### Task 3: Context Assembly And Session Persistence

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Create: `src/app/api/projects/[projectId]/requirement-clarifications/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/context/route.ts`

- [ ] **Step 1: Add service functions**

Extend `src/lib/requirement-clarification.ts` with:

```ts
import {
  RequirementClarificationReadinessStatus,
  RequirementClarificationSessionStatus,
  RequirementClarificationSlotStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { retrieveRequirementProjectContext } from "@/lib/requirement-context";

function jsonValue(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

export async function createClarificationSession(input: {
  projectId: string;
  title: string;
  requirementId?: string | null;
  analysisId?: string | null;
  useKnowledgeContext?: boolean;
  manualContext?: string | null;
  selectedUserSegmentIds?: string[];
  selectedUserProfileIds?: string[];
  selectedSegmentationModelIds?: string[];
}) {
  const session = await db.requirementClarificationSession.create({
    data: {
      projectId: input.projectId,
      title: input.title,
      requirementId: input.requirementId || null,
      analysisId: input.analysisId || null,
      useKnowledgeContext: input.useKnowledgeContext ?? true,
      manualContext: input.manualContext || null,
      selectedUserSegmentIds: input.selectedUserSegmentIds?.length ? jsonValue(input.selectedUserSegmentIds) : undefined,
      selectedUserProfileIds: input.selectedUserProfileIds?.length ? jsonValue(input.selectedUserProfileIds) : undefined,
      selectedSegmentationModelIds: input.selectedSegmentationModelIds?.length ? jsonValue(input.selectedSegmentationModelIds) : undefined,
      slots: {
        create: Object.entries(defaultClarificationSlots()).map(([dimension, slot]) => ({
          dimension,
          status: slot.status as RequirementClarificationSlotStatus,
          isHardGate: Boolean(slot.isHardGate),
          source: "pending",
        })),
      },
    },
    include: clarificationInclude,
  });
  return refreshSessionReadiness(session.id);
}

export const clarificationInclude = {
  requirement: true,
  analysis: true,
  turns: { orderBy: { turnIndex: "asc" as const } },
  slots: true,
  sources: { orderBy: { createdAt: "desc" as const } },
  conflicts: { orderBy: { createdAt: "desc" as const } },
  decisionPackages: { orderBy: { createdAt: "desc" as const } },
};

export async function readClarificationSession(id: string) {
  return db.requirementClarificationSession.findUnique({
    where: { id },
    include: clarificationInclude,
  });
}

export async function refreshSessionReadiness(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const slots = Object.fromEntries(session.slots.map((slot) => [
    slot.dimension,
    {
      status: slot.status,
      value: slot.value,
      confidence: slot.confidence ?? undefined,
      source: slot.source,
      isHardGate: slot.isHardGate,
    },
  ]));
  const result = calculateClarificationReadiness({
    useKnowledgeContext: session.useKnowledgeContext,
    manualContext: session.manualContext,
    slots,
    conflicts: session.conflicts.map((conflict) => ({ conflictLevel: conflict.conflictLevel, resolvedAt: conflict.resolvedAt })),
    riskTags: Array.isArray(session.riskTags) ? session.riskTags.filter((item): item is string => typeof item === "string") : [],
  });
  return db.requirementClarificationSession.update({
    where: { id },
    data: {
      readinessStatus: result.status as RequirementClarificationReadinessStatus,
      readinessScore: result.score,
      riskTags: result.riskTags,
    },
    include: clarificationInclude,
  });
}

export async function assembleClarificationContext(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  await db.requirementClarificationSource.deleteMany({ where: { sessionId: id } });
  await db.requirementClarificationConflict.deleteMany({ where: { sessionId: id, resolvedAt: null } });

  if (session.manualContext?.trim()) {
    await db.requirementClarificationSource.create({
      data: {
        sessionId: id,
        sourceType: "manual",
        title: "手工补充信息",
        excerpt: session.manualContext,
        relevance: 1,
        metadata: { source: "manualContext" },
      },
    });
  }

  if (!session.useKnowledgeContext) {
    return refreshSessionReadiness(id);
  }

  const context = await retrieveRequirementProjectContext({
    projectId: session.projectId,
    title: session.title,
    moduleName: session.analysis?.moduleName ?? session.requirement?.module?.name ?? "未指定模块",
    sourceOptions: [],
    typeOptions: [],
    targetVersion: session.requirement?.targetVersion ?? session.analysis?.targetVersion,
    urgency: session.analysis?.urgency ?? "中",
    supplemental: session.manualContext,
    answers: {},
    includeHistory: true,
  });

  const sources = [...context.currentKnowledge, ...context.documentEvidence].slice(0, 12);
  if (sources.length) {
    await db.requirementClarificationSource.createMany({
      data: sources.map((source) => ({
        sessionId: id,
        sourceType: source.kind,
        sourceId: source.id,
        title: source.title,
        excerpt: source.content,
        relevance: source.score,
        metadata: { status: source.status, matchedStrategies: source.matchedStrategies },
      })),
    });
  }
  const blockingSources = context.conflictCandidates.filter((source) => source.status && source.status !== "CONFIRMED");
  if (blockingSources.length) {
    await db.requirementClarificationConflict.createMany({
      data: blockingSources.map((source) => ({
        sessionId: id,
        sourceType: source.kind,
        sourceId: source.id,
        conflictLevel: "BLOCKING",
        description: `命中非当前确认状态知识：${source.title}`,
      })),
    });
  }
  await db.requirementClarificationSession.update({
    where: { id },
    data: { sessionStatus: RequirementClarificationSessionStatus.CONTEXT_READY },
  });
  return refreshSessionReadiness(id);
}
```

- [ ] **Step 2: Create project collection route**

Create `src/app/api/projects/[projectId]/requirement-clarifications/route.ts`:

```ts
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { createClarificationSession } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ projectId: string }> };

function stringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const rows = await db.requirementClarificationSession.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: { requirement: true, analysis: true, decisionPackages: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    return NextResponse.json(rows);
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
    if (requirementId) {
      const requirement = await db.requirement.findFirst({ where: { id: requirementId, projectId } });
      if (!requirement) throw new ApiError("关联需求不属于当前项目");
    }
    if (analysisId) {
      const analysis = await db.requirementAnalysis.findFirst({ where: { id: analysisId, projectId } });
      if (!analysis) throw new ApiError("关联需求分析不属于当前项目");
    }
    const session = await createClarificationSession({
      projectId,
      title: requiredString(body.title, "澄清标题"),
      requirementId,
      analysisId,
      useKnowledgeContext: body.useKnowledgeContext !== false,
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
```

- [ ] **Step 3: Create session detail route**

Create `src/app/api/requirement-clarifications/[id]/route.ts`:

```ts
import { NextResponse } from "next/server";
import { RequirementClarificationSessionStatus } from "@prisma/client";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { db } from "@/lib/db";
import { clarificationInclude, readClarificationSession, refreshSessionReadiness } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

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
    const status = typeof body.sessionStatus === "string" && Object.values(RequirementClarificationSessionStatus).includes(body.sessionStatus)
      ? body.sessionStatus
      : undefined;
    await db.requirementClarificationSession.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: requiredString(body.title, "澄清标题") } : {}),
        ...(body.manualContext !== undefined ? { manualContext: optionalString(body.manualContext) } : {}),
        ...(body.useKnowledgeContext !== undefined ? { useKnowledgeContext: Boolean(body.useKnowledgeContext) } : {}),
        ...(status ? { sessionStatus: status } : {}),
      },
      include: clarificationInclude,
    });
    const refreshed = await refreshSessionReadiness(id);
    return NextResponse.json(refreshed);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 4: Create context refresh route**

Create `src/app/api/requirement-clarifications/[id]/context/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { assembleClarificationContext } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const session = await assembleClarificationContext(id);
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 5: Run verification**

Run:

```powershell
npm run test:requirement-clarification
npm run lint
```

Expected: test passes; lint has no new errors from these files.

- [ ] **Step 6: Commit**

```powershell
git add src/lib/requirement-clarification.ts src/app/api/projects/[projectId]/requirement-clarifications src/app/api/requirement-clarifications/[id] package.json scripts/test-requirement-clarification.mjs
git commit -m "feat: add clarification sessions and context API"
```

---

### Task 4: Questions, Answers, Skip, And Conflicts API

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Create: `src/app/api/requirement-clarifications/[id]/questions/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/answers/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/skip/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/conflicts/[conflictId]/resolve/route.ts`

- [ ] **Step 1: Add turn helpers**

Append to `src/lib/requirement-clarification.ts`:

```ts
import { RequirementClarificationSessionStatus, RequirementClarificationTurnRole } from "@prisma/client";

async function nextTurnIndex(sessionId: string) {
  const latest = await db.requirementClarificationTurn.findFirst({
    where: { sessionId },
    orderBy: { turnIndex: "desc" },
  });
  return (latest?.turnIndex ?? 0) + 1;
}

export async function generateClarificationQuestions(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const slots = Object.fromEntries(session.slots.map((slot) => [slot.dimension, { status: slot.status, value: slot.value, isHardGate: slot.isHardGate }]));
  const payload = generateFallbackQuestions({
    slots,
    readinessStatus: session.readinessStatus,
    riskTags: Array.isArray(session.riskTags) ? session.riskTags.filter((item): item is string => typeof item === "string") : [],
  });
  await db.requirementClarificationTurn.create({
    data: {
      sessionId: id,
      turnIndex: await nextTurnIndex(id),
      role: RequirementClarificationTurnRole.ASSISTANT,
      content: JSON.stringify(payload),
      questionDimension: payload.questions[0]?.dimension,
      questionWhy: payload.questions[0]?.why,
      readinessBefore: session.readinessStatus,
      readinessAfter: session.readinessStatus,
    },
  });
  await db.requirementClarificationSession.update({
    where: { id },
    data: { sessionStatus: RequirementClarificationSessionStatus.ASKING },
  });
  return readClarificationSession(id);
}

export function extractSlotsFromAnswer(content: string) {
  const lower = content.toLowerCase();
  const updates: Record<string, ClarificationSlotState> = {};
  if (/活跃|留存|付费|转化|成本|风险|效率|内容生产/.test(content)) {
    updates.businessGoal = { status: "PARTIAL", value: content, source: "user_answer", confidence: 0.6, isHardGate: true };
  }
  if (/用户|会员|创作者|运营|管理员|客户|新人|老用户/.test(content)) {
    updates.targetUsers = { status: "PARTIAL", value: content, source: "user_answer", confidence: 0.6, isHardGate: true };
  }
  if (/数据|反馈|访谈|工单|记录|观察|原话|会议|老板/.test(content)) {
    updates.evidenceLedger = { status: "PARTIAL", value: content, source: "user_answer", confidence: lower.includes("老板") ? 0.4 : 0.6, isHardGate: true };
  }
  if (/p0|范围|不做|先不|必须|mvp/i.test(content)) {
    updates.featureScope = { status: "PARTIAL", value: content, source: "user_answer", confidence: 0.6, isHardGate: true };
  }
  if (/规则|权限|状态|异常|撤销|发放|审核|配置/.test(content)) {
    updates.businessRules = { status: "PARTIAL", value: content, source: "user_answer", confidence: 0.6, isHardGate: true };
  }
  if (/指标|验收|埋点|通过|成功|复盘|留存率|转化率/.test(content)) {
    updates.metricsAcceptance = { status: "PARTIAL", value: content, source: "user_answer", confidence: 0.6, isHardGate: true };
  }
  if (/机会|痛点|问题|阻塞/.test(content)) {
    updates.opportunitySpace = { status: "PARTIAL", value: content, source: "user_answer", confidence: 0.6, isHardGate: true };
  }
  return updates;
}

export async function recordClarificationAnswer(id: string, content: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  await db.requirementClarificationTurn.create({
    data: {
      sessionId: id,
      turnIndex: await nextTurnIndex(id),
      role: RequirementClarificationTurnRole.USER,
      content,
      readinessBefore: session.readinessStatus,
    },
  });
  const updates = extractSlotsFromAnswer(content);
  for (const [dimension, slot] of Object.entries(updates)) {
    await db.requirementClarificationSlot.upsert({
      where: { sessionId_dimension: { sessionId: id, dimension } },
      create: {
        sessionId: id,
        dimension,
        value: jsonValue(slot.value),
        confidence: slot.confidence,
        source: slot.source ?? "user_answer",
        status: slot.status as RequirementClarificationSlotStatus,
        isHardGate: Boolean(slot.isHardGate),
      },
      update: {
        value: jsonValue(slot.value),
        confidence: slot.confidence,
        source: slot.source ?? "user_answer",
        status: slot.status as RequirementClarificationSlotStatus,
      },
    });
  }
  return refreshSessionReadiness(id);
}

export async function skipClarificationQuestion(id: string, dimension: string, reason: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  await db.requirementClarificationTurn.create({
    data: {
      sessionId: id,
      turnIndex: await nextTurnIndex(id),
      role: RequirementClarificationTurnRole.USER,
      content: `跳过：${dimension}`,
      questionDimension: dimension,
      skippedReason: reason,
      readinessBefore: session.readinessStatus,
    },
  });
  await db.requirementClarificationSlot.upsert({
    where: { sessionId_dimension: { sessionId: id, dimension } },
    create: { sessionId: id, dimension, status: "MISSING", source: "skipped", value: { skippedReason: reason }, isHardGate: true },
    update: { status: "MISSING", source: "skipped", value: { skippedReason: reason } },
  });
  return refreshSessionReadiness(id);
}

export async function resolveClarificationConflict(id: string, conflictId: string, input: { action: string; reason?: string | null }) {
  await db.requirementClarificationConflict.update({
    where: { id: conflictId, sessionId: id },
    data: { action: input.action, reason: input.reason || null, resolvedAt: new Date() },
  });
  return refreshSessionReadiness(id);
}
```

- [ ] **Step 2: Create questions route**

Create `src/app/api/requirement-clarifications/[id]/questions/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { generateClarificationQuestions } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const session = await generateClarificationQuestions(id);
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 3: Create answers route**

Create `src/app/api/requirement-clarifications/[id]/answers/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { recordClarificationAnswer } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const session = await recordClarificationAnswer(id, requiredString(body.content, "回答内容"));
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 4: Create skip route**

Create `src/app/api/requirement-clarifications/[id]/skip/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { skipClarificationQuestion } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const session = await skipClarificationQuestion(id, requiredString(body.dimension, "问题维度"), requiredString(body.reason, "跳过原因"));
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 5: Create conflict resolve route**

Create `src/app/api/requirement-clarifications/[id]/conflicts/[conflictId]/resolve/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { resolveClarificationConflict } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string; conflictId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id, conflictId } = await params;
    const body = await request.json();
    const session = await resolveClarificationConflict(id, conflictId, {
      action: requiredString(body.action, "处理动作"),
      reason: optionalString(body.reason),
    });
    if (!session) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 6: Run verification**

```powershell
npm run test:requirement-clarification
npm run lint
```

Expected: tests pass; route files type-check under lint.

- [ ] **Step 7: Commit**

```powershell
git add src/lib/requirement-clarification.ts src/app/api/requirement-clarifications
git commit -m "feat: add clarification turn workflow API"
```

---

### Task 5: Synthesis, PRD Handoff, And Candidate Knowledge

**Files:**
- Modify: `src/lib/requirement-clarification.ts`
- Create: `src/app/api/requirement-clarifications/[id]/synthesize/route.ts`
- Create: `src/app/api/requirement-decision-packages/[id]/confirm/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/handoff-prd/route.ts`
- Create: `src/app/api/requirement-clarifications/[id]/extract-knowledge/route.ts`

- [ ] **Step 1: Add artifact helpers**

Append to `src/lib/requirement-clarification.ts`:

```ts
import { RequirementDecision, RequirementDecisionPackageStatus, PrdStatus, KnowledgeType, CandidateStatus } from "@prisma/client";
import { createPrdTemplateBlocks } from "@/lib/prd-templates";
import { blockCreateData } from "@/lib/prd-server";

function sessionMarkdown(session: Awaited<ReturnType<typeof readClarificationSession>>) {
  if (!session) return "";
  const slotLines = session.slots.map((slot) => `- ${clarificationSlotLabels[slot.dimension] ?? slot.dimension}：${JSON.stringify(slot.value ?? "")}（${slot.status}）`);
  return [
    `# ${session.title}`,
    "",
    `- readiness：${session.readinessStatus}`,
    `- riskTags：${Array.isArray(session.riskTags) ? session.riskTags.join("、") : "-"}`,
    "",
    "## 槽位",
    "",
    ...slotLines,
    "",
    "## 待确认",
    "",
    ...session.slots.filter((slot) => slot.status !== "CONFIRMED" && slot.status !== "NOT_APPLICABLE").map((slot) => `- ${clarificationSlotLabels[slot.dimension] ?? slot.dimension}`),
  ].join("\n");
}

export async function synthesizeClarificationArtifact(id: string, kind: "decision_package" | "feature_design" | "prd_input" | "outline" | "experiment_plan") {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const readiness = session.readinessStatus;
  const content = sessionMarkdown(session);
  if (kind === "decision_package") {
    const decision = readiness === "NEEDS_EVIDENCE" ? RequirementDecision.EVIDENCE_NEEDED : RequirementDecision.DO;
    const pkg = await db.requirementDecisionPackage.create({
      data: {
        sessionId: id,
        decision,
        title: `${session.title}需求决策包`,
        content,
        structured: { kind, readiness, riskTags: session.riskTags ?? [] },
      },
    });
    await db.requirementClarificationSession.update({ where: { id }, data: { sessionStatus: "DECISION_REVIEW" } });
    return { session: await readClarificationSession(id), artifact: pkg };
  }
  const turn = await db.requirementClarificationTurn.create({
    data: {
      sessionId: id,
      turnIndex: await nextTurnIndex(id),
      role: "ASSISTANT",
      content,
      structuredExtraction: { artifactKind: kind, readiness },
      readinessBefore: readiness,
      readinessAfter: readiness,
    },
  });
  return { session: await readClarificationSession(id), artifact: turn };
}

export async function confirmDecisionPackage(id: string) {
  const pkg = await db.requirementDecisionPackage.findUnique({ where: { id }, include: { session: true } });
  if (!pkg) return null;
  const readiness =
    pkg.decision === "EXPERIMENT_FIRST" ? "EXPERIMENT_FIRST" :
    pkg.decision === "REJECT" || pkg.decision === "PAUSE" ? "NOT_RECOMMENDED" :
    pkg.decision === "EVIDENCE_NEEDED" ? "NEEDS_EVIDENCE" :
    "READY_FOR_PRD";
  await db.requirementDecisionPackage.update({
    where: { id },
    data: { status: RequirementDecisionPackageStatus.CONFIRMED, confirmedAt: new Date() },
  });
  return db.requirementClarificationSession.update({
    where: { id: pkg.sessionId },
    data: { readinessStatus: readiness, sessionStatus: "DECISION_REVIEW" },
    include: clarificationInclude,
  });
}

export async function handoffClarificationToPrd(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const allowed = canHandoffToPrd({ readinessStatus: session.readinessStatus });
  if (!allowed.allowed) return { error: allowed.reason, session };
  const sourceRefs = buildPrdSourceRefs({
    sessionId: id,
    turnIds: session.turns.map((turn) => turn.id).slice(-4),
    sourceIds: session.sources.map((source) => source.id).slice(0, 8),
    slotDimensions: session.slots.map((slot) => slot.dimension),
  });
  const blocks = createPrdTemplateBlocks("standard", sessionMarkdown(session)).map((block) => ({
    ...block,
    attrs: { ...(block.attrs ?? {}), sourceRefs, clarificationSessionId: id },
  }));
  const prd = await db.prdDocument.create({
    data: {
      projectId: session.projectId,
      title: `${session.title} PRD`,
      status: PrdStatus.DRAFT,
      versions: { create: { version: 1, content: sessionMarkdown(session), blocksSnapshot: jsonValue(blocks) } },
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
      requirementLinks: session.requirementId ? { create: [{ requirementId: session.requirementId }] } : undefined,
    },
  });
  await db.requirementClarificationSession.update({ where: { id }, data: { sessionStatus: "PRD_DRAFT_CREATED" } });
  return { prd, session: await readClarificationSession(id) };
}

export async function extractClarificationKnowledgeCandidates(id: string) {
  const session = await readClarificationSession(id);
  if (!session) return null;
  const confirmed = session.decisionPackages.find((pkg) => pkg.status === "CONFIRMED");
  if (!confirmed) return { error: "只有已确认产物可以抽取候选知识。", session };
  const candidate = await db.candidateKnowledge.create({
    data: {
      projectId: session.projectId,
      knowledgeType: KnowledgeType.DECISION,
      status: CandidateStatus.PENDING_CONFIRM,
      title: `${session.title}决策结论`,
      content: confirmed.content,
      confidence: 0.7,
      aiOutput: {
        source: "requirement_clarification",
        clarificationSourceRefs: [
          { sessionId: session.id },
          ...session.turns.slice(-4).map((turn) => ({ turnId: turn.id, excerpt: turn.content.slice(0, 240) })),
        ],
      },
    },
  });
  return { candidate, session };
}
```

- [ ] **Step 2: Add synthesize route**

Create `src/app/api/requirement-clarifications/[id]/synthesize/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { synthesizeClarificationArtifact } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };
const kinds = new Set(["decision_package", "feature_design", "prd_input", "outline", "experiment_plan"]);

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const kind = requiredString(body.kind, "产物类型");
    if (!kinds.has(kind)) throw new ApiError("产物类型无效");
    const result = await synthesizeClarificationArtifact(id, kind as "decision_package" | "feature_design" | "prd_input" | "outline" | "experiment_plan");
    if (!result) throw new ApiError("澄清会话不存在", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 3: Add confirm, PRD handoff, and knowledge extraction routes**

Create `src/app/api/requirement-decision-packages/[id]/confirm/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { confirmDecisionPackage } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const session = await confirmDecisionPackage(id);
    if (!session) throw new ApiError("决策包不存在", 404);
    return NextResponse.json(session);
  } catch (error) {
    return jsonError(error);
  }
}
```

Create `src/app/api/requirement-clarifications/[id]/handoff-prd/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { handoffClarificationToPrd } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const result = await handoffClarificationToPrd(id);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    if ("error" in result) throw new ApiError(result.error);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
```

Create `src/app/api/requirement-clarifications/[id]/extract-knowledge/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { extractClarificationKnowledgeCandidates } from "@/lib/requirement-clarification";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const result = await extractClarificationKnowledgeCandidates(id);
    if (!result) throw new ApiError("澄清会话不存在", 404);
    if ("error" in result) throw new ApiError(result.error);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
```

- [ ] **Step 4: Run verification**

```powershell
npm run test:requirement-clarification
npm run lint
```

Expected: tests and lint pass.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/requirement-clarification.ts src/app/api/requirement-clarifications src/app/api/requirement-decision-packages
git commit -m "feat: add clarification synthesis handoff"
```

---

### Task 6: Workbench UI For Requirement Clarification

**Files:**
- Modify: `src/app/workbench.tsx`
- Modify: `src/app/globals.css`

- [ ] **Step 1: Add nav tab**

In `src/app/workbench.tsx`, extend the `Tab` type:

```ts
type Tab = "projects" | "prompts" | "user-samples" | "segmentation-models" | "user-segments" | "user-profiles" | "role-simulations" | "clarifications" | "analysis" | "structure" | "requirements" | "prds" | "changes" | "documents" | "candidates" | "knowledge" | "search";
```

Change the product planning `navSections` item to include `clarifications` before `analysis`:

```ts
{ label: "产品规划", items: [["clarifications", "需求澄清", HelpCircle], ["analysis", "需求分析和业务逻辑", ClipboardList], ["requirements", "需求池", Lightbulb], ["prds", "PRD", FileText], ["changes", "更新建议", Boxes]] },
```

Update `tabKeys`:

```ts
const tabKeys: Tab[] = ["projects", "prompts", "user-samples", "segmentation-models", "user-segments", "user-profiles", "role-simulations", "clarifications", "analysis", "structure", "requirements", "prds", "changes", "documents", "candidates", "knowledge", "search"];
```

- [ ] **Step 2: Load clarification data**

In `loadWorkspace`, add `"requirement-clarifications"` to `names` and map it to `clarifications`:

```ts
const names = ["user-samples", "segmentation-models", "user-segments", "user-profiles", "role-simulations", "requirement-clarifications", "requirements", "requirement-analyses", "documents", "candidates", "knowledge", "prds", "changesets"];
setData(Object.fromEntries(names.map((name, index) => [
  name === "changesets" ? "changes" :
  name === "requirement-analyses" ? "analysis" :
  name === "requirement-clarifications" ? "clarifications" :
  name,
  rows[index],
])));
```

- [ ] **Step 3: Render the module**

Add this render branch:

```tsx
{tab === "clarifications" && <RequirementClarificationsModule
  rows={data.clarifications ?? []}
  requirements={data.requirements ?? []}
  analyses={data.analysis ?? []}
  segments={data["user-segments"] ?? []}
  profiles={data["user-profiles"] ?? []}
  models={data["segmentation-models"] ?? []}
  projectId={projectId}
  run={run}
/>}
```

- [ ] **Step 4: Add `RequirementClarificationsModule` component**

Place this component near `RequirementAnalysisModule`:

```tsx
function RequirementClarificationsModule({
  rows, requirements, analyses, segments, profiles, models, projectId, run,
}: {
  rows: Row[]; requirements: Row[]; analyses: Row[]; segments: Row[]; profiles: Row[]; models: Row[]; projectId: string; run: Run;
}) {
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);
  const [answer, setAnswer] = useState("");
  const [manualContext, setManualContext] = useState("");

  const openDetail = async (id: string) => setDetail(await api<Row>(`/api/requirement-clarifications/${id}`));
  const refreshDetail = async () => { if (detail?.id) setDetail(await api<Row>(`/api/requirement-clarifications/${detail.id}`)); };

  const createSession = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      title: form.get("title"),
      requirementId: form.get("requirementId") || undefined,
      analysisId: form.get("analysisId") || undefined,
      useKnowledgeContext: form.get("useKnowledgeContext") === "on",
      manualContext: form.get("manualContext"),
      selectedUserSegmentIds: form.getAll("selectedUserSegmentIds"),
      selectedUserProfileIds: form.getAll("selectedUserProfileIds"),
      selectedSegmentationModelIds: form.getAll("selectedSegmentationModelIds"),
    };
    run("创建澄清会话", async () => {
      const saved = await api<Row>(`/api/projects/${projectId}/requirement-clarifications`, json(body));
      setCreating(false);
      setDetail(saved);
    });
  };

  const action = (name: string, url: string, body?: unknown) => run(name, async () => {
    const result = await api<Row>(url, body === undefined ? { method: "POST" } : json(body));
    setDetail(result.session ?? result);
  });

  const currentQuestions = (detail?.turns ?? [])
    .filter((turn: Row) => turn.role === "ASSISTANT")
    .map((turn: Row) => {
      try { return JSON.parse(turn.content); } catch { return null; }
    })
    .filter(Boolean)
    .at(-1);

  return <section className="stack">
    <div className="management-toolbar">
      <div><h2>需求澄清</h2><p>从模糊想法进入多轮追问、readiness 门槛、PRD 和候选知识承接</p></div>
      <button className="primary" onClick={() => setCreating(true)}><Plus size={14}/>新建澄清</button>
    </div>
    <Cards rows={rows} empty="还没有需求澄清会话">{(item) => <>
      <div className="heading"><b>{item.title}</b><Status value={item.readinessStatus}/></div>
      <p>{item.summary || item.manualContext || "尚未形成摘要"}</p>
      <small>{item.sessionStatus} · readiness {Math.round((item.readinessScore ?? 0) * 100)}% · {dateText(item.updatedAt)}</small>
      <div className="row-actions"><button onClick={() => openDetail(item.id)}><Eye size={13}/>打开</button></div>
    </>}</Cards>

    {creating && <Modal title="新建需求澄清" className="analysis-create-modal" onClose={() => setCreating(false)}>
      <form className="form" onSubmit={createSession}>
        <input name="title" placeholder="一句话需求，例如：我要做勋章系统" required/>
        <label className="form-switch"><input name="useKnowledgeContext" type="checkbox" defaultChecked/>使用项目知识库检索</label>
        <label>补充信息<textarea name="manualContext" placeholder="会议纪要、用户反馈、运营观察、临时规则或其他背景"/></label>
        <div className="form-row">
          <label>关联需求<select name="requirementId"><option value="">不关联</option>{requirements.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>关联需求分析<select name="analysisId"><option value="">不关联</option>{analyses.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        </div>
        <div className="form-block">
          <b>用户洞察上下文</b>
          <div className="checks">{segments.map((item) => <label key={item.id}><input type="checkbox" name="selectedUserSegmentIds" value={item.id}/>{item.name}</label>)}</div>
          <div className="checks">{profiles.map((item) => <label key={item.id}><input type="checkbox" name="selectedUserProfileIds" value={item.id}/>{item.name}</label>)}</div>
          <div className="checks">{models.map((item) => <label key={item.id}><input type="checkbox" name="selectedSegmentationModelIds" value={item.id}/>{item.name}</label>)}</div>
        </div>
        <div className="modal-actions"><button type="button" onClick={() => setCreating(false)}>取消</button><button className="primary">创建</button></div>
      </form>
    </Modal>}

    {detail && <Modal title="需求澄清详情" className="clarification-modal" onClose={() => setDetail(null)}>
      <div className="clarification-layout">
        <section className="stack">
          <div className="form-block"><div className="heading"><b>{detail.title}</b><Status value={detail.readinessStatus}/></div><p>{detail.manualContext || "暂无补充信息"}</p><small>{detail.useKnowledgeContext ? "使用知识库检索" : "未使用知识库，产物会标记 knowledge_not_checked"}</small></div>
          <div className="actions">
            <button onClick={() => action("刷新上下文", `/api/requirement-clarifications/${detail.id}/context`)}>刷新上下文</button>
            <button onClick={() => action("生成下一问", `/api/requirement-clarifications/${detail.id}/questions`)}>生成下一问</button>
            <button onClick={() => action("生成决策包", `/api/requirement-clarifications/${detail.id}/synthesize`, { kind:"decision_package" })}>生成决策包</button>
            <button onClick={() => action("PRD 承接", `/api/requirement-clarifications/${detail.id}/handoff-prd`)}>生成 PRD</button>
          </div>
          <div className="mini-list">{(detail.sources ?? []).map((source: Row) => <div key={source.id}><b>{source.title}</b><p>{source.excerpt || "暂无摘要"}</p></div>)}</div>
        </section>
        <section className="stack">
          <div className="form-block"><b>{currentQuestions?.roundGoal || "等待生成下一轮问题"}</b>{(currentQuestions?.questions ?? []).map((question: Row) => <p key={question.id}><b>{question.dimension}</b>：{question.question}<br/><small>{question.why}</small></p>)}</div>
          <form className="form" onSubmit={(event) => { event.preventDefault(); if (!answer.trim()) return; action("提交回答", `/api/requirement-clarifications/${detail.id}/answers`, { content:answer }); setAnswer(""); }}>
            <textarea value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="回答当前问题，也可以补充新材料"/>
            <div className="modal-actions"><button className="primary">提交回答</button></div>
          </form>
        </section>
        <section className="stack">
          <div className="readiness-grid">{(detail.slots ?? []).map((slot: Row) => <div key={slot.id}><span>{slot.dimension}</span><strong>{slot.status}</strong><small>{slot.source}</small></div>)}</div>
          <div className="mini-list">{(detail.conflicts ?? []).map((conflict: Row) => <div key={conflict.id}><b>{conflict.conflictLevel}</b><p>{conflict.description}</p><button onClick={() => action("处理冲突", `/api/requirement-clarifications/${detail.id}/conflicts/${conflict.id}/resolve`, { action:"reuse", reason:"人工确认复用" })}>复用</button></div>)}</div>
          <div className="mini-list">{(detail.decisionPackages ?? []).map((pkg: Row) => <div key={pkg.id}><b>{pkg.title}</b><p>{pkg.content.slice(0, 240)}</p><button onClick={() => action("确认决策包", `/api/requirement-decision-packages/${pkg.id}/confirm`)}>确认</button></div>)}</div>
        </section>
      </div>
    </Modal>}
  </section>;
}
```

- [ ] **Step 5: Add CSS**

Append to `src/app/globals.css`:

```css
.modal.clarification-modal{width:min(1180px,100%)}
.clarification-layout{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:14px;align-items:start}
.clarification-layout .readiness-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
@media(max-width:1100px){.clarification-layout{grid-template-columns:1fr}.clarification-layout .readiness-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
```

- [ ] **Step 6: Run verification**

```powershell
npm run lint
```

Expected: lint passes. If the component makes `workbench.tsx` too large to safely edit, split it into `src/components/requirement-clarifications-module.tsx` and import it from `workbench.tsx`.

- [ ] **Step 7: Commit**

```powershell
git add src/app/workbench.tsx src/app/globals.css
git commit -m "feat: add requirement clarification workbench"
```

---

### Task 7: Entry Buttons From Existing Modules

**Files:**
- Modify: `src/app/workbench.tsx`

- [ ] **Step 1: Add helper for opening clarification tab**

Inside `Workbench`, add:

```ts
const openClarificationFor = async (payload: Row) => {
  await run("创建澄清会话", async () => {
    const saved = await api<Row>(`/api/projects/${projectId}/requirement-clarifications`, json({
      title: payload.title,
      requirementId: payload.requirementId,
      analysisId: payload.analysisId,
      manualContext: payload.manualContext,
      useKnowledgeContext: payload.useKnowledgeContext ?? true,
      selectedUserSegmentIds: payload.selectedUserSegmentIds ?? [],
      selectedUserProfileIds: payload.selectedUserProfileIds ?? [],
      selectedSegmentationModelIds: payload.selectedSegmentationModelIds ?? [],
    }));
    setTab("clarifications");
    setMessage(`已创建澄清会话：${saved.title}`);
  });
};
```

Pass `openClarificationFor` into `Requirements`, `RequirementAnalysisModule`, `UserSegmentsModule`, `UserProfilesModule`, and `RoleSimulationsModule`.

- [ ] **Step 2: Add button in `Requirements`**

Update the `Requirements` props to include `openClarificationFor`. In each row action, add:

```tsx
<button onClick={() => openClarificationFor({ title:item.title, requirementId:item.id, manualContext:item.description })}><HelpCircle size={13}/>澄清需求</button>
```

- [ ] **Step 3: Add button in `RequirementAnalysisModule`**

Update props and row actions:

```tsx
<button onClick={() => openClarificationFor({ title:item.title, analysisId:item.id, manualContext:item.supplemental })}><HelpCircle size={13}/>继续澄清</button>
```

- [ ] **Step 4: Add user insight buttons**

In user segment cards:

```tsx
<button onClick={() => openClarificationFor({ title:`基于${item.name}的需求澄清`, manualContext:item.requirementStrategy || item.evidenceSummary, selectedUserSegmentIds:[item.id] })}><HelpCircle size={13}/>基于该用户澄清</button>
```

In user profile cards:

```tsx
<button onClick={() => openClarificationFor({ title:`基于${item.name}的需求澄清`, manualContext:item.productImplications || item.summary, selectedUserProfileIds:[item.id] })}><HelpCircle size={13}/>基于该画像澄清</button>
```

In role simulation cards:

```tsx
<button onClick={() => openClarificationFor({ title:`基于${item.scenarioType}的需求澄清`, manualContext:typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? {}), selectedUserProfileIds:[item.profileId].filter(Boolean), selectedUserSegmentIds:[item.segmentId].filter(Boolean) })}><HelpCircle size={13}/>基于模拟澄清</button>
```

- [ ] **Step 5: Run verification**

```powershell
npm run lint
```

Expected: lint passes.

- [ ] **Step 6: Commit**

```powershell
git add src/app/workbench.tsx
git commit -m "feat: connect clarification entry points"
```

---

### Task 8: Integration Test Script And Final Verification

**Files:**
- Create: `scripts/test-requirement-clarification-api.mjs`
- Modify: `package.json`

- [ ] **Step 1: Add API test script**

Add to `package.json`:

```json
"test:requirement-clarification-api": "node scripts/test-requirement-clarification-api.mjs"
```

Create `scripts/test-requirement-clarification-api.mjs`:

```js
import assert from "node:assert/strict";

const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

async function request(path, init) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${path} failed: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

const project = await request("/api/projects", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: `澄清验收项目 ${Date.now()}`,
    description: "用于需求澄清 P0 验收",
    stage: "PLANNING",
    modules: [{ name: "增长", description: "增长相关能力" }],
  }),
});

const session = await request(`/api/projects/${project.id}/requirement-clarifications`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    title: "我要做勋章系统",
    useKnowledgeContext: false,
    manualContext: "运营观察：希望提升内容生产和活跃，但缺少用户原话。",
  }),
});
assert.equal(session.title, "我要做勋章系统");
assert.equal(session.useKnowledgeContext, false);

const context = await request(`/api/requirement-clarifications/${session.id}/context`, { method: "POST" });
assert.ok(context.riskTags.includes("knowledge_not_checked"));

const asked = await request(`/api/requirement-clarifications/${session.id}/questions`, { method: "POST" });
assert.ok(asked.turns.some((turn) => turn.role === "ASSISTANT"));

const answered = await request(`/api/requirement-clarifications/${session.id}/answers`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ content: "目标是提升内容生产和活跃，目标用户是内容创作者，P0 先激励发帖和评论，成功指标看发帖率和评论率。" }),
});
assert.ok(["NEEDS_CLARIFICATION", "READY_FOR_SYNTHESIS", "READY_FOR_PRD"].includes(answered.readinessStatus));

const synthesized = await request(`/api/requirement-clarifications/${session.id}/synthesize`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ kind: "decision_package" }),
});
assert.ok(synthesized.artifact.id);

const confirmed = await request(`/api/requirement-decision-packages/${synthesized.artifact.id}/confirm`, { method: "POST" });
assert.ok(["READY_FOR_PRD", "NEEDS_EVIDENCE", "EXPERIMENT_FIRST", "NOT_RECOMMENDED"].includes(confirmed.readinessStatus));

console.log(JSON.stringify({ passed: ["create", "manual-context", "question", "answer", "synthesize", "confirm"] }, null, 2));
```

- [ ] **Step 2: Run full verification**

Start the app with existing infrastructure:

```powershell
npm run db:generate
npm run lint
npm run test:requirement-clarification
```

If Docker services and DB are running:

```powershell
npm run build
npm run test:requirement-clarification-api
```

Expected:

- Prisma generation succeeds.
- Lint succeeds.
- Pure tests succeed.
- Build succeeds.
- API script creates a project, creates a clarification session without knowledge context, generates a question, records an answer, creates and confirms a decision package.

- [ ] **Step 3: Manual UI smoke test**

Run:

```powershell
npm run dev
```

Open the app and verify:

- Product planning nav shows「需求澄清」.
- New clarification modal supports disabling knowledge retrieval and adding补充信息.
- A session can be opened.
- Refresh context preserves `knowledge_not_checked`.
- Generate next question shows a question.
- Submit answer updates slots/readiness.
- Generate decision package shows an artifact.

- [ ] **Step 4: Commit**

```powershell
git add package.json scripts/test-requirement-clarification-api.mjs
git commit -m "test: add requirement clarification acceptance coverage"
```

---

## Self-Review

Spec coverage:

- Existing project integration: Tasks 1, 3, 6, and 7.
- Data model: Task 1.
- Optional knowledge context and manual context: Tasks 2, 3, 6, and 8.
- AI fallback and readiness gates: Tasks 2 and 4.
- Session, turns, slots, sources, conflicts: Tasks 1, 3, and 4.
- Decision package, PRD handoff, candidate knowledge extraction: Task 5.
- UI and entry points: Tasks 6 and 7.
- Testing and acceptance: Tasks 2 and 8.

Type consistency:

- The plan uses Prisma enum names from Task 1 in later service code.
- `readinessStatus` string values match the spec and model enum names.
- `sourceRefs` consistently uses `clarification_session`, `clarification_turn`, `clarification_source`, and `clarification_slot`.
- Candidate knowledge session sources go into `CandidateKnowledge.aiOutput.clarificationSourceRefs`, matching the approved design.

Execution note:

- Task 2 starts with pure functions so later API/UI work can rely on tested rules.
- Task 6 intentionally keeps the first UI inside `workbench.tsx`; if the file becomes too fragile, split the module into `src/components/requirement-clarifications-module.tsx` during that task and keep the same API calls.
