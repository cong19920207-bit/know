import { readFile } from "node:fs/promises";

const baseUrl = process.env.KNOA_BASE_URL ?? "http://localhost:3000";

async function request(path, init = {}) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = response.status === 204 ? "" : await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${path} failed: ${data?.error ?? text}`);
  }
  return data;
}

function json(body, method = "POST") {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

async function main() {
  const project = await request("/api/projects", json({
    name: `用户洞察 API 验证 ${Date.now()}`,
    type: "API smoke",
    description: "scripts/test-user-insights.mjs 自动创建的临时项目",
  }));

  try {
    const sample = await request(`/api/projects/${project.id}/user-samples`, json({
      sampleCode: "API-001",
      displayName: "验证样本 A",
      sampleType: "CUSTOMER",
      attributes: "行业=零售;地区=华东",
      behaviorSummary: "近期低活跃但历史付费高",
      jobs: "判断新功能是否值得继续使用",
      goals: "降低协作成本",
      pains: "新能力感知不足",
      quotes: "最近不知道新功能在哪里",
      sourceType: "INTERVIEW",
      sourceDescription: "自动验证访谈",
      initialEvidence: {
        sourceType: "INTERVIEW",
        sourceDescription: "自动验证访谈",
        quoteOrSummary: "最近不知道新功能在哪里",
        evidenceKind: "QUOTE",
      },
    }));

    const uploadForm = new FormData();
    uploadForm.append("title", "验证访谈记录");
    uploadForm.append("materialType", "INTERVIEW");
    uploadForm.append("file", new File(["用户提到新能力感知不足，需要更明确的引导。"], "user-insight-smoke.txt", { type: "text/plain" }));
    await request(`/api/user-samples/${sample.id}/raw-materials`, { method: "POST", body: uploadForm });

    const csv = await readFile(new URL("../docs/user-sample-import-demo.csv", import.meta.url));
    const csvForm = new FormData();
    csvForm.append("file", new File([csv], "user-sample-import-demo.csv", { type: "text/csv" }));
    const imported = await request(`/api/projects/${project.id}/user-samples/import`, { method: "POST", body: csvForm });

    const model = await request(`/api/projects/${project.id}/segmentation-models`, json({
      name: "验证分层模型",
      purpose: "验证用户洞察 API 主链路",
      method: "手工规则",
      scope: "当前临时项目",
      relationType: "OVERLAPPING",
      qualityCriteria: "每个用户群必须有定义规则、证据摘要和行动策略",
    }));

    const segment = await request(`/api/segmentation-models/${model.id}/segments`, json({
      name: "验证用户群",
      sourceType: "MANUAL",
      definitionRules: "历史付费高且近期低活跃",
      representativeTraits: "认可核心价值但缺少重新激活理由",
      evidenceSummary: "包含自动创建样本和 CSV 示例样本",
      operationStrategy: "小样本低频召回，强调新能力收益",
      requirementStrategy: "需求分析时补充召回人群规则和指标口径",
      risks: "样本量有限，不能直接推广到全部用户",
    }));

    await request(`/api/user-segments/${segment.id}/samples`, json({
      sampleIds: [sample.id, imported.rows[0].id],
      matchReason: "验证样本归属",
    }));

    const profile = await request(`/api/projects/${project.id}/user-profiles`, json({
      sourceSegmentId: segment.id,
      name: "验证画像",
      type: "RESEARCH",
      summary: "高价值但近期低活跃的客户",
      jtbd: "当团队需要复盘工具价值时，希望快速理解新能力收益，以便决定是否续用",
      pains: "新能力感知不足，流程变复杂",
      behaviors: "低频回访，依赖运营提醒理解变化",
      evidenceSummary: "来自访谈记录和 CSV 示例",
      boundaries: "仅适用于有历史付费或明确协作场景的客户",
    }));

    console.log(JSON.stringify({
      ok: true,
      projectId: project.id,
      sampleId: sample.id,
      importedCount: imported.createdCount,
      modelId: model.id,
      segmentId: segment.id,
      profileId: profile.id,
    }, null, 2));
  } finally {
    if (process.env.KEEP_USER_INSIGHTS_TEST_PROJECT !== "1") {
      await request(`/api/projects/${project.id}`, { method: "DELETE" });
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
