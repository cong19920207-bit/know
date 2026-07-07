import { NextResponse } from "next/server";
import { CandidateStatus } from "@prisma/client";
import { z } from "zod";
import { ApiError, jsonError } from "@/lib/api";
import { confirmCandidate } from "@/lib/candidates";
import { db } from "@/lib/db";

const bulkActionSchema = z.object({
  action: z.literal("confirm"),
  ids: z.array(z.string().min(1)).min(1).max(200),
});

export async function POST(request: Request) {
  try {
    const parsed = bulkActionSchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError("批量确认参数无效");
    const body = parsed.data;
    const ids = Array.from(new Set(body.ids));
    const candidates = await db.candidateKnowledge.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true },
    });
    if (candidates.length !== ids.length) throw new ApiError("部分候选知识不存在", 404);
    if (candidates.some((candidate) => candidate.status !== CandidateStatus.PENDING_CONFIRM)) {
      throw new ApiError("只能批量确认待审核候选知识");
    }

    const confirmed = [];
    for (const id of ids) {
      const knowledge = await confirmCandidate(id);
      if (!knowledge) throw new ApiError("正式知识创建失败");
      confirmed.push(knowledge);
    }
    return NextResponse.json({ confirmedCount: confirmed.length, confirmed });
  } catch (error) {
    return jsonError(error);
  }
}
