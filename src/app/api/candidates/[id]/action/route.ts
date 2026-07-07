import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { confirmCandidate, markCandidateReviewed } from "@/lib/candidates";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const { action } = await request.json();

    if (action === "deprecated" || action === "historical_reference") {
      return NextResponse.json(await markCandidateReviewed(id, action));
    }
    if (action !== "confirm") throw new ApiError("不支持的审核动作");

    return NextResponse.json(await confirmCandidate(id), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
