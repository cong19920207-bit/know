import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/app/workbench.tsx", "utf8");

assert.match(source, /knowledge-update-guide/);
assert.match(source, /变更动作说明/);
assert.match(source, /资料分析流程/);
assert.match(source, /ADD/);
assert.match(source, /MODIFY/);
assert.match(source, /REPLACE/);
assert.match(source, /DEPRECATE/);
assert.match(source, /knowledge-update-action-help/);
assert.match(source, /method-help-popover/);
assert.match(source, /HelpCircle/);
assert.match(source, /企业微信登录是新知识/);
assert.match(source, /宽限期 3 天改 7 天/);
assert.match(source, /积分会员体系被订阅会员体系取代/);
assert.match(source, /手动延期功能下线/);
assert.match(source, /新知识草案/);
assert.match(source, /旧正式知识/);
assert.match(source, /来源证据/);
assert.match(source, /candidateOldKnowledge/);
assert.match(source, /冲突处理/);
assert.match(source, /选择目标旧知识/);
assert.match(source, /disabled=\{isLocked\}/);
assert.match(source, /disabled=\{isLocked \|\| hasOpenConflict\}/);

const uploadModal = source.slice(source.indexOf("上传资料并分析"));
assert.ok(!uploadModal.includes("document-flow-grid knowledge-update-flow"));

console.log(JSON.stringify({ passed: ["knowledge-update-ui"] }, null, 2));
