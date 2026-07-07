import assert from "node:assert/strict";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3001";
const summary = [];

async function request(path, init) {
  const response = await fetch(`${base}${path}`, init);
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(`${path}: ${data?.error ?? response.statusText}`);
  return data;
}

const post = (path, body) => request(path, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const health = await request("/api/health");
assert.equal(health.status, "healthy");
summary.push("health");

const project = await post("/api/projects", { name: `E2E ${Date.now()}`, description: "Task 1-5 acceptance" });
const requirement = await post(`/api/projects/${project.id}/requirements`, { title: "会员到期规则", description: "明确权益失效时间" });
const analysis = await post(`/api/projects/${project.id}/requirement-analyses`, {
  requirementId: requirement.id,
  title: "会员到期提醒需求分析",
  moduleName: "会员体系",
  sourceOptions: ["用户反馈"],
  typeOptions: ["功能优化"],
  targetVersion: "V0.1",
  urgency: "中",
  linkHistory: false,
  supplemental: "用户经常不清楚权益何时失效",
});
assert.equal(analysis.status, "DRAFT");
const answeredAnalysis = await request(`/api/requirement-analyses/${analysis.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    status: "INFO_CONFIRMED",
    answers: {
      llmIntent: { options: ["未提出 LLM"], note: "会员到期规则是确定性业务规则，不需要模型生成。" },
      triage: { options: ["可进入分析"], note: "客服记录中多次出现" },
      outcomes: { options: ["降低风险"], note: "看投诉量下降" },
    },
  }),
});
assert.equal(answeredAnalysis.status, "INFO_CONFIRMED");
const llmClaimAnalysis = await post(`/api/projects/${project.id}/requirement-analyses`, {
  title: "AI 工单筛选需求分析",
  moduleName: "客服后台",
  sourceOptions: ["产品规划"],
  typeOptions: ["AI 能力", "后台能力"],
  targetVersion: "V0.1",
  urgency: "中",
  linkHistory: false,
  supplemental: "用户原话希望用 AI 帮客服主管筛选工单，但实际目标是保存多条件筛选。",
});
const llmClaimAnswered = await request(`/api/requirement-analyses/${llmClaimAnalysis.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    status: "INFO_CONFIRMED",
    answers: {
      llmIntent: { options: ["明确提出 LLM"], note: "原始表述提到用 AI 筛选工单。" },
      llmTaskNeed: { options: ["只是搜索/筛选"], note: "目标是多条件筛选和保存常用筛选。" },
      llmAlternativeAssessment: { options: ["筛选/排序", "非 LLM 方案可满足"], note: "规则筛选、排序和保存筛选条件即可满足。" },
      llmNecessityDecision: { options: ["不建议采用 LLM"], note: "不生成模型行为规格，按非 LLM PRD 承接。" },
    },
  }),
});
assert.equal(llmClaimAnswered.answers.llmNecessityDecision.options[0], "不建议采用 LLM");
const frameworkAnalysis = await post(`/api/requirement-analyses/${analysis.id}/generate`, { kind: "framework" });
assert.equal(frameworkAnalysis.analysisPriority, "P1");
const mindmapAnalysis = await post(`/api/requirement-analyses/${analysis.id}/generate`, { kind: "mindmap" });
assert.ok(mindmapAnalysis.artifacts.some((item) => item.artifactType === "MINDMAP"));
const logicAnalysis = await post(`/api/requirement-analyses/${analysis.id}/generate`, { kind: "business_logic" });
assert.ok(logicAnalysis.artifacts.some((item) => item.artifactType === "BUSINESS_LOGIC"));
const promptAnalysis = await post(`/api/requirement-analyses/${analysis.id}/generate`, { kind: "prototype_prompt", tools: ["CURSOR", "FIGMA"] });
assert.ok(promptAnalysis.artifacts.filter((item) => item.artifactType === "PROTOTYPE_PROMPT").length >= 2);
const extractedFromAnalysis = await request(`/api/requirement-analyses/${analysis.id}/extract-knowledge`, { method: "POST" });
assert.equal(extractedFromAnalysis.length, 1);
assert.equal(extractedFromAnalysis[0].status, "PENDING_CONFIRM");
summary.push("requirement-analysis-workflow");
const prd = await post(`/api/projects/${project.id}/prds`, {
  title: "会员体系 PRD",
  content: "# 会员到期\n\n会员到期后，权益保留至当日 24:00。",
  requirementIds: [requirement.id],
});
assert.equal(prd.requirementLinks.length, 1);
assert.ok(prd.blocks.length >= 1);
assert.equal(prd.blocks[0].type, "heading");
const prdV2 = await request(`/api/prds/${prd.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ content: "# 会员到期 V2\n\n会员到期后，权益保留至当日 24:00。" }),
});
assert.equal(prdV2.currentVersion, 2);
const prdDetail = await request(`/api/prds/${prd.id}`);
assert.ok(prdDetail.blocks.length >= 2);
const savedBlocks = await request(`/api/prds/${prd.id}/blocks`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    blocks: [
      { type: "heading", content: { level: 1, text: "会员到期规则" }, sortOrder: 0 },
      { type: "paragraph", content: { text: "会员到期后，权益保留至当日 24:00，中文保存后不得乱码。" }, sortOrder: 1 },
      { type: "code", content: { language: "json", code: "{\"expireAt\":\"24:00\"}", wrap: true }, sortOrder: 2 },
      { type: "mermaid", content: { diagramType: "flowchart", source: "flowchart TD\n  A-->B" }, sortOrder: 3 },
    ],
  }),
});
assert.equal(savedBlocks.length, 4);
const afterSave = await request(`/api/prds/${prd.id}`);
assert.equal(afterSave.blocks[1].content.text, "会员到期后，权益保留至当日 24:00，中文保存后不得乱码。");
const invalidBlocks = await fetch(`${base}/api/prds/${prd.id}/blocks`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ blocks: [{ type: "bad_block", content: {}, sortOrder: 0 }] }),
});
assert.equal(invalidBlocks.status, 400);
const comment = await post(`/api/prds/${prd.id}/comments`, { blockId: savedBlocks[1].id, content: "请确认中文评论不乱码" });
assert.equal(comment.status, "OPEN");
const resolvedComment = await request(`/api/prd-comments/${comment.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "RESOLVED" }),
});
assert.equal(resolvedComment.status, "RESOLVED");
const generatedPrdDraft = await request(`/api/prds/${prd.id}/generate`, { method: "POST" });
assert.ok(generatedPrdDraft.blocks.length > 4);
const prdReview = await request(`/api/prds/${prd.id}/review`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ blocks: savedBlocks }),
});
assert.ok(Array.isArray(prdReview.issues));
const publishedPrd = await request(`/api/prds/${prd.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "publish", summary: "发布中文 blocks 快照" }),
});
assert.equal(publishedPrd.currentVersion, 3);
assert.ok(publishedPrd.versions[0].blocksSnapshot.length >= 4);
const prdCandidates = await request(`/api/prds/${prd.id}/extract-knowledge`, { method: "POST" });
assert.ok(prdCandidates.length >= 1);
summary.push("project-requirement-prd-blocks");

const documentForm = new FormData();
documentForm.append("logicalName", "会员体系说明");
documentForm.append("file", new Blob(["# 会员到期\n\n会员到期后，权益保留至当日 24:00。\n\n# 续费\n\n续费后立即恢复权益。"], { type: "text/markdown" }), "member.md");
const document = await request(`/api/projects/${project.id}/documents`, { method: "POST", body: documentForm });
const parsed = await request(`/api/documents/${document.id}/parse`, { method: "POST" });
assert.match(parsed.rawText, /权益保留/);
const chunks = await request(`/api/documents/${document.id}/chunks`, { method: "POST" });
assert.ok(chunks.length >= 2);
assert.ok(chunks.every((chunk) => chunk.indexStatus === "INDEXED"));
summary.push("upload-parse-chunk-index");

const extracted = await request(`/api/documents/${document.id}/extract`, { method: "POST" });
assert.equal(extracted.length, 1);
assert.equal(extracted[0].status, "PENDING_CONFIRM");
assert.ok(extracted[0].sources.length > 0);
const extractedAgain = await request(`/api/documents/${document.id}/extract`, { method: "POST" });
assert.equal(extractedAgain.length, extracted.length);
assert.equal(extractedAgain[0].id, extracted[0].id);
const formal = await post(`/api/candidates/${extracted[0].id}/action`, { action: "confirm" });
assert.equal(formal.status, "CONFIRMED");
assert.equal(formal.versions[0].indexStatus, "INDEXED");
const formalV2 = await request(`/api/knowledge/${formal.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ content: "会员到期后，权益保留至当日 24:00，并记录到期事件。" }),
});
assert.equal(formalV2.currentVersion, 2);
assert.equal(formalV2.versions[0].indexStatus, "INDEXED");
assert.equal(formalV2.versions[0].metadata.source, "manual_edit");
assert.equal(formalV2.versions[0].metadata.changeType, "MODIFY");
assert.equal(formalV2.versions[0].metadata.reason, "知识库页面手动编辑");

