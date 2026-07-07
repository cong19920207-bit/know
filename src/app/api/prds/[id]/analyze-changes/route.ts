import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { createPrdChangeSet } from "@/lib/prd-change-server";

type Context = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const changeSet = await createPrdChangeSet(id);
    return NextResponse.json(changeSet, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
