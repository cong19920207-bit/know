import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";

export async function GET() {
  try {
    const content = await readFile(path.resolve("docs/user-sample-import-demo.csv"), "utf8");
    return new NextResponse(content, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"user-sample-import-demo.csv\"",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
