import { NextResponse } from "next/server";
import { RequirementAnalysisStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

const toStringArray = (value: unknown) => Array.isArray(value)
  ? value.filter((item): item is string => typeof item === "string" && !!item.trim()).map((item) => item.trim())
  : null;

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const analysis = await db.requirementAnalysis.findUnique({
      where: { id },
      include: {
        project: true,
        requirement: true,
        module: true,
        artifacts: { orderBy: [{ artifactType: "asc" }, { createdAt: "desc" }] },
      },
    });
    if (!analysis) throw new ApiError("需求分析不存在", 404);
    return NextResponse.json(analysis);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const status = body.status && Object.values(RequirementAnalysisStatus).includes(body.status)
      ? body.status as RequirementAnalysisStatus
      : undefined;
    const sourceOptions = body.sourceOptions === undefined ? undefined : toStringArray(body.sourceOptions);
    const typeOptions = body.typeOptions === undefined ? undefined : toStringArray(body.typeOptions);
    const moduleId = body.moduleId !== undefined ? optionalString(body.moduleId) : undefined;
    const projectModule = moduleId
      ? await db.projectModule.findFirst({
        where: {
          id: moduleId,
          project: { requirementAnalyses: { some: { id } } },
        },
      })
      : null;
    if (moduleId && !projectModule) throw new ApiError("所属模块不属于当前项目");
    const analysis = await db.requirementAnalysis.update({
      where: { id },
      data: {
        ...(body.requirementId !== undefined ? { requirementId: optionalString(body.requirementId) } : {}),
        ...(body.title !== undefined ? { title: requiredString(body.title, "需求标题") } : {}),
        ...(body.moduleId !== undefined ? { moduleId, ...(projectModule ? { moduleName: projectModule.name } : {}) } : {}),
        ...(body.moduleName !== undefined && body.moduleId === undefined ? { moduleName: requiredString(body.moduleName, "所属模块") } : {}),
        ...(sourceOptions ? { sourceOptions } : {}),
        ...(typeOptions ? { typeOptions } : {}),
        ...(body.targetVersion !== undefined ? { targetVersion: optionalString(body.targetVersion) } : {}),
        ...(body.urgency !== undefined ? { urgency: requiredString(body.urgency, "紧急程度") } : {}),
        ...(body.linkHistory !== undefined ? { linkHistory: Boolean(body.linkHistory) } : {}),
        ...(body.supplemental !== undefined ? { supplemental: optionalString(body.supplemental) } : {}),
        ...(body.answers !== undefined ? { answers: body.answers } : {}),
        ...(body.analysisPriority !== undefined ? { analysisPriority: optionalString(body.analysisPriority) } : {}),
        ...(body.riskTags !== undefined ? { riskTags: Array.isArray(body.riskTags) ? body.riskTags : null } : {}),
        ...(body.extractKnowledge !== undefined ? { extractKnowledge: Boolean(body.extractKnowledge) } : {}),
        ...(status ? { status } : {}),
      },
      include: { requirement: true, module: true, artifacts: { orderBy: { createdAt: "desc" } } },
    });
    return NextResponse.json(analysis);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.requirementAnalysis.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
