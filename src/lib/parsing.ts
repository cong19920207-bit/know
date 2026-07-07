import { readFile } from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp"]);

function normalizeText(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function parseDocumentFile(filePath: string) {
  const extension = path.extname(filePath).toLowerCase();
  const buffer = await readFile(filePath);
  let text = "";

  if (extension === ".md") {
    text = buffer.toString("utf8");
  } else if (extension === ".docx") {
    text = (await mammoth.extractRawText({ buffer })).value;
  } else if (extension === ".pdf") {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      text = (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  } else if (imageExtensions.has(extension)) {
    throw new Error("尚未配置 OCR 服务，图片暂时无法提取文本");
  } else {
    throw new Error(`不支持解析 ${extension || "未知"} 文件`);
  }

  const normalized = normalizeText(text);
  if (!normalized) {
    throw new Error("文档解析成功，但没有提取到文本");
  }
  return normalized;
}
