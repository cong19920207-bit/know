export type KnowledgeChangeAction = "ADD" | "MODIFY" | "REPLACE" | "DEPRECATE" | "RESTORE";
export type ChangeReviewSignal = "READY" | "NEEDS_REVIEW";
export type ChangeIntent = KnowledgeChangeAction | "UNSPECIFIED";

export type PrdLogicSegment = {
  blockId: string;
  headingPath: string[];
  title?: string;
  text: string;
  knowledgeType?: string;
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
  content: string;
  sourceChunks?: MatchedKnowledgeSourceChunk[];
  retrievalScore?: number;
  score?: number;
};

export type ChangeItemEvidence = {
  comparisonBasis: "ORIGINAL_TEXT";
  newSource: {
    blockId: string;
    headingPath: string[];
    title: string;
    text: string;
    impactTerms: string[];
  };
  oldKnowledge: null | {
    id: string;
    title: string;
    status?: string;
    knowledgeType: string;
    summary: string;
  };
  oldSources: Array<{
    chunkId: string;
    documentName: string;
    chunkIndex: number;
    sectionPath: string[];
    rawText: string;
  }>;
};

export type ChangeItemDraft = {
  changeType: KnowledgeChangeAction;
  reviewSignal: ChangeReviewSignal;
  knowledgeId: string | null;
  knowledgeType: string;
  title: string;
  contentBefore: string | null;
  contentAfter: string;
  confidence: number;
  reason: string;
  evidence: ChangeItemEvidence;
};

const impactDictionary = [
  "会员",
  "用户",
  "订单",
  "支付",
  "退款",
  "审核",
  "审批",
  "权限",
  "权益",
  "资格",
  "到期",
  "过期",
  "失效",
  "续费",
  "延期",
  "配置",
  "开关",
  "通知",
  "消息",
  "下线",
  "入口",
];

const deprecatePattern = /下线|移除|不再支持|废弃|关闭|停用|取消|不可再用/u;
const replacePattern = /替换|改为|调整为|变更为|从.+改为|升级为|迁移到/u;
const addPattern = /新增|增加|新建|增设|支持|开放|接入/u;
const restorePattern = /恢复|重新启用|重新开放/u;

