import { NextResponse } from "next/server";
import { EvidenceKind, RawMaterialType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { ensureProject } from "@/lib/user-insight-server";
import { parseUserSampleCsv } from "@/lib/user-sample-csv";

type Context = { params: Promise<{ projectId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    await ensureProject(projectId);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError("请选择 CSV 文件");
    const parsed = parseUserSampleCsv(await file.text());
    const duplicateCodes = parsed.validRows
      .map((row) => row.sampleCode)
      .filter((code, index, all) => all.indexOf(code) !== index);
    if (duplicateCodes.length) {
      parsed.rowErrors.push(...duplicateCodes.map((code) => ({
        rowNumber: parsed.validRows.find((row) => row.sampleCode === code)?.rowNumber ?? 1,
        field: "sampleCode",
        message: `CSV 内样本编号重复：${code}`,
      })));
    }
    if (parsed.validRows.length) {
      const existing = await db.userSample.findMany({
        where: { projectId, sampleCode: { in: parsed.validRows.map((row) => row.sampleCode) } },
        select: { sampleCode: true },
      });
      const existingCodes = new Set(existing.map((row) => row.sampleCode));
      parsed.rowErrors.push(...parsed.validRows
        .filter((row) => existingCodes.has(row.sampleCode))
        .map((row) => ({ rowNumber: row.rowNumber, field: "sampleCode", message: `样本编号已存在：${row.sampleCode}` })));
    }
    if (parsed.rowErrors.length) {
      return NextResponse.json({ rowErrors: parsed.rowErrors, validRows: [] }, { status: 400 });
    }
    const created = await db.$transaction(parsed.validRows.map((row) => db.userSample.create({
      data: {
        projectId,
        sampleCode: row.sampleCode,
        displayName: row.displayName,
        sampleType: row.sampleType,
        attributes: row.attributes ?? undefined,
        behaviorSummary: row.behaviorSummary,
        jobs: row.jobs,
        goals: row.goals,
        pains: row.pains,
        quotes: row.quotes,
        sourceType: row.sourceType,
        sourceDescription: row.sourceDescription,
        rawMaterials: row.rawMaterialTitle || row.rawMaterialContent ? {
          create: {
            projectId,
            title: row.rawMaterialTitle ?? `${row.displayName}原始资料`,
            materialType: row.sourceType ?? RawMaterialType.OTHER,
            content: row.rawMaterialContent,
            sourceDescription: row.sourceDescription,
          },
        } : undefined,
        evidences: row.quotes || row.rawMaterialContent ? {
          create: {
            sourceType: row.sourceType,
            sourceDescription: row.sourceDescription,
            quoteOrSummary: row.quotes ?? row.rawMaterialContent ?? "",
            evidenceKind: row.quotes ? EvidenceKind.QUOTE : EvidenceKind.FACT,
          },
        } : undefined,
      },
      include: { _count: { select: { rawMaterials: true, evidences: true, segmentLinks: true } } },
    })));
    return NextResponse.json({ createdCount: created.length, rows: created }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
