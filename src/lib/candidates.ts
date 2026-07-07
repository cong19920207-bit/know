import { CandidateStatus, KnowledgeStatus } from "@prisma/client";
import { ApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { indexKnowledge } from "@/lib/indexing";

export async function markCandidateReviewed(id: string, action: string) {
  if (action !== "deprecated" && action !== "historical_reference") {
    throw new ApiError("不支持的审核动作");
  }

  const candidate = await db.candidateKnowledge.findUnique({ where: { id } });
  if (!candidate) throw new ApiError("候选知识不存在", 404);
  if (candidate.status !== CandidateStatus.PENDING_CONFIRM) throw new ApiError("该候选知识已经处理");

  const status = action === "deprecated" ? CandidateStatus.DEPRECATED : CandidateStatus.HISTORICAL_REFERENCE;
  return db.candidateKnowledge.update({ where: { id }, data: { status } });
}

export async function confirmCandidate(id: string) {
  const candidate = await db.candidateKnowledge.findUnique({ where: { id }, include: { sources: true } });
  if (!candidate) throw new ApiError("候选知识不存在", 404);
  if (candidate.status !== CandidateStatus.PENDING_CONFIRM) throw new ApiError("该候选知识已经处理");

  const knowledge = await db.$transaction(async (tx) => {
    const created = await tx.knowledge.create({
      data: {
        projectId: candidate.projectId,
        stableKey: candidate.id,
        knowledgeType: candidate.knowledgeType,
        status: KnowledgeStatus.CONFIRMED,
        title: candidate.title,
        versions: {
          create: {
            version: 1,
            title: candidate.title,
            content: candidate.content,
            status: KnowledgeStatus.CONFIRMED,
            createdBy: "local-user",
            sources: { create: candidate.sources.map((source) => ({ chunkId: source.chunkId, quote: source.quote })) },
          },
        },
      },
    });
    await tx.candidateKnowledge.update({
      where: { id },
      data: { status: CandidateStatus.CONFIRMED, confirmedKnowledgeId: created.id },
    });
    return created;
  });

  await indexKnowledge(knowledge.id);
  return db.knowledge.findUnique({
    where: { id: knowledge.id },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
}
