import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { extractKnowledge, type ExtractedKnowledge } from "@/lib/llm";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  let inputRef: string | undefined;
  const started = Date.now();
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({})) as { force?: unknown };
    const force = body.force === true;
    const document = await db.document.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: "desc" }, take: 1 }, chunks: { orderBy: { chunkIndex: "asc" } } },
    });
    const version = document?.versions[0];
    if (!document || !version) throw new ApiError("文档不存在", 404);
    const chunks = document.chunks.filter((chunk) => chunk.documentVersionId === version.id);
    if (!chunks.length) throw new ApiError("请先生成 Chunk");
    inputRef = version.id;
    const existingCandidates = await db.candidateKnowledge.findMany({
      where: { documentVersionId: version.id },
      orderBy: { updatedAt: "desc" },
      include: { sources: true },
    });
    const processedCount = existingCandidates.filter((candidate) => candidate.status !== "PENDING_CONFIRM").length;
    if (existingCandidates.length && !force) {
      return NextResponse.json(existingCandidates);
    }
    if (force && processedCount) {
      throw new ApiError("该文档已有已处置的候选知识，不能直接重新抽取；请上传新版本或先在候选审核中处理");
    }
    const items: ExtractedKnowledge[] = [];
    for (let start = 0; start < chunks.length; start += 10) {
      items.push(...await extractKnowledge(chunks.slice(start, start + 10)));
    }
    const candidates = await db.$transaction(async (tx) => {
      const created = [];
      if (force) {
        await tx.candidateKnowledge.deleteMany({ where: { documentVersionId: version.id, status: "PENDING_CONFIRM" } });
      }
      for (const item of items) {
        created.push(await tx.candidateKnowledge.create({
          data: {
            projectId: document.projectId,
            documentVersionId: version.id,
            title: item.title,
            content: item.content,
            knowledgeType: item.knowledgeType,
            confidence: item.confidence,
            aiOutput: item,
            sources: { create: item.sourceChunkIds.map((chunkId) => ({ chunkId })) },
          },
          include: { sources: true },
        }));
      }
      return created;
    });
    await db.aiExecutionLog.create({
      data: {
        taskType: "knowledge_extraction",
        provider: "deepseek",
        model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
        promptVersion: "v1",
        inputRef,
        output: { count: candidates.length },
        durationMs: Date.now() - started,
      },
    });
    return NextResponse.json(candidates, { status: 201 });
  } catch (error) {
    await db.aiExecutionLog.create({
      data: {
        taskType: "knowledge_extraction",
        provider: "deepseek",
        model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
        promptVersion: "v1",
        inputRef,
        error: error instanceof Error ? error.message : "抽取失败",
        durationMs: Date.now() - started,
      },
    }).catch(() => undefined);
    return jsonError(error);
  }
}