const updateForm = new FormData();
updateForm.append("file", new Blob(["# 会员到期 V3\n\n会员到期后进入 7 天宽限期，宽限期内仍可查看历史权益。"], { type: "text/markdown" }), "member-v3.md");
const updateSet = await request(`/api/projects/${project.id}/knowledge-updates/analyze`, { method: "POST", body: updateForm });
assert.equal(updateSet.status, "PENDING");
assert.equal(updateSet.baseSnapshot.source, "knowledge_update_upload");
assert.ok(updateSet.items.length >= 1);
assert.equal(updateSet.baseSnapshot.stats.modify >= 1, true);
assert.equal(updateSet.baseSnapshot.items[0].evidence.newSource.rawText.includes("7 天宽限期"), true);
assert.equal(updateSet.baseSnapshot.items[0].evidence.oldSources.length >= 1, true);
const updateList = await request(`/api/projects/${project.id}/knowledge-updates`);
assert.ok(updateList.some((item) => item.id === updateSet.id));
const updateDetail = await request(`/api/knowledge-updates/${updateSet.id}`);
assert.equal(updateDetail.items[0].status, "PENDING");
const approvedUpdateItem = await request(`/api/knowledge-update-items/${updateDetail.items[0].id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "APPROVED", contentAfter: "会员到期后进入 7 天宽限期，宽限期内仍可查看历史权益。" }),
});
assert.equal(approvedUpdateItem.status, "APPROVED");
const rejectApprovedUpdateItem = await fetch(`${base}/api/knowledge-update-items/${updateDetail.items[0].id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "REJECTED" }),
});
assert.equal(rejectApprovedUpdateItem.status, 400);
const editApprovedUpdateItem = await fetch(`${base}/api/knowledge-update-items/${updateDetail.items[0].id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ contentAfter: "批准后不应允许再次编辑。" }),
});
assert.equal(editApprovedUpdateItem.status, 400);
const appliedUpdateSet = await request(`/api/knowledge-updates/${updateSet.id}/apply`, { method: "POST" });
assert.equal(appliedUpdateSet.status, "APPROVED");
const editAppliedUpdateItem = await fetch(`${base}/api/knowledge-update-items/${updateDetail.items[0].id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "已应用后不应允许修改" }),
});
assert.equal(editAppliedUpdateItem.status, 400);
const duplicateApply = await fetch(`${base}/api/knowledge-updates/${updateSet.id}/apply`, { method: "POST" });
assert.equal(duplicateApply.status, 400);
const updatedFormal = await request(`/api/knowledge/${formal.id}`);
assert.equal(updatedFormal.currentVersion, 3);
assert.equal(updatedFormal.versions[0].metadata.changeSetId, updateSet.id);
assert.equal(updatedFormal.versions[0].metadata.changeItemId, updateDetail.items[0].id);
assert.equal(updatedFormal.versions[0].metadata.changeType, "MODIFY");
assert.equal(updatedFormal.versions[0].metadata.appliedBy, "local-user");
assert.match(updatedFormal.versions[0].metadata.appliedAt, /^\d{4}-\d{2}-\d{2}T/);
assert.ok(updatedFormal.versions[0].metadata.reason.length > 0);
assert.ok(updatedFormal.versions[0].sources.length >= 1);
assert.equal(updatedFormal.traceSummary.latestChangeType, "MODIFY");
assert.equal(updatedFormal.timeline[0].changeSet.id, updateSet.id);
assert.equal(updatedFormal.timeline[0].evidence.newSource.rawText.includes("7 天宽限期"), true);
assert.equal(updatedFormal.timeline[0].evidence.oldSources.length >= 1, true);
{
  const { ChangeType, ConflictStatus, PrismaClient, ReviewStatus } = await import("@prisma/client");
  const { PrismaMariaDb } = await import("@prisma/adapter-mariadb");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "mysql://knoa:knoa_local_password@localhost:3306/knowledge_workbench");
  const localMysqlHosts = new Set(["localhost", "127.0.0.1", "::1", "mysql"]);
  const adapter = new PrismaMariaDb({
    host: databaseUrl.hostname,
    port: Number(databaseUrl.port || 3306),
    user: decodeURIComponent(databaseUrl.username),
    password: decodeURIComponent(databaseUrl.password),
    database: databaseUrl.pathname.slice(1),
    connectionLimit: 2,
    allowPublicKeyRetrieval: databaseUrl.searchParams.has("allowPublicKeyRetrieval")
      ? databaseUrl.searchParams.get("allowPublicKeyRetrieval") === "true"
      : localMysqlHosts.has(databaseUrl.hostname),
  });
  const prisma = new PrismaClient({ adapter });
  try {
    const conflictSet = await prisma.knowledgeChangeSet.create({
      data: {
        projectId: project.id,
        title: "E2E 多命中冲突状态机",
        summary: "验证 open conflict 不能直接批准",
        baseSnapshot: {
          source: "knowledge_update_upload",
          items: [],
          stats: { needsReview: 1 },
        },
      },
    });
    const conflictItem = await prisma.knowledgeChangeItem.create({
      data: {
        changeSetId: conflictSet.id,
        knowledgeId: formal.id,
        changeType: ChangeType.MODIFY,
        knowledgeType: "BUSINESS_RULE",
        title: "会员到期宽限期多候选",
        contentBefore: "旧正式知识内容",
        contentAfter: "新知识草案内容",
        status: ReviewStatus.PENDING,
      },
    });
    await prisma.knowledgeConflict.create({
      data: {
        changeSetId: conflictSet.id,
        changeItemId: conflictItem.id,
        currentKnowledgeId: formal.id,
        conflictType: "MULTIPLE_KNOWLEDGE_MATCHES",
        description: "命中多个旧知识，需要先选择目标旧知识",
        severity: "MEDIUM",
        status: ConflictStatus.OPEN,
      },
    });
    const approveOpenConflict = await fetch(`${base}/api/knowledge-update-items/${conflictItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    assert.equal(approveOpenConflict.status, 400);
    const selectedConflictTarget = await request(`/api/knowledge-update-items/${conflictItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ knowledgeId: formal.id }),
    });
    assert.equal(selectedConflictTarget.status, "PENDING");
    const resolvedConflict = await prisma.knowledgeConflict.findFirstOrThrow({ where: { changeItemId: conflictItem.id } });
    assert.equal(resolvedConflict.status, ConflictStatus.RESOLVED_MANUAL);
    const approveResolvedConflict = await request(`/api/knowledge-update-items/${conflictItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    assert.equal(approveResolvedConflict.status, "APPROVED");
  } finally {
    await prisma.$disconnect();
  }
}
summary.push("knowledge-update-upload-review-apply");

const regenerateAfterReview = await fetch(`${base}/api/documents/${document.id}/extract`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ force: true }),
});
assert.equal(regenerateAfterReview.status, 400);
const formalList = await request(`/api/projects/${project.id}/knowledge`);
assert.equal(formalList.length, 1);
summary.push("candidate-idempotency-formal-version-index");

const search = await post(`/api/projects/${project.id}/search`, { query: "会员到期后权益什么时候失效", type: "knowledge" });
assert.ok(search.some((item) => item.id === formal.id));
await request(`/api/projects/${project.id}/index`, { method: "POST" });
const rebuiltSearch = await post(`/api/projects/${project.id}/search`, { query: "会员到期后权益什么时候失效", type: "knowledge" });
assert.ok(rebuiltSearch.some((item) => item.id === formal.id));
await post(`/api/projects/${project.id}/changesets`, { title: "会员规则更新建议", summary: "用于验收更新建议 CRUD" });
summary.push("semantic-search-rebuild-changeset");

const replaceSet = await post(`/api/projects/${project.id}/changesets`, {
  title: "会员到期规则替换",
  summary: "验收 REPLACE 记录旧知识终止版本",
  items: [{
    changeType: "REPLACE",
    knowledgeId: formal.id,
    knowledgeType: "BUSINESS_RULE",
    title: "会员到期宽限期新规则",
    contentBefore: updatedFormal.versions[0].content,
    contentAfter: "会员到期后统一进入 7 天宽限期，原立即失效规则作为历史参考。",
  }],
});
const replaceItem = await request(`/api/change-items/${replaceSet.items[0].id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "APPROVED" }),
});
assert.equal(replaceItem.status, "APPROVED");
const replaceApplied = await request(`/api/changesets/${replaceSet.id}/apply`, { method: "POST" });
assert.equal(replaceApplied.status, "APPROVED");
const replacedOld = await request(`/api/knowledge/${formal.id}`);
assert.equal(replacedOld.status, "HISTORICAL_REFERENCE");
assert.equal(replacedOld.currentVersion, 4);
assert.equal(replacedOld.versions[0].status, "HISTORICAL_REFERENCE");
assert.equal(replacedOld.versions[0].metadata.changeType, "REPLACE");
assert.equal(replacedOld.versions[0].metadata.changeSetId, replaceSet.id);
assert.equal(replacedOld.timeline[0].changeType, "REPLACE");
assert.ok(replaceApplied.reviewActions.at(-1).payload.changedKnowledgeIds.includes(formal.id));
summary.push("replace-terminal-version-trace");

const imageForm = new FormData();
imageForm.append("file", new Blob(["not-a-real-image"], { type: "image/png" }), "ocr.png");
const image = await request(`/api/projects/${project.id}/documents`, { method: "POST", body: imageForm });
const imageResponse = await fetch(`${base}/api/documents/${image.id}/parse`, { method: "POST" });
assert.equal(imageResponse.status, 422);
const imageDetail = await request(`/api/documents/${image.id}`);
assert.equal(imageDetail.status, "FAILED");
assert.match(imageDetail.versions[0].parseError, /OCR/);
summary.push("ocr-explicit-failure");

console.log(JSON.stringify({ projectId: project.id, passed: summary }, null, 2));
