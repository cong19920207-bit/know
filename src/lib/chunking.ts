export type ChunkDraft = {
  chunkIndex: number;
  sectionPath: string[];
  sourceType: string;
  content: string;
  tokenCount: number;
};

type BlockDraft = {
  sectionPath: string[];
  sourceType: string;
  content: string;
  tokenCount: number;
};

function estimateTokens(text: string) {
  const ascii = text.replace(/[^\x00-\x7F]/g, "").length;
  return Math.max(1, Math.ceil(ascii / 4 + (text.length - ascii) / 1.8));
}

function splitLongText(text: string, maxTokens: number, overlapTokens = 60) {
  if (estimateTokens(text) <= maxTokens) return [text];
  const maxChars = Math.max(300, Math.floor(maxTokens * 1.8));
  const overlapChars = Math.max(60, Math.floor(overlapTokens * 1.8));
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    const hardEnd = Math.min(text.length, start + maxChars);
    const window = text.slice(start, hardEnd);
    const boundary = Math.max(
      window.lastIndexOf("\n\n"),
      window.lastIndexOf("。"),
      window.lastIndexOf("；"),
      window.lastIndexOf(". "),
      window.lastIndexOf("; "),
    );
    const end = boundary > Math.floor(maxChars * 0.55) ? start + boundary + 1 : hardEnd;
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
    if (end >= text.length) break;
    start = Math.max(end - overlapChars, start + 1);
  }
  return parts.filter(Boolean);
}

function samePath(left: string[], right: string[]) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

function blockType(line: string) {
  const trimmed = line.trim();
  if (/^(\||\+[-+]+\+)/.test(trimmed)) return "table";
  if (/^([-*+]|\d+\.)\s+/.test(trimmed)) return "list";
  return "paragraph";
}

function parseBlocks(rawText: string) {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const headings: string[] = [];
  const blocks: BlockDraft[] = [];
  let buffer: string[] = [];
  let bufferType = "paragraph";
  let inCode = false;

  const flush = () => {
    const text = buffer.join("\n").trim();
    if (text) {
      blocks.push({
        sectionPath: [...headings],
        sourceType: bufferType,
        content: text,
        tokenCount: estimateTokens(text),
      });
    }
    buffer = [];
    bufferType = "paragraph";
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.trim().startsWith("```")) {
      if (!inCode) {
        flush();
        inCode = true;
        bufferType = "code";
      }
      buffer.push(line);
      if (inCode && buffer.length > 1) {
        inCode = false;
        flush();
      }
      continue;
    }
    if (inCode) {
      buffer.push(line);
      continue;
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (heading) {
      flush();
      const level = heading[1].length;
      headings.splice(level - 1);
      headings[level - 1] = heading[2].trim();
      continue;
    }

    if (!line.trim()) {
      flush();
      continue;
    }

    const nextType = blockType(line);
    if (buffer.length && nextType !== bufferType) flush();
    bufferType = nextType;
    buffer.push(line.trim());
  }
  flush();
  return blocks;
}

function mergeBlocks(blocks: BlockDraft[], maxTokens: number) {
  const merged: BlockDraft[] = [];
  let current: BlockDraft | null = null;

  const flush = () => {
    if (current) merged.push(current);
    current = null;
  };

  for (const block of blocks) {
    if (block.tokenCount > maxTokens) {
      flush();
      for (const content of splitLongText(block.content, maxTokens)) {
        merged.push({
          sectionPath: block.sectionPath,
          sourceType: "token_fallback",
          content,
          tokenCount: estimateTokens(content),
        });
      }
      continue;
    }

    if (
      current
      && samePath(current.sectionPath, block.sectionPath)
      && current.tokenCount + block.tokenCount <= maxTokens
    ) {
      const mergedContent: string = `${current.content}\n\n${block.content}`;
      current = {
        sectionPath: current.sectionPath,
        sourceType: current.sourceType === block.sourceType ? current.sourceType : "mixed",
        content: mergedContent,
        tokenCount: estimateTokens(mergedContent),
      };
      continue;
    }

    flush();
    current = block;
  }
  flush();
  return merged;
}

export function createChunks(rawText: string, maxTokens = 600): ChunkDraft[] {
  const drafts = mergeBlocks(parseBlocks(rawText), maxTokens);

  return drafts.map((draft, chunkIndex) => ({ ...draft, chunkIndex }));
}
