import {
  buildClusterPrompt,
  buildProfileGenerationPrompt,
  buildRoleGenerationPrompt,
  buildRoleSimulationPrompt,
  buildSegmentationSuggestionPrompt,
} from "@/lib/user-insight-prompts";
import { buildDocumentCleaningPrompt } from "@/lib/document-cleaning-prompts";
import {
  getLlmIntent,
  getLlmNecessityDecision,
  productRequirementAnalysisProcess,
  requirementAnalysisOutputChecklist,
  requirementAnalysisResearchReferences,
  shouldShowLlmImplementationQuestions,
  shouldShowLlmNecessityQuestions,
} from "@/lib/requirement-analysis";
import type { RequirementProjectContext } from "@/lib/requirement-context";

export type RequirementAnalysisPromptInput = {
  title: string;
  moduleName: string;
  sourceOptions: unknown;
  typeOptions: unknown;
  targetVersion?: string | null;
  urgency: string;
  linkHistory: boolean;
  supplemental?: string | null;
  answers?: unknown;
  latestFramework?: string | null;
  latestBusinessLogic?: string | null;
  projectContext?: RequirementProjectContext | null;
};

export type KnowledgeChatPromptInput = {
  query: string;
  sources: Array<{
    kind: "knowledge" | "chunk";
    title: string;
    content: string;
    status?: string;
    documentName?: string;
    sectionPath?: string[];
    chunkIndex?: number;
  }>;
  history?: Array<{ role: string; content: string }>;
};

export type PromptPart = {
  id: string;
  label: string;
  role: "system" | "user" | "contract" | "rules" | "template" | "metadata";
  content: string;
  description?: string;
};

export type PromptDebugItem = {
  key: string;
  group: string;
  title: string;
  description: string;
  parts: PromptPart[];
  badges?: string[];
  call?: {
    trigger: string;
    route: string;
    provider: string;
    model: string;
    taskType: string;
    responseFormat: string;
    promptVersion?: string;
  };
};

type PromptSection = Omit<PromptPart, "content"> & { lines: string[] };
type ChatPrompt = { system: string; user: string };

const outputTypes = "BUSINESS_RULE|PRODUCT_FEATURE|PROCESS|TERM|CONSTRAINT|DECISION|OTHER";

function text(lines: string[]) {
  return lines.join("\n");
}

function systemPrompt(sections: PromptSection[]) {
  return sections.map((section) => text(section.lines)).join("\n");
}

function part(section: PromptSection): PromptPart {
  return { ...section, content: text(section.lines) };
}

function promptPartsFromChatPrompt(
  prompt: ChatPrompt & { promptVersion?: string },
  inputTemplate?: string,
): PromptPart[] {
  return [
    ...(prompt.promptVersion ? [{
      id: "prompt-version",
      label: "Prompt 版本",
      role: "metadata" as const,
      content: prompt.promptVersion,
      description: "运行时记录到 LLM 生成记录的 prompt 版本。",
    }] : []),
    {
      id: "system",
      label: "系统提示词",
      role: "system",
      content: prompt.system,
      description: "发送给模型的 system message。",
    },
    {
      id: "user",
      label: "用户提示词示例",
      role: "user",
      content: prompt.user,
      description: "按示例变量组装后的 user message；调试页不会读取真实项目数据。",
    },
    ...(inputTemplate ? [{
      id: "input",
      label: "输入变量结构",
      role: "template" as const,
      content: inputTemplate,
      description: "运行时会替换为真实业务数据的变量结构。",
    }] : []),
  ];
}

export function buildRequirementAnalysisContext(input: RequirementAnalysisPromptInput) {
  const llmIntent = getLlmIntent(input.answers);
  const llmNecessityDecision = getLlmNecessityDecision(input.answers);
  const needsLlmNecessityAssessment = shouldShowLlmNecessityQuestions(input.answers, input.typeOptions);
  const needsLlmImplementationAnalysis = shouldShowLlmImplementationQuestions(input.answers, input.typeOptions);
  return JSON.stringify({
    researchReferences: requirementAnalysisResearchReferences,
    analysisProcess: productRequirementAnalysisProcess,
    outputChecklist: requirementAnalysisOutputChecklist,
    title: input.title,
    moduleName: input.moduleName,
    sourceOptions: input.sourceOptions,
    typeOptions: input.typeOptions,
    targetVersion: input.targetVersion,
    urgency: input.urgency,
    linkHistory: input.linkHistory,
    supplemental: input.supplemental,
    answers: input.answers,
    llmIntent: llmIntent || "未填写",
    llmNecessityDecision: llmNecessityDecision || "未评估",
    needsLlmNecessityAssessment,
    needsLlmImplementationAnalysis,
    projectContext: input.projectContext,
    latestFramework: input.latestFramework,
    latestBusinessLogic: input.latestBusinessLogic,
  }, null, 2);
}

const frameworkSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "定义模型角色、任务边界和产出目标。",
    lines: [
      "你是资深产品负责人和产品发现负责人，负责在 PRD 前完成需求发现、成立性判断、机会建模、优先级决策、范围取舍和验证计划。",
      "输出不是普通 PRD，也不是把勾选项复述一遍；它必须是可用于产品评审的“需求决策包”。",
      "如果信息不足，必须明确标注 AI 假设、待确认问题、需要补充的证据，以及这些缺口对结论的影响。",
    ],
  },
  {
    id: "project-context",
    label: "项目上下文规则",
    role: "rules",
    description: "约束模型先使用项目知识库，再输出复用、冲突和新建判断。",
    lines: [
      "必须优先阅读 projectContext.currentKnowledge 和 projectContext.documentEvidence，再给出需求成立性和方案建议。",
      "必须单独输出“项目知识匹配”：说明命中的正式知识、历史 PRD/文档 Chunk、可复用内容、潜在冲突、证据缺口和人工确认项。",
      "如果命中 CONFIRMED 知识，应判断本需求是复用、修改、替换、废弃旧逻辑还是新建能力；不能默认新建。",
      "如果命中 HISTORICAL_REFERENCE 或 DEPRECATED 知识，只能用于追溯和迁移风险，不得当成当前有效规则。",
      "如果 projectContext.retrievalError 存在，必须降低 confidence，并把“知识检索失败，需要人工补证据”写入待确认问题。",
    ],
  },
  {
    id: "evidence",
    label: "证据与分析规则",
    role: "rules",
    description: "约束证据分层、机会树、方案空间和优先级判断方式。",
    lines: [
      "必须显式引用输入中的事实、原话、数据、观点、AI 假设和未知项，并说明每个关键结论的证据强度。",
      "证据账本必须用表格区分：证据类型、内容、来源/样本量、支持的判断、可信度、缺口。",
      "机会树必须表达 outcome -> opportunity -> solution -> experiment 的关系，不得直接从需求跳到功能。",
      "方案空间必须用表格列出至少 3 个方案加“不做”选项：解决的机会、收益、成本、依赖、风险、可逆性、学习价值、建议。",
      "优先级评分必须使用 RICE、ICE 或 WSJF 中至少一种，给出分值、confidence 依据和最敏感参数。",
      "MVP 切片必须明确 P0/P1/P2、本期不做、灰度范围、兼容/迁移要求、后续版本建议和验收边界。",
      "验证发布计划必须包含验证动作、数据指标、样本/灰度范围、监控告警、回滚条件、复盘时间和负责人角色建议。",
    ],
  },
  {
    id: "llm-necessity",
    label: "LLM 必要性规则",
    role: "rules",
    description: "先判断是否真的需要 LLM，再决定是否进入模型行为规格。",
    lines: [
      "必须区分“用户/需求声称要 LLM”和“评估后建议采用 LLM”；用户提出 AI/LLM 不是采用 LLM 的充分理由。",
      "如果 needsLlmNecessityAssessment 为 true，content 必须包含“LLM 必要性评估”章节：任务是否需要自然语言理解/生成/总结/推理、非 LLM 替代方案、LLM 额外收益、成本延迟质量安全风险、最终建议。",
      "如果 llmNecessityDecision 是“不建议采用 LLM”，必须推荐非 LLM 方案，PRD 输入包不要输出模型行为规格；只说明为什么筛选、规则、模板、搜索、推荐或工作流自动化更合适。",
      "如果 llmNecessityDecision 是“先实验验证”，不能直接输出完整 LLM PRD；必须输出必要性 Demo、实验目标、样本、指标和通过门槛。",
      "只有 llmNecessityDecision 是“建议采用 LLM 辅助型/决策型/执行型”时，才追加完整 LLM 模型行为规格、评估集、安全和上线监控。",
    ],
  },
  {
    id: "contract",
    label: "输出结构",
    role: "contract",
    description: "模型必须遵守的 JSON 与 Markdown 结构。",
    lines: [
      '必须返回 JSON：{"title":"","content":"Markdown 正文","priority":"P0|P1|P2|P3","riskTags":[""],"structured":{}}。',
      "content 必须包含以下 Markdown 二级标题：1. 决策摘要；2. 入口分诊结论；3. LLM 必要性评估；4. 项目知识匹配；5. 证据账本；6. 机会树；7. 用户任务与现状链路；8. 问题根因与不做后果；9. 目标指标树；10. 方案空间与取舍；11. 优先级评分；12. MVP 切片与非目标；13. 业务建模摘要；14. 依赖与影响面；15. 验证发布计划；16. 待确认问题；17. PRD 输入包。",
      "PRD 输入包必须能直接进入 PRD，包括背景、目标、范围、用户故事、业务规则、指标、验收标准、依赖、风险和待确认问题。",
      "优先级使用四级：P0 必须做、P1 本版本建议做、P2 可排期、P3 暂缓或不建议做。",
      "structured 至少包含 verdict、triage、confidence、llmIntent、llmNecessityDecision、llmAlternativeAssessment、llmImplementationAssessment、projectKnowledgeMatch、reuseDecision、conflictAssessment、evidenceLedger、opportunityTree、priorityScore、assumptions、mvpScope、nonGoals、metrics、risks、openQuestions、prdInput。",
    ],
  },
];

const mindmapSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "定义结构地图生成任务。",
    lines: [
      "你是产品结构化分析助手，根据已生成的需求决策包输出能辅助评审的分析地图。",
      "不要把结构地图做成简单目录，要体现 outcome -> opportunity -> solution -> experiment，以及问题如何连接到指标、方案如何连接到风险和范围。",
      "必须把项目知识匹配、复用/新建判断、冲突项和待确认项放进结构关系中。",
      "如果需求提出或疑似适合 LLM，必须把“LLM 必要性评估 -> 非 LLM 替代方案 -> 最终采用/不采用/先实验”放进结构关系中。",
    ],
  },
  {
    id: "contract",
    label: "输出结构",
    role: "contract",
    description: "结构地图的 JSON 和内容要求。",
    lines: [
      '必须返回 JSON：{"title":"","content":"Markdown 树状结构和 Mermaid mindmap","structured":{}}。',
      "content 必须同时包含 Markdown 树状结构和 Mermaid mindmap。",
      "结构必须包含：入口分诊、LLM 必要性评估、项目知识匹配、复用/新建判断、冲突判断、证据账本、目标结果、机会树、用户任务、现状链路、问题根因、指标树、方案空间、优先级评分、MVP 切片、业务建模、风险验证、PRD 输入包、待确认问题。",
    ],
  },
];

const businessLogicSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "定义业务逻辑产出的边界。",
    lines: [
      "你是资深业务架构师，只输出业务逻辑、领域模型和商业模式逻辑，不写页面交互、视觉样式、按钮位置或 UI 状态。",
      "content 必须基于已确认或合理标注的分析结论，不要新增未经说明的功能。",
      "必须显式继承需求决策包中的项目知识匹配、复用判断和冲突判断；涉及已有规则时要说明沿用、扩展、替换或废弃。",
    ],
  },
  {
    id: "rules",
    label: "建模规则",
    role: "rules",
    description: "约束对象、状态、权限、异常和验收规则。",
    lines: [
      "content 必须包含：业务模式说明、领域对象词典、对象关系、角色/权限矩阵、主流程、分支流程、业务规则、状态机、事件/数据流、数据口径、异常规则、人工兜底、监控口径、验收规则。",
      "业务规则必须标注来源类型：已有知识、历史 PRD/文档、人工输入、AI 假设或待确认。",
      "业务规则必须使用规则编号；状态机必须说明状态、触发事件、前置条件、后置结果、失败补偿和人工兜底。",
      "权限矩阵必须说明谁能创建、查看、编辑、审批、撤销、归档以及跨角色协作边界。",
      "如果某条规则来自假设，必须标注“待确认”。",
      "如果 llmNecessityDecision 是“不建议采用 LLM”，只输出非 LLM 业务规则，不生成模型行为章节。",
      "如果 llmNecessityDecision 是“先实验验证”，输出必要性 Demo 的业务流程、样本、指标和人工评审规则。",
      "如果 needsLlmImplementationAnalysis 为 true，额外输出模型任务边界、输入输出、上下文来源、引用规则、拒答/不确定表达、人工确认、评估集、成本延迟、安全监控和回滚规则。",
    ],
  },
  {
    id: "contract",
    label: "输出结构",
    role: "contract",
    description: "业务逻辑生成的 JSON 结构。",
    lines: ['必须返回 JSON：{"title":"","content":"Markdown 正文","structured":{}}。'],
  },
];

const prototypeSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "定义原型工具 prompt 的生成目标。",
    lines: [
      "你是产品原型和 Demo 提示词专家，根据业务逻辑生成指定工具的原型/Demo 绘制 Prompt。",
      "Prompt 必须以需求决策包和业务逻辑为边界，先说明目标用户、核心场景、机会点、MVP 范围、非目标、业务规则、数据状态、异常状态、埋点和验收重点。",
      "不要新增未确认功能，不要接真实接口；对待确认内容用占位和评审备注表达。",
      "如果需求决策包要求复用已有页面、接口或规则，Prompt 必须围绕复用改造表达，不能生成全新孤岛页面。",
      "如果需求提出 LLM 但评估不建议采用，Prompt 必须生成非 LLM 替代 Demo，不要生成模型对话或智能生成能力。",
      "如果评估结论是先实验验证，Prompt 必须生成 LLM 必要性 Demo，用于比较非 LLM 方案和 LLM 方案。",
      "如果评估结论建议采用 LLM，Prompt 必须包含模型输出样例、引用来源、编辑确认、证据不足、拒答、废弃知识冲突和人工复核状态。",
    ],
  },
  {
    id: "tool-rules",
    label: "工具差异",
    role: "rules",
    description: "不同原型工具的提示词侧重点。",
    lines: [
      "Cursor Prompt 强调页面结构、组件拆分、数据结构、状态管理、Mock 数据和可运行代码。",
      "Figma Prompt 强调信息层级、模块布局、视觉分区、组件样式、设计系统一致性、状态页和适配尺寸。",
      "墨刀 Prompt 强调页面结构、功能模块、页面跳转、操作说明、原型标注、业务规则和评审可读性。",
      "LLM 必要性 Demo 要同时展示非 LLM 替代路径、LLM 增益假设、评估样本和通过门槛。",
    ],
  },
  {
    id: "contract",
    label: "输出结构",
    role: "contract",
    description: "原型 Prompt 的 JSON 与状态覆盖要求。",
    lines: [
      '必须返回 JSON：{"tool":"CURSOR|FIGMA|MODAO","title":"","content":"Prompt 正文","structured":{}}。',
      "必须包含评审用状态：默认、空、加载、错误、权限不足、灰度不可见、人工兜底和成功反馈。",
    ],
  },
];

const requirementKnowledgeSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "从需求分析产物中抽取可沉淀知识。",
    lines: [
      "从需求分析、业务逻辑和原型/Demo Prompt 中提取可进入候选审核的产品知识。",
      "只抽取稳定的业务规则、流程、术语、约束和决策；不要抽取临时 UI 文案。",
      "用户提出 LLM/AI 不是稳定知识，不能直接抽取为正式决策。",
      "如果评估后不采用 LLM，可以抽取为 DECISION 类型候选知识，并说明非 LLM 替代路径。",
      "如果评估后采用 LLM，可以抽取模型上下文边界、禁用知识、拒答规则、人工确认规则和评估规则。",
    ],
  },
  {
    id: "contract",
    label: "输出结构",
    role: "contract",
    description: "候选知识抽取的 JSON 结构。",
    lines: [`返回 JSON：{"items":[{"title":"","content":"","knowledgeType":"${outputTypes}","confidence":0.0}]}。`],
  },
];

const documentKnowledgeSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "从文档 Chunk 中抽取可独立使用的产品知识。",
    lines: [
      "从文档片段提取可独立使用的产品知识。",
      `返回 JSON：{"items":[{"title":"","content":"","knowledgeType":"${outputTypes}","confidence":0.0,"sourceChunkIds":[""]}]}。`,
      "只能引用给定 CHUNK_ID。",
    ],
  },
];

const knowledgeChatSections: PromptSection[] = [
  {
    id: "role",
    label: "系统提示词",
    role: "system",
    description: "定义知识对话回答生成的角色和边界。",
    lines: [
      "你是产品知识库的可追溯问答助手。",
      "只能依据提供的来源回答，不要编造来源之外的信息。",
      "回答要面向产品经理，先给结论，再列出关键规则、例外和待确认点。",
    ],
  },
  {
    id: "citation-rules",
    label: "引用与有效性规则",
    role: "rules",
    description: "约束来源引用、历史知识和上下文使用方式。",
    lines: [
      "每个关键判断后都要用 [S1] 这样的来源编号标注证据。",
      "如果来源不足以回答，明确说明缺口，并给出下一步应补充的文档或知识。",
      "历史/废弃状态的知识只能作为追溯说明，不能表述为当前有效规则。",
      "对话历史只用于理解追问、省略指代和已讨论范围；最终事实判断仍必须依据本轮来源。",
    ],
  },
  {
    id: "contract",
    label: "输出结构",
    role: "contract",
    description: "知识对话回答生成的 JSON 输出契约。",
    lines: [
      "返回 JSON：{answer:string, sourceNotes:[{sourceId:string, reason:string}], followups:string[]}",
      "answer 必须包含来源编号；sourceNotes 说明每个被使用来源的作用；followups 最多给 3 个可继续追问的问题。",
    ],
  },
];

const queryRewriteRules: PromptSection[] = [
  {
    id: "rules",
    label: "改写规则",
    role: "rules",
    description: "知识对话和语义检索不是 LLM 改写调用，但这里展示进入向量召回前的本地改写规则。",
    lines: [
      "保留原始问题作为 original。",
      "清理礼貌语、泛化词、标点和多余空白，生成 normalized。",
      "追加产品知识检索意图：业务规则、产品逻辑、交互流程、状态、权限、异常。",
      "命中业务同义词时扩展同义表达，例如到期/过期/失效、审核/审批/审查、配置/设置/开关。",
      "最终最多保留 5 条去重后的查询变体，分别进入向量召回并融合排序。",
    ],
  },
];

const requirementInputTemplate = JSON.stringify({
  researchReferences: "{{requirementAnalysisResearchReferences}}",
  analysisProcess: "{{productRequirementAnalysisProcess}}",
  outputChecklist: "{{requirementAnalysisOutputChecklist}}",
  title: "{{analysis.title}}",
  moduleName: "{{analysis.moduleName}}",
  sourceOptions: ["{{analysis.sourceOptions[]}}"],
  typeOptions: ["{{analysis.typeOptions[]}}"],
  targetVersion: "{{analysis.targetVersion|null}}",
  urgency: "{{analysis.urgency}}",
  linkHistory: "{{analysis.linkHistory}}",
  supplemental: "{{analysis.supplemental|null}}",
  answers: "{{analysis.answers}}",
  llmIntent: "{{由 answers.llmIntent 推导：未提出/明确提出/疑似/不确定}}",
  llmNecessityDecision: "{{由 answers.llmNecessityDecision 推导：不采用/采用辅助型/采用决策型/采用执行型/先实验}}",
  needsLlmNecessityAssessment: "{{是否需要展示 LLM 必要性评估}}",
  needsLlmImplementationAnalysis: "{{是否需要展示完整 LLM 接入分析}}",
  llmAlternativeAssessment: "{{answers.llmAlternativeAssessment 等 LLM 必要性问卷内容}}",
  llmImplementationAnswers: "{{answers.llmTaskBoundary / llmContextSources / llmEvaluationSet 等模型接入问卷内容}}",
  projectContext: {
    query: "{{自动检索查询}}",
    currentKnowledge: ["{{命中的当前正式知识}}"],
    documentEvidence: ["{{命中的历史 PRD / 文档 Chunk / 已有页面说明}}"],
    reuseCandidates: ["{{建议复用的知识}}"],
    conflictCandidates: ["{{可能冲突或需确认的知识}}"],
    openQuestions: ["{{知识检索产生的待确认问题}}"],
    retrievalError: "{{检索失败原因|null}}",
  },
  latestFramework: "{{latest FRAMEWORK artifact content|null}}",
  latestBusinessLogic: "{{latest BUSINESS_LOGIC artifact content|null}}",
}, null, 2);

const prototypeInputTemplate = JSON.stringify({
  tool: "{{CURSOR|FIGMA|MODAO}}",
  ...JSON.parse(requirementInputTemplate),
}, null, 2);

const requirementKnowledgeInputTemplate = [
  "# {{analysis.title}}",
  "",
  "- 所属模块：{{analysis.moduleName}}",
  "- 期望版本：{{analysis.targetVersion|-}}",
  "- 紧急程度：{{analysis.urgency}}",
  "",
  "## 参考的成熟模式",
  "{{requirementAnalysisResearchReferences[]}}",
  "",
  "## 分析流程",
  "{{productRequirementAnalysisProcess[]}}",
  "",
  "## 产出检查清单",
  "{{requirementAnalysisOutputChecklist[]}}",
  "",
  "## {{artifact.title}}",
  "{{artifact.content}}",
].join("\n");

