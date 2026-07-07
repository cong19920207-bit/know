import assert from "node:assert/strict";
import {
  buildKnowledgeUpdateDraft,
  buildKnowledgeUpdateSnapshot,
  computeKnowledgeUpdateStats,
} from "../src/lib/knowledge-update-analysis.ts";

const point = {
  title: "会员到期宽限期",
  content: "会员到期后进入 7 天宽限期，宽限期内仍可查看历史权益。",
  knowledgeType: "BUSINESS_RULE",
  confidence: 0.91,
  sourceChunkId: "new-chunk-1",
  sourceText: "自 V3 起，会员到期后进入 7 天宽限期，宽限期内仍可查看历史权益。",
  sectionPath: ["会员体系", "到期规则"],
};

const currentKnowledge = {
  id: "knowledge-1",
  title: "会员到期后权益立即失效",
  knowledgeType: "BUSINESS_RULE",
  status: "CONFIRMED",
  currentVersion: 2,
  content: "会员到期后，所有会员权益立即失效。",
  sourceChunks: [
    {
      chunkId: "old-chunk-1",
      documentName: "会员规则-2026-06.md",
      chunkIndex: 3,
      sectionPath: ["会员体系", "到期规则"],
      content: "会员到期当天，会员权益立即失效，不再保留宽限期。",
      quote: null,
    },
  ],
  retrievalScore: 0.92,
};

const addDraft = buildKnowledgeUpdateDraft(point, []);
assert.equal(addDraft.changeType, "ADD");
assert.equal(addDraft.reviewSignal, "READY");
assert.equal(addDraft.knowledgeId, null);
assert.equal(addDraft.evidence.newKnowledgeDraft.title, point.title);
assert.equal(addDraft.evidence.newKnowledgeDraft.content, point.content);
assert.equal(addDraft.evidence.newKnowledgeDraft.knowledgeType, point.knowledgeType);
assert.equal(addDraft.evidence.newSource.chunkId, "new-chunk-1");
assert.equal(addDraft.evidence.oldSources.length, 0);

const modifyDraft = buildKnowledgeUpdateDraft(point, [currentKnowledge]);
assert.equal(modifyDraft.changeType, "MODIFY");
assert.equal(modifyDraft.reviewSignal, "READY");
assert.equal(modifyDraft.knowledgeId, "knowledge-1");
assert.equal(modifyDraft.contentBefore, "会员到期当天，会员权益立即失效，不再保留宽限期。");
assert.equal(modifyDraft.evidence.oldKnowledge.content, currentKnowledge.content);
assert.equal(modifyDraft.evidence.oldKnowledge.currentVersion, 2);
assert.equal(modifyDraft.evidence.oldSources[0].rawText, "会员到期当天，会员权益立即失效，不再保留宽限期。");
assert.match(modifyDraft.reason, /命中旧知识/);

const deprecateDraft = buildKnowledgeUpdateDraft(
  { ...point, content: "下线旧版会员手工延期规则，不再支持到期后人工延长权益。" },
  [currentKnowledge],
);
assert.equal(deprecateDraft.changeType, "DEPRECATE");
assert.equal(deprecateDraft.reviewSignal, "READY");

const noChangeDraft = buildKnowledgeUpdateDraft(
  { ...point, content: "会员到期后，所有会员权益立即失效。" },
  [currentKnowledge],
);
assert.equal(noChangeDraft.changeType, "NO_CHANGE");
assert.equal(noChangeDraft.reviewSignal, "NO_CHANGE");

const ambiguousDraft = buildKnowledgeUpdateDraft(point, [
  currentKnowledge,
  { ...currentKnowledge, id: "knowledge-2", title: "会员权益到期规则", currentVersion: 1, retrievalScore: 0.9 },
]);
assert.equal(ambiguousDraft.changeType, "MODIFY");
assert.equal(ambiguousDraft.reviewSignal, "NEEDS_REVIEW");
assert.match(ambiguousDraft.reason, /命中多个旧知识/);
assert.equal(ambiguousDraft.evidence.candidateOldKnowledge.length, 2);
assert.equal(ambiguousDraft.evidence.candidateOldKnowledge[0].id, "knowledge-1");
assert.equal(ambiguousDraft.evidence.candidateOldKnowledge[1].id, "knowledge-2");
assert.equal(ambiguousDraft.evidence.candidateOldKnowledge[1].currentVersion, 1);

const stats = computeKnowledgeUpdateStats([addDraft, modifyDraft, deprecateDraft, noChangeDraft, ambiguousDraft]);
assert.deepEqual(stats, {
  extractedItems: 5,
  add: 1,
  modify: 2,
  replace: 0,
  deprecate: 1,
  needsReview: 1,
  noChange: 1,
});

const snapshot = buildKnowledgeUpdateSnapshot({
  documentVersionId: "doc-version-1",
  documentTitle: "会员体系 V3.md",
  points: [point],
  drafts: [modifyDraft, noChangeDraft],
});
assert.equal(snapshot.source, "knowledge_update_upload");
assert.equal(snapshot.comparisonBasis, "ORIGINAL_TEXT");
assert.equal(snapshot.stats.noChange, 1);
assert.equal(snapshot.items[0].evidence.newKnowledgeDraft.content, point.content);
assert.equal(snapshot.items[0].evidence.oldKnowledge.content, currentKnowledge.content);
assert.equal(snapshot.items[0].evidence.newSource.rawText, point.sourceText);
assert.equal(snapshot.items[0].evidence.oldSources[0].chunkId, "old-chunk-1");

console.log(JSON.stringify({ passed: ["knowledge-update-analysis"] }, null, 2));
