import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { buildTraceSummary } from "@/lib/knowledge-trace";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const knowledge = await db.knowledge.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: {
        versions: {
          orderBy: { version: "desc" },
          take: 1,
          include: {
            sources: { include: { chunk: { include: { document: { include: { module: true } } } } } },
            changeItem: {
              include: {
                changeSet: {
                  include: {
                    documentVersion: { include: { document: true } },
                    reviewActions: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    return NextResponse.json(knowledge.map((item) => ({
      ...item,
      traceSummary: buildTraceSummary(item),
    })));
  } catch (error) {
    return jsonError(error);
  }
}
