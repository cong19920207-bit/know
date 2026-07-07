import { NextResponse } from "next/server";
import { RequirementStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const moduleId = body.moduleId !== undefined ? optionalString(body.moduleId) : undefined;
    if (moduleId) {
      const requirement = await db.requirement.findUnique({ where: { id }, select: { projectId: true } });
      if (!requirement) throw new ApiError("需求不存在", 404);
      const projectModule = await db.projectModule.findFirst({ where: { id: moduleId, projectId: requirement.projectId } });
      if (!projectModule) throw new ApiError("所属模块不属于当前项目");
    }
    return NextResponse.json(await db.requirement.update({
      where: { id },
      data: {
        ...(body.moduleId !== undefined ? { moduleId } : {}),
        ...(body.title !== undefined ? { title: requiredString(body.title, "需求标题") } : {}),
        ...(body.description !== undefined ? { description: optionalString(body.description) } : {}),
        ...(Number.isInteger(body.priority) ? { priority: body.priority } : {}),
        ...(body.targetVersion !== undefined ? { targetVersion: optionalString(body.targetVersion) } : {}),
        ...(body.completedAt !== undefined ? { completedAt: body.completedAt ? new Date(body.completedAt) : null } : {}),
        ...(body.status === RequirementStatus.DONE && body.completedAt === undefined ? { completedAt: new Date() } : {}),
        ...(body.status && body.status !== RequirementStatus.DONE ? { completedAt: null } : {}),
        ...(body.status && Object.values(RequirementStatus).includes(body.status) ? { status: body.status } : {}),
      },
      include: { module: true },
    }));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await db.requirement.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
