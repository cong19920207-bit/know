import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/app/workbench.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

assert.match(source, /traceSummary/);
assert.match(source, /timeline/);
assert.match(source, /当前版本/);
assert.match(source, /最新更新/);
assert.match(source, /最近变更/);
assert.match(source, /版本日志/);
assert.match(source, /来源证据/);
assert.match(source, /新资料原文/);
assert.match(source, /旧知识原文/);
assert.match(source, /knowledge-trace-modal/);
assert.match(css, /knowledge-version-timeline/);
assert.match(css, /knowledge-trace-evidence/);

console.log(JSON.stringify({ passed: ["knowledge-trace-ui"] }, null, 2));
