export type KnowledgeUpdateAction = "ADD" | "MODIFY" | "REPLACE" | "DEPRECATE";
export type KnowledgeUpdateDraftType = KnowledgeUpdateAction | "NO_CHANGE";
export type KnowledgeUpdateReviewSignal = "READY" | "NEEDS_REVIEW" | "NO_CHANGE";

export type UploadedKnowledgePoint = {
  title: string;
  content: string;
  knowledgeType: string;
  confidence?: number | null;
  sourceChunkId: string;
  sourceText: string;
  sectionPath?: string[];
};

export type MatchedKnowledgeSourceChunk = {
  chunkId: string;
  documentName: string;
  chunkIndex: number;
  sectionPath?: string[];
  content?: string | null;
  quote?: string | null;
};

export type MatchedKnowledge = {
  id: string;
  title: string;
  knowledgeType: string;
  status?: string;
  currentVersion?: number;
  content: string;
  sourceChunks?: MatchedKnowledgeSourceChunk[];
  retrievalScore?: number;
  score?: number;
};

export type KnowledgeUpdateEvidence = {
  comparisonBasis: "ORIGINAL_TEXT";
  newKnowledgeDraft: {
    title: string;
    content: string;
    knowledgeType: string;
  };
  newSource: {
    chunkId: string;
    sectionPath: string[];
    title: string;
    rawText: string;
  };
  oldKnowledge: null | {
    id: string;
    title: string;
    currentVersion?: number;
    status?: string;
    knowledgeType: string;
    content: string;
    summary: string;
  };
  candidateOldKnowledge?: Array<{
    id: string;
    title: string;
    currentVersion?: number;
    status?: string;
    knowledgeType: string;
    content: string;
    score?: number;
  }>;
  oldSources: Array<{
    chunkId: string;
    documentName: string;
    chunkIndex: number;
    sectionPath: string[];
    rawText: string;
  }>;
};

export type KnowledgeUpdateDraft = {
  changeType: KnowledgeUpdateDraftType;
  reviewSignal: KnowledgeUpdateReviewSignal;
  knowledgeId: string | null;
  knowledgeType: string;
  title: string;
  contentBefore: string | null;
  contentAfter: string;
  confidence: number;
  reason: string;
  evidence: KnowledgeUpdateEvidence;
};

export type KnowledgeUpdateStats = {
  extractedItems: number;
  add: number;
  modify: number;
  replace: number;
  deprecate: number;
  needsReview: number;
  noChange: number;
};

type ChangeIntent = KnowledgeUpdateAction | "UNSPECIFIED";

const deprecatePattern = /下线|移除|不再支持|废弃|关闭|停用|取消|不可再用/u;
const replacePattern = /替换|改为|调整为|变更为|从.+改为|升级为|迁移到/u;
const addPattern = /新增|增加|新建|增设|支持|开放|接入/u;

function normalizeText(value?: string | null) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function clampConfidence(value: number) {
  return Math.max(0, Math.min(1, Number(value.toFixed(2))));
}

function scoreOf(match: MatchedKnowledge) {
  return match.retrievalScore ?? match.score ?? 0;
}

function bestMatches(matches: MatchedKnowledge[]) {
  return [...matches].sort((left, right) => scoreOf(right) - scoreOf(left));
}

function detectIntent(text: string): ChangeIntent {
  const normalized = normalizeText(text);
  if (deprecatePattern.test(normalized)) return "DEPRECATE";
  if (replacePattern.test(normalized)) return "REPLACE";
  if (addPattern.test(normalized)) return "ADD";
  return "UNSPECIFIED";
}

function sourceText(match: MatchedKnowledge | null) {
  const firstSource = match?.sourceChunks?.find((source) => normalizeText(source.quote || source.content));
  return normalizeText(firstSource?.quote || firstSource?.content || match?.content);
}

function oldSources(match: MatchedKnowledge | null): KnowledgeUpdateEvidence["oldSources"] {
  return (match?.sourceChunks ?? [])
    .map((source) => ({
      chunkId: source.chunkId,
      documentName: source.documentName,
      chunkIndex: source.chunkIndex,
      sectionPath: source.sectionPath ?? [],
      rawText: normalizeText(source.quote || source.content),
    }))
    .filter((source) => source.rawText);
}

function candidateOldKnowledge(matches: MatchedKnowledge[]): NonNullable<KnowledgeUpdateEvidence["candidateOldKnowledge"]> {
  return bestMatches(matches).map((match) => ({
    id: match.id,
    title: match.title,
    currentVersion: match.currentVersion,
    status: match.status,
    knowledgeType: match.knowledgeType,
    content: normalizeText(match.content),
    score: scoreOf(match),
  }));
}

function isSameMeaning(newContent: string, oldContent: string) {
  const left = normalizeText(newContent);
  const right = normalizeText(oldContent);
  return Boolean(left && right && (left === right || left.includes(right) || right.includes(left)));
}

function isAmbiguous(matches: MatchedKnowledge[]) {
  if (matches.length < 2) return false;
  const [first, second] = bestMatches(matches);
  return scoreOf(first) - scoreOf(second) <= 0.08;
}

