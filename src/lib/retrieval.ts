import { KnowledgeStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { embedText } from "@/lib/embedding";
import { generateProductKnowledgeQueryVariants, type QueryVariant } from "@/lib/query-rewrite";
import { searchPoints } from "@/lib/qdrant";
import { repairMojibake } from "@/lib/text";

export type RetrievalKind = "knowledge" | "chunk";

export type RetrievalSource = {
  id: string;
  sourceId: string;
  kind: RetrievalKind;
  title: string;
  content: string;
  score: number;
  retrievalScore: number;
  matchedQueries: QueryVariant[];
  status?: string;
  knowledgeType?: string;
  currentVersion?: number;
  documentName?: string;
  chunkIndex?: number;
  sectionPath?: string[];
  sourceChunks?: Array<{
    chunkId: string;
    documentName: string;
    chunkIndex: number;
    sectionPath?: string[];
    quote?: string | null;
    content?: string;
  }>;
};

type FusedPoint = {
  id: string;
  score: number;
  retrievalScore: number;
  matchedQueries: QueryVariant[];
};

export type RetrievalOptions = {
  projectId: string;
  query: string;
  type?: "knowledge" | "chunks";
  candidateLimit?: number;
  minScore?: number;
  limit?: number;
  rewriteMode?: string;
  includeHistory?: boolean;
};

function normalizeLimit(value: unknown, fallback: number, min: number, max: number) {
  const numeric = Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(numeric) ? numeric : fallback));
}

export function normalizeRetrievalOptions(input: RetrievalOptions) {
  const limit = normalizeLimit(input.limit, Number(process.env.SEMANTIC_SEARCH_MAX_RESULTS ?? 10), 1, 30);
  const candidateLimit = normalizeLimit(input.candidateLimit, Number(process.env.SEMANTIC_SEARCH_TOP_K ?? 30), limit, 100);
  const minScore = normalizeLimit(input.minScore, Number(process.env.SEMANTIC_SEARCH_MIN_SCORE ?? 0.4), 0, 1);
  return {
    ...input,
    limit,
    candidateLimit,
    minScore,
    rewriteMode: input.rewriteMode === "off" ? "off" : "product",
    includeHistory: input.includeHistory === true,
  };
}

export async function fusedVectorSearch(input: {
  collection: string;
  projectId: string;
  query: string;
  candidateLimit: number;
  minScore: number;
  rewriteMode: string;
}) {
  const variants = input.rewriteMode === "off"
    ? [{ query: input.query, strategy: "original" as const }]
    : generateProductKnowledgeQueryVariants(input.query);
  const fused = new Map<string, FusedPoint>();
  const rankBase = 60;

  for (const variant of variants) {
    const vector = await embedText(variant.query);
    const points = await searchPoints(input.collection, vector, input.projectId, input.candidateLimit, input.minScore);
    points.forEach((point, index) => {
      const id = String(point.id);
      const current = fused.get(id) ?? { id, score: 0, retrievalScore: 0, matchedQueries: [] };
      current.score = Math.max(current.score, point.score);
      current.retrievalScore += 1 / (rankBase + index + 1);
      if (!current.matchedQueries.some((item) => item.query === variant.query)) current.matchedQueries.push(variant);
      fused.set(id, current);
    });
  }

  return Array.from(fused.values()).sort((a, b) => b.retrievalScore - a.retrievalScore || b.score - a.score);
}

export async function retrieveProjectKnowledge(input: RetrievalOptions): Promise<RetrievalSource[]> {
  const options = normalizeRetrievalOptions(input);
  const type = options.type === "chunks" ? "chunks" : "knowledge";
  const points = await fusedVectorSearch({
    collection: type === "chunks" ? "document_chunks" : "formal_knowledge",
    projectId: options.projectId,
    query: options.query,
    candidateLimit: options.candidateLimit,
    minScore: options.minScore,
    rewriteMode: options.rewriteMode,
  });
  const resultById = new Map(points.map((point) => [point.id, point]));
  const ids = points.map((point) => point.id);

  if (type === "chunks") {
    const chunks = await db.documentChunk.findMany({
      where: { id: { in: ids }, projectId: options.projectId },
      include: { document: true },
    });
    return chunks.map((chunk): RetrievalSource => {
      const result = resultById.get(chunk.id);
      const sectionPath = Array.isArray(chunk.sectionPath)
        ? chunk.sectionPath.filter((item): item is string => typeof item === "string").map(repairMojibake)
        : [];
      return {
        id: chunk.id,
        sourceId: chunk.id,
        kind: "chunk",
        title: repairMojibake(chunk.document.logicalName),
        content: repairMojibake(chunk.content),
        documentName: repairMojibake(chunk.document.logicalName),
        chunkIndex: chunk.chunkIndex,
        sectionPath,
        score: result?.score ?? 0,
        retrievalScore: result?.retrievalScore ?? 0,
        matchedQueries: result?.matchedQueries ?? [],
      };
    }).sort((a, b) => b.retrievalScore - a.retrievalScore || b.score - a.score).slice(0, options.limit);
  }

  const knowledge = await db.knowledge.findMany({
    where: {
      id: { in: ids },
      projectId: options.projectId,
      ...(options.includeHistory ? {} : { status: KnowledgeStatus.CONFIRMED }),
    },
    include: {
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        include: { sources: { include: { chunk: { include: { document: true } } } } },
      },
    },
  });

  return knowledge.map((item): RetrievalSource => {
    const result = resultById.get(item.id);
    const version = item.versions[0];
    const sourceChunks = (version?.sources ?? []).map((source) => ({
      chunkId: source.chunkId,
      documentName: repairMojibake(source.chunk.document.logicalName),
      chunkIndex: source.chunk.chunkIndex,
      sectionPath: Array.isArray(source.chunk.sectionPath)
        ? source.chunk.sectionPath.filter((part): part is string => typeof part === "string").map(repairMojibake)
        : [],
      quote: source.quote ? repairMojibake(source.quote) : null,
      content: repairMojibake(source.chunk.content),
    }));
    return {
      id: item.id,
      sourceId: item.id,
      kind: "knowledge",
      title: repairMojibake(item.title),
      content: repairMojibake(version?.content ?? ""),
      status: item.status,
      knowledgeType: item.knowledgeType,
      currentVersion: version?.version ?? item.currentVersion,
      sourceChunks,
      score: result?.score ?? 0,
      retrievalScore: result?.retrievalScore ?? 0,
      matchedQueries: result?.matchedQueries ?? [],
    };
  }).sort((a, b) => b.retrievalScore - a.retrievalScore || b.score - a.score).slice(0, options.limit);
}

export async function retrieveKnowledgeConversationContext(input: RetrievalOptions) {
  const options = normalizeRetrievalOptions(input);
  const [knowledge, chunks] = await Promise.all([
    retrieveProjectKnowledge({ ...options, type: "knowledge", limit: Math.min(8, options.limit) }),
    retrieveProjectKnowledge({ ...options, type: "chunks", limit: Math.min(8, options.limit) }),
  ]);

  const seen = new Set<string>();
  const sources = [...knowledge, ...chunks].filter((source) => {
    if (seen.has(source.id)) return false;
    seen.add(source.id);
    return true;
  }).sort((a, b) => b.retrievalScore - a.retrievalScore || b.score - a.score).slice(0, options.limit);

  return { sources, options };
}
