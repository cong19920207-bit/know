import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { extractRequirementKnowledgeFromText } from "@/lib/llm";
import { buildAnalysisMarkdown } from "@/lib/requirement-analysis";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  const started = Date.now();
  let inputRef: string | undefined;
  try {
    const { id } = await params;
    inputRef = id;
    const analysis = await db.requirementAnalysis.findUnique({
      where: { id },
      include: { artifacts: { orderBy: { createdAt: "asc" } } },
    });
    if (!analysis) throw new ApiError("需求分析不存在", 404);
    if (!analysis.artifacts.length) throw new ApiError("请先生成至少一个分析产物");
    const content = buildAnalysisMarkdown(analysis);
    const items = await extractRequirementKnowledgeFromText(content);
    const candidates = await db.$transaction(async (tx) => {
      const created = [];
      for (const item of items) {
        created.push(await tx.candidateKnowledge.create({
          data: {
            projectId: analysis.projectId,
            title: item.title,
            content: item.content,
            knowledgeType: item.knowledgeType,
            confidence: item.confidence,
            aiOutput: { source: "requirement_analysis", analysisId: id },
          },
        }));
      }
      await tx.requirementAnalysis.update({ where: { id }, data: { extractKnowledge: true } });
      return created;
    });
    await db.aiExecutionLog.create({
      data: {
        taskType: "requirement_analysis_knowledge_extraction",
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
        taskType: "requirement_analysis_knowledge_extraction",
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
