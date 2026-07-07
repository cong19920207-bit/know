import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/app/workbench.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");

const componentStart = source.indexOf("function SemanticSearch");
const submitStart = source.indexOf("const submit = async", componentStart);
const viewStart = source.indexOf("return <section className=\"knowledge-chat-page\">", componentStart);
const semanticSearch = source.slice(componentStart, viewStart);
const submitBlock = source.slice(submitStart, viewStart);

assert.ok(componentStart >= 0, "SemanticSearch component should exist");
assert.ok(submitStart >= 0, "SemanticSearch should have a submit handler");

assert.match(semanticSearch, /handleDraftKeyDown/);
assert.match(semanticSearch, /event\.key !== "Enter"/);
assert.match(semanticSearch, /event\.shiftKey/);
assert.match(semanticSearch, /event\.preventDefault\(\)/);
assert.match(semanticSearch, /event\.currentTarget\.form\?\.requestSubmit\(\)/);
assert.match(source, /onKeyDown=\{handleDraftKeyDown\}/);
assert.match(source, /useRef/);
assert.match(semanticSearch, /chatEndRef/);
assert.match(semanticSearch, /scrollIntoView\(\{ behavior: "smooth", block: "end" \}\)/);
assert.match(semanticSearch, /\}, \[messages\]\);/);
assert.match(source, /ref=\{chatEndRef\}/);
assert.match(source, /className="chat-scroll-anchor"/);

const clearIndex = submitBlock.indexOf("setDraft(\"\");");
const pendingIndex = submitBlock.indexOf("setPendingQuestion(query);");
const apiIndex = submitBlock.indexOf("api<Row>");
assert.ok(clearIndex >= 0, "draft should be cleared when the message is sent");
assert.ok(pendingIndex >= 0, "pending question should be displayed while waiting");
assert.ok(apiIndex >= 0, "submit should still call the knowledge-chat API");
assert.ok(clearIndex < apiIndex, "draft should clear before waiting for the API response");
assert.ok(pendingIndex < apiIndex, "pending state should render before waiting for the API response");

assert.match(source, /pendingMessages/);
assert.match(source, /chat-thinking/);
assert.match(source, /aria-live="polite"/);
assert.match(css, /\.chat-thinking/);
assert.match(css, /chat-thinking-dot/);
assert.match(css, /@keyframes chat-thinking-pulse/);

console.log(JSON.stringify({ passed: ["knowledge-chat-ui"] }, null, 2));
