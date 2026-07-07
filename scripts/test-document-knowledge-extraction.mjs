import assert from "node:assert/strict";
import { extractKnowledge } from "../src/lib/llm.ts";

const previousFetch = globalThis.fetch;
const previousApiKey = process.env.DEEPSEEK_API_KEY;
const previousModel = process.env.DEEPSEEK_MODEL;

process.env.DEEPSEEK_API_KEY = "test-key";
process.env.DEEPSEEK_MODEL = "deepseek-v4-pro";

const chunks = [{
  id: "chunk-1",
  content: "用户提交 PRD 后，系统必须先沉淀为候选知识，再由人工确认进入正式知识库。",
  sectionPath: ["知识抽取"],
}];

try {
  const calls = [];
  globalThis.fetch = async (_url, init) => {
    calls.push(JSON.parse(String(init?.body ?? "{}")));
    if (calls.length === 1) throw new Error("terminated");
    return {
      ok: true,
      async json() {
        return {
          choices: [{
            message: {
              content: JSON.stringify({
                items: [{
                  title: "候选知识需要人工确认",
                  content: "文档 Chunk 抽取出的知识必须先进入候选审核，再由人工确认写入正式知识库。",
                  knowledgeType: "PROCESS",
                  confidence: 0.92,
                  sourceChunkIds: ["chunk-1"],
                }],
              }),
            },
          }],
        };
      },
    };
  };

  const result = await extractKnowledge(chunks);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].thinking, { type: "disabled" });
  assert.equal(calls[0].max_tokens, 8192);
  assert.equal(calls[0].model, "deepseek-v4-pro");
  assert.equal(result.length, 1);
  assert.equal(result[0].sourceChunkIds[0], "chunk-1");

  let failedAttempts = 0;
  globalThis.fetch = async () => {
    failedAttempts += 1;
    throw new Error("terminated");
  };
  await assert.rejects(
    () => extractKnowledge(chunks),
    /LLM 知识抽取连接中断或超时/,
  );
  assert.equal(failedAttempts, 2);
} finally {
  globalThis.fetch = previousFetch;
  if (previousApiKey === undefined) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = previousApiKey;
  if (previousModel === undefined) delete process.env.DEEPSEEK_MODEL;
  else process.env.DEEPSEEK_MODEL = previousModel;
}

console.log(JSON.stringify({ passed: ["document-knowledge-extraction"] }, null, 2));
