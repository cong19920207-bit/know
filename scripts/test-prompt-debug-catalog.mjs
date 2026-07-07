import assert from "node:assert/strict";
import { buildPromptDebugCatalog } from "../src/lib/prompt-debug.ts";

const catalog = buildPromptDebugCatalog();
const keys = catalog.map((item) => item.key);
assert.equal(new Set(keys).size, keys.length, "Prompt debug catalog keys must be unique");

const required = [
  "user-insight-segmentation-suggestion",
  "user-insight-clustering",
  "user-insight-profile-generation",
  "user-insight-role-generation",
  "user-insight-role-simulation",
  "document-cleaning",
];

for (const key of required) {
  const item = catalog.find((entry) => entry.key === key);
  assert.ok(item, `${key} should be present in prompt debug catalog`);
  assert.ok(item.call, `${key} should include call metadata`);
  assert.equal(item.call.provider, "deepseek", `${key} should use deepseek provider`);
  assert.equal(item.call.responseFormat, "json_object", `${key} should request json_object responses`);
  assert.ok(item.parts.some((part) => part.role === "system"), `${key} should include a system prompt part`);
  assert.ok(item.parts.some((part) => part.role === "user" || part.role === "template"), `${key} should include user input or template part`);
}

const userInsightItems = required
  .filter((key) => key.startsWith("user-insight-"))
  .map((key) => catalog.find((entry) => entry.key === key));

for (const item of userInsightItems) {
  assert.equal(item.group, "用户洞察");
  assert.equal(item.call.promptVersion, "user-insights-p0-v1");
  assert.match(item.parts.map((part) => part.content).join("\n"), /输出必须是可解析 JSON/);
  assert.match(item.parts.map((part) => part.content).join("\n"), /evidence/);
}

const documentCleaning = catalog.find((entry) => entry.key === "document-cleaning");
assert.equal(documentCleaning.group, "文档处理");
assert.match(documentCleaning.parts.map((part) => part.content).join("\n"), /禁止补充原文没有的信息/);
assert.match(documentCleaning.parts.map((part) => part.content).join("\n"), /cleanedText/);
assert.match(documentCleaning.parts.map((part) => part.content).join("\n"), /cleaningReport/);

console.log(JSON.stringify({ passed: ["prompt-debug-catalog"] }, null, 2));
