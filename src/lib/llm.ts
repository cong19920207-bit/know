import { KnowledgeType } from "@prisma/client";
import {
  buildBusinessLogicPrompt,
  buildDocumentKnowledgeExtractionPrompt,
  buildKnowledgeChatAnswerPrompt,
  buildPrototypePrompt,
  buildRequirementFrameworkPrompt,
  buildRequirementKnowledgeExtractionPrompt,
  buildRequirementMindmapPrompt,
  type RequirementAnalysisPromptInput,
} from "@/lib/prompt-debug";
import type { RetrievalSource } from "@/lib/retrieval";

export type ExtractedKnowledge = {
  title: string;
  content: string;
  knowledgeType: KnowledgeType;
  confidence: number;
  sourceChunkIds: string[];
};

const validTypes = new Set(Object.values(KnowledgeType));
const prototypeTools = new Set(["CURSOR", "FIGMA", "MODAO"]);

export type RequirementAnalysisInput = RequirementAnalysisPromptInput;

export type GeneratedRequirementArtifact = {
  title: string;
  content: string;
  structured?: unknown;
  priority?: string | null;
  riskTags?: string[];
};

export type GeneratedPrototypePrompt = GeneratedRequirementArtifact & {
  tool: "CURSOR" | "FIGMA" | "MODAO";
};

export type GeneratedKnowledgeAnswer = {
  answer: string;
  sourceNotes: Array<{ sourceId: string; reason: string }>;
  followups: string[];
};

function parseJsonObject(content: string, label: string) {
  try {
    return JSON.parse(content) as Record<string, unknown>;
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(content.slice(start, end + 1)) as Record<string, unknown>;
    throw new Error(`${label}返回的 JSON 无法解析`);
  }
}

function configuredText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function errorText(error: unknown) {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? ` ${error.cause.name} ${error.cause.message}` : "";
    return `${error.name} ${error.message}${cause}`.trim();
  }
  return typeof error === "string" ? error : "";
}

