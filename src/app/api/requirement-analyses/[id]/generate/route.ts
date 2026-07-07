import { NextResponse } from "next/server";
import {
  PrototypeTool,
  RequirementAnalysisArtifactType,
  RequirementAnalysisStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import {
  generateBusinessLogic,
  generatePrototypePrompt,
  generateRequirementFramework,
  generateRequirementMindmap,
  type GeneratedRequirementArtifact,
} from "@/lib/llm";
import { retrieveRequirementProjectContext } from "@/lib/requirement-context";

type Context = { params: Promise<{ id: string }> };
type GenerateKind = "framework" | "mindmap" | "business_logic" | "prototype_prompt";

const statusRank: Record<RequirementAnalysisStatus, number> = {
  DRAFT: 0,
  NEEDS_INPUT: 1,
  INFO_CONFIRMED: 2,
  FRAMEWORK_GENERATED: 3,
  FRAMEWORK_CONFIRMED: 4,
  MINDMAP_GENERATED: 5,
  BUSINESS_LOGIC_GENERATED: 6,
  PROTOTYPE_PROMPT_GENERATED: 7,
  READY_FOR_ARCHIVE: 8,
};

function nextStatus(current: RequirementAnalysisStatus, next: RequirementAnalysisStatus) {
  return statusRank[next] > statusRank[current] ? next : current;
}

function latestContent(analysis: Awaited<ReturnType<typeof loadAnalysis>>, type: RequirementAnalysisArtifactType) {
  return analysis.artifacts.find((artifact) => artifact.artifactType === type)?.content ?? null;
}

async function loadAnalysis(id: string) {
  const analysis = await db.requirementAnalysis.findUnique({
    where: { id },
    include: { artifacts: { orderBy: { createdAt: "desc" } } },
  });
  if (!analysis) throw new ApiError("需求分析不存在", 404);
  return analysis;
}

async function saveArtifact(
  analysisId: string,
  artifactType: RequirementAnalysisArtifactType,
  artifact: GeneratedRequirementArtifact,
  tool?: PrototypeTool,
) {
  const count = await db.requirementAnalysisArtifact.count({ where: { analysisId, artifactType, tool: tool ?? null } });
  return db.requirementAnalysisArtifact.create({
    data: {
      analysisId,
      artifactType,
      tool,
      title: artifact.title,
      content: artifact.content,
      ...(artifact.structured !== undefined && artifact.structured !== null ? { structured: artifact.structured } : {}),
      version: count + 1,
    },
  });
}

export async function POST(request: Request, { params }: Context) {
  const started = Date.now();
  let inputRef: string | undefined;
  let taskType = "requirement_analysis";
  try {
    const { id } = await params;
    const body = await request.json();
    const kind = body.kind as GenerateKind;
    if (!["framework", "mindmap", "business_logic", "prototype_prompt"].includes(kind)) {
      throw new ApiError("生成类型无效");
    }
    inputRef = id;
    taskType = `requirement_${kind}`;
    const analysis = await loadAnalysis(id);
    const projectContext = await retrieveRequirementProjectContext({
      projectId: analysis.projectId,
      title: analysis.title,
      moduleName: analysis.moduleName,
      sourceOptions: analysis.sourceOptions,
      typeOptions: analysis.typeOptions,
      targetVersion: analysis.targetVersion,
      urgency: analysis.urgency,
      supplemental: analysis.supplemental,
      answers: analysis.answers,
      includeHistory: analysis.linkHistory,
    });
    const input = {
      title: analysis.title,
      moduleName: analysis.moduleName,
      sourceOptions: analysis.sourceOptions,
      typeOptions: analysis.typeOptions,
      targetVersion: analysis.targetVersion,
      urgency: analysis.urgency,
      linkHistory: analysis.linkHistory,
      supplemental: analysis.supplemental,
      answers: analysis.answers,
      projectContext,
      latestFramework: latestContent(analysis, RequirementAnalysisArtifactType.FRAMEWORK),
      latestBusinessLogic: latestContent(analysis, RequirementAnalysisArtifactType.BUSINESS_LOGIC),
    };

    if (kind === "framework") {
      const artifact = await generateRequirementFramework(input);
      const saved = await saveArtifact(id, RequirementAnalysisArtifactType.FRAMEWORK, artifact);
      const updated = await db.requirementAnalysis.update({
        where: { id },
        data: {
          status: nextStatus(analysis.status, RequirementAnalysisStatus.FRAMEWORK_GENERATED),
          analysisPriority: artifact.priority,
          riskTags: artifact.riskTags ?? [],
        },
        include: { artifacts: { orderBy: { createdAt: "desc" } } },
      });
      await db.aiExecutionLog.create({ data: { taskType, provider: "deepseek", model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat", promptVersion: "v1", inputRef, output: { artifactId: saved.id }, durationMs: Date.now() - started } });
      return NextResponse.json(updated);
    }

    if (kind === "mindmap") {
      const artifact = await generateRequirementMindmap(input);
      const saved = await saveArtifact(id, RequirementAnalysisArtifactType.MINDMAP, artifact);
      const updated = await db.requirementAnalysis.update({
        where: { id },
        data: { status: nextStatus(analysis.status, RequirementAnalysisStatus.MINDMAP_GENERATED) },
        include: { artifacts: { orderBy: { createdAt: "desc" } } },
      });
      await db.aiExecutionLog.create({ data: { taskType, provider: "deepseek", model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat", promptVersion: "v1", inputRef, output: { artifactId: saved.id }, durationMs: Date.now() - started } });
      return NextResponse.json(updated);
    }

    if (kind === "business_logic") {
      const artifact = await generateBusinessLogic(input);
      const saved = await saveArtifact(id, RequirementAnalysisArtifactType.BUSINESS_LOGIC, artifact);
      const updated = await db.requirementAnalysis.update({
        where: { id },
        data: { status: nextStatus(analysis.status, RequirementAnalysisStatus.BUSINESS_LOGIC_GENERATED) },
        include: { artifacts: { orderBy: { createdAt: "desc" } } },
      });
      await db.aiExecutionLog.create({ data: { taskType, provider: "deepseek", model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat", promptVersion: "v1", inputRef, output: { artifactId: saved.id }, durationMs: Date.now() - started } });
      return NextResponse.json(updated);
    }

    const tools: unknown[] = Array.isArray(body.tools) ? body.tools : [];
    const selectedTools = tools.filter((tool): tool is PrototypeTool => typeof tool === "string" && Object.values(PrototypeTool).includes(tool as PrototypeTool));
    if (!selectedTools.length) throw new ApiError("请选择原型工具");
    const savedIds = [];
    for (const tool of selectedTools) {
      const artifact = await generatePrototypePrompt(input, tool);
      const saved = await saveArtifact(id, RequirementAnalysisArtifactType.PROTOTYPE_PROMPT, artifact, artifact.tool as PrototypeTool);
      savedIds.push(saved.id);
    }
    const updated = await db.requirementAnalysis.update({
      where: { id },
      data: { status: nextStatus(analysis.status, RequirementAnalysisStatus.PROTOTYPE_PROMPT_GENERATED) },
      include: { artifacts: { orderBy: { createdAt: "desc" } } },
    });
    await db.aiExecutionLog.create({ data: { taskType, provider: "deepseek", model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat", promptVersion: "v1", inputRef, output: { artifactIds: savedIds }, durationMs: Date.now() - started } });
    return NextResponse.json(updated);
  } catch (error) {
    await db.aiExecutionLog.create({
      data: {
        taskType,
        provider: "deepseek",
        model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
        promptVersion: "v1",
        inputRef,
        error: error instanceof Error ? error.message : "生成失败",
        durationMs: Date.now() - started,
      },
    }).catch(() => undefined);
    return jsonError(error);
  }
}
