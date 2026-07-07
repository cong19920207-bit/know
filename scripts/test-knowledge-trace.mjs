import assert from "node:assert/strict";
import {
  buildKnowledgeTimeline,
  buildTraceSummary,
  buildVersionTraceMetadata,
} from "../src/lib/knowledge-trace.ts";

const createdAtV1 = "2026-07-01T08:00:00.000Z";
const createdAtV2 = "2026-07-04T05:22:00.000Z";
const appliedAt = "2026-07-04T05:23:00.000Z";

const metadata = buildVersionTraceMetadata({
  source: "knowledge_change_set",
  changeSetId: "changeset-1",
  changeItemId: "item-1",
  documentVersionId: "doc-version-1",
  changeType: "MODIFY",
  reason: "新资料将会员宽限期调整为 7 天。",
  appliedBy: "local-user",
  appliedAt,
});

assert.deepEqual(metadata, {
  source: "knowledge_change_set",
  changeSetId: "changeset-1",
  changeItemId: "item-1",
  documentVersionId: "doc-version-1",
  changeType: "MODIFY",
  reason: "新资料将会员宽限期调整为 7 天。",
  appliedBy: "local-user",
  appliedAt,
});

const knowledge = {
  id: "knowledge-1",
  title: "会员到期宽限期",
  currentVersion: 2,
  updatedAt: createdAtV2,
  versions: [
    {
      id: "version-2",
      version: 2,
      title: "会员到期宽限期",
      content: "会员到期后进入 7 天宽限期。",
      status: "CONFIRMED",
      createdBy: "local-user",
      createdAt: createdAtV2,
      metadata,
      changeItemId: "item-1",
      changeItem: {
        id: "item-1",
        title: "会员到期宽限期",
        changeType: "MODIFY",
        contentBefore: "会员到期当天权益立即失效。",
        contentAfter: "会员到期后进入 7 天宽限期。",
        changeSet: {
          id: "changeset-1",
          title: "知识库更新：会员体系 V3.md",
          documentVersionId: "doc-version-1",
          baseSnapshot: {
            items: [
              {
                itemId: "item-1",
                changeType: "MODIFY",
                reason: "命中旧知识，建议修改正式知识。",
                evidence: {
                  newSource: {
                    chunkId: "new-chunk-1",
                    rawText: "会员到期后进入 7 天宽限期。",
                    title: "会员到期宽限期",
                    sectionPath: ["会员体系"],
                  },
                  oldSources: [
                    {
                      chunkId: "old-chunk-1",
                      documentName: "会员体系 V2.md",
                      chunkIndex: 1,
                      sectionPath: ["会员体系"],
                      rawText: "会员到期当天权益立即失效。",
                    },
                  ],
                },
              },
            ],
          },
          documentVersion: {
            id: "doc-version-1",
            version: 1,
            fileName: "会员体系 V3.md",
            document: { id: "document-1", logicalName: "会员体系 V3.md" },
          },
          reviewActions: [
            {
              id: "review-1",
              action: "APPROVE_CHANGE_ITEM",
              actor: "owner",
              payload: { itemId: "item-1" },
              createdAt: "2026-07-04T05:20:00.000Z",
            },
            {
              id: "review-2",
              action: "APPLY_APPROVED_ITEMS",
              actor: "owner",
              payload: { itemIds: ["item-1"], changedKnowledgeIds: ["knowledge-1"] },
              createdAt: appliedAt,
            },
          ],
        },
      },
      sources: [
        {
          id: "source-1",
          chunkId: "new-chunk-1",
          quote: "会员到期后进入 7 天宽限期。",
          chunk: {
            id: "new-chunk-1",
            chunkIndex: 2,
            content: "会员到期后进入 7 天宽限期。",
            sectionPath: ["会员体系"],
            document: { id: "document-1", logicalName: "会员体系 V3.md" },
          },
        },
      ],
    },
    {
      id: "version-1",
      version: 1,
      title: "会员到期宽限期",
      content: "会员到期当天权益立即失效。",
      status: "CONFIRMED",
      createdBy: "system",
      createdAt: createdAtV1,
      metadata: null,
      sources: [],
    },
  ],
};

const summary = buildTraceSummary(knowledge);
assert.deepEqual(summary, {
  currentVersion: 2,
  latestVersionCreatedAt: createdAtV2,
  latestChangeType: "MODIFY",
  latestChangeSetId: "changeset-1",
  latestChangeSetTitle: "知识库更新：会员体系 V3.md",
  latestSourceDocumentTitle: "会员体系 V3.md",
  sourceChunkCount: 1,
});

const timeline = buildKnowledgeTimeline(knowledge);
assert.equal(timeline.length, 2);
assert.equal(timeline[0].version, 2);
assert.equal(timeline[0].changeType, "MODIFY");
assert.equal(timeline[0].reason, "新资料将会员宽限期调整为 7 天。");
assert.equal(timeline[0].changeSet?.id, "changeset-1");
assert.equal(timeline[0].sourceDocument?.title, "会员体系 V3.md");
assert.equal(timeline[0].sourceChunks[0].rawText, "会员到期后进入 7 天宽限期。");
assert.equal(timeline[0].evidence?.oldSources[0].rawText, "会员到期当天权益立即失效。");
assert.equal(timeline[0].reviewActions.length, 2);
assert.equal(timeline[1].changeType, "HISTORICAL_DATA");
assert.equal(timeline[1].reason, "历史版本缺少变更元数据。");

console.log(JSON.stringify({ passed: ["knowledge-trace"] }, null, 2));
