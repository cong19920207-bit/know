import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("src/app/globals.css", "utf8");

const markdownPreviewRule = /\.cleaning-preview \.markdown-preview\{([^}]*)\}/.exec(css)?.[1] ?? "";
assert.ok(markdownPreviewRule, "cleaning preview markdown rule should exist");
assert.match(markdownPreviewRule, /max-height\s*:\s*none/, "cleaned document preview should expand to full content height");
assert.match(markdownPreviewRule, /overflow\s*:\s*visible/, "cleaned document preview should not create an inner scroll container");
assert.doesNotMatch(markdownPreviewRule, /overflow\s*:\s*auto/, "cleaned document preview should not use inner auto scrolling");

const preRule = /\.cleaning-preview \.markdown-preview pre\{([^}]*)\}/.exec(css)?.[1] ?? "";
assert.ok(preRule, "cleaning preview code block rule should exist");
assert.match(preRule, /overflow\s*:\s*visible/, "scope-like code blocks should not create their own scrollbars");
assert.match(preRule, /white-space\s*:\s*pre-wrap/, "scope-like code blocks should wrap instead of sliding horizontally");
assert.match(preRule, /overflow-wrap\s*:\s*anywhere/, "long scope values should stay inside the expanded block");

console.log(JSON.stringify({ passed: ["cleaning-preview-ui"] }, null, 2));
