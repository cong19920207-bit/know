export type QueryVariant = {
  query: string;
  strategy: "original" | "normalized" | "intent" | "synonym";
};

const fillerPatterns = [
  /^(请问|想问一下|我想知道|帮我查一下|帮我看看|查一下|看一下)/,
  /(是什么|是啥|有哪些|怎么做|如何做|怎么处理|如何处理|怎么办)[？?]?$/,
  /(这个业务|当前业务|当前产品|产品知识|产品逻辑|业务逻辑|交互逻辑)/g,
];

const synonymExpansions: Array<[RegExp, string]> = [
  [/到期|过期|失效/g, "到期 过期 失效 截止"],
  [/权益|会员权益|权限/g, "权益 会员权益 权限 资格"],
  [/审核|审批|审查/g, "审核 审批 审查 通过 驳回"],
  [/退款|退费|售后/g, "退款 退费 售后 取消"],
  [/订单|交易|支付/g, "订单 交易 支付 履约"],
  [/登录|注册|账号|账户/g, "登录 注册 账号 账户 身份"],
  [/通知|提醒|消息/g, "通知 提醒 消息 触达"],
  [/配置|设置|开关/g, "配置 设置 开关 策略"],
  [/更新|迭代|变更|旧逻辑|历史/g, "更新 迭代 变更 旧逻辑 历史版本 替代关系"],
];

function normalizeWhitespace(value: string) {
  return value.replace(/[，。！？、；：,.!?;:()[\]{}"'“”‘’]/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeQuery(query: string) {
  let normalized = normalizeWhitespace(query);
  for (const pattern of fillerPatterns) normalized = normalized.replace(pattern, " ");
  return normalizeWhitespace(normalized);
}

function addUnique(variants: QueryVariant[], seen: Set<string>, variant: QueryVariant) {
  const query = normalizeWhitespace(variant.query);
  if (!query || seen.has(query)) return;
  seen.add(query);
  variants.push({ ...variant, query });
}

export function generateProductKnowledgeQueryVariants(query: string, maxVariants = 5): QueryVariant[] {
  const variants: QueryVariant[] = [];
  const seen = new Set<string>();
  const original = normalizeWhitespace(query);
  const normalized = normalizeQuery(query);

  addUnique(variants, seen, { query: original, strategy: "original" });
  addUnique(variants, seen, { query: normalized, strategy: "normalized" });

  const core = normalized || original;
  addUnique(variants, seen, { query: `${core} 业务规则 产品逻辑`, strategy: "intent" });
  addUnique(variants, seen, { query: `${core} 交互流程 状态 权限 异常`, strategy: "intent" });

  let expanded = core;
  for (const [pattern, replacement] of synonymExpansions) {
    if (pattern.test(core)) expanded = expanded.replace(pattern, replacement);
  }
  addUnique(variants, seen, { query: expanded, strategy: "synonym" });

  return variants.slice(0, Math.max(1, maxVariants));
}