function reasonFor(input: {
  changeType: KnowledgeUpdateDraftType;
  point: UploadedKnowledgePoint;
  match: MatchedKnowledge | null;
  ambiguous: boolean;
}) {
  if (input.changeType === "NO_CHANGE") return "新资料原文与旧知识内容基本一致，仅计入无变化统计。";
  if (!input.match) return "未命中旧知识，按新增正式知识建议处理。";
  if (input.ambiguous) return "命中多个旧知识且匹配分接近，需要人工基于新旧原文确认影响范围。";
  if (input.changeType === "DEPRECATE") return `新资料明确出现废弃或下线语义，并命中旧知识「${input.match.title}」。`;
  if (input.changeType === "REPLACE") return `新资料明确出现替换语义，并命中旧知识「${input.match.title}」。`;
  return `命中旧知识「${input.match.title}」，新资料与旧来源原文存在差异，建议修改正式知识。`;
}

export function buildKnowledgeUpdateDraft(point: UploadedKnowledgePoint, matches: MatchedKnowledge[]): KnowledgeUpdateDraft {
  const sortedMatches = bestMatches(matches);
  const match = sortedMatches[0] ?? null;
  const contentAfter = normalizeText(point.content);
  const contentBefore = match ? sourceText(match) : null;
  const intent = detectIntent(`${point.title} ${point.content} ${point.sourceText}`);
  const ambiguous = isAmbiguous(sortedMatches);
  const same = Boolean(match && isSameMeaning(contentAfter, normalizeText(match.content)));
  const changeType: KnowledgeUpdateDraftType = same
    ? "NO_CHANGE"
    : !match
      ? "ADD"
      : intent === "DEPRECATE" || intent === "REPLACE"
        ? intent
        : "MODIFY";
  const reviewSignal: KnowledgeUpdateReviewSignal = changeType === "NO_CHANGE"
    ? "NO_CHANGE"
    : ambiguous
      ? "NEEDS_REVIEW"
      : "READY";

  return {
    changeType,
    reviewSignal,
    knowledgeId: match?.id ?? null,
    knowledgeType: point.knowledgeType || match?.knowledgeType || "OTHER",
    title: point.title,
    contentBefore,
    contentAfter,
    confidence: clampConfidence(Math.max(point.confidence ?? 0.72, scoreOf(match ?? { id: "", title: "", knowledgeType: "", content: "" }))),
    reason: reasonFor({ changeType, point, match, ambiguous }),
    evidence: {
      comparisonBasis: "ORIGINAL_TEXT",
      newKnowledgeDraft: {
        title: point.title,
        content: contentAfter,
        knowledgeType: point.knowledgeType || match?.knowledgeType || "OTHER",
      },
      newSource: {
        chunkId: point.sourceChunkId,
        sectionPath: point.sectionPath ?? [],
        title: point.title,
        rawText: normalizeText(point.sourceText || point.content),
      },
      oldKnowledge: match
        ? {
          id: match.id,
          title: match.title,
          currentVersion: match.currentVersion,
          status: match.status,
          knowledgeType: match.knowledgeType,
          content: normalizeText(match.content),
          summary: normalizeText(match.content),
        }
        : null,
      candidateOldKnowledge: ambiguous ? candidateOldKnowledge(sortedMatches) : [],
      oldSources: oldSources(match),
    },
  };
}

export function computeKnowledgeUpdateStats(drafts: KnowledgeUpdateDraft[]): KnowledgeUpdateStats {
  return drafts.reduce<KnowledgeUpdateStats>((stats, draft) => {
    stats.extractedItems += 1;
    if (draft.changeType === "ADD") stats.add += 1;
    if (draft.changeType === "MODIFY") stats.modify += 1;
    if (draft.changeType === "REPLACE") stats.replace += 1;
    if (draft.changeType === "DEPRECATE") stats.deprecate += 1;
    if (draft.changeType === "NO_CHANGE") stats.noChange += 1;
    if (draft.reviewSignal === "NEEDS_REVIEW") stats.needsReview += 1;
    return stats;
  }, {
    extractedItems: 0,
    add: 0,
    modify: 0,
    replace: 0,
    deprecate: 0,
    needsReview: 0,
    noChange: 0,
  });
}

export function buildKnowledgeUpdateSnapshot(input: {
  documentVersionId: string;
  documentTitle: string;
  points: UploadedKnowledgePoint[];
  drafts: KnowledgeUpdateDraft[];
}) {
  return {
    source: "knowledge_update_upload",
    comparisonBasis: "ORIGINAL_TEXT",
    documentVersionId: input.documentVersionId,
    documentTitle: input.documentTitle,
    stats: computeKnowledgeUpdateStats(input.drafts),
    principles: [
      "上传资料触发对比，不直接新增知识",
      "新资料未提到的旧知识默认不动",
      "向量负责召回，原文负责判断，人工负责确认",
    ],
    extractedPoints: input.points.map((point) => ({
      title: point.title,
      knowledgeType: point.knowledgeType,
      confidence: point.confidence ?? null,
      sourceChunkId: point.sourceChunkId,
      sourceText: normalizeText(point.sourceText),
    })),
    items: input.drafts.map((draft) => ({
      title: draft.title,
      changeType: draft.changeType,
      reviewSignal: draft.reviewSignal,
      knowledgeId: draft.knowledgeId,
      confidence: draft.confidence,
      reason: draft.reason,
      evidence: draft.evidence,
    })),
  };
}
