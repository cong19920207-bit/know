import assert from "node:assert/strict";
import {
  buildDocumentCleaningRequestBody,
  buildDocumentCleaningPrompt,
  canStartDocumentCleaning,
  cleanDocumentText,
  confirmDocumentCleaningReport,
  documentCleaningTimeoutMs,
  getCleanedTextForChunking,
  normalizeDocumentCleaningResult,
  normalizeDocumentCleaningScope,
} from "../src/lib/document-cleaning.ts";

const input = {
  documentId: "doc-1",
  documentVersionId: "version-1",
  logicalName: "会员权益页 PRD.md",
  rawText: "## 会员权益页\n用户进入页面后展示会员权益。提交续费时服务端校验会员状态。",
  systemScope: "C端",
  moduleId: "module-1",
  moduleName: "会员体系",
  pageName: "会员权益页",
  sceneName: "会员续费",
};

const scope = normalizeDocumentCleaningScope({
  systemScope: "无效值",
  moduleId: " module-1 ",
  moduleName: " 会员体系 ",
  pageName: " 会员权益页 ",
  sceneName: "",
});

assert.deepEqual(scope, {
  systemScope: "暂不确定",
  moduleId: "module-1",
  moduleName: "会员体系",
  pageName: "会员权益页",
  sceneName: null,
});

const prompt = buildDocumentCleaningPrompt(input);
assert.match(prompt.system, /产品文档清洗助手/);
assert.match(prompt.system, /禁止补充原文没有的信息/);
assert.match(prompt.user, /会员权益页 PRD/);
assert.match(prompt.user, /会员续费/);
assert.match(prompt.user, /服务端校验会员状态/);

assert.equal(documentCleaningTimeoutMs({}), 300_000);
assert.equal(documentCleaningTimeoutMs({ DOCUMENT_CLEANING_TIMEOUT_MS: "120000" }), 120_000);
assert.equal(documentCleaningTimeoutMs({ DOCUMENT_CLEANING_TIMEOUT_MS: "bad" }), 300_000);

const requestBody = buildDocumentCleaningRequestBody("deepseek-v4-pro", prompt);
assert.equal(requestBody.model, "deepseek-v4-pro");
assert.deepEqual(requestBody.response_format, { type: "json_object" });
assert.deepEqual(requestBody.thinking, { type: "disabled" });
assert.equal(requestBody.max_tokens, 8192);

const normalized = normalizeDocumentCleaningResult({
  cleanedText: "# 清洗后文档：会员权益页 PRD\n\n## 页面：会员权益页",
  cleaningReport: {
    validDocument: true,
    pages: [{ pageName: "会员权益页", logicLayers: ["client_interaction", "invalid"], summary: "展示会员权益" }],
    qualityFlags: ["结构完整"],
    uncertainItems: ["接口未提及"],
    removedNoise: ["页码"],
    warnings: ["服务端细节不足"],
  },
}, input);

assert.equal(normalized.cleaningReport.llmValidDocument, true);
assert.equal(normalized.cleaningReport.validDocument, false);
assert.equal(normalized.cleaningReport.systemScope, "C端");
assert.equal(normalized.cleaningReport.scopeInput.moduleId, "module-1");
assert.deepEqual(normalized.cleaningReport.pages[0].logicLayers, ["client_interaction"]);

const cleaned = await cleanDocumentText(input, async () => ({
  cleanedText: "# 清洗后文档：会员权益页 PRD\n\n## 页面：会员权益页\n\n### 页面目标\n展示会员权益。",
  cleaningReport: {
    validDocument: true,
    pages: [{ pageName: "会员权益页", sceneName: "会员续费", logicLayers: ["client_interaction", "server_logic"], summary: "会员权益展示与续费校验" }],
    qualityFlags: [],
    uncertainItems: ["API 未提及"],
    removedNoise: [],
    warnings: [],
  },
}));

assert.match(cleaned.cleanedText, /页面：会员权益页/);
assert.equal(cleaned.cleaningReport.validDocument, false);
assert.equal(cleaned.cleaningReport.llmValidDocument, true);
assert.equal(cleaned.cleaningReport.pages[0].sceneName, "会员续费");

let retryAttempts = 0;
const cleanedAfterRetry = await cleanDocumentText(input, async () => {
  retryAttempts += 1;
  if (retryAttempts === 1) throw new Error("terminated");
  return {
    cleanedText: "# retry success",
    cleaningReport: {
      validDocument: true,
      pages: [{ pageName: "Retry", logicLayers: ["other"], summary: "Recovered after transient failure" }],
      qualityFlags: [],
      uncertainItems: [],
      removedNoise: [],
      warnings: [],
    },
  };
});
assert.equal(retryAttempts, 2);
assert.equal(cleanedAfterRetry.cleanedText, "# retry success");

await assert.rejects(
  () => cleanDocumentText(input, async () => {
    throw new Error("terminated");
  }),
  /LLM.*连接中断/,
);

assert.equal(canStartDocumentCleaning("PARSED"), true);
assert.equal(canStartDocumentCleaning("REVIEW_REQUIRED"), true);
assert.equal(canStartDocumentCleaning("CLEANED"), true);
assert.equal(canStartDocumentCleaning("CLEANED", 1), false);
assert.equal(canStartDocumentCleaning("UPLOADED"), false);
assert.equal(canStartDocumentCleaning("FAILED"), true);
assert.equal(canStartDocumentCleaning("FAILED", 1), false);

const confirmedReport = confirmDocumentCleaningReport(normalized.cleaningReport, "2026-07-04T00:00:00.000Z");
assert.equal(confirmedReport.validDocument, true);
assert.equal(confirmedReport.confirmedAt, "2026-07-04T00:00:00.000Z");
assert.equal(confirmedReport.llmValidDocument, true);

assert.equal(getCleanedTextForChunking({
  status: "CLEANED",
  rawText: "原文只用于追溯",
  cleanedText: "# 清洗后文档\n\n## 页面：会员权益页",
}), "# 清洗后文档\n\n## 页面：会员权益页");
assert.throws(() => getCleanedTextForChunking({
  status: "PARSED",
  rawText: "原文只用于追溯",
  cleanedText: "# 清洗后文档",
}), /请先完成文档清洗并确认/);
assert.throws(() => getCleanedTextForChunking({
  status: "REVIEW_REQUIRED",
  rawText: "原文只用于追溯",
  cleanedText: "# 清洗后文档",
}), /请先完成文档清洗并确认/);
assert.throws(() => getCleanedTextForChunking({
  status: "CLEANED",
  rawText: "原文只用于追溯",
  cleanedText: "",
}), /缺少清洗后的模板文档/);

console.log(JSON.stringify({ passed: ["document-cleaning"] }, null, 2));