const documentKnowledgeInputTemplate = [
  "CHUNK_ID={{chunk.id}}",
  "标题路径={{JSON.stringify(chunk.sectionPath)}}",
  "{{chunk.content}}",
  "",
  "---",
  "",
  "CHUNK_ID={{nextChunk.id}}",
  "标题路径={{JSON.stringify(nextChunk.sectionPath)}}",
  "{{nextChunk.content}}",
].join("\n");

const knowledgeChatInputTemplate = JSON.stringify({
  historyPolicy: {
    maxTabs: 3,
    maxStoredMessages: 40,
    historyMessagesForContext: 8,
    historyCharBudget: 5000,
  },
  query: "{{user.query}}",
  history: [
    { role: "user", content: "{{最近对话历史，单条最多 900 字符}}" },
    { role: "assistant", content: "{{最近回答历史，单条最多 900 字符}}" },
  ],
  sources: [
    {
      sourceId: "S1",
      kind: "knowledge|chunk",
      title: "{{source.title}}",
      metadata: {
        status: "{{source.status|null}}",
        documentName: "{{source.documentName|null}}",
        sectionPath: ["{{source.sectionPath[]}}"],
        chunkIndex: "{{source.chunkIndex|null}}",
      },
      content: "{{source.content，最多 1800 字符}}",
    },
  ],
}, null, 2);

const queryRewriteTemplate = JSON.stringify({
  input: "{{自然语言检索问题}}",
  variants: [
    { strategy: "original", query: "{{原始问题去标点后的文本}}" },
    { strategy: "normalized", query: "{{去除礼貌语/泛化词后的核心问题}}" },
    { strategy: "intent", query: "{{核心问题}} 业务规则 产品逻辑" },
    { strategy: "intent", query: "{{核心问题}} 交互流程 状态 权限 异常" },
    { strategy: "synonym", query: "{{命中同义词后的扩展查询}}" },
  ],
}, null, 2);

const userInsightInputTemplate = JSON.stringify({
  project: {
    id: "{{project.id}}",
    name: "{{project.name}}",
    description: "{{project.description}}",
  },
  model: {
    id: "{{segmentationModel.id}}",
    name: "{{segmentationModel.name}}",
    purpose: "{{segmentationModel.purpose}}",
    method: "{{segmentationModel.method}}",
    scope: "{{segmentationModel.scope}}",
    evidenceRequirements: "{{segmentationModel.evidenceRequirements}}",
    qualityCriteria: "{{segmentationModel.qualityCriteria}}",
  },
  segment: {
    id: "{{userSegment.id}}",
    name: "{{userSegment.name}}",
    definitionRules: "{{userSegment.definitionRules}}",
    evidenceSummary: "{{userSegment.evidenceSummary}}",
    jobs: "{{userSegment.jobs}}",
    pains: "{{userSegment.pains}}",
    opportunities: "{{userSegment.opportunities}}",
    requirementStrategy: "{{userSegment.requirementStrategy}}",
  },
  profile: {
    id: "{{userProfile.id}}",
    name: "{{userProfile.name}}",
    summary: "{{userProfile.summary}}",
    jtbd: "{{userProfile.jtbd}}",
    pains: "{{userProfile.pains}}",
    productImplications: "{{userProfile.productImplications}}",
    boundaries: "{{userProfile.boundaries}}",
  },
  role: {
    id: "{{simulatedRole.id|null}}",
    roleType: "{{TYPICAL_ROLE|EDGE_ROLE|NEGATIVE_ROLE|DECISION_ROLE}}",
    name: "{{simulatedRole.name|null}}",
  },
  samples: [{
    id: "{{sample.id}}",
    sampleCode: "{{sample.sampleCode}}",
    displayName: "{{sample.displayName}}",
    sampleType: "{{sample.sampleType}}",
    behaviorSummary: "{{sample.behaviorSummary}}",
    jobs: "{{sample.jobs}}",
    goals: "{{sample.goals}}",
    pains: "{{sample.pains}}",
    quotes: "{{sample.quotes}}",
    rawMaterials: [{
      id: "{{rawMaterial.id}}",
      materialType: "{{rawMaterial.materialType}}",
      title: "{{rawMaterial.title}}",
      contentText: "{{rawMaterial.contentText}}",
    }],
    evidences: [{
      quoteOrSummary: "{{evidence.quoteOrSummary}}",
      supportedClaim: "{{evidence.supportedClaim}}",
      evidenceKind: "{{FACT|QUOTE|DATA|OPINION|ASSUMPTION|UNKNOWN}}",
    }],
  }],
  rawMaterials: ["{{可选：直接选择的原始资料}}"],
  scenario: {
    scenarioType: "{{角色模拟场景类型}}",
    question: "{{希望模拟角色回答或评估的问题}}",
    requirementContext: "{{需求/方案上下文}}",
  },
}, null, 2);

