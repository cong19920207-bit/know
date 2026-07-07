export type RequirementQuestion = {
  id: string;
  title: string;
  question: string;
  options: string[];
  placeholder: string;
};

export type RequirementQuestionGroup = {
  id: string;
  title: string;
  description: string;
  questions: RequirementQuestion[];
};

export type RequirementAnswer = {
  options?: unknown;
  note?: unknown;
};

export type RequirementAnswers = Record<string, RequirementAnswer>;

export const llmIntentOptions = ["未提出 LLM", "明确提出 LLM", "疑似适合 LLM", "不确定"];
export const llmNecessityDecisionOptions = ["不建议采用 LLM", "建议采用 LLM 辅助型", "建议采用 LLM 决策型", "建议采用 LLM 执行型", "先实验验证"];

function answerOptions(value: RequirementAnswer | undefined) {
  return Array.isArray(value?.options) ? value.options.filter((item): item is string => typeof item === "string") : [];
}

function answerNote(value: RequirementAnswer | undefined) {
  return typeof value?.note === "string" ? value.note : "";
}

function asAnswers(value: unknown): RequirementAnswers {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RequirementAnswers : {};
}

function typeOptionValues(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function getLlmIntent(answers: unknown) {
  return answerOptions(asAnswers(answers).llmIntent)[0] ?? "";
}

export function getLlmNecessityDecision(answers: unknown) {
  return answerOptions(asAnswers(answers).llmNecessityDecision)[0] ?? "";
}

export function shouldShowLlmNecessityQuestions(answers: unknown, typeOptions?: unknown) {
  const intent = getLlmIntent(answers);
  return ["明确提出 LLM", "疑似适合 LLM", "不确定"].includes(intent) || typeOptionValues(typeOptions).includes("AI 能力");
}

export function shouldShowLlmImplementationQuestions(answers: unknown, typeOptions?: unknown) {
  const decision = getLlmNecessityDecision(answers);
  return shouldShowLlmNecessityQuestions(answers, typeOptions) && decision.startsWith("建议采用 LLM");
}

export function getRequirementProjectTypeLabel(answers: unknown, typeOptions?: unknown) {
  const intent = getLlmIntent(answers) || (typeOptionValues(typeOptions).includes("AI 能力") ? "疑似适合 LLM" : "未提出 LLM");
  const decision = getLlmNecessityDecision(answers) || (shouldShowLlmNecessityQuestions(answers, typeOptions) ? "待评估" : "按非 LLM 流程");
  return { intent, decision };
}

export const requirementAnalysisResearchReferences = [
  {
    name: "ChatPRD",
    pattern: "围绕 PRD 工作流提供上下文聚合、文档生成、评审辅助、模板化输出和外部协作集成；对本项目的启发是生成 PRD 前必须先检索项目知识、识别复用/冲突，再进入人工确认和知识归档。",
    url: "https://chatprd.ai/",
  },
  {
    name: "Productboard",
    pattern: "反馈洞察统一入库，按用户影响、产品目标和路线图优先级沉淀成可执行特性。",
    url: "https://www.productboard.com/product-management-software/",
  },
  {
    name: "Jira Product Discovery",
    pattern: "把 idea、insight、impact、roadmap 串起来，让发现阶段和交付阶段之间有可追溯决策。",
    url: "https://www.atlassian.com/software/jira/product-discovery",
  },
  {
    name: "Craft.io",
    pattern: "把战略、反馈、需求、优先级、路线图和交付协作放在一个端到端产品管理平台里，强调从目标到发布的连续性。",
    url: "https://craft.io/",
  },
  {
    name: "airfocus",
    pattern: "突出 modular product management、优先级评分、路线图和产品组合视图，适合把需求评审做成可配置的决策工作流。",
    url: "https://airfocus.com/",
  },
  {
    name: "Opportunity Solution Tree",
    pattern: "用 outcome -> opportunity -> solution -> experiment 避免直接从需求跳到方案。",
    url: "https://www.producttalk.org/opportunity-solution-tree/",
  },
  {
    name: "RICE",
    pattern: "用 Reach、Impact、Confidence、Effort 将价值判断和不确定性显性化。",
    url: "https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/",
  },
  {
    name: "Atlassian PRD / User Story",
    pattern: "把需求落到背景、目标、用户故事、约束、验收标准和交付范围。",
    url: "https://www.atlassian.com/agile/product-management/requirements",
  },
];

export const productRequirementAnalysisProcess = [
  "入口分诊：确认需求来源、触发事件、提出人目标、时间压力、是否已有承诺，以及它应该进入调研、排期、实验还是拒绝队列。",
  "项目知识检索：基于需求标题、模块、类型、补充说明和问卷答案检索正式知识、历史 PRD、已有页面、已定逻辑、接口和异常规则。",
  "复用/冲突判断：判断命中内容是可直接复用、需要改造、替换旧逻辑、废弃旧逻辑，还是必须新建能力；冲突项进入人工确认。",
  "证据账本：把所有信息拆成事实、用户原话、数据观察、竞品参考、利益相关方观点、AI 推断和未知项，并标注样本量与可信度。",
  "机会定义：先写清业务结果和用户结果，再用 opportunity tree 拆出用户痛点、业务阻塞、流程断点和可验证机会。",
  "用户与任务：用 JTBD / 场景链路描述谁在什么情境下为了什么目标完成什么任务，当前失败体验和绕路成本是什么。",
  "目标与指标树：定义北极星/业务指标、产品过程指标、质量护栏、数据口径、埋点建议和上线后的验收阈值。",
  "方案空间：至少提出保守、中等、激进或不做四类选择，比较收益、成本、依赖、风险、可逆性和学习价值。",
  "优先级决策：用 RICE/ICE/WSJF 中至少一种评分法给出透明计算，并把 confidence 作为降权因素而不是装饰字段。",
  "范围切片：按用户故事地图拆出 P0/P1/P2、本期非目标、灰度范围、兼容要求、迁移要求和后续版本路径。",
  "业务规则建模：补齐对象、状态、权限、约束、异常、人工兜底、数据流、事件流和跨系统影响。",
  "验证与发布：设计调研、原型评审、A/B、灰度、监控、回滚和复盘计划，明确继续、调整或停止的判断标准。",
  "交付归档：形成需求决策包、PRD 输入包、业务逻辑规格、原型 Prompt、待确认问题、知识库候选和评审记录。",
  "知识库更新：人工确认后将稳定规则、流程、约束、决策和异常沉淀为候选知识，再通过审核进入正式知识库。",
];

export const requirementAnalysisOutputChecklist = [
  "入口分诊结论：做、暂缓、补证据、实验验证或拒绝，以及理由",
  "项目知识匹配：相关历史 PRD、已有页面、已定逻辑、接口、异常规则和来源证据",
  "复用/冲突判断：复用、修改、替换、废弃或新建建议，以及需要人工确认的冲突",
  "证据账本：事实、原话、数据、竞品、观点、假设、未知项分层",
  "机会树：业务结果、用户结果、机会、方案、实验之间的关系",
  "用户任务链路：目标用户、JTBD、As-Is 流程、失败点和绕路方式",
  "问题定义：用户问题、业务问题、根因、不做后果",
  "目标指标树：主指标、过程指标、护栏指标、数据口径和埋点建议",
  "方案对比：至少 3 个方案加“不做”选项，包含收益、成本、风险、依赖、可逆性",
  "优先级评分：RICE/ICE/WSJF 分数、confidence 依据和敏感性说明",
  "MVP 切片：P0/P1/P2、非目标、灰度范围、后续版本和验收边界",
  "业务逻辑：对象、状态、规则、权限、异常、数据流、人工兜底",
  "发布验证：实验、灰度、监控、回滚、复盘和决策阈值",
  "PRD 输入包：背景、目标、范围、用户故事、验收标准、依赖、风险和待确认问题",
];

export const llmRequirementOutputChecklist = [
  "LLM 必要性评估：是否真的需要 LLM、非 LLM 替代路径、收益和风险",
  "模型任务边界：模型只做什么、不做什么，以及是否影响业务状态",
  "输入输出规格：输入来源、输出形态、引用要求、结构化格式和人工确认",
  "上下文边界：哪些知识可进入模型上下文，哪些废弃/敏感/未审核内容禁止使用",
  "失败模式：幻觉、引用错误、过度承诺、越权、泄露、成本延迟不可控",
  "评估集：典型、边界、证据不足、冲突知识、提示注入和越权输入",
  "上线监控：人工抽检、采纳率、投诉、失败样例、成本、延迟和回滚",
];

export const llmIntentQuestions: RequirementQuestion[] = [
  {
    id: "llmIntent",
    title: "LLM 意图",
    question: "这个需求是否提出或暗示要接入 LLM / AI？",
    options: llmIntentOptions,
    placeholder: "如果需求原话提到 AI、智能、自动生成、自然语言、总结、推荐、Agent 等，请记录原始表述；如果只是规则、筛选、模板或流程自动化，也请说明为什么不需要 LLM。",
  },
];

export const baseRequirementQuestions: RequirementQuestion[] = [
  {
    id: "triage",
    title: "入口分诊",
    question: "这个需求现在应该进入哪种处理通道，为什么？",
    options: ["可进入分析", "需要先补证据", "适合做实验", "可直接排期", "应暂缓", "应拒绝", "已被外部承诺", "存在合规/商业硬约束", "不确定"],
    placeholder: "补充提出人、原始表述、触发事件、承诺对象、期望时间、紧急原因、如果不处理会发生什么，以及你当前倾向的处理通道。",
  },
  {
    id: "evidenceLedger",
    title: "证据账本",
    question: "目前有哪些证据，哪些只是观点、推断或未知项？",
    options: ["用户原话", "访谈记录", "客服/工单", "行为数据", "收入/转化数据", "运营记录", "竞品证据", "销售/客户成功反馈", "老板/管理层观点", "法务/合规要求", "AI 推断", "缺少证据"],
    placeholder: "按“事实/原话/数据/观点/假设/未知项”记录来源、样本量、时间范围、数据口径、截图或链接，以及每条证据支持或反驳了什么。",
  },
  {
    id: "outcomes",
    title: "目标结果",
    question: "需求真正要推动的业务结果和用户结果是什么？",
    options: ["提升转化", "提升留存", "提升活跃", "提升付费", "降低成本", "降低风险", "提升效率", "提升质量", "提升满意度", "改善可扩展性", "支撑商业合作", "满足合规", "不确定"],
    placeholder: "请分别写业务结果、用户结果、当前基线、目标阈值、时间窗口、为什么这个结果现在重要，以及哪些指标不能被牺牲。",
  },
  {
    id: "opportunities",
    title: "机会空间",
    question: "在目标结果下面，真正可被产品影响的机会点是什么？",
    options: ["用户理解成本", "任务完成成本", "流程断点", "信任不足", "供给质量", "审核/风控压力", "数据不可见", "协作断层", "配置复杂", "系统性能", "权益/计费", "内容生产", "不确定"],
    placeholder: "用 opportunity tree 写：目标结果 -> 机会/痛点 -> 可能方案 -> 可验证实验。不要只写“做某功能”，要说明它解决哪一个机会。",
  },
  {
    id: "usersJobs",
    title: "用户与任务",
    question: "哪些角色在什么情境下，需要完成什么任务？",
    options: ["新用户", "老用户", "高频用户", "低频用户", "付费用户", "未付费用户", "内容消费者", "内容生产者", "运营人员", "审核人员", "管理者", "销售/客户成功", "外部合作方", "研发/内部团队", "不确定"],
    placeholder: "用 JTBD 句式描述：当...时，用户想要...，以便...。补充决策人/使用人/受影响人、频率、前置条件、成功标准和失败体验。",
  },
  {
    id: "journey",
    title: "现状链路",
    question: "问题发生在当前任务链路的哪个位置？",
    options: ["首次进入", "日常高频操作", "内容浏览", "内容发布", "搜索/筛选", "消息互动", "支付前后", "后台配置", "数据查看", "异常处理", "人工协作", "第三方流转", "离线流程", "不确定"],
    placeholder: "描述 As-Is 流程：触发点、页面/系统、用户动作、系统反馈、失败点、绕路方式、异常场景、人工介入、上下游依赖和历史包袱。",
  },
  {
    id: "solutions",
    title: "方案空间",
    question: "除了当前想到的方案，还有哪些替代路径或“不做产品改动”的方式？",
    options: ["新增功能", "优化现有功能", "调整流程", "后台配置", "数据能力", "AI 能力", "权限/角色", "通知/消息", "人工运营", "文档/教育", "商业策略", "不做产品改动", "先实验", "不确定"],
    placeholder: "至少列 3 个方案 + 不做选项，分别说明解决的机会、收益、成本、依赖、风险、可逆性、学习价值，以及为什么倾向或不倾向。",
  },
  {
    id: "prioritization",
    title: "优先级评分",
    question: "这个需求用什么方式排序，分数背后的不确定性是什么？",
    options: ["RICE", "ICE", "Kano", "MoSCoW", "WSJF", "战略必要", "客户承诺", "合规强制", "技术债驱动", "暂不评分"],
    placeholder: "补充 Reach/Impact/Confidence/Effort 或对应评分，说明 confidence 为什么是这个值、哪个参数最敏感、如果样本翻倍结论是否可能改变。",
  },
  {
    id: "scopeSlicing",
    title: "范围切片",
    question: "本期最小可验证版本是什么，哪些必须明确不做？",
    options: ["P0 必须", "P1 建议", "P2 后续", "非目标", "灰度范围", "兼容历史逻辑", "数据迁移", "配置开关", "权限边界", "多端适配", "运营兜底", "可回滚", "不确定"],
    placeholder: "按用户故事地图拆 P0/P1/P2、非目标、灰度人群、版本节奏、验收边界、后续扩展点和防止范围膨胀的规则。",
  },
  {
    id: "businessModeling",
    title: "业务建模",
    question: "需求涉及哪些对象、状态、规则、权限和异常？",
    options: ["核心业务对象", "对象关系", "状态流转", "权限规则", "数据口径", "审核规则", "计费/权益", "通知规则", "异常补偿", "人工兜底", "历史迁移", "跨系统同步", "暂不确定"],
    placeholder: "补充对象定义、字段、状态、触发条件、前置条件、后置结果、异常处理、权限边界、数据流向、人工兜底和历史数据处理。",
  },
  {
    id: "releaseValidation",
    title: "验证发布",
    question: "上线前后如何证明方向正确，并控制风险？",
    options: ["用户访谈", "原型评审", "可用性测试", "A/B 实验", "灰度发布", "埋点监控", "人工抽检", "回滚开关", "客服观察", "运营复盘", "成本复盘", "合规复核", "不确定"],
    placeholder: "写清验证动作、负责人角色、样本规模、上线阈值、监控指标、告警规则、灰度/回滚条件、复盘时间，以及继续/调整/停止标准。",
  },
  {
    id: "deliveryReadiness",
    title: "交付就绪",
    question: "进入 PRD、设计和研发前，还缺哪些决策或材料？",
    options: ["成立性未确认", "证据不足", "指标口径未确认", "方案未定", "范围未定", "业务规则未定", "技术方案未评估", "依赖方未确认", "埋点未设计", "验收标准未定义", "可进入 PRD", "暂不确定"],
    placeholder: "列出待确认问题、负责人、确认方式、最晚时间、阻塞程度，以及进入下一步的判断标准。",
  },
];

export const llmNecessityQuestions: RequirementQuestion[] = [
  {
    id: "llmTaskNeed",
    title: "LLM 必要性",
    question: "这个任务为什么可能需要 LLM？它是否真的需要自然语言理解、生成、总结或推理？",
    options: ["需要自然语言理解", "需要生成内容", "需要总结归纳", "需要开放式推理", "需要多轮对话", "只是规则判断", "只是模板填充", "只是搜索/筛选", "不确定"],
    placeholder: "说明任务本质：用户到底要完成什么？如果不用 LLM，规则、模板、搜索、筛选、推荐、工作流自动化是否能解决？",
  },
  {
    id: "llmAlternativeAssessment",
    title: "替代方案",
    question: "有哪些非 LLM 替代方案，为什么够用或不够用？",
    options: ["规则引擎", "固定模板", "关键词搜索", "语义检索但不生成", "筛选/排序", "推荐算法", "流程自动化", "人工运营", "帮助文档", "非 LLM 方案可满足", "非 LLM 方案不足", "需要实验比较"],
    placeholder: "至少列出 2 个非 LLM 替代路径，比较收益、成本、可维护性、准确性、交付速度和用户体验。",
  },
  {
    id: "llmValueRisk",
    title: "收益与风险",
    question: "LLM 相比非 LLM 方案带来的额外收益和额外风险是什么？",
    options: ["提升效率", "提升覆盖范围", "降低人工成本", "改善体验", "质量不稳定", "引用错误", "安全/隐私风险", "成本较高", "延迟较高", "维护复杂", "不可解释", "需要人工确认"],
    placeholder: "写清 LLM 增益是否足以覆盖成本、延迟、质量、安全、维护和上线监控风险。",
  },
  {
    id: "llmNecessityDecision",
    title: "LLM 评估结论",
    question: "评估后最终是否建议采用 LLM？",
    options: llmNecessityDecisionOptions,
    placeholder: "给出明确结论和理由。如果不建议采用 LLM，请写非 LLM 替代方案；如果先实验验证，请写 Demo 类型、验证指标和通过门槛。",
  },
];

export const llmImplementationQuestions: RequirementQuestion[] = [
  {
    id: "llmTaskBoundary",
    title: "模型任务边界",
    question: "如果最终采用 LLM，模型具体负责什么、不负责什么？",
    options: ["生成建议", "总结内容", "抽取信息", "问答", "分类", "推荐", "规划步骤", "调用工具", "不改业务状态", "不自动发送", "不做最终决策", "需人工确认"],
    placeholder: "用清晰边界描述模型任务。特别说明模型输出是否影响业务状态、是否能调用工具、哪些动作必须人工确认。",
  },
  {
    id: "llmContextSources",
    title: "上下文来源",
    question: "模型可以读取哪些上下文，哪些内容禁止进入上下文？",
    options: ["正式知识库", "原文 Chunk", "当前页面数据", "用户输入", "历史对话", "已确认 FAQ", "未审核候选知识禁止", "废弃知识禁止", "敏感信息脱敏", "跨用户数据禁止", "外部工具结果"],
    placeholder: "区分可进入模型上下文、只能作为历史风险、必须脱敏、禁止使用的内容，并说明引用来源要求。",
  },
  {
    id: "llmOutputRules",
    title: "输出与引用",
    question: "模型输出需要满足哪些格式、引用和不确定表达规则？",
    options: ["必须引用来源", "结构化 JSON", "Markdown", "可编辑草稿", "列出置信度", "证据不足需说明", "高风险需拒答", "不能编造", "不能承诺超出规则", "给出待确认问题"],
    placeholder: "说明输出形态、引用方式、证据不足时怎么说、哪些场景必须拒答或转人工。",
  },
  {
    id: "llmEvaluationSet",
    title: "评估集",
    question: "如何验证模型行为可控？需要哪些测试输入和通过门槛？",
    options: ["典型输入", "边界输入", "证据不足输入", "冲突知识输入", "废弃知识输入", "提示注入", "越权输入", "人工评分", "引用准确率", "拒答准确率", "成本/延迟", "线上抽检"],
    placeholder: "写出评估样本类型、期望行为、失败等级、通过门槛，以及上线后如何抽检和回滚。",
  },
  {
    id: "llmOpsSafety",
    title: "安全与运营",
    question: "上线后如何控制安全、成本、延迟和人工兜底？",
    options: ["人工确认", "主管复核", "灰度发布", "开关回滚", "日志审计", "成本监控", "延迟监控", "质量抽检", "投诉反馈", "敏感信息保护", "权限审批", "工具调用审计"],
    placeholder: "说明监控指标、负责人角色、告警/回滚条件、抽检机制和敏感/高风险场景的处理方式。",
  },
];

export function getRequirementQuestionGroups(answers: unknown, typeOptions?: unknown): RequirementQuestionGroup[] {
  const groups: RequirementQuestionGroup[] = [
    {
      id: "classification",
      title: "项目类型分诊",
      description: "先判断需求是否声称或可能需要 LLM，再决定是否进入 LLM 必要性评估。",
      questions: llmIntentQuestions,
    },
    {
      id: "base",
      title: "通用需求分析",
      description: "所有产品需求都必须补齐证据、目标、机会、方案、范围、业务规则和验证闭环。",
      questions: baseRequirementQuestions,
    },
  ];
  if (shouldShowLlmNecessityQuestions(answers, typeOptions)) {
    groups.push({
      id: "llm-necessity",
      title: "LLM 必要性评估",
      description: "先判断是否真的需要 LLM，避免把规则、模板、搜索、筛选和流程自动化误做成模型能力。",
      questions: llmNecessityQuestions,
    });
  }
  if (shouldShowLlmImplementationQuestions(answers, typeOptions)) {
    groups.push({
      id: "llm-implementation",
      title: "LLM 接入分析",
      description: "只有评估结论建议采用 LLM 时，才补充模型任务、上下文、引用、评估、安全和监控。",
      questions: llmImplementationQuestions,
    });
  }
  return groups;
}

export function getRequirementQuestions(answers: unknown, typeOptions?: unknown) {
  return getRequirementQuestionGroups(answers, typeOptions).flatMap((group) => group.questions);
}

export const requirementQuestions: RequirementQuestion[] = [
  ...llmIntentQuestions,
  ...baseRequirementQuestions,
  ...llmNecessityQuestions,
  ...llmImplementationQuestions,
];

export const sourceOptions = ["用户反馈", "老板/管理层", "运营", "客服/工单", "销售/客户成功", "数据发现", "竞品参考", "产品规划", "技术债", "合规/审计", "商业合作", "其他"];
export const requirementTypeOptions = ["新功能", "功能优化", "业务流程优化", "增长实验", "数据能力", "后台能力", "AI 能力", "权限/风控", "商业化", "合规", "技术债", "文档能力", "其他"];
export const urgencyOptions = ["高", "中", "低"];
export const prototypeToolLabels: Record<string, string> = { CURSOR: "Cursor", FIGMA: "Figma", MODAO: "墨刀" };
export const analysisPriorityLabels: Record<string, string> = {
  P0: "P0 必须做",
  P1: "P1 本版本建议做",
  P2: "P2 可排期",
  P3: "P3 暂缓或不建议做",
};

export function buildAnalysisMarkdown(analysis: {
  title: string;
  moduleName: string;
  targetVersion?: string | null;
  urgency: string;
  supplemental?: string | null;
  sourceOptions?: unknown;
  typeOptions?: unknown;
  answers?: unknown;
  artifacts?: Array<{ artifactType: string; tool?: string | null; title: string; content: string }>;
}) {
  const artifacts = analysis.artifacts ?? [];
  const answerValue = asAnswers(analysis.answers);
  const questionGroups = getRequirementQuestionGroups(answerValue, analysis.typeOptions);
  const projectType = getRequirementProjectTypeLabel(answerValue, analysis.typeOptions);
  const answerSections = questionGroups.flatMap((group) => [
    `## ${group.title}`,
    "",
    group.description,
    "",
    ...group.questions.map((question) => {
      const answer = answerValue[question.id];
      const options = answerOptions(answer).join("、") || "-";
      const note = answerNote(answer) || "-";
      return `### ${question.title}\n\n- 选择：${options}\n- 说明：${note}`;
    }),
    "",
  ]);
  const sections = artifacts.map((artifact) => {
    const tool = artifact.tool ? ` - ${prototypeToolLabels[artifact.tool] ?? artifact.tool}` : "";
    return `## ${artifact.title}${tool}\n\n${artifact.content}`;
  });
  return [
    `# ${analysis.title}`,
    "",
    `- 所属模块：${analysis.moduleName}`,
    `- 期望版本：${analysis.targetVersion || "-"}`,
    `- 紧急程度：${analysis.urgency}`,
    `- LLM 意图：${projectType.intent}`,
    `- LLM 评估结论：${projectType.decision}`,
    analysis.supplemental ? `- 补充说明：${analysis.supplemental}` : "",
    "",
    "## 参考的成熟模式",
    "",
    ...requirementAnalysisResearchReferences.map((item) => `- ${item.name}：${item.pattern}（${item.url}）`),
    "",
    "## 分析流程",
    "",
    ...productRequirementAnalysisProcess.map((item, index) => `${index + 1}. ${item}`),
    "",
    "## 产出检查清单",
    "",
    ...requirementAnalysisOutputChecklist.map((item) => `- ${item}`),
    ...(shouldShowLlmNecessityQuestions(answerValue, analysis.typeOptions) ? ["## LLM 追加产出检查清单", "", ...llmRequirementOutputChecklist.map((item) => `- ${item}`), ""] : []),
    "",
    ...answerSections,
    ...sections,
  ].filter(Boolean).join("\n");
}
