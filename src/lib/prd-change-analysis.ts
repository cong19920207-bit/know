import type { PrdKnowledgeSegment } from "./prd-knowledge";
import type { PrdLogicSegment } from "./knowledge-change-analysis";

const typeRules: Array<[string, string]> = [
  ["TERM", "术语|定义|词典|名词"],
  ["PROCESS", "流程|步骤|状态机|流转|链路"],
  ["BUSINESS_RULE", "业务规则|规则|口径|条件|例外|计算|判断"],
  ["CONSTRAINT", "约束|限制|权限|合规|边界|不可|不能"],
  ["DECISION", "决策|取舍|不做|下线|移除|废弃"],
  ["PRODUCT_FEATURE", "功能|能力|页面|入口|操作|按钮"],
];

export function inferKnowledgeTypeFromPrdSegment(segment: Pick<PrdKnowledgeSegment, "headingPath" | "text">) {
  const searchable = `${segment.headingPath.join(" ")} ${segment.text}`;
  const matched = typeRules.find(([, pattern]) => new RegExp(pattern, "u").test(searchable));
  return matched?.[0] ?? "OTHER";
}

export function buildPrdChangeSegments(segments: PrdKnowledgeSegment[], limit = 12): PrdLogicSegment[] {
  return segments
    .filter((segment) => segment.text.trim().length >= 6)
    .slice(0, Math.max(1, limit))
    .map((segment) => ({
      blockId: segment.blockId,
      headingPath: segment.headingPath,
      title: segment.headingPath.at(-1) || segment.text.trim().split(/\n/)[0]?.slice(0, 80) || "PRD 变更逻辑",
      text: segment.text.trim(),
      knowledgeType: inferKnowledgeTypeFromPrdSegment(segment),
    }));
}
