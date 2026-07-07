import { NextResponse } from "next/server";
import { DocumentStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { canStartDocumentCleaning, cleanDocumentText, documentCleaningModel, documentCleaningTimeoutMs, normalizeDocumentCleaningScope } from "@/lib/document-cleaning";

type Context = { params: Promise<{ id: string }> };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function jsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function POST(_: Request, { params }: Context) {
  const started = Date.now();
  const { id } = await params;
  let cleaningStarted = false;
  let versionId: string | undefined;
  try {
    const document = await db.document.findUnique({
      where: { id },
      include: {
        module: true,
        versions: { orderBy: { version: "desc" }, take: 1 },
      },
    });
    const version = document?.versions[0];
    if (!document || !version) throw new ApiError("文档不存在", 404);
    const currentChunkCount = await db.documentChunk.count({ where: { documentVersionId: version.id } });
    if (currentChunkCount > 0) {
      throw new ApiError("该文档已经生成 Chunk，不能重新清洗；原文只用于溯源，Chunk 必须和已确认清洗文档保持一致");
    }
    if (!canStartDocumentCleaning(version.status, currentChunkCount)) {
      throw new ApiError("只有已解析、待确认或已清洗的最新文档版本可以清洗");
    }
    if (!version.rawText?.trim()) throw new ApiError("请先解析文档，生成原文 rawText 后再清洗");

    versionId = version.id;
    const inputRef = version.id;
    await db.$transaction([
      db.document.update({ where: { id }, data: { status: DocumentStatus.CLEANING } }),
      db.documentVersion.update({ where: { id: version.id }, data: { status: DocumentStatus.CLEANING, parseError: null } }),
    ]);
    cleaningStarted = true;

    const report = asRecord(version.cleaningReport);
    const scopeInput = asRecord(report.scopeInput);
    const scope = normalizeDocumentCleaningScope({
      systemScope: scopeInput.systemScope,
      moduleId: scopeInput.moduleId ?? document.moduleId,
      moduleName: scopeInput.moduleName ?? document.module?.name,
      pageName: scopeInput.pageName,
      sceneName: scopeInput.sceneName,
    });
    const result = await cleanDocumentText({
      documentId: document.id,
      documentVersionId: version.id,
      logicalName: document.logicalName,
      rawText: version.rawText,
      ...scope,
    });

    await db.$transaction([
      db.document.update({ where: { id }, data: { status: DocumentStatus.REVIEW_REQUIRED } }),
      db.documentVersion.update({
        where: { id: version.id },
        data: {
          status: DocumentStatus.REVIEW_REQUIRED,
          cleanedText: result.cleanedText,
          cleaningReport: jsonValue(result.cleaningReport),
          parseError: null,
        },
      }),
    ]);
    await db.aiExecutionLog.create({
      data: {
        taskType: "document_cleaning",
        provider: "deepseek",
        model: documentCleaningModel(),
        promptVersion: "v1",
        inputRef,
        output: {
          documentId: document.id,
          documentVersionId: version.id,
          cleanedTextLength: result.cleanedText.length,
          pageCount: result.cleaningReport.pages.length,
          timeoutMs: documentCleaningTimeoutMs(),
        },
        durationMs: Date.now() - started,
      },
    }).catch(() => undefined);
    return NextResponse.json({
      status: DocumentStatus.REVIEW_REQUIRED,
      cleanedText: result.cleanedText,
      cleaningReport: result.cleaningReport,
    });
  } catch (error) {
    if (cleaningStarted) {
      const message = error instanceof Error ? error.message : "清洗失败";
      await db.document.update({ where: { id }, data: { status: DocumentStatus.FAILED } }).catch(() => undefined);
      if (versionId) {
        await db.documentVersion.update({
          where: { id: versionId },
          data: { status: DocumentStatus.FAILED, parseError: message },
        }).catch(() => undefined);
      }
      await db.aiExecutionLog.create({
        data: {
          taskType: "document_cleaning",
          provider: "deepseek",
          model: documentCleaningModel(),
          promptVersion: "v1",
          inputRef: versionId,
          output: { documentId: id, documentVersionId: versionId, timeoutMs: documentCleaningTimeoutMs() },
          error: message,
          durationMs: Date.now() - started,
        },
      }).catch(() => undefined);
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return jsonError(error);
  }
}
