import iconv from "iconv-lite";

const replacementPattern = /\uFFFD/g;

function replacementCount(value: string) {
  return value.match(replacementPattern)?.length ?? 0;
}

export function repairMojibake(value: string) {
  if (!value || !/[\u0080-\uFFFF]/.test(value)) return value;
  const repaired = iconv.decode(iconv.encode(value, "gbk"), "utf8");
  if (repaired === value || replacementCount(repaired) > replacementCount(value)) return value;

  const roundTrip = iconv.decode(iconv.encode(repaired, "utf8"), "gbk");
  return roundTrip === value ? repaired : value;
}

export function searchableText(...values: Array<string | null | undefined>) {
  return values.filter(Boolean).map((value) => repairMojibake(value!)).join("\n");
}
