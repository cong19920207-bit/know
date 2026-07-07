import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/api";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const role = await db.simulatedRole.findUnique({
      where: { id },
      include: { sourceProfile: true, sourceSegment: true, roleSimulations: { orderBy: { createdAt: "desc" } } },
    });
    if (!role) throw new ApiError("典型角色不存在", 404);
    return NextResponse.json(role);
  } catch (error) {
    return jsonError(error);
  }
}
