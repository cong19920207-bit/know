import { z } from "zod";

export const PRD_BLOCK_TYPES = [
  "paragraph",
  "heading",
  "quote",
  "callout",
  "bulleted_list",
  "ordered_list",
  "todo",
  "table",
  "code",
  "markdown",
  "mermaid",
  "divider",
  "requirement_ref",
  "knowledge_ref",
] as const;

export type PrdBlockType = (typeof PRD_BLOCK_TYPES)[number];

export type ParagraphContent = { text: string };
export type HeadingContent = { level: 1 | 2 | 3 | 4 | 5; text: string; folded?: boolean };
export type QuoteContent = { text: string };
export type CalloutContent = { tone: "info" | "warning" | "risk" | "todo"; emoji: string; text: string };
export type ListContent = { items: string[] };
export type TodoContent = { checked: boolean; text: string; assignee?: string; dueDate?: string };
export type TableContent = { rows: string[][] };
export type CodeContent = { language: string; code: string; wrap: boolean };
export type MarkdownContent = { source: string; preview: boolean };
export type MermaidContent = { source: string; diagramType: string; renderStatus?: string };
export type DividerContent = Record<string, never>;
export type RequirementRefContent = { requirementId: string; title: string; status?: string };
export type KnowledgeRefContent = { sourceType: string; sourceId: string; title: string; excerpt?: string };

export type PrdBlockContent =
  | ParagraphContent
  | HeadingContent
  | QuoteContent
  | CalloutContent
  | ListContent
  | TodoContent
  | TableContent
  | CodeContent
  | MarkdownContent
  | MermaidContent
  | DividerContent
  | RequirementRefContent
  | KnowledgeRefContent;

export type PrdBlockDto = {
  id: string;
  prdId?: string;
  parentId?: string | null;
  type: PrdBlockType;
  content: PrdBlockContent;
  attrs?: Record<string, unknown> | null;
  sortOrder: number;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
};

const blockTypeSet = new Set<string>(PRD_BLOCK_TYPES);

export function isPrdBlockType(value: unknown): value is PrdBlockType {
  return typeof value === "string" && blockTypeSet.has(value);
}

