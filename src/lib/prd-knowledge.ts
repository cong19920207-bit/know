import { blockPlainText, type HeadingContent, type PrdBlockDto } from "@/lib/prd-blocks";

export type PrdKnowledgeSegment = {
  blockId: string;
  headingPath: string[];
  text: string;
};

export function prdBlocksToKnowledgeSegments(blocks: PrdBlockDto[]): PrdKnowledgeSegment[] {
  const headingPath: string[] = [];
  const segments: PrdKnowledgeSegment[] = [];

  for (const block of blocks) {
    if (block.type === "heading") {
      const content = block.content as HeadingContent;
      headingPath.splice(content.level - 1);
      headingPath[content.level - 1] = content.text;
      continue;
    }
    const text = blockPlainText(block).trim();
    if (!text || block.type === "divider") continue;
    segments.push({
      blockId: block.id,
      headingPath: headingPath.filter(Boolean),
      text,
    });
  }

  return segments;
}
