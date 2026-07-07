import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/app/workbench.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

const candidatesSource = source.slice(source.indexOf("function Candidates"), source.indexOf("function candidateAction"));
assert.match(candidatesSource, /candidate-filter-groups/, "candidate review filters should render as expanded groups");
assert.match(candidatesSource, /CandidateFilterGroup/, "candidate review filters should use visible option buttons");
assert.doesNotMatch(candidatesSource, /<div className="candidate-filter-bar"><label><span>状态<\/span><select/, "candidate review status filter should not be a scrollable select");
assert.doesNotMatch(candidatesSource, /<label><span>来源<\/span><select/, "candidate review source filter should not be a scrollable select");

const groupsRule = /\.candidate-filter-groups\{([^}]*)\}/.exec(css)?.[1] ?? "";
assert.ok(groupsRule, "expanded candidate filter group rule should exist");
assert.match(groupsRule, /overflow\s*:\s*visible/, "candidate filter groups should not create a scroll container");

const optionsRule = /\.candidate-filter-options\{([^}]*)\}/.exec(css)?.[1] ?? "";
assert.ok(optionsRule, "candidate filter options rule should exist");
assert.match(optionsRule, /flex-wrap\s*:\s*wrap/, "candidate filter options should wrap and remain visible");
assert.match(optionsRule, /overflow\s*:\s*visible/, "candidate filter options should not scroll internally");

console.log(JSON.stringify({ passed: ["candidate-filter-ui"] }, null, 2));
