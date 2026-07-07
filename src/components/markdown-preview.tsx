import React from "react";

export function MarkdownPreview({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const nodes: React.ReactNode[] = [];
  let index = 0;
  const isTableSeparator = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  const isBlockStart = (line: string) => /^(#{1,5})\s+/.test(line) || /^```/.test(line) || /^\s*([-*+]|\d+\.)\s+/.test(line) || isTreeLine(line);

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    if (line.startsWith("```")) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      nodes.push(<pre key={nodes.length}><code>{code.join("\n")}</code></pre>);
      continue;
    }
    const heading = /^(#{1,5})\s+(.+)$/.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length, 5);
      nodes.push(renderHeading(level, heading[2], nodes.length));
      index += 1;
      continue;
    }
    if (isTreeLine(line)) {
      const tree: string[] = [];
      while (index < lines.length && (isTreeLine(lines[index]) || !lines[index].trim())) {
        tree.push(lines[index]);
        index += 1;
      }
      nodes.push(<pre className="tree-preview" key={nodes.length}>{tree.join("\n")}</pre>);
      continue;
    }
    if (line.includes("|") && lines[index + 1] && isTableSeparator(lines[index + 1])) {
      const tableLines = [line];
      index += 2;
      while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
        tableLines.push(lines[index]);
        index += 1;
      }
      nodes.push(<MarkdownTable key={nodes.length} lines={tableLines} />);
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*+]\s+/, ""));
        index += 1;
      }
      nodes.push(<ul key={nodes.length}>{items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</ul>);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s+/, ""));
        index += 1;
      }
      nodes.push(<ol key={nodes.length}>{items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</ol>);
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index]) && !(lines[index].includes("|") && lines[index + 1] && isTableSeparator(lines[index + 1]))) {
      paragraph.push(lines[index]);
      index += 1;
    }
    nodes.push(<p key={nodes.length}>{renderInline(paragraph.join(" "))}</p>);
  }

  return <div className="markdown-preview">{nodes}</div>;
}

function isTreeLine(line: string) {
  return /[├└│─]/.test(line) || /^\s{2,}\S/.test(line);
}

function MarkdownTable({ lines }: { lines: string[] }) {
  const rows = lines.map((line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim()));
  const [head, ...body] = rows;
  return <div className="markdown-table-wrap"><table className="markdown-table"><thead><tr>{head.map((cell, index) => <th key={index}>{renderInline(cell)}</th>)}</tr></thead><tbody>{body.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{renderInline(cell)}</td>)}</tr>)}</tbody></table></div>;
}

function renderHeading(level: number, text: string, key: number) {
  if (level === 1) return <h1 key={key}>{renderInline(text)}</h1>;
  if (level === 2) return <h2 key={key}>{renderInline(text)}</h2>;
  if (level === 3) return <h3 key={key}>{renderInline(text)}</h3>;
  if (level === 4) return <h4 key={key}>{renderInline(text)}</h4>;
  return <h5 key={key}>{renderInline(text)}</h5>;
}

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    return <span key={index}>{part}</span>;
  });
}