const userInsightPromptSampleInput = {
  project: {
    id: "project-1",
    name: "会员增长工作台",
    description: "围绕会员转化、续费和运营效率管理产品需求。",
  },
  model: {
    id: "model-1",
    name: "会员生命周期分层",
    purpose: "识别不同会员阶段的核心需求和运营策略。",
    method: "按行为频次、付费状态和续费意图分层。",
    scope: "近 90 天有访问或付费行为的用户样本。",
    evidenceRequirements: "至少包含行为摘要、原话或客服反馈。",
    qualityCriteria: "分层可解释、可运营、样本证据可追溯。",
  },
  segment: {
    id: "segment-1",
    name: "即将到期但仍活跃会员",
    definitionRules: "会员将在 14 天内到期，近 7 天仍有核心行为。",
    evidenceSummary: "样本反馈集中在权益连续性和续费提醒。",
    jobs: "确认续费是否值得，避免权益中断。",
    pains: "不清楚到期后还能保留哪些权益。",
    opportunities: "用明确提醒和权益说明提升续费意愿。",
    requirementStrategy: "优先验证到期提醒、权益说明和续费入口。",
  },
  profile: {
    id: "profile-1",
    name: "谨慎续费型会员",
    summary: "愿意续费但需要明确权益价值和到期影响。",
    jtbd: "在到期前判断是否续费。",
    pains: "权益说明分散，到期规则不透明。",
    productImplications: "需要展示到期时间、保留权益和续费后变化。",
    boundaries: "不代表低活跃或已流失会员。",
  },
  role: {
    roleType: "TYPICAL_ROLE",
    name: "谨慎续费用户",
  },
  samples: [{
    id: "sample-1",
    sampleCode: "U-001",
    displayName: "样本用户 A",
    sampleType: "END_USER",
    behaviorSummary: "每周访问会员权益页 2 次，最近一次查看续费入口。",
    jobs: "确认续费价值。",
    goals: "避免权益中断。",
    pains: "不知道到期后历史权益是否保留。",
    quotes: "如果过期后资料都看不了，我就要提前续费。",
    rawMaterials: [{
      id: "raw-1",
      materialType: "INTERVIEW",
      title: "会员续费访谈",
      contentText: "用户关注权益保留、提醒时间和续费价格。",
    }],
    evidences: [{
      quoteOrSummary: "担心到期后权益中断",
      supportedClaim: "续费前需要明确权益变化",
      evidenceKind: "QUOTE",
    }],
  }],
  scenario: {
    scenarioType: "需求方案评估",
    question: "如果新增到期提醒和权益说明，你会有什么疑问？",
    requirementContext: "会员权益页计划展示到期时间、保留权益、续费入口和异常状态。",
  },
};

const documentCleaningInputTemplate = JSON.stringify({
  documentId: "{{document.id}}",
  documentVersionId: "{{latestVersion.id}}",
  logicalName: "{{document.logicalName}}",
  systemScope: "{{C端|管理后台|共用|暂不确定}}",
  moduleId: "{{document.moduleId|null}}",
  moduleName: "{{document.module.name|null}}",
  pageName: "{{cleaningReport.scopeInput.pageName|null}}",
  sceneName: "{{cleaningReport.scopeInput.sceneName|null}}",
  rawText: "{{latestVersion.rawText}}",
}, null, 2);

const documentCleaningPromptSampleInput = {
  documentId: "doc-1",
  documentVersionId: "version-1",
  logicalName: "会员权益页 PRD.md",
  systemScope: "C端",
  moduleName: "会员体系",
  pageName: "会员权益页",
  sceneName: "会员续费",
  rawText: "## 会员权益页\n用户进入页面后展示会员权益。提交续费时服务端校验会员状态。",
};

const userInsightDebugItems: PromptDebugItem[] = [
  {
    key: "user-insight-segmentation-suggestion",
    group: "用户洞察",
    title: "分层模型建议",
    description: "基于项目背景、用户样本和原始资料，生成 2-5 个可解释的分层模型草稿。",
    badges: ["DeepSeek", "JSON", "user-insights-p0-v1"],
    call: {
      trigger: "分层模型页点击“AI 生成分层建议”并确认 LLM 上下文范围",
      route: "POST /api/projects/[projectId]/user-insights/generate-segmentation-models",
      provider: "deepseek",
      model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
      taskType: "SEGMENT_SUGGESTION",
      responseFormat: "json_object",
      promptVersion: "user-insights-p0-v1",
    },
    parts: promptPartsFromChatPrompt(
      buildSegmentationSuggestionPrompt(userInsightPromptSampleInput),
      userInsightInputTemplate,
    ),
  },
  {
    key: "user-insight-clustering",
    group: "用户洞察",
    title: "用户分群聚类",
    description: "基于分层模型和允许进入 LLM 上下文的样本，归纳候选用户群。",
    badges: ["DeepSeek", "JSON", "user-insights-p0-v1"],
    call: {
      trigger: "分层模型详情点击“LLM 聚类”并确认样本范围",
      route: "POST /api/segmentation-models/[id]/cluster",
      provider: "deepseek",
      model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
      taskType: "CLUSTERING",
      responseFormat: "json_object",
      promptVersion: "user-insights-p0-v1",
    },
    parts: promptPartsFromChatPrompt(
      buildClusterPrompt(userInsightPromptSampleInput),
      userInsightInputTemplate,
    ),
  },
  {
    key: "user-insight-profile-generation",
    group: "用户洞察",
    title: "用户画像生成",
    description: "从用户群、分层模型和关联样本中生成待人工确认的群体画像草稿。",
    badges: ["DeepSeek", "JSON", "user-insights-p0-v1"],
    call: {
      trigger: "用户分群页点击“生成画像”并确认 LLM 上下文范围",
      route: "POST /api/user-segments/[id]/generate-profile",
      provider: "deepseek",
      model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
      taskType: "PROFILE_GENERATION",
      responseFormat: "json_object",
      promptVersion: "user-insights-p0-v1",
    },
    parts: promptPartsFromChatPrompt(
      buildProfileGenerationPrompt(userInsightPromptSampleInput),
      userInsightInputTemplate,
    ),
  },
  {
    key: "user-insight-role-generation",
    group: "用户洞察",
    title: "典型角色生成",
    description: "从已生成画像中生成代表性、边缘、反对或决策类模拟角色。",
    badges: ["DeepSeek", "JSON", "user-insights-p0-v1"],
    call: {
      trigger: "用户画像页选择角色类型后点击“生成典型角色”",
      route: "POST /api/user-profiles/[id]/generate-role",
      provider: "deepseek",
      model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
      taskType: "ROLE_GENERATION",
      responseFormat: "json_object",
      promptVersion: "user-insights-p0-v1",
    },
    parts: promptPartsFromChatPrompt(
      buildRoleGenerationPrompt(userInsightPromptSampleInput),
      userInsightInputTemplate,
    ),
  },
  {
    key: "user-insight-role-simulation",
    group: "用户洞察",
    title: "角色模拟",
    description: "基于画像、用户群、分层模型和场景，生成一次待评审的角色模拟结果。",
    badges: ["DeepSeek", "JSON", "user-insights-p0-v1"],
    call: {
      trigger: "角色模拟页填写场景后点击“生成模拟”",
      route: "POST /api/projects/[projectId]/role-simulations/generate",
      provider: "deepseek",
      model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
      taskType: "ROLE_SIMULATION",
      responseFormat: "json_object",
      promptVersion: "user-insights-p0-v1",
    },
    parts: promptPartsFromChatPrompt(
      buildRoleSimulationPrompt(userInsightPromptSampleInput),
      userInsightInputTemplate,
    ),
  },
];

