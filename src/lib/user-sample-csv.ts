import type { RawMaterialType, UserSampleType } from "@prisma/client";
import {
  USER_SAMPLE_CSV_FIELDS,
  USER_SAMPLE_REQUIRED_CSV_FIELDS,
  csvRawMaterialTypeAliases,
  csvSampleTypeAliases,
} from "@/lib/user-insights";

export type UserSampleCsvRow = {
  rowNumber: number;
  sampleCode: string;
  displayName: string;
  sampleType: UserSampleType;
  attributes: string | null;
  behaviorSummary: string | null;
  jobs: string | null;
  goals: string | null;
  pains: string | null;
  quotes: string | null;
  sourceType: RawMaterialType | null;
  sourceDescription: string | null;
  rawMaterialTitle: string | null;
  rawMaterialContent: string | null;
};

export type UserSampleCsvRowError = {
  rowNumber: number;
  field: string;
  message: string;
};

function splitCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === "\"" && quoted && next === "\"") {
      current += "\"";
      index += 1;
      continue;
    }
    if (char === "\"") {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function normalizeLineBreaks(content: string) {
  return content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function parseCsv(content: string) {
  const rows: string[][] = [];
  let current = "";
  let quoted = false;
  const normalized = normalizeLineBreaks(content);
  for (let index = 0; index < normalized.length; index += 1) {
    const char = normalized[index];
    const next = normalized[index + 1];
    if (char === "\"" && quoted && next === "\"") {
      current += "\"\"";
      index += 1;
      continue;
    }
    if (char === "\"") quoted = !quoted;
    if (char === "\n" && !quoted) {
      rows.push(splitCsvLine(current));
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() || normalized.endsWith(",")) rows.push(splitCsvLine(current));
  return rows.filter((row) => row.some((cell) => cell.trim()));
}

function required(value: string | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function optional(value: string | undefined) {
  const trimmed = required(value);
  return trimmed || null;
}

function normalizeSampleType(value: string) {
  const key = value.trim();
  const lower = key.toLowerCase();
  return csvSampleTypeAliases[lower] ?? csvSampleTypeAliases[key] ?? (Object.values(csvSampleTypeAliases).includes(key as UserSampleType) ? key as UserSampleType : null);
}

function normalizeSourceType(value: string | null) {
  if (!value) return null;
  const key = value.trim();
  const lower = key.toLowerCase();
  return csvRawMaterialTypeAliases[lower] ?? csvRawMaterialTypeAliases[key] ?? (Object.values(csvRawMaterialTypeAliases).includes(key as RawMaterialType) ? key as RawMaterialType : null);
}

export function parseUserSampleCsv(content: string) {
  const rowErrors: UserSampleCsvRowError[] = [];
  const parsed = parseCsv(content);
  if (!parsed.length) {
    return { validRows: [] as UserSampleCsvRow[], rowErrors: [{ rowNumber: 1, field: "file", message: "CSV 不能为空" }] };
  }
  const headers = parsed[0].map((cell) => cell.trim());
  const headerSet = new Set(headers);
  for (const field of USER_SAMPLE_REQUIRED_CSV_FIELDS) {
    if (!headerSet.has(field)) rowErrors.push({ rowNumber: 1, field, message: `缺少必填列 ${field}` });
  }
  if (rowErrors.length) return { validRows: [] as UserSampleCsvRow[], rowErrors };

  const validRows: UserSampleCsvRow[] = [];
  parsed.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const row = Object.fromEntries(headers.map((header, headerIndex) => [header, cells[headerIndex] ?? ""]));
    for (const field of USER_SAMPLE_REQUIRED_CSV_FIELDS) {
      if (!required(row[field])) rowErrors.push({ rowNumber, field, message: `${field} 不能为空` });
    }
    const sampleType = normalizeSampleType(row.sampleType ?? "");
    if (required(row.sampleType) && !sampleType) {
      rowErrors.push({
        rowNumber,
        field: "sampleType",
        message: `sampleType 必须是 ${Object.keys(csvSampleTypeAliases).filter((item) => /^[a-z_]+$/.test(item)).join("、")} 之一`,
      });
    }
    const sourceType = normalizeSourceType(optional(row.sourceType));
    if (optional(row.sourceType) && !sourceType) {
      rowErrors.push({ rowNumber, field: "sourceType", message: "sourceType 不在允许范围内" });
    }
    if (rowErrors.some((error) => error.rowNumber === rowNumber)) return;
    validRows.push({
      rowNumber,
      sampleCode: required(row.sampleCode),
      displayName: required(row.displayName),
      sampleType: sampleType as UserSampleType,
      attributes: optional(row.attributes),
      behaviorSummary: optional(row.behaviorSummary),
      jobs: optional(row.jobs),
      goals: optional(row.goals),
      pains: optional(row.pains),
      quotes: optional(row.quotes),
      sourceType,
      sourceDescription: optional(row.sourceDescription),
      rawMaterialTitle: optional(row.rawMaterialTitle),
      rawMaterialContent: optional(row.rawMaterialContent),
    });
  });

  if (parsed.length === 1 && !rowErrors.length) {
    rowErrors.push({ rowNumber: 2, field: "file", message: "CSV 至少需要一行样本数据" });
  }

  return { validRows, rowErrors };
}

export const userSampleCsvFields = USER_SAMPLE_CSV_FIELDS;
