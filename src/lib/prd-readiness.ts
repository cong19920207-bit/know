import { blockPlainText, type HeadingContent, type PrdBlockDto } from "@/lib/prd-blocks";

export type PrdReadinessItem = {
  key: string;
  label: string;
  passed: boolean;
  matchedHeading?: string;
};

const checks = [
  { key: "background", label: "背景", patterns: ["背景", "现状", "问题"] },
  { key: "goals", label: "目标", patterns: ["目标", "成功标准", "指标"] },
  { key: "scope", label: "范围", patterns: ["范围", "非目标", "边界"] },
  { key: "flow", label: "流程", patterns: ["流程", "路径", "时序"] },
  { key: "features", label: "功能", patterns: ["功能", "方案", "需求"] },
  { key: "rules", label: "规则", patterns: ["规则", "口径", "约束"] },
  { key: "acceptance", label: "验收", patterns: ["验收", "测试", "通过标准"] },
];

export function checkPrdReadiness(blocks: PrdBlockDto[]): PrdReadinessItem[] {
  const headings = blocks
    .filter((block) => block.type === "heading")
    .map((block) => ((block.content as HeadingContent).text ?? "").trim())
    .filter(Boolean);

  return checks.map((check) => {
    const matchedHeading = headings.find((heading) => check.patterns.some((pattern) => heading.includes(pattern)));
    return {
      key: check.key,
      label: check.label,
      passed: Boolean(matchedHeading),
      matchedHeading,
    };
  });
}

export function summarizePrdRisk(blocks: PrdBlockDto[]) {
  const text = blocks.map(blockPlainText).join("\n");
  const issues: Array<{ type: string; severity: "low" | "medium" | "high"; blockId?: string; message: string; suggestion: string }> = [];
  const readiness = checkPrdReadiness(blocks);
  for (const item of readiness.filter((entry) => !entry.passed)) {
    issues.push({
      type: "missing_section",
      severity: item.key === "acceptance" || item.key === "scope" ? "high" : "medium",
      message: `缺少${item.label}相关章节`,
      suggestion: `补充“${item.label}”章节，并写明可验证的信息。`,
    });
  }
  if (/待确认|TODO|待补充/i.test(text)) {
    issues.push({
      type: "open_question",
      severity: "medium",
      message: "文档中仍有待确认内容",
      suggestion: "发布前处理待确认项，或用 callout 标记负责人和后续动作。",
    });
  }
  if (!blocks.some((block) => block.type === "requirement_ref" || block.type === "knowledge_ref")) {
    issues.push({
      type: "source_trace",
      severity: "low",
      message: "缺少需求或知识来源引用",
      suggestion: "插入需求引用或知识引用，方便评审时追溯依据。",
    });
  }
  return issues;
}