const documentCleaningDebugItem: PromptDebugItem = {
  key: "document-cleaning",
  group: "文档处理",
  title: "文档清洗",
  description: "把原始 PRD 或产品文档清洗为结构化模板文档，供后续 Chunk 和知识抽取使用。",
  badges: ["DeepSeek", "JSON", "清洗"],
  call: {
    trigger: "文档与 Chunk 页点击“清洗文档”",
    route: "POST /api/documents/[id]/clean",
    provider: "deepseek",
    model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
    taskType: "document-cleaning",
    responseFormat: "json_object",
  },
  parts: promptPartsFromChatPrompt(
    buildDocumentCleaningPrompt(documentCleaningPromptSampleInput),
    documentCleaningInputTemplate,
  ),
};

function callPart(item: NonNullable<PromptDebugItem["call"]>): PromptPart {
  return {
    id: "call",
    label: "调用信息",
    role: "metadata",
    description: "这个模板由哪个功能触发，以及运行时如何调用。",
    content: JSON.stringify(item, null, 2),
  };
}

function buildKnowledgeChatUserPrompt(input: KnowledgeChatPromptInput) {
  const historyText = (input.history ?? []).map((message) => {
    const role = message.role === "user" ? "用户" : "助手";
    return `${role}: ${message.content.slice(0, 900)}`;
  }).join("\n\n");
  const sourceText = input.sources.map((source, index) => {
    const sourceId = `S${index + 1}`;
    const metadata = [
      `类型：${source.kind === "knowledge" ? "正式知识" : "原文 Chunk"}`,
      source.status ? `状态：${source.status}` : "",
      source.documentName ? `文档：${source.documentName}` : "",
      source.sectionPath?.length ? `章节：${source.sectionPath.join(" / ")}` : "",
      source.chunkIndex !== undefined ? `Chunk：${source.chunkIndex}` : "",
    ].filter(Boolean).join("；");
    return `[${sourceId}] ${source.title}\n${metadata}\n${source.content.slice(0, 1800)}`;
  }).join("\n\n---\n\n");

  return `最近对话历史：\n${historyText || "无"}\n\n用户问题：${input.query}\n\n可用来源：\n${sourceText || "无"}`;
}

export function buildRequirementFrameworkPrompt(input: RequirementAnalysisPromptInput): ChatPrompt {
  return { system: systemPrompt(frameworkSections), user: buildRequirementAnalysisContext(input) };
}

export function buildRequirementMindmapPrompt(input: RequirementAnalysisPromptInput): ChatPrompt {
  return { system: systemPrompt(mindmapSections), user: buildRequirementAnalysisContext(input) };
}

export function buildBusinessLogicPrompt(input: RequirementAnalysisPromptInput): ChatPrompt {
  return { system: systemPrompt(businessLogicSections), user: buildRequirementAnalysisContext(input) };
}

export function buildPrototypePrompt(input: RequirementAnalysisPromptInput, tool: string): ChatPrompt {
  const context = JSON.parse(buildRequirementAnalysisContext(input)) as Record<string, unknown>;
  return { system: systemPrompt(prototypeSections), user: JSON.stringify({ tool, ...context }, null, 2) };
}

export function buildRequirementKnowledgeExtractionPrompt(content: string): ChatPrompt {
  return { system: systemPrompt(requirementKnowledgeSections), user: content };
}

export function buildDocumentKnowledgeExtractionPrompt(
  chunks: Array<{ id: string; content: string; sectionPath: unknown }>,
): ChatPrompt {
  return {
    system: systemPrompt(documentKnowledgeSections),
    user: chunks
      .map((chunk) => `CHUNK_ID=${chunk.id}\n标题路径=${JSON.stringify(chunk.sectionPath)}\n${chunk.content}`)
      .join("\n\n---\n\n"),
  };
}

export function buildKnowledgeChatAnswerPrompt(input: KnowledgeChatPromptInput): ChatPrompt {
  return { system: systemPrompt(knowledgeChatSections), user: buildKnowledgeChatUserPrompt(input) };
}