function titleOf(segment: PrdLogicSegment) {
  return segment.title?.trim() || segment.headingPath.at(-1)?.trim() || "PRD 变更逻辑";
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function clampConfidence(value: number) {
  return Math.max(0, Math.min(1, Number(value.toFixed(2))));
}

export function extractImpactTerms(text: string) {
  const terms = impactDictionary
    .map((term) => ({ term, index: text.indexOf(term) }))
    .filter((item) => item.index >= 0)
    .sort((left, right) => left.index - right.index)
    .map((item) => item.term);
  return Array.from(new Set(terms));
}

export function detectChangeIntent(text: string): { intent: ChangeIntent; matched: string | null } {
  const normalized = normalizeText(text);
  if (deprecatePattern.test(normalized)) return { intent: "DEPRECATE", matched: normalized.match(deprecatePattern)?.[0] ?? null };
  if (restorePattern.test(normalized)) return { intent: "RESTORE", matched: normalized.match(restorePattern)?.[0] ?? null };
  if (replacePattern.test(normalized)) return { intent: "REPLACE", matched: normalized.match(replacePattern)?.[0] ?? null };
  if (addPattern.test(normalized)) return { intent: "ADD", matched: normalized.match(addPattern)?.[0] ?? null };
  return { intent: "UNSPECIFIED", matched: null };
}

function bestMatch(matches: MatchedKnowledge[]) {
  return [...matches].sort((left, right) => {
    const leftScore = left.retrievalScore ?? left.score ?? 0;
    const rightScore = right.retrievalScore ?? right.score ?? 0;
    return rightScore - leftScore;
  })[0] ?? null;
}

function oldSourceText(match: MatchedKnowledge | null) {
  const firstSource = match?.sourceChunks?.find((source) => normalizeText(source.quote || source.content || ""));
  return normalizeText(firstSource?.quote || firstSource?.content || match?.content || "");
}

function oldSources(match: MatchedKnowledge | null): ChangeItemEvidence["oldSources"] {
  return (match?.sourceChunks ?? [])
    .map((source) => ({
      chunkId: source.chunkId,
      documentName: source.documentName,
      chunkIndex: source.chunkIndex,
      sectionPath: source.sectionPath ?? [],
      rawText: normalizeText(source.quote || source.content || ""),
    }))
    .filter((source) => source.rawText);
}

function actionFor(intent: ChangeIntent, hasMatch: boolean): KnowledgeChangeAction {
  if (intent === "DEPRECATE" || intent === "RESTORE" || intent === "REPLACE") return intent;
  if (intent === "ADD" && !hasMatch) return "ADD";
  if (intent === "ADD" && hasMatch) return "ADD";
  return hasMatch ? "MODIFY" : "ADD";
}

function reviewSignalFor(intent: ChangeIntent, hasMatch: boolean) {
  if (!hasMatch && intent === "DEPRECATE") return "NEEDS_REVIEW";
  if (hasMatch && (intent === "UNSPECIFIED" || intent === "ADD")) return "NEEDS_REVIEW";
  return "READY";
}

function reasonFor(input: {
  intent: ChangeIntent;
  matchedWord: string | null;
  hasMatch: boolean;
  match: MatchedKnowledge | null;
  reviewSignal: ChangeReviewSignal;
}) {
  if (!input.hasMatch) {
    if (input.intent === "DEPRECATE") return "PRD 明确出现下线/移除意图，但没有命中可废弃的当前知识，需要人工定位旧逻辑。";
    return "未命中当前正式知识，按新增知识处理。";
  }
  const matchedTitle = input.match?.title ? `「${input.match.title}」` : "当前正式知识";
  if (input.intent === "DEPRECATE") return `PRD 明确出现下线/移除意图，并命中当前正式知识 ${matchedTitle}。`;
  if (input.intent === "REPLACE") return `PRD 明确出现替换/调整意图，并命中当前正式知识 ${matchedTitle}。`;
  if (input.intent === "ADD") return `PRD 明确出现新增意图，但也命中当前正式知识 ${matchedTitle}，需要确认是新增适用范围还是修改旧逻辑。`;
  if (input.reviewSignal === "NEEDS_REVIEW") return `命中当前正式知识 ${matchedTitle}，但 PRD 未显式说明旧逻辑如何处理；需要用新旧原文确认是修改、替换还是并存。`;
  return `命中当前正式知识 ${matchedTitle}，可进入变更审核。`;
}

export function buildChangeItemDraft(segment: PrdLogicSegment, matches: MatchedKnowledge[]): ChangeItemDraft {
  const match = bestMatch(matches);
  const hasMatch = Boolean(match);
  const intent = detectChangeIntent(segment.text);
  const changeType = actionFor(intent.intent, hasMatch);
  const reviewSignal = reviewSignalFor(intent.intent, hasMatch);
  const title = titleOf(segment);
  const contentAfter = normalizeText(segment.text);
  const contentBefore = hasMatch ? oldSourceText(match) : null;
  const confidence = clampConfidence((match?.retrievalScore ?? match?.score ?? 0.72) - (reviewSignal === "NEEDS_REVIEW" ? 0.18 : 0));
  const reason = reasonFor({
    intent: intent.intent,
    matchedWord: intent.matched,
    hasMatch,
    match,
    reviewSignal,
  });

  return {
    changeType,
    reviewSignal,
    knowledgeId: match?.id ?? null,
    knowledgeType: segment.knowledgeType || match?.knowledgeType || "OTHER",
    title,
    contentBefore,
    contentAfter,
    confidence,
    reason,
    evidence: {
      comparisonBasis: "ORIGINAL_TEXT",
      newSource: {
        blockId: segment.blockId,
        headingPath: segment.headingPath,
        title,
        text: contentAfter,
        impactTerms: extractImpactTerms(`${segment.headingPath.join(" ")} ${title} ${contentAfter}`),
      },
      oldKnowledge: match
        ? {
          id: match.id,
          title: match.title,
          status: match.status,
          knowledgeType: match.knowledgeType,
          summary: normalizeText(match.content),
        }
        : null,
      oldSources: oldSources(match),
    },
  };
}

export function buildChangeSetSnapshot(input: {
  prdId: string;
  prdVersion: number;
  segments: PrdLogicSegment[];
  drafts: ChangeItemDraft[];
}) {
  return {
    source: "prd_change_analysis",
    principle: "vector locates candidates, original text decides changes",
    prdId: input.prdId,
    prdVersion: input.prdVersion,
    segments: input.segments.map((segment) => ({
      blockId: segment.blockId,
      headingPath: segment.headingPath,
      title: titleOf(segment),
      text: normalizeText(segment.text),
      impactTerms: extractImpactTerms(`${segment.headingPath.join(" ")} ${titleOf(segment)} ${segment.text}`),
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