function isTransientKnowledgeExtractionError(error: unknown) {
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

function formatKnowledgeExtractionError(error: unknown) {
  const message = error instanceof Error ? error.message : (typeof error === "string" ? error : "");
  if (isTransientKnowledgeExtractionError(error)) {
    return `LLM 知识抽取连接中断或超时，请稍后重试；原始错误：${message || "unknown"}`;
  }
  return message || "知识抽取失败";
}

function documentKnowledgeExtractionTimeoutMs(env: Record<string, string | undefined> = process.env) {
  const value = Number(env.DOCUMENT_KNOWLEDGE_EXTRACTION_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? value : 300_000;
}

function documentKnowledgeExtractionModel(env: Record<string, string | undefined> = process.env) {
  return configuredText(env.DEEPSEEK_EXTRACTION_MODEL)
    ?? configuredText(env.DEEPSEEK_MODEL)
    ?? "deepseek-chat";
}

function buildDocumentKnowledgeExtractionRequestBody(model: string, prompt: { system: string; user: string }) {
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

async function callDeepSeekJson(taskType: string, system: string, user: string) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("尚未配置 DEEPSEEK_API_KEY");
  const response = await fetch(`${process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com"}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!response.ok) throw new Error(`DeepSeek ${taskType} 调用失败：${await response.text()}`);
  const raw = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = raw.choices?.[0]?.message?.content;
  if (!content) throw new Error(`DeepSeek 未返回${taskType}结果`);
  return parseJsonObject(content, taskType);
}

export async function generateUserInsightJson(taskType: string, prompt: { system: string; user: string }) {
  return callDeepSeekJson(taskType, prompt.system, prompt.user);
}

function normalizeKnowledgeAnswer(value: Record<string, unknown>): GeneratedKnowledgeAnswer {
  const answer = typeof value.answer === "string" ? value.answer.trim() : "";
  if (!answer) throw new Error("知识对话缺少回答正文");
  const sourceNotes = Array.isArray(value.sourceNotes)
    ? value.sourceNotes.map((item) => {
      const note = item as { sourceId?: unknown; reason?: unknown };
      return {
        sourceId: typeof note.sourceId === "string" ? note.sourceId.trim() : "",
        reason: typeof note.reason === "string" ? note.reason.trim() : "",
      };
    }).filter((item) => item.sourceId && item.reason)
    : [];
  const followups = Array.isArray(value.followups)
    ? value.followups.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 3)
    : [];
  return { answer, sourceNotes, followups };
}

export async function generateKnowledgeChatAnswer(input: {
  query: string;
  sources: RetrievalSource[];
  history?: Array<{ role: string; content: string }>;
}) {
  const prompt = buildKnowledgeChatAnswerPrompt(input);
  const data = await callDeepSeekJson(
    "知识对话回答生成",
    prompt.system,
    prompt.user,
  );
  return normalizeKnowledgeAnswer(data);
}

function normalizeArtifact(value: Record<string, unknown>, label: string): GeneratedRequirementArtifact {
  if (typeof value.title !== "string" || !value.title.trim()) throw new Error(`${label}缺少标题`);
  if (typeof value.content !== "string" || !value.content.trim()) throw new Error(`${label}缺少正文`);
  return {
    title: value.title.trim(),
    content: value.content.trim(),
    structured: value.structured,
    priority: typeof value.priority === "string" ? value.priority.trim() : null,
    riskTags: Array.isArray(value.riskTags) ? value.riskTags.filter((item): item is string => typeof item === "string") : [],
  };
}

export async function generateRequirementFramework(input: RequirementAnalysisInput) {
  const prompt = buildRequirementFrameworkPrompt(input);
  const data = await callDeepSeekJson(
    "需求决策包生成",
    prompt.system,
    prompt.user,
  );
  return normalizeArtifact(data, "需求决策包");
}

export async function generateRequirementMindmap(input: RequirementAnalysisInput) {
  const prompt = buildRequirementMindmapPrompt(input);
  const data = await callDeepSeekJson(
    "结构地图生成",
    prompt.system,
    prompt.user,
  );
  return normalizeArtifact(data, "结构地图");
}

export async function generateBusinessLogic(input: RequirementAnalysisInput) {
  const prompt = buildBusinessLogicPrompt(input);
  const data = await callDeepSeekJson(
    "业务逻辑生成",
    prompt.system,
    prompt.user,
  );
  return normalizeArtifact(data, "业务逻辑");
}

export async function generatePrototypePrompt(input: RequirementAnalysisInput, tool: string) {
  if (!prototypeTools.has(tool)) throw new Error("未知原型工具");
  const prompt = buildPrototypePrompt(input, tool);
  const data = await callDeepSeekJson(
    "原型 Prompt 生成",
    prompt.system,
    prompt.user,
  );
  const artifact = normalizeArtifact(data, "原型 Prompt");
  const generatedTool = typeof data.tool === "string" && prototypeTools.has(data.tool) ? data.tool : tool;
  return { ...artifact, tool: generatedTool as GeneratedPrototypePrompt["tool"] };
}

export async function extractRequirementKnowledgeFromText(content: string) {
  const prompt = buildRequirementKnowledgeExtractionPrompt(content);
  const data = await callDeepSeekJson(
    "分析文档知识抽取",
    prompt.system,
    prompt.user,
  );
  return (Array.isArray(data.items) ? data.items : []).map((item) => {
    const value = item as Partial<ExtractedKnowledge>;
    if (!value.title || !value.content || !value.knowledgeType || !validTypes.has(value.knowledgeType)) {
      throw new Error("DeepSeek 返回的候选知识结构无效");
    }
    return {
      title: value.title,
      content: value.content,
      knowledgeType: value.knowledgeType,
      confidence: Math.max(0, Math.min(1, Number(value.confidence ?? 0))),
      sourceChunkIds: [],
    };
  });
}

export async function extractKnowledge(
  chunks: Array<{ id: string; content: string; sectionPath: unknown }>,
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const parsed = await callDocumentKnowledgeExtractionJson(chunks);
      return normalizeExtractedKnowledge(parsed, chunks);
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isTransientKnowledgeExtractionError(error)) continue;
      if (isTransientKnowledgeExtractionError(error)) throw new Error(formatKnowledgeExtractionError(error));
      throw error;
    }
  }
  if (lastError) throw new Error(formatKnowledgeExtractionError(lastError));
  return [];
}

async function callDocumentKnowledgeExtractionJson(
  chunks: Array<{ id: string; content: string; sectionPath: unknown }>,
) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("尚未配置 DEEPSEEK_API_KEY");
  const prompt = buildDocumentKnowledgeExtractionPrompt(chunks);
  const response = await fetch(`${process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com"}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(documentKnowledgeExtractionTimeoutMs()),
    body: JSON.stringify(buildDocumentKnowledgeExtractionRequestBody(documentKnowledgeExtractionModel(), prompt)),
  });
  if (!response.ok) throw new Error(`DeepSeek 调用失败：${await response.text()}`);
  const raw = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = raw.choices?.[0]?.message?.content;
  if (!content) throw new Error("DeepSeek 未返回抽取结果");
  return parseJsonObject(content, "文档 Chunk 知识抽取") as { items?: Partial<ExtractedKnowledge>[] };
}

function normalizeExtractedKnowledge(
  parsed: { items?: Partial<ExtractedKnowledge>[] },
  chunks: Array<{ id: string; content: string; sectionPath: unknown }>,
) {
  const allowedIds = new Set(chunks.map((chunk) => chunk.id));
  return (parsed.items ?? []).map((item) => {
    if (!item.title || !item.content || !item.knowledgeType || !validTypes.has(item.knowledgeType)) {
      throw new Error("DeepSeek 返回的候选知识结构无效");
    }
    const sourceChunkIds = (item.sourceChunkIds ?? []).filter((id) => allowedIds.has(id));
    if (!sourceChunkIds.length) throw new Error("候选知识缺少有效来源 Chunk");
    return {
      title: item.title,
      content: item.content,
      knowledgeType: item.knowledgeType,
      confidence: Math.max(0, Math.min(1, Number(item.confidence ?? 0))),
      sourceChunkIds,
    };
  });
}
