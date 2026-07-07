import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { RawMaterialType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { saveUpload } from "@/lib/storage";
import {
  RAW_MATERIAL_MAX_FILE_SIZE_BYTES,
  RAW_MATERIAL_MAX_FILE_SIZE_MB,
  RAW_MATERIAL_MAX_FILES_PER_SAMPLE,
  extensionFromName,
  isAllowedRawMaterialExtension,
} from "@/lib/user-insights";
import { optionalText, pickEnum } from "@/lib/user-insight-server";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const sample = await db.userSample.findUnique({
      where: { id },
      include: { rawMaterials: { orderBy: { createdAt: "desc" } } },
    });
    if (!sample) throw new ApiError("用户样本不存在", 404);
    return NextResponse.json(sample.rawMaterials);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const sample = await db.userSample.findUnique({ where: { id }, include: { _count: { select: { rawMaterials: true } } } });
    if (!sample) throw new ApiError("用户样本不存在", 404);
    if (sample._count.rawMaterials >= RAW_MATERIAL_MAX_FILES_PER_SAMPLE) {
      throw new ApiError(`单个用户样本最多上传 ${RAW_MATERIAL_MAX_FILES_PER_SAMPLE} 个原始资料文件`);
    }
    const form = await request.formData();
    const file = form.get("file");
    const content = optionalText(form.get("content"));
    if (!(file instanceof File) && !content) throw new ApiError("请上传文件或填写文本资料");
    let stored: Awaited<ReturnType<typeof saveUpload>> | null = null;
    let fileType: string | null = null;
    let fileSize: number | null = null;
    if (file instanceof File) {
      fileType = extensionFromName(file.name);
      if (!isAllowedRawMaterialExtension(fileType)) throw new ApiError("原始资料文件类型不在允许范围内");
      if (file.size > RAW_MATERIAL_MAX_FILE_SIZE_BYTES) throw new ApiError(`原始资料单文件不能超过 ${RAW_MATERIAL_MAX_FILE_SIZE_MB}MB`);
      const materialId = randomUUID();
      stored = await saveUpload(file, sample.projectId, materialId, 1);
      fileSize = stored.buffer.length;
      const material = await db.rawMaterial.create({
        data: {
          id: materialId,
          projectId: sample.projectId,
          sampleId: sample.id,
          title: optionalText(form.get("title")) ?? file.name,
          materialType: pickEnum<RawMaterialType>(form.get("materialType"), RawMaterialType, "资料类型", RawMaterialType.OTHER),
          content,
          fileName: stored.fileName,
          filePath: stored.filePath,
          fileType,
          fileSize,
          fileHash: stored.fileHash,
          sourceDescription: optionalText(form.get("sourceDescription")),
          allowLlmContext: form.get("allowLlmContext") !== "false",
        },
      });
      return NextResponse.json(material, { status: 201 });
    }
    const material = await db.rawMaterial.create({
      data: {
        projectId: sample.projectId,
        sampleId: sample.id,
        title: optionalText(form.get("title")) ?? "文本资料",
        materialType: pickEnum<RawMaterialType>(form.get("materialType"), RawMaterialType, "资料类型", RawMaterialType.OTHER),
        content,
        sourceDescription: optionalText(form.get("sourceDescription")),
        allowLlmContext: form.get("allowLlmContext") !== "false",
      },
    });
    return NextResponse.json(material, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
