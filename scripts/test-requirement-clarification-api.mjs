import assert from "node:assert/strict";

const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const jsonHeaders = { "Content-Type": "application/json" };
const prdGateDimensions = ["businessGoal", "targetUsers", "featureScope", "businessRules", "metricsAcceptance", "riskCompliance"];

let project;

async function request(path, init = {}) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${path} failed: ${response.status} ${JSON.stringify(data)}`);
  }
  return data;
}

async function cleanupProject() {
  if (!project?.id || process.env.E2E_KEEP_PROJECT === "1") return;
  try {
    await request(`/api/projects/${project.id}`, { method: "DELETE" });
  } catch (error) {
    console.warn(`cleanup failed for project ${project.id}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

try {
  project = await request("/api/projects", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      name: `Clarification acceptance ${Date.now()}`,
      description: "Temporary project for requirement clarification P0 API acceptance.",
      stage: "PLANNING",
      modules: [{ name: "Growth", description: "Growth related capabilities" }],
    }),
  });
  assert.ok(project.id, "project id is returned");

  const agentInitialMessage = "I want to build a creator onboarding checklist so new users publish faster.";
  const agentSession = await request(`/api/projects/${project.id}/requirement-clarifications`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      initialMessage: agentInitialMessage,
      useKnowledgeContext: false,
    }),
  });
  assert.equal(agentSession.title, agentInitialMessage);
  assert.equal(agentSession.useKnowledgeContext, false);
  assert.ok(agentSession.turns.some((turn) => turn.role === "USER" && turn.content === agentInitialMessage));
  assert.ok(agentSession.turns.some((turn) => turn.role === "ASSISTANT"));
  const initialNeedSlot = agentSession.slots.find((slot) => slot.dimension === "originalNeed");
  assert.equal(initialNeedSlot.status, "PARTIAL");
  assert.equal(initialNeedSlot.value, agentInitialMessage);
  assert.equal(initialNeedSlot.source, "initial_user_message");

  const session = await request(`/api/projects/${project.id}/requirement-clarifications`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      title: "Evaluate badge system",
      useKnowledgeContext: false,
      manualContext: "Operator observation: we want to improve creator engagement, but the current evidence is stakeholder notes and a few feedback records.",
    }),
  });
  assert.equal(session.title, "Evaluate badge system");
  assert.equal(session.useKnowledgeContext, false);
  assert.ok(Array.isArray(session.slots));
  assert.equal(session.workflowState.memoryScope.projectId, project.id);
  assert.equal(session.workflowState.memoryScope.sessionId, session.id);
  assert.equal(session.workflowState.phase, "NEED_ANALYSIS");

  const context = await request(`/api/requirement-clarifications/${session.id}/context`, { method: "POST" });
  assert.ok(context.riskTags.includes("knowledge_not_checked"));
  assert.ok(context.sources.some((source) => source.sourceType === "manual"));

  const firstQuestionRound = await request(`/api/requirement-clarifications/${session.id}/questions`, { method: "POST" });
  assert.ok(firstQuestionRound.turns.some((turn) => turn.role === "ASSISTANT"));

  const firstAnswer = await request(`/api/requirement-clarifications/${session.id}/answers`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      content: [
        "The business goal is creator engagement and growth.",
        "Target users are creators and operators.",
        "Evidence includes feedback records, stakeholder notes, and an interview summary.",
        "The opportunity is a visible motivation problem in the publishing scenario.",
        "P0 MVP scope is issuing and displaying badges only.",
        "Rules cover grant workflow, permission limits, rollback, and review status.",
        "Success metrics are publish rate, comment rate, and activation.",
      ].join(" "),
    }),
  });
  assert.ok(["NEEDS_CLARIFICATION", "READY_FOR_SYNTHESIS", "READY_FOR_PRD"].includes(firstAnswer.readinessStatus));
  assert.equal(firstAnswer.workflowState.memoryScope.projectId, project.id);
  assert.ok(["NEED_ANALYSIS", "NEED_ANALYSIS_REVIEW", "NEED_ANALYSIS_CONFIRMED"].includes(firstAnswer.workflowState.phase));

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

  const secondQuestionRound = await request(`/api/requirement-clarifications/${session.id}/questions`, { method: "POST" });
  const assistantTurns = secondQuestionRound.turns.filter((turn) => turn.role === "ASSISTANT");
  assert.ok(assistantTurns.length >= 2);

  const answered = await request(`/api/requirement-clarifications/${session.id}/answers`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ content: "Badge loop" }),
  });
  assert.ok(["READY_FOR_SYNTHESIS", "READY_FOR_PRD"].includes(answered.readinessStatus), `unexpected readiness: ${answered.readinessStatus}`);

  const synthesized = await request(`/api/requirement-clarifications/${session.id}/synthesize`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ kind: "decision_package" }),
  });
  assert.ok(synthesized.artifact.id);
  assert.equal(synthesized.artifact.status, "DRAFT");

  const confirmed = await request(`/api/requirement-decision-packages/${synthesized.artifact.id}/confirm`, { method: "POST" });
  assert.ok(
    ["READY_FOR_SYNTHESIS", "READY_FOR_PRD"].includes(confirmed.readinessStatus),
    `unexpected confirmed readiness: ${confirmed.readinessStatus}`,
  );
  assert.ok(confirmed.decisionPackages.some((item) => item.id === synthesized.artifact.id && item.status === "CONFIRMED"));

  let readyForPrd = confirmed;
  for (const dimension of prdGateDimensions) {
    readyForPrd = await request(`/api/requirement-clarifications/${session.id}/slots/${dimension}`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ status: "CONFIRMED", value: `${dimension} accepted for PRD handoff` }),
    });
  }
  assert.equal(readyForPrd.readinessStatus, "READY_FOR_PRD");

  const handoff = await request(`/api/requirement-clarifications/${session.id}/handoff-prd`, { method: "POST" });
  assert.ok(handoff.prd.id);
  assert.ok(handoff.prd.blocks.length > 0);
  assert.equal(handoff.session.sessionStatus, "PRD_DRAFT_CREATED");

  const extracted = await request(`/api/requirement-clarifications/${session.id}/extract-knowledge`, { method: "POST" });
  assert.ok(extracted.candidate.id);
  assert.equal(extracted.candidate.aiOutput.source, "requirement_clarification");
  assert.equal(extracted.candidate.aiOutput.decisionPackageId, synthesized.artifact.id);

  console.log(JSON.stringify({
    passed: ["create", "manual-context", "question", "answer", "synthesize", "confirm", "slot-confirm", "handoff-prd", "extract-knowledge"],
    readinessStatus: handoff.session.readinessStatus,
  }, null, 2));
} finally {
  await cleanupProject();
}
