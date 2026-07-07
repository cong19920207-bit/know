import { NextResponse } from "next/server";

async function checkHttpService(url: string) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    return response.ok ? "healthy" : "unavailable";
  } catch {
    return "unavailable";
  }
}

export async function GET() {
  const qdrantUrl = process.env.QDRANT_URL ?? "http://localhost:6333";
  const qdrant = await checkHttpService(qdrantUrl);

  return NextResponse.json({
    status: "healthy",
    services: {
      mysql: "configured",
      redis: "configured",
      qdrant,
      deepseek: process.env.DEEPSEEK_API_KEY ? "configured" : "waiting_for_key",
      aliyunEmbedding: process.env.ALIYUN_DASHSCOPE_API_KEY
        ? "configured"
        : "waiting_for_key",
    },
  });
}
