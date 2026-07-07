import { NextResponse } from "next/server";
import { ProjectStage } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, optionalString, requiredString } from "@/lib/api";

function normalizeModuleNames(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object" && "name" in item && typeof item.name === "string") return item.name.trim();
      return "";
    })
    .filter(Boolean)));
}

export async function GET() {
  try {
    const projects = await db.project.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        modules: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
        _count: { select: { requirements: true, requirementAnalyses: true, documents: true, candidates: true, knowledge: true, prds: true, modules: true } },
      },
    });
    return NextResponse.json(projects);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const moduleNames = normalizeModuleNames(body.modules);
    const project = await db.project.create({
      data: {
        name: requiredString(body.name, "项目名称"),
        type: optionalString(body.type),
        description: optionalString(body.description),
        targetUsers: optionalString(body.targetUsers),
        stage: body.stage && Object.values(ProjectStage).includes(body.stage) ? body.stage : ProjectStage.PLANNING,
        modules: moduleNames.length ? { create: moduleNames.map((name, sortOrder) => ({ name, sortOrder })) } : undefined,
      },
      include: { modules: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } },
    });
    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
