import { NextResponse } from "next/server";
import { DocumentStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { confirmDocumentCleaningReport, normalizeDocumentCleaningScope } from "@/lib/document-cleaning";

type Context = { params: Promise<{ id: string }> };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function jsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const document = await db.document.findUnique({
      where: { id },
      include: {
        module: true,
        versions: { orderBy: { version: "desc" }, take: 1 },
      },
    });
    const version = document?.versions[0];
    if (!document || !version) throw new ApiError("文档不存在", 404);
    if (!version.cleanedText?.trim()) throw new ApiError("请先清洗文档，再确认清洗结果");

    const currentReport = asRecord(version.cleaningReport);
    const currentScope = asRecord(currentReport.scopeInput);
    const scopeInput = currentReport.scopeInput ?? normalizeDocumentCleaningScope({
      systemScope: currentScope.systemScope,
      moduleId: currentScope.moduleId ?? document.moduleId,
      moduleName: currentScope.moduleName ?? document.module?.name,
      pageName: currentScope.pageName,
      sceneName: currentScope.sceneName,
    });
    const cleaningReport = confirmDocumentCleaningReport({ ...currentReport, scopeInput });

    const updatedVersion = await db.$transaction(async (tx) => {
      await tx.document.update({ where: { id }, data: { status: DocumentStatus.CLEANED } });
      return tx.documentVersion.update({
        where: { id: version.id },
        data: {
          status: DocumentStatus.CLEANED,
          cleaningReport: jsonValue(cleaningReport),
          parseError: null,
        },
      });
    });
    return NextResponse.json(updatedVersion);
  } catch (error) {
    return jsonError(error);
  }
}