export function createBlockId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `block_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultBlock(type: PrdBlockType = "paragraph", sortOrder = 0): PrdBlockDto {
  return {
    id: createBlockId(),
    parentId: null,
    type,
    content: createDefaultContent(type),
    attrs: null,
    sortOrder,
  };
}

export function createDefaultContent(type: PrdBlockType): PrdBlockContent {
  switch (type) {
    case "heading":
      return { level: 2, text: "" };
    case "quote":
      return { text: "" };
    case "callout":
      return { tone: "info", emoji: "i", text: "" };
    case "bulleted_list":
    case "ordered_list":
      return { items: [""] };
    case "todo":
      return { checked: false, text: "" };
    case "table":
      return { rows: [["", "", ""], ["", "", ""], ["", "", ""]] };
    case "code":
      return { language: "typescript", code: "", wrap: true };
    case "markdown":
      return { source: "", preview: true };
    case "mermaid":
      return { source: "flowchart TD\n  A-->B", diagramType: "flowchart" };
    case "divider":
      return {};
    case "requirement_ref":
      return { requirementId: "", title: "未选择需求", status: "" };
    case "knowledge_ref":
      return { sourceType: "knowledge", sourceId: "", title: "知识引用", excerpt: "" };
    case "paragraph":
    default:
      return { text: "" };
  }
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function cleanString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function cleanItems(value: unknown) {
  return Array.isArray(value) ? value.map((item) => cleanString(item)).filter((item, index) => item.trim() || index === 0) : [""];
}

function cleanTableRows(value: unknown) {
  if (!Array.isArray(value)) return [["", "", ""], ["", "", ""], ["", "", ""]];
  const rows = value
    .filter((row): row is unknown[] => Array.isArray(row))
    .map((row) => row.map((cell) => cleanString(cell)));
  return rows.length ? rows : [["", "", ""], ["", "", ""], ["", "", ""]];
}

export function normalizeBlockContent(type: PrdBlockType, value: unknown): PrdBlockContent {
  const content = asObject(value);
  switch (type) {
    case "heading": {
      const rawLevel = Number(content.level);
      const level = ([1, 2, 3, 4, 5].includes(rawLevel) ? rawLevel : 2) as HeadingContent["level"];
      return { level, text: cleanString(content.text), folded: content.folded === true };
    }
    case "quote":
      return { text: cleanString(content.text) };
    case "callout": {
      const tone = ["info", "warning", "risk", "todo"].includes(cleanString(content.tone)) ? cleanString(content.tone) as CalloutContent["tone"] : "info";
      return { tone, emoji: cleanString(content.emoji, tone === "risk" ? "!" : "i"), text: cleanString(content.text) };
    }
    case "bulleted_list":
    case "ordered_list":
      return { items: cleanItems(content.items) };
    case "todo":
      return {
        checked: content.checked === true,
        text: cleanString(content.text),
        assignee: cleanString(content.assignee) || undefined,
        dueDate: cleanString(content.dueDate) || undefined,
      };
    case "table":
      return { rows: cleanTableRows(content.rows) };
    case "code":
      return { language: cleanString(content.language, "text"), code: cleanString(content.code), wrap: content.wrap !== false };
    case "markdown":
      return { source: cleanString(content.source), preview: content.preview !== false };
    case "mermaid":
      return { source: cleanString(content.source, "flowchart TD\n  A-->B"), diagramType: cleanString(content.diagramType, "flowchart"), renderStatus: cleanString(content.renderStatus) || undefined };
    case "divider":
      return {};
    case "requirement_ref":
      return { requirementId: cleanString(content.requirementId), title: cleanString(content.title, "需求引用"), status: cleanString(content.status) || undefined };
    case "knowledge_ref":
      return { sourceType: cleanString(content.sourceType, "knowledge"), sourceId: cleanString(content.sourceId), title: cleanString(content.title, "知识引用"), excerpt: cleanString(content.excerpt) || undefined };
    case "paragraph":
    default:
      return { text: cleanString(content.text) };
  }
}

export function normalizeBlocksForSave(blocks: unknown): PrdBlockDto[] {
  if (!Array.isArray(blocks)) throw new Error("blocks 必须是数组");
  const normalized = blocks.map((item, index) => {
    const value = asObject(item);
    if (!isPrdBlockType(value.type)) throw new Error("存在非法 block type");
    return {
      id: cleanString(value.id) || createBlockId(),
      parentId: cleanString(value.parentId) || null,
      type: value.type,
      content: normalizeBlockContent(value.type, value.content),
      attrs: asObject(value.attrs),
      sortOrder: Number.isFinite(Number(value.sortOrder)) ? Number(value.sortOrder) : index,
    };
  });
  return ensureAtLeastOneBlock(normalized).map((block, index) => ({ ...block, sortOrder: index }));
}

export function ensureAtLeastOneBlock(blocks: PrdBlockDto[]) {
  return blocks.length ? blocks : [createDefaultBlock("paragraph", 0)];
}

function pushBlock(blocks: PrdBlockDto[], type: PrdBlockType, content: PrdBlockContent) {
  blocks.push({
    id: createBlockId(),
    parentId: null,
    type,
    content,
    attrs: null,
    sortOrder: blocks.length,
  });
}

export function markdownToInitialBlocks(markdown: string): PrdBlockDto[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: PrdBlockDto[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const fence = /^```([\w-]*)\s*$/.exec(line.trim());
    if (fence) {
      const language = fence[1] || "text";
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      if (language.toLowerCase() === "mermaid") {
        pushBlock(blocks, "mermaid", { source: code.join("\n"), diagramType: inferMermaidType(code.join("\n")) });
      } else {
        pushBlock(blocks, "code", { language, code: code.join("\n"), wrap: true });
      }
      continue;
    }
    const heading = /^(#{1,5})\s+(.+)$/.exec(line);
    if (heading) {
      pushBlock(blocks, "heading", { level: heading[1].length as HeadingContent["level"], text: heading[2].trim() });
      index += 1;
      continue;
    }
    if (/^\s*- \[[ xX]\]\s+/.test(line)) {
      pushBlock(blocks, "todo", { checked: /^\s*- \[[xX]\]/.test(line), text: line.replace(/^\s*- \[[ xX]\]\s+/, "") });
      index += 1;
      continue;
    }
    const bulletItems: string[] = [];
    while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index]) && !/^\s*- \[[ xX]\]\s+/.test(lines[index])) {
      bulletItems.push(lines[index].replace(/^\s*[-*+]\s+/, ""));
      index += 1;
    }
    if (bulletItems.length) {
      pushBlock(blocks, "bulleted_list", { items: bulletItems });
      continue;
    }
    const orderedItems: string[] = [];
    while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
      orderedItems.push(lines[index].replace(/^\s*\d+\.\s+/, ""));
      index += 1;
    }
    if (orderedItems.length) {
      pushBlock(blocks, "ordered_list", { items: orderedItems });
      continue;
    }
    if (/^\s*---+\s*$/.test(line)) {
      pushBlock(blocks, "divider", {});
      index += 1;
      continue;
    }
    if (/^\s*>\s+/.test(line)) {
      pushBlock(blocks, "quote", { text: line.replace(/^\s*>\s+/, "") });
      index += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,5})\s+/.test(lines[index]) &&
      !/^```/.test(lines[index].trim()) &&
      !/^\s*[-*+]\s+/.test(lines[index]) &&
      !/^\s*\d+\.\s+/.test(lines[index])
    ) {
      paragraph.push(lines[index]);
      index += 1;
    }
    pushBlock(blocks, "paragraph", { text: paragraph.join("\n") });
  }
  return ensureAtLeastOneBlock(blocks).map((block, sortOrder) => ({ ...block, sortOrder }));
}

export function inferMermaidType(source: string) {
  const first = source.trim().split(/\s+/)[0] || "flowchart";
  if (first.startsWith("sequenceDiagram")) return "sequenceDiagram";
  if (first.startsWith("stateDiagram")) return "stateDiagram-v2";
  if (first.startsWith("erDiagram")) return "erDiagram";
  if (first.startsWith("journey")) return "journey";
  if (first.startsWith("gantt")) return "gantt";
  return "flowchart";
}

export function blocksToMarkdown(blocks: PrdBlockDto[]) {
  return blocks.map((block) => {
    const content = normalizeBlockContent(block.type, block.content);
    switch (block.type) {
      case "heading":
        return `${"#".repeat((content as HeadingContent).level)} ${(content as HeadingContent).text}`;
      case "quote":
        return `> ${(content as QuoteContent).text}`;
      case "callout": {
        const item = content as CalloutContent;
        return `> ${item.emoji} ${item.tone}: ${item.text}`;
      }
      case "bulleted_list":
        return (content as ListContent).items.map((item) => `- ${item}`).join("\n");
      case "ordered_list":
        return (content as ListContent).items.map((item, index) => `${index + 1}. ${item}`).join("\n");
      case "todo": {
        const item = content as TodoContent;
        return `- [${item.checked ? "x" : " "}] ${item.text}`;
      }
      case "table":
        return tableToMarkdown((content as TableContent).rows);
      case "code": {
        const item = content as CodeContent;
        return `\`\`\`${item.language}\n${item.code}\n\`\`\``;
      }
      case "markdown":
        return (content as MarkdownContent).source;
      case "mermaid":
        return `\`\`\`mermaid\n${(content as MermaidContent).source}\n\`\`\``;
      case "divider":
        return "---";
      case "requirement_ref": {
        const item = content as RequirementRefContent;
        return `> 需求引用：${item.title}${item.status ? `（${item.status}）` : ""}`;
      }
      case "knowledge_ref": {
        const item = content as KnowledgeRefContent;
        return `> 知识引用：${item.title}${item.excerpt ? `\n> ${item.excerpt}` : ""}`;
      }
      case "paragraph":
      default:
        return (content as ParagraphContent).text;
    }
  }).filter((part) => part.trim()).join("\n\n");
}

