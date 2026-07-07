import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { indexKnowledge } from "@/lib/indexing";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    await indexKnowledge(id);
    return NextResponse.json(await db.knowledge.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }));
  } catch (error) {
    return jsonError(error);
  }
}
