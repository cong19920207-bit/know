import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";
import { normalizeBlocksForSave } from "@/lib/prd-blocks";
import { replacePrdBlocks } from "@/lib/prd-server";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const prd = await db.prdDocument.findUnique({ where: { id } });
    if (!prd) throw new ApiError("PRD 不存在", 404);
    const body = await request.json();
    let blocks;
    try {
      blocks = normalizeBlocksForSave(body.blocks);
    } catch {
      throw new ApiError("非法 block 数据", 400);
    }
    const saved = await replacePrdBlocks(id, blocks);
    return NextResponse.json(saved);
  } catch (error) {
    return jsonError(error);
  }
}
