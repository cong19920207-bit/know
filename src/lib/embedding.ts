const DEFAULT_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings";

export async function embedTexts(input: string[]) {
  const apiKey = process.env.ALIYUN_DASHSCOPE_API_KEY;
  if (!apiKey) throw new Error("尚未配置 ALIYUN_DASHSCOPE_API_KEY");
  const response = await fetch(process.env.ALIYUN_EMBEDDING_URL ?? DEFAULT_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ALIYUN_EMBEDDING_MODEL ?? "text-embedding-v4",
      input,
      dimensions: Number(process.env.ALIYUN_EMBEDDING_DIMENSIONS ?? 1024),
      encoding_format: "float",
    }),
  });
  if (!response.ok) throw new Error(`Embedding 调用失败：${await response.text()}`);
  const result = (await response.json()) as {
    data?: Array<{ index: number; embedding: number[] }>;
  };
  if (!result.data?.length) throw new Error("Embedding 服务未返回向量");
  return result.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
}

export async function embedText(input: string) {
  return (await embedTexts([input]))[0];
}
