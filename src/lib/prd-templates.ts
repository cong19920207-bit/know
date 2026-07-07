import { createDefaultBlock, type PrdBlockDto } from "@/lib/prd-blocks";

export const PRD_TEMPLATE_KEYS = ["blank", "standard", "llm", "api"] as const;
export type PrdTemplateKey = (typeof PRD_TEMPLATE_KEYS)[number];

export const prdTemplateLabels: Record<PrdTemplateKey, string> = {
  blank: "空白 PRD",
  standard: "标准 PRD",
  llm: "LLM PRD",
  api: "接口协作 PRD",
};

const standardSections = [
  "背景",
  "目标",
  "范围",
  "目标用户",
  "用户流程",
  "功能说明",
  "业务规则",
  "异常处理",
  "数据与埋点",
  "验收标准",
  "风险与待确认",
];

const llmSections = [
  ...standardSections,
  "模型任务",
  "输入输出",
  "Prompt 设计",
  "RAG 与知识来源",
  "评估集",
  "安全与人工确认",
  "监控与回滚",
];

const apiSections = [
  "背景",
  "目标",
  "接口范围",
  "调用方与依赖方",
  "接口示例",
  "JSON Schema",
  "错误码",
  "幂等与重试",
  "权限与风控",
  "灰度与回滚",
  "验收标准",
];

function heading(text: string, sortOrder: number) {
  const block = createDefaultBlock("heading", sortOrder);
  block.content = { level: 2, text };
  return block;
}

function paragraph(text: string, sortOrder: number) {
  const block = createDefaultBlock("paragraph", sortOrder);
  block.content = { text };
  return block;
}

function callout(text: string, sortOrder: number) {
  const block = createDefaultBlock("callout", sortOrder);
  block.content = { tone: "todo", emoji: "?", text };
  return block;
}

function mermaid(source: string, sortOrder: number) {
  const block = createDefaultBlock("mermaid", sortOrder);
  block.content = { diagramType: "flowchart", source };
  return block;
}

function fromSections(sections: string[], opening: string) {
  const blocks: PrdBlockDto[] = [paragraph(opening, 0)];
  sections.forEach((section) => {
    blocks.push(heading(section, blocks.length));
    blocks.push(paragraph("", blocks.length));
  });
  blocks.push(callout("请确认本 PRD 中的假设、风险和待补充信息。", blocks.length));
  return blocks.map((block, index) => ({ ...block, sortOrder: index }));
}

export function createPrdTemplateBlocks(templateKey?: string, initialNote?: string): PrdBlockDto[] {
  const note = initialNote?.trim();
  const key = PRD_TEMPLATE_KEYS.includes(templateKey as PrdTemplateKey) ? templateKey as PrdTemplateKey : "blank";
  if (key === "blank") {
    const block = createDefaultBlock("paragraph", 0);
    block.content = { text: note ?? "" };
    return [block];
  }
  if (key === "llm") {
    const blocks = fromSections(llmSections, note || "本 PRD 用于描述 LLM 功能的目标、边界、来源、评估和上线策略。");
    blocks.push(mermaid("flowchart TD\n  A[用户输入] --> B[检索项目知识]\n  B --> C[模型生成]\n  C --> D[人工确认]\n  D --> E[发布]", blocks.length));
    return blocks.map((block, index) => ({ ...block, sortOrder: index }));
  }
  if (key === "api") {
    const blocks = fromSections(apiSections, note || "本 PRD 用于对齐接口协作范围、契约、错误处理和上线策略。");
    const code = createDefaultBlock("code", blocks.length);
    code.content = { language: "json", wrap: true, code: "{\n  \"code\": 0,\n  \"data\": {}\n}" };
    blocks.push(code);
    return blocks.map((block, index) => ({ ...block, sortOrder: index }));
  }
  return fromSections(standardSections, note || "本 PRD 用于沉淀本次需求的背景、目标、范围、方案和验收标准。");
}
