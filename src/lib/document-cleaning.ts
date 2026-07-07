import { buildDocumentCleaningPrompt, type ChatPrompt } from "./document-cleaning-prompts";
export { buildDocumentCleaningPrompt } from "./document-cleaning-prompts";

export const systemScopes = ["C端", "管理后台", "共用", "暂不确定"] as const;
export type SystemScope = typeof systemScopes[number];

export const cleaningLogicLayers = [
  "client_interaction",
  "server_logic",
  "state_exception",
  "config_dependency",
  "knowledge_hint",
  "other",
] as const;
export type CleaningLogicLayer = typeof cleaningLogicLayers[number];

export const cleanableDocumentStatuses = ["PARSED", "REVIEW_REQUIRED", "CLEANED", "FAILED"] as const;
export type CleanableDocumentStatus = typeof cleanableDocumentStatuses[number];

export type DocumentCleaningScopeInput = {
  systemScope?: unknown;
  moduleId?: unknown;
  moduleName?: unknown;
  pageName?: unknown;
  sceneName?: unknown;
};

export type DocumentCleaningScope = {
  systemScope: SystemScope;
  moduleId: string | null;
  moduleName: string | null;
  pageName: string | null;
  sceneName: string | null;
};

export type DocumentCleaningInput = DocumentCleaningScope & {
  documentId: string;
  documentVersionId: string;
  logicalName: string;
  rawText: string;
};

export type CleaningReportPage = {
  pageName: string;
  sceneName: string | null;
  logicLayers: CleaningLogicLayer[];
  summary: string;
};

export type DocumentCleaningReport = {
  version: "v1";
  scopeInput: DocumentCleaningScope;
  llmValidDocument: boolean;
  validDocument: boolean;
  systemScope: SystemScope;
  moduleId: string | null;
  moduleName: string | null;
  pageName: string | null;
  sceneName: string | null;
  pages: CleaningReportPage[];
  qualityFlags: string[];
  uncertainItems: string[];
  removedNoise: string[];
  warnings: string[];
  cleanedAt: string;
  confirmedAt: string | null;
};

export type DocumentCleaningResult = {
  cleanedText: string;
  cleaningReport: DocumentCleaningReport;
};

type JsonCaller = (taskType: string, prompt: ChatPrompt) => Promise<unknown>;

function optionalText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function textArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean) : [];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function errorText(error: unknown) {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? ` ${error.cause.name} ${error.cause.message}` : "";
    return `${error.name} ${error.message}${cause}`.trim();
  }
  return typeof error === "string" ? error : "";
}

export function isTransientDocumentCleaningError(error: unknown) {
  const text = errorText(error).toLowerCase();
  return [
    "terminated",
    "fetch failed",
    "econnreset",
    "etimedout",
    "und_err_socket",
    "aborted",
    "aborterror",
  ].some((marker) => text.includes(marker));
}

export function formatDocumentCleaningError(error: unknown) {
  const message = error instanceof Error ? error.message : (typeof error === "string" ? error : "");
  if (isTransientDocumentCleaningError(error)) {
    return `LLM 清洗连接中断或超时，请稍后重试；原始错误：${message || "unknown"}`;
  }
  return message || "清洗失败";
}

