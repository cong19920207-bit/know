import assert from "node:assert/strict";
import {
  blocksToMarkdown,
  createDefaultBlock,
  markdownToInitialBlocks,
  normalizeBlocksForSave,
} from "../src/lib/prd-blocks.ts";

const blocks = markdownToInitialBlocks("# 标题\n\n正文\n\n```mermaid\nflowchart TD\n  A-->B\n```\n\n```ts\nconst name = \"中文\";\n```\n\n- 第一项\n- 第二项\n\n1. 步骤一\n1. 步骤二\n\n- [ ] 待办");

assert.equal(blocks[0].type, "heading");
assert.deepEqual(blocks[0].content, { level: 1, text: "标题" });
assert.equal(blocks[1].type, "paragraph");
assert.equal(blocks[2].type, "mermaid");
assert.equal(blocks[3].type, "code");
assert.equal(blocks[4].type, "bulleted_list");
assert.equal(blocks[5].type, "ordered_list");
assert.equal(blocks[6].type, "todo");

const markdown = blocksToMarkdown(blocks);
assert.match(markdown, /# 标题/);
assert.match(markdown, /正文/);
assert.match(markdown, /```mermaid/);
assert.match(markdown, /```ts/);
assert.match(markdown, /- 第一项/);
assert.match(markdown, /1\. 步骤一/);
assert.match(markdown, /- \[ \] 待办/);

const fallback = normalizeBlocksForSave([]);
assert.equal(fallback.length, 1);
assert.equal(fallback[0].type, "paragraph");

const callout = createDefaultBlock("callout");
assert.equal(callout.type, "callout");
assert.equal(callout.content.tone, "info");

console.log(JSON.stringify({ passed: ["prd-block-conversion", "utf8-chinese", "default-block"] }, null, 2));