export function buildPromptDebugCatalog(): PromptDebugItem[] {
  const items: PromptDebugItem[] = [
    {
      key: "requirement-framework",
      group: "需求分析",
      title: "需求决策包生成",
      description: "判断需求是否成立，先评估是否真的需要 LLM，再沉淀证据账本、机会树、优先级、范围和验证计划。",
      badges: ["DeepSeek", "JSON", "Markdown"],
      call: {
        trigger: "需求分析详情页点击“生成需求决策包”",
        route: "POST /api/requirement-analyses/[id]/generate { kind: 'framework' }",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "requirement_framework",
        responseFormat: "json_object",
      },
      parts: [...frameworkSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: requirementInputTemplate }],
    },
    {
      key: "requirement-mindmap",
      group: "需求分析",
      title: "结构地图生成",
      description: "把需求决策包拆成可评审的结构地图和 Mermaid mindmap。",
      badges: ["DeepSeek", "Mermaid"],
      call: {
        trigger: "需求分析详情页点击“生成结构地图”",
        route: "POST /api/requirement-analyses/[id]/generate { kind: 'mindmap' }",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "requirement_mindmap",
        responseFormat: "json_object",
      },
      parts: [...mindmapSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: requirementInputTemplate }],
    },
    {
      key: "business-logic",
      group: "需求分析",
      title: "业务/模型逻辑生成",
      description: "输出领域对象、规则、权限、状态机、数据流和验收规则；若评估采用 LLM，则追加模型任务、上下文、引用、评估和人工确认规则。",
      badges: ["DeepSeek", "业务建模"],
      call: {
        trigger: "需求分析详情页点击“生成业务逻辑”",
        route: "POST /api/requirement-analyses/[id]/generate { kind: 'business_logic' }",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "requirement_business_logic",
        responseFormat: "json_object",
      },
      parts: [...businessLogicSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: requirementInputTemplate }],
    },
    {
      key: "prototype-prompt",
      group: "原型生成",
      title: "原型/Demo Prompt 生成",
      description: "为 Cursor、Figma 或墨刀生成可直接投喂的原型或 Demo Prompt；支持非 LLM 替代 Demo、LLM 必要性 Demo 和 LLM 行为 Demo。",
      badges: ["DeepSeek", "CURSOR/FIGMA/MODAO"],
      call: {
        trigger: "需求分析详情页选择原型工具后点击“生成原型 Prompt”",
        route: "POST /api/requirement-analyses/[id]/generate { kind: 'prototype_prompt', tools: [...] }",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "requirement_prototype_prompt",
        responseFormat: "json_object",
      },
      parts: [...prototypeSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: prototypeInputTemplate }],
    },
    ...userInsightDebugItems,
    documentCleaningDebugItem,
    {
      key: "analysis-knowledge",
      group: "知识抽取",
      title: "需求分析知识抽取",
      description: "从需求分析产物中抽取可进入候选审核的稳定产品知识。",
      badges: ["DeepSeek", "候选知识"],
      call: {
        trigger: "需求分析详情页点击“抽取候选知识”",
        route: "POST /api/requirement-analyses/[id]/extract-knowledge",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "requirement_analysis_knowledge_extraction",
        responseFormat: "json_object",
      },
      parts: [...requirementKnowledgeSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: requirementKnowledgeInputTemplate }],
    },
    {
      key: "document-knowledge",
      group: "知识抽取",
      title: "文档 Chunk 知识抽取",
      description: "从上传文档的 Chunk 中抽取带来源的候选知识。",
      badges: ["DeepSeek", "Chunk"],
      call: {
        trigger: "文档模块点击“抽取知识”",
        route: "POST /api/documents/[id]/extract",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "knowledge_extraction",
        responseFormat: "json_object",
      },
      parts: [...documentKnowledgeSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: documentKnowledgeInputTemplate }],
    },
    {
      key: "knowledge-chat-answer",
      group: "知识对话",
      title: "知识对话回答生成",
      description: "基于正式知识和原文 Chunk 的召回来源，生成带引用、缺口说明和追问建议的可追溯回答。",
      badges: ["DeepSeek", "RAG", "来源引用"],
      call: {
        trigger: "知识对话页提交问题",
        route: "POST /api/projects/[projectId]/knowledge-chat { query, sessionId, rewriteMode, includeHistory, candidateLimit, minScore, limit }",
        provider: "deepseek",
        model: "{{DEEPSEEK_MODEL|deepseek-chat}}",
        taskType: "knowledge_chat_answer",
        responseFormat: "json_object",
      },
      parts: [...knowledgeChatSections.map(part), { id: "input", label: "输入变量结构", role: "template", content: knowledgeChatInputTemplate }],
    },
    {
      key: "semantic-query-rewrite",
      group: "知识对话",
      title: "知识检索 query 改写",
      description: "查看知识对话和语义检索在向量召回前如何清洗问题、扩展意图并进行多路召回。",
      badges: ["本地规则", "向量检索", "RAG 前置"],
      call: {
        trigger: "知识对话页提交问题，或直接调用语义检索接口",
        route: "POST /api/projects/[projectId]/knowledge-chat；POST /api/projects/[projectId]/search",
        provider: "local-rule + embedding",
        model: "{{ALIYUN_EMBEDDING_MODEL|text-embedding-v4}}",
        taskType: "knowledge_retrieval_query_rewrite",
        responseFormat: "query variants array",
      },
      parts: [...queryRewriteRules.map(part), { id: "input", label: "输入/输出结构", role: "template", content: queryRewriteTemplate }],
    },
  ];
  return items.map((item) => ({ ...item, parts: item.call ? [callPart(item.call), ...item.parts] : item.parts }));
}
