import assert from "node:assert/strict";
import {
  buildChangeItemDraft,
  buildChangeSetSnapshot,
  detectChangeIntent,
  extractImpactTerms,
} from "../src/lib/knowledge-change-analysis.ts";
import { buildPrdChangeSegments } from "../src/lib/prd-change-analysis.ts";

const segment = {
  blockId: "prd-block-1",
  headingPath: ["会员权益", "到期规则"],
  title: "会员到期后权益保留 7 天",
  text: "会员到期后进入 7 天宽限期，宽限期内仍可查看历史权益。超过宽限期后权益失效。",
  knowledgeType: "BUSINESS_RULE",
};

const currentKnowledge = {
  id: "knowledge-1",
  title: "会员到期后权益立即失效",
  knowledgeType: "BUSINESS_RULE",
  status: "CONFIRMED",
  content: "会员到期后，所有会员权益立即失效。",
  sourceChunks: [
    {
      chunkId: "chunk-1",
      documentName: "会员规则-2026-06.md",
      chunkIndex: 3,
      sectionPath: ["会员权益", "到期规则"],
      content: "会员到期当天，会员权益立即失效，不再保留宽限期。",
      quote: null,
    },
  ],
  retrievalScore: 0.92,
};

assert.deepEqual(extractImpactTerms("会员到期后权益保留 7 天，续费后恢复资格"), [
  "会员",
  "到期",
  "权益",
  "续费",
  "资格",
]);

assert.equal(detectChangeIntent("下线旧版会员权益入口，不再支持手工延期").intent, "DEPRECATE");
assert.equal(detectChangeIntent("新增会员权益宽限期").intent, "ADD");
assert.equal(detectChangeIntent(segment.text).intent, "UNSPECIFIED");

const addDraft = buildChangeItemDraft(segment, []);
assert.equal(addDraft.changeType, "ADD");
assert.equal(addDraft.reviewSignal, "READY");
assert.equal(addDraft.knowledgeId, null);
assert.equal(addDraft.contentBefore, null);
assert.equal(addDraft.contentAfter, segment.text);
assert.equal(addDraft.evidence.newSource.text, segment.text);

const modifyDraft = buildChangeItemDraft(segment, [currentKnowledge]);
assert.equal(modifyDraft.changeType, "MODIFY");
assert.equal(modifyDraft.reviewSignal, "NEEDS_REVIEW");
assert.equal(modifyDraft.knowledgeId, "knowledge-1");
assert.equal(modifyDraft.contentBefore, "会员到期当天，会员权益立即失效，不再保留宽限期。");
assert.equal(modifyDraft.evidence.oldSources[0].rawText, "会员到期当天，会员权益立即失效，不再保留宽限期。");
assert.match(modifyDraft.reason, /命中当前正式知识/);

const deprecatedDraft = buildChangeItemDraft(
  { ...segment, text: "下线旧版会员权益入口，不再支持会员到期后手工延期。" },
  [currentKnowledge],
);
assert.equal(deprecatedDraft.changeType, "DEPRECATE");
assert.equal(deprecatedDraft.reviewSignal, "READY");
assert.equal(deprecatedDraft.knowledgeId, "knowledge-1");

const snapshot = buildChangeSetSnapshot({
  prdId: "prd-1",
  prdVersion: 2,
  segments: [segment],
  drafts: [modifyDraft],
});
assert.equal(snapshot.prdId, "prd-1");
assert.equal(snapshot.prdVersion, 2);
assert.equal(snapshot.principle, "vector locates candidates, original text decides changes");
assert.equal(snapshot.items[0].evidence.newSource.blockId, "prd-block-1");
assert.equal(snapshot.items[0].evidence.oldSources[0].chunkId, "chunk-1");

const prdSegments = buildPrdChangeSegments([
  {
    blockId: "b-rule",
    headingPath: ["业务规则", "到期处理"],
    text: "会员到期后进入 7 天宽限期。",
  },
  {
    blockId: "b-term",
    headingPath: ["术语", "宽限期"],
    text: "宽限期指会员到期后的权益保留窗口。",
  },
]);
assert.equal(prdSegments[0].title, "到期处理");
assert.equal(prdSegments[0].knowledgeType, "BUSINESS_RULE");
assert.equal(prdSegments[1].knowledgeType, "TERM");

console.log(JSON.stringify({ passed: ["knowledge-change-analysis"] }, null, 2));
