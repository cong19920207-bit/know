import { NextResponse } from "next/server";
import { KnowledgeStatus, KnowledgeType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { indexKnowledge } from "@/lib/indexing";
import { buildKnowledgeTimeline, buildTraceSummary, buildVersionTraceMetadata } from "@/lib/knowledge-trace";

type Context = { params: Promise<{ id: string }> };

function jsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const knowledge = await db.knowledge.findUnique({
      where: { id },
      include: {
        versions: {
          orderBy: { version: "desc" },
          include: {
            sources: { include: { chunk: { include: { document: { include: { module: true } } } } } },
            changeItem: {
              include: {
                changeSet: {
                  include: {
                    documentVersion: { include: { document: true } },
                    reviewActions: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!knowledge) throw new ApiError("正式知识不存在", 404);
    return NextResponse.json({
      ...knowledge,
      traceSummary: buildTraceSummary(knowledge),
      timeline: buildKnowledgeTimeline(knowledge),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const current = await db.knowledge.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: "desc" }, take: 1, include: { sources: true } } },
    });
    const latest = current?.versions[0];
    if (!current || !latest) throw new ApiError("正式知识不存在", 404);
    const title = body.title === undefined ? current.title : requiredString(body.title, "知识标题");
    const content = body.content === undefined ? latest.content : requiredString(body.content, "知识正文");
    const knowledgeType = body.knowledgeType && Object.values(KnowledgeType).includes(body.knowledgeType)
      ? body.knowledgeType
      : current.knowledgeType;
    const appliedAt = new Date();
    await db.$transaction(async (tx) => {
      await tx.knowledge.update({
        where: { id },
        data: { title, knowledgeType, currentVersion: { increment: 1 }, status: KnowledgeStatus.CONFIRMED },
      });
      await tx.knowledgeVersion.create({
        data: {
          knowledgeId: id,
          version: current.currentVersion + 1,
          title,
          content,
          status: KnowledgeStatus.CONFIRMED,
          createdBy: "local-user",
          metadata: jsonValue(buildVersionTraceMetadata({
            source: "manual_edit",
            changeSetId: null,
            changeItemId: null,
            documentVersionId: null,
            changeType: "MODIFY",
            reason: "知识库页面手动编辑",
            appliedBy: "local-user",
            appliedAt: appliedAt.toISOString(),
          })),
          sources: { create: latest.sources.map((source) => ({ chunkId: source.chunkId, quote: source.quote })) },
        },
      });
    });
    await indexKnowledge(id);
    return NextResponse.json(await db.knowledge.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }).then((knowledge) => knowledge && ({
      ...knowledge,
      traceSummary: buildTraceSummary(knowledge),
      timeline: buildKnowledgeTimeline(knowledge),
    })));
  } catch (error) {
    return jsonError(error);
  }
}