export function documentCleaningTimeoutMs(env: Record<string, string | undefined> = process.env) {
  const value = Number(env.DOCUMENT_CLEANING_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? value : 300_000;
}

function configuredText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function documentCleaningModel(env: Record<string, string | undefined> = process.env) {
  return configuredText(env.DEEPSEEK_CLEANING_MODEL)
    ?? configuredText(env.DEEPSEEK_MODEL)
    ?? "deepseek-chat";
}

export function buildDocumentCleaningRequestBody(model: string, prompt: ChatPrompt) {
  return {
    model,
    response_format: { type: "json_object" },
    thinking: { type: "disabled" },
    max_tokens: 8192,
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
  };
}

export function canStartDocumentCleaning(status: unknown, currentChunkCount = 0): status is CleanableDocumentStatus {
  return currentChunkCount <= 0
    && typeof status === "string"
    && cleanableDocumentStatuses.includes(status as CleanableDocumentStatus);
}

export function confirmDocumentCleaningReport(report: unknown, confirmedAt = new Date().toISOString()) {
  return {
    ...record(report),
    validDocument: true,
    confirmedAt,
  };
}

export function getCleanedTextForChunking(input: { status?: unknown; cleanedText?: unknown }) {
  if (input.status !== "CLEANED") {
    throw new Error("请先完成文档清洗并确认，再生成 Chunk");
  }
  const cleanedText = optionalText(input.cleanedText);
  if (!cleanedText) throw new Error("缺少清洗后的模板文档 cleanedText，不能生成 Chunk");
  return cleanedText;
}

export function normalizeDocumentCleaningScope(input: DocumentCleaningScopeInput): DocumentCleaningScope {
  const systemScope = typeof input.systemScope === "string" && systemScopes.includes(input.systemScope as SystemScope)
    ? input.systemScope as SystemScope
    : "暂不确定";
  return {
    systemScope,
    moduleId: optionalText(input.moduleId),
    moduleName: optionalText(input.moduleName),
    pageName: optionalText(input.pageName),
    sceneName: optionalText(input.sceneName),
  };
}

function normalizeLogicLayers(value: unknown) {
  const layers = Array.isArray(value)
    ? value.filter((item): item is CleaningLogicLayer => typeof item === "string" && cleaningLogicLayers.includes(item as CleaningLogicLayer))
    : [];
  return layers.length ? Array.from(new Set(layers)) : ["other" as const];
}

function normalizePages(value: unknown, input: DocumentCleaningInput): CleaningReportPage[] {
  const pages = Array.isArray(value) ? value : [];
  const normalized = pages.map((item) => {
    const page = item as Record<string, unknown>;
    return {
      pageName: optionalText(page.pageName) ?? input.pageName ?? "UNKNOWN",
      sceneName: optionalText(page.sceneName) ?? input.sceneName,
      logicLayers: normalizeLogicLayers(page.logicLayers),
      summary: optionalText(page.summary) ?? "未提及",
    };
  });
  if (normalized.length) return normalized;
  return [{
    pageName: input.pageName ?? "UNKNOWN",
    sceneName: input.sceneName,
    logicLayers: ["other"],
    summary: "未提及",
  }];
}

export function normalizeDocumentCleaningResult(value: unknown, input: DocumentCleaningInput): DocumentCleaningResult {
  const data = value as Record<string, unknown>;
  const report = (data.cleaningReport ?? {}) as Record<string, unknown>;
  const scopeInput = normalizeDocumentCleaningScope(input);
  const cleanedText = optionalText(data.cleanedText);
  if (!cleanedText) throw new Error("文档清洗结果缺少 cleanedText");
  return {
    cleanedText,
    cleaningReport: {
      version: "v1",
      scopeInput,
      llmValidDocument: report.validDocument === true,
      validDocument: false,
      systemScope: scopeInput.systemScope,
      moduleId: scopeInput.moduleId,
      moduleName: scopeInput.moduleName,
      pageName: scopeInput.pageName,
      sceneName: scopeInput.sceneName,
      pages: normalizePages(report.pages, input),
      qualityFlags: textArray(report.qualityFlags),
      uncertainItems: textArray(report.uncertainItems),
      removedNoise: textArray(report.removedNoise),
      warnings: textArray(report.warnings),
      cleanedAt: new Date().toISOString(),
      confirmedAt: null,
    },
  };
}

async function callDeepSeekJson(taskType: string, prompt: ChatPrompt) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("尚未配置 DEEPSEEK_API_KEY");
  const response = await fetch(`${process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com"}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(documentCleaningTimeoutMs()),
    body: JSON.stringify(buildDocumentCleaningRequestBody(documentCleaningModel(), prompt)),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek ${taskType} 调用失败：${errorText}`);
  }
  const raw = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = raw.choices?.[0]?.message?.content;
  if (!content) throw new Error(`DeepSeek 未返回 ${taskType} 结果`);
  try {
    return JSON.parse(content) as Record<string, unknown>;
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(content.slice(start, end + 1)) as Record<string, unknown>;
    throw new Error(`${taskType} 返回的 JSON 无法解析`);
  }
}

export async function cleanDocumentText(input: DocumentCleaningInput, callJson: JsonCaller = callDeepSeekJson) {
  const prompt = buildDocumentCleaningPrompt(input);
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const rawResult = await callJson("document-cleaning", prompt);
      return normalizeDocumentCleaningResult(rawResult, input);
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isTransientDocumentCleaningError(error)) continue;
      if (isTransientDocumentCleaningError(error)) throw new Error(formatDocumentCleaningError(error));
      throw error;
    }
  }
  if (lastError) throw new Error(formatDocumentCleaningError(lastError));
  const raw = await callJson("文档清洗", prompt);
  return normalizeDocumentCleaningResult(raw, input);
}
