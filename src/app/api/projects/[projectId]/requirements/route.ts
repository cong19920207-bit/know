import { NextResponse } from "next/server";
import { RequirementStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    return NextResponse.json(await db.requirement.findMany({
      where: { projectId },
      orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
      include: { module: true },
    }));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const moduleId = optionalString(body.moduleId);
    if (moduleId) {
      const projectModule = await db.projectModule.findFirst({ where: { id: moduleId, projectId } });
      if (!projectModule) throw new ApiError("所属模块不属于当前项目");
    }
    const requirement = await db.requirement.create({
      data: {
        projectId,
        moduleId,
        title: requiredString(body.title, "需求标题"),
        description: optionalString(body.description),
        priority: Number.isInteger(body.priority) ? body.priority : 0,
        targetVersion: optionalString(body.targetVersion),
        completedAt: body.status === RequirementStatus.DONE ? new Date() : null,
        status: body.status && Object.values(RequirementStatus).includes(body.status) ? body.status : RequirementStatus.BACKLOG,
      },
      include: { module: true },
    });
    return NextResponse.json(requirement, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
