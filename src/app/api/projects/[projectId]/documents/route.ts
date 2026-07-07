import { randomUUID } from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { saveUpload } from "@/lib/storage";
import { normalizeDocumentCleaningScope } from "@/lib/document-cleaning";

const supported = new Set([".docx", ".pdf", ".md", ".png", ".jpg", ".jpeg", ".webp"]);
type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const documents = await db.document.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: {
        module: true,
        versions: {
          orderBy: { version: "desc" },
          take: 1,
          include: {
            candidates: { select: { id: true, status: true } },
            _count: { select: { candidates: true } },
          },
        },
        chunks: { orderBy: { chunkIndex: "asc" }, select: { id: true, chunkIndex: true, sectionPath: true, content: true, tokenCount: true, indexStatus: true, indexError: true } },
        _count: { select: { chunks: true } },
      },
    });
    return NextResponse.json(documents);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError("请选择上传文件");
    const extension = path.extname(file.name).toLowerCase();
    if (!supported.has(extension)) throw new ApiError("仅支持 DOCX、PDF、Markdown 和常见图片格式");
    const moduleIdValue = form.get("moduleId");
    const moduleId = typeof moduleIdValue === "string" && moduleIdValue.trim() ? moduleIdValue.trim() : null;
    const projectModule = moduleId ? await db.projectModule.findFirst({ where: { id: moduleId, projectId, archivedAt: null } }) : null;
    if (moduleId && !projectModule) throw new ApiError("选择的功能模块不存在或不属于当前项目");
    const scopeInput = normalizeDocumentCleaningScope({
      systemScope: form.get("systemScope"),
      moduleId,
      moduleName: projectModule?.name,
      pageName: form.get("pageName"),
      sceneName: form.get("sceneName"),
    });
    const documentId = randomUUID();
    const stored = await saveUpload(file, projectId, documentId, 1);
    const document = await db.document.create({
      data: {
        id: documentId,
        projectId,
        moduleId,
        logicalName: String(form.get("logicalName") || file.name),
        fileType: extension.slice(1),
        versions: {
          create: {
            version: 1,
            fileName: stored.fileName,
            filePath: stored.filePath,
            fileHash: stored.fileHash,
            cleaningReport: { scopeInput, validDocument: false },
          },
        },
      },
      include: { versions: true, module: true },
    });
    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
