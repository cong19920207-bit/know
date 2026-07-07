const qdrantUrl = () => process.env.QDRANT_URL ?? "http://localhost:6333";
const dimensions = () => Number(process.env.ALIYUN_EMBEDDING_DIMENSIONS ?? 1024);

async function qdrantRequest(path: string, init?: RequestInit) {
  const response = await fetch(`${qdrantUrl()}${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(5000),
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) throw new Error(`Qdrant 请求失败：${await response.text()}`);
  return response.json();
}

export async function ensureCollection(name: string) {
  const exists = await fetch(`${qdrantUrl()}/collections/${name}`, { signal: AbortSignal.timeout(5000) });
  if (exists.ok) return;
  await qdrantRequest(`/collections/${name}`, {
    method: "PUT",
    body: JSON.stringify({ vectors: { size: dimensions(), distance: "Cosine" } }),
  });
}

export async function upsertPoint(
  collection: string,
  point: { id: string; vector: number[]; payload: Record<string, unknown> },
) {
  await ensureCollection(collection);
  await qdrantRequest(`/collections/${collection}/points?wait=true`, {
    method: "PUT",
    body: JSON.stringify({ points: [point] }),
  });
}

export async function deletePoints(collection: string, ids: string[]) {
  if (!ids.length) return;
  await ensureCollection(collection);
  await qdrantRequest(`/collections/${collection}/points/delete?wait=true`, {
    method: "POST",
    body: JSON.stringify({ points: ids }),
  });
}

export async function deleteProjectPoints(collection: string, projectId: string) {
  await ensureCollection(collection);
  await qdrantRequest(`/collections/${collection}/points/delete?wait=true`, {
    method: "POST",
    body: JSON.stringify({ filter: { must: [{ key: "projectId", match: { value: projectId } }] } }),
  });
}

export async function searchPoints(
  collection: string,
  vector: number[],
  projectId: string,
  limit = 10,
  scoreThreshold?: number,
) {
  await ensureCollection(collection);
  const result = (await qdrantRequest(`/collections/${collection}/points/query`, {
    method: "POST",
    body: JSON.stringify({
      query: vector,
      filter: { must: [{ key: "projectId", match: { value: projectId } }] },
      limit,
      ...(scoreThreshold !== undefined ? { score_threshold: scoreThreshold } : {}),
      with_payload: true,
    }),
  })) as { result?: { points?: Array<{ id: string; score: number; payload: Record<string, unknown> }> } };
  return result.result?.points ?? [];
}
