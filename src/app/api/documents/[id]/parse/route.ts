import { NextResponse } from "next/server";
import { DocumentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { parseDocumentFile } from "@/lib/parsing";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  const { id } = await params;
  try {
    const document = await db.document.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    const version = document?.versions[0];
    if (!document || !version) throw new ApiError("文档不存在", 404);
    await db.$transaction([
      db.document.update({ where: { id }, data: { status: DocumentStatus.PARSING } }),
      db.documentVersion.update({ where: { id: version.id }, data: { status: DocumentStatus.PARSING, parseError: null } }),
    ]);
    const rawText = await parseDocumentFile(version.filePath);
    await db.$transaction([
      db.document.update({ where: { id }, data: { status: DocumentStatus.PARSED } }),
      db.documentVersion.update({ where: { id: version.id }, data: { status: DocumentStatus.PARSED, rawText, parseError: null } }),
    ]);
    return NextResponse.json({ status: DocumentStatus.PARSED, rawText });
  } catch (error) {
    const message = error instanceof Error ? error.message : "解析失败";
    await db.document.update({ where: { id }, data: { status: DocumentStatus.FAILED } }).catch(() => undefined);
    const latest = await db.documentVersion.findFirst({ where: { documentId: id }, orderBy: { version: "desc" } }).catch(() => null);
    if (latest) {
      await db.documentVersion.update({ where: { id: latest.id }, data: { status: DocumentStatus.FAILED, parseError: message } }).catch(() => undefined);
    }
    if (error instanceof ApiError) return jsonError(error);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