function tableToMarkdown(rows: string[][]) {
  if (!rows.length) return "";
  const [head, ...body] = rows;
  const header = `| ${head.join(" | ")} |`;
  const separator = `| ${head.map(() => "---").join(" | ")} |`;
  const rest = body.map((row) => `| ${row.join(" | ")} |`);
  return [header, separator, ...rest].join("\n");
}

export function blockPlainText(block: PrdBlockDto) {
  const content = normalizeBlockContent(block.type, block.content);
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "quote":
      return cleanString((content as ParagraphContent | HeadingContent | QuoteContent).text);
    case "callout":
      return (content as CalloutContent).text;
    case "bulleted_list":
    case "ordered_list":
      return (content as ListContent).items.join("\n");
    case "todo":
      return (content as TodoContent).text;
    case "table":
      return (content as TableContent).rows.map((row) => row.join(" ")).join("\n");
    case "code":
      return (content as CodeContent).code;
    case "markdown":
      return (content as MarkdownContent).source;
    case "mermaid":
      return (content as MermaidContent).source;
    case "requirement_ref":
      return (content as RequirementRefContent).title;
    case "knowledge_ref":
      return `${(content as KnowledgeRefContent).title}\n${(content as KnowledgeRefContent).excerpt ?? ""}`.trim();
    default:
      return "";
  }
}

const contentSchema = z.record(z.string(), z.unknown());

export const aiPrdBlockSchema = z.object({
  id: z.string().optional(),
  type: z.enum(PRD_BLOCK_TYPES),
  content: contentSchema,
  attrs: contentSchema.optional(),
});

export const aiPrdBlocksSchema = z.object({
  blocks: z.array(aiPrdBlockSchema).min(1),
});

export function parseAiBlocks(value: unknown) {
  const parsed = aiPrdBlocksSchema.parse(value);
  return normalizeBlocksForSave(parsed.blocks);
}
