import { NextResponse } from "next/server";
import { RequirementAnalysisStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";

type Context = { params: Promise<{ projectId: string }> };

const toStringArray = (value: unknown, label: string) => {
  if (!Array.isArray(value)) throw new ApiError(`${label}不能为空`);
  const values = value.filter((item): item is string => typeof item === "string" && !!item.trim()).map((item) => item.trim());
  if (!values.length) throw new ApiError(`${label}不能为空`);
  return values;
};

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const analyses = await db.requirementAnalysis.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: {
        requirement: true,
        module: true,
        artifacts: { orderBy: { createdAt: "desc" } },
      },
    });
    return NextResponse.json(analyses);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const sourceOptions = toStringArray(body.sourceOptions, "需求来源");
    const typeOptions = toStringArray(body.typeOptions, "需求类型");
    const requirementId = optionalString(body.requirementId);
    const requirement = requirementId
      ? await db.requirement.findFirst({ where: { id: requirementId, projectId }, include: { module: true } })
      : null;
    if (requirementId && !requirement) throw new ApiError("关联需求不属于当前项目");
    const requestedModuleId = optionalString(body.moduleId);
    const moduleId = requestedModuleId || requirement?.moduleId || null;
    const projectModule = moduleId ? await db.projectModule.findFirst({ where: { id: moduleId, projectId } }) : null;
    if (moduleId && !projectModule) throw new ApiError("所属模块不属于当前项目");
    const analysis = await db.requirementAnalysis.create({
      data: {
        projectId,
        requirementId,
        moduleId,
        title: requiredString(body.title, "需求标题"),
        moduleName: projectModule?.name || requiredString(body.moduleName, "所属模块"),
        sourceOptions,
        typeOptions,
        targetVersion: optionalString(body.targetVersion),
        urgency: requiredString(body.urgency, "紧急程度"),
        linkHistory: Boolean(body.linkHistory),
        supplemental: optionalString(body.supplemental),
        ...(body.answers !== undefined ? { answers: body.answers } : {}),
        extractKnowledge: Boolean(body.extractKnowledge),
        status: RequirementAnalysisStatus.DRAFT,
      },
      include: { requirement: true, module: true, artifacts: { orderBy: { createdAt: "desc" } } },
    });
    return NextResponse.json(analysis, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
