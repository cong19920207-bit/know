import { NextResponse } from "next/server";
import { ProjectStage } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError, optionalString, requiredString } from "@/lib/api";
import { deleteProjectPoints } from "@/lib/qdrant";
import { deleteProjectStorage } from "@/lib/storage";

type Context = { params: Promise<{ projectId: string }> };
type ModuleInput = { id?: string; name: string; description?: string | null };

function normalizeModules(value: unknown): ModuleInput[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item): ModuleInput[] => {
    const id = item && typeof item === "object" && "id" in item && typeof item.id === "string" ? item.id : undefined;
    const name = typeof item === "string"
      ? item.trim()
      : item && typeof item === "object" && "name" in item && typeof item.name === "string"
        ? item.name.trim()
        : "";
    if (!name || seen.has(name)) return [];
    seen.add(name);
    const description = item && typeof item === "object" && "description" in item && typeof item.description === "string"
      ? item.description.trim() || null
      : null;
    return [{ id, name, description }];
  });
}

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const project = await db.project.findUnique({
      where: { id: projectId },
      include: {
        modules: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
        _count: { select: { requirements: true, requirementAnalyses: true, documents: true, candidates: true, knowledge: true, prds: true, modules: true } },
      },
    });
    if (!project) throw new ApiError("项目不存在", 404);
    return NextResponse.json(project);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();
    const modules = normalizeModules(body.modules);
    const project = await db.$transaction(async (tx) => {
      const saved = await tx.project.update({
        where: { id: projectId },
        data: {
          ...(body.name !== undefined ? { name: requiredString(body.name, "项目名称") } : {}),
          ...(body.type !== undefined ? { type: optionalString(body.type) } : {}),
          ...(body.description !== undefined ? { description: optionalString(body.description) } : {}),
          ...(body.targetUsers !== undefined ? { targetUsers: optionalString(body.targetUsers) } : {}),
          ...(body.stage && Object.values(ProjectStage).includes(body.stage) ? { stage: body.stage } : {}),
        },
      });
      if (modules) {
        const existing = await tx.projectModule.findMany({ where: { projectId }, select: { id: true } });
        const existingIds = new Set(existing.map((item) => item.id));
        const keptIds = modules.flatMap((item) => item.id && existingIds.has(item.id) ? [item.id] : []);
        await tx.projectModule.deleteMany({ where: { projectId, id: { notIn: keptIds.length ? keptIds : [""] } } });
        await Promise.all(modules.map((item, sortOrder) => item.id && existingIds.has(item.id)
          ? tx.projectModule.update({ where: { id: item.id }, data: { name: item.name, description: item.description, sortOrder } })
          : tx.projectModule.create({ data: { projectId, name: item.name, description: item.description, sortOrder } })));
      }
      return tx.project.findUniqueOrThrow({
        where: { id: saved.id },
        include: {
          modules: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
          _count: { select: { requirements: true, requirementAnalyses: true, documents: true, candidates: true, knowledge: true, prds: true, modules: true } },
        },
      });
    });
    return NextResponse.json(project);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await db.project.delete({ where: { id: projectId } });
    await Promise.allSettled([
      deleteProjectPoints("document_chunks", projectId),
      deleteProjectPoints("knowledge", projectId),
      deleteProjectStorage(projectId),
    ]);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
