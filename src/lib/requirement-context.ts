import { retrieveProjectKnowledge, type RetrievalSource } from "@/lib/retrieval";
import {
  getLlmIntent,
  getLlmNecessityDecision,
  shouldShowLlmNecessityQuestions,
  shouldShowLlmImplementationQuestions,
} from "@/lib/requirement-analysis";

export type RequirementContextSource = {
  id: string;
  kind: RetrievalSource["kind"];
  title: string;
  content: string;
  score: number;
  retrievalScore: number;
  status?: string;
  knowledgeType?: string;
  documentName?: string;
  sectionPath?: string[];
  matchedStrategies: string[];
};

export type RequirementProjectContext = {
  query: string;
  currentKnowledge: RequirementContextSource[];
  documentEvidence: RequirementContextSource[];
  reuseCandidates: RequirementContextSource[];
  conflictCandidates: RequirementContextSource[];
  openQuestions: string[];
  retrievalError?: string;
};

type RequirementContextInput = {
  projectId: string;
  title: string;
  moduleName: string;
  sourceOptions: unknown;
  typeOptions: unknown;
  targetVersion?: string | null;
  urgency: string;
  supplemental?: string | null;
  answers?: unknown;
  includeHistory?: boolean;
};

function compactText(value: unknown, maxLength = 1200) {
  if (value === undefined || value === null) return "";
  const raw = typeof value === "string" ? value : JSON.stringify(value);
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function buildRequirementContextQuery(input: RequirementContextInput) {
  const llmIntent = getLlmIntent(input.answers);
  const llmNecessityDecision = getLlmNecessityDecision(input.answers);
  const includeLlmNecessity = shouldShowLlmNecessityQuestions(input.answers, input.typeOptions);
  const includeLlmImplementation = shouldShowLlmImplementationQuestions(input.answers, input.typeOptions);
  return [
    `需求标题：${input.title}`,
    `所属模块：${input.moduleName}`,
    `需求来源：${compactText(input.sourceOptions, 400)}`,
    `需求类型：${compactText(input.typeOptions, 400)}`,
    input.targetVersion ? `目标版本：${input.targetVersion}` : "",
    `紧急程度：${input.urgency}`,
    input.supplemental ? `补充说明：${compactText(input.supplemental, 1000)}` : "",
    input.answers ? `需求问卷：${compactText(input.answers, 1800)}` : "",
    `LLM 意图：${llmIntent || "未填写"}`,
    `LLM 必要性结论：${llmNecessityDecision || "未评估"}`,
    "检索意图：找相关历史 PRD、已有页面、已定逻辑、接口、异常规则、复用点、冲突点、待确认问题",
    includeLlmNecessity ? "LLM 必要性检索意图：找可替代 LLM 的规则、模板、搜索、筛选、推荐、工作流自动化能力，以及历史 AI 能力失败记录、成本延迟风险、安全隐私约束" : "",
    includeLlmImplementation ? "LLM 接入检索意图：找可进入模型上下文的正式知识、禁止使用的废弃/未审核/敏感知识、引用规则、拒答规则、人工确认规则、Prompt 或评估样例" : "",
  ].filter(Boolean).join("\n");
}

function toContextSource(source: RetrievalSource): RequirementContextSource {
  return {
    id: source.id,
    kind: source.kind,
    title: source.title,
    content: source.content.slice(0, 1200),
    score: source.score,
    retrievalScore: source.retrievalScore,
    status: source.status,
    knowledgeType: source.knowledgeType,
    documentName: source.documentName,
    sectionPath: source.sectionPath,
    matchedStrategies: source.matchedQueries.map((query) => query.strategy),
  };
}

function uniqueById<T extends { id: string }>(items: T[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export async function retrieveRequirementProjectContext(input: RequirementContextInput): Promise<RequirementProjectContext> {
  const query = buildRequirementContextQuery(input);
  try {
    const [knowledge, chunks] = await Promise.all([
      retrieveProjectKnowledge({
        projectId: input.projectId,
        query,
        type: "knowledge",
        includeHistory: Boolean(input.includeHistory),
        rewriteMode: "product",
        candidateLimit: 40,
        minScore: 0.25,
        limit: 8,
      }),
      retrieveProjectKnowledge({
        projectId: input.projectId,
        query,
        type: "chunks",
        rewriteMode: "product",
        candidateLimit: 40,
        minScore: 0.25,
        limit: 8,
      }),
    ]);
    const currentKnowledge = knowledge.map(toContextSource);
    const documentEvidence = chunks.map(toContextSource);
    const reuseCandidates = uniqueById(currentKnowledge.filter((item) => item.status === "CONFIRMED").slice(0, 5));
    const conflictCandidates = uniqueById([
      ...currentKnowledge.filter((item) => item.status && item.status !== "CONFIRMED"),
      ...currentKnowledge.filter((item) => item.status === "CONFIRMED").slice(0, 5),
    ]).slice(0, 8);

    return {
      query,
      currentKnowledge,
      documentEvidence,
      reuseCandidates,
      conflictCandidates,
      openQuestions: [
        "这些命中的当前知识是否仍然有效，是否需要复用、修改、替换或废弃？",
        "原文 Chunk 中是否存在历史 PRD、页面逻辑、接口或异常规则可以直接转为约束？",
        "如果检索结果为空或证据弱，本需求是否需要先补充项目资料再进入 PRD？",
      ],
    };
  } catch (error) {
    return {
      query,
      currentKnowledge: [],
      documentEvidence: [],
      reuseCandidates: [],
      conflictCandidates: [],
      openQuestions: ["项目知识检索失败，需求分析只能基于人工输入；生成结果必须降低 confidence 并要求人工补证据。"],
      retrievalError: error instanceof Error ? error.message : "项目知识检索失败",
    };
  }
}
