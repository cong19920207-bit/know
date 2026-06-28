# Knoa 需求澄清 P0 设计规格

日期：2026-06-28

## 1. 范围与定位

本设计基于 `docs/conversational-requirement-clarification-prd.md`，目标是在现有 `knowledge-workbench` 项目中实现「需求澄清」完整 P0。该功能不是独立项目，也不是单独的 HTML 页面，而是嵌入现有 Next.js 工作台、Prisma 数据模型、API 路由、LLM 服务、知识检索、需求分析、PRD 和候选知识审核流程中的产品规划前置工作台。

「需求澄清」的核心价值是把模糊需求、想法或用户反馈，通过项目上下文、用户洞察、手工补充信息和持续追问，沉淀为可评审、可验证、可承接 PRD、可抽取候选知识的需求决策包和功能设计综合包。

P0 采用状态机优先的纵向闭环。状态和可交付门槛必须分离：

- `sessionStatus` 描述会话流程走到哪。
- `readinessStatus` 描述当前需求是否达到下一阶段门槛。

## 2. 现有架构承接

该能力在现有项目内增量实现：

- UI 入口扩展 `src/app/workbench.tsx`，新增「产品规划 -> 需求澄清」标签。
- 数据模型扩展 `prisma/schema.prisma`，并新增 Prisma migration。
- API 沿用 `src/app/api/.../route.ts` 的 Next route handler 风格。
- 服务层新增 `src/lib/requirement-clarification.ts`。
- LLM 调用复用 `src/lib/llm.ts` 和 `src/lib/prompt-debug.ts` 的 JSON 生成模式。
- 项目知识检索复用 `src/lib/requirement-context.ts`、`src/lib/retrieval.ts` 和现有 Qdrant 能力。
- PRD 承接复用 `PrdDocument`、`PrdBlock`、`src/lib/prd-server.ts` 和 PRD block 体系。
- 候选知识抽取复用现有 `CandidateKnowledge` 审核流，不直接写入正式 `Knowledge`。

## 3. 数据模型

P0 新增独立澄清域模型，不把完整多轮追问过程塞进 `RequirementAnalysisArtifact.structured`。

### 3.1 新增枚举

`RequirementClarificationSessionStatus`

- `DRAFT`
- `CONTEXT_READY`
- `ASKING`
- `SYNTHESIZING`
- `DECISION_REVIEW`
- `PRD_DRAFT_CREATED`
- `ARCHIVED`

`RequirementClarificationReadinessStatus`

- `NEEDS_CONTEXT`
- `NEEDS_EVIDENCE`
- `NEEDS_CLARIFICATION`
- `BLOCKED_BY_CONFLICT`
- `READY_FOR_SYNTHESIS`
- `READY_FOR_PRD`
- `EXPERIMENT_FIRST`
- `NOT_RECOMMENDED`

`RequirementClarificationSlotStatus`

- `MISSING`
- `PARTIAL`
- `CONFIRMED`
- `CONFLICTED`
- `NOT_APPLICABLE`

### 3.2 新增模型

`RequirementClarificationSession`

项目级澄清会话。字段包括：

- `id`
- `projectId`
- `requirementId`
- `analysisId`
- `title`
- `sessionStatus`
- `readinessStatus`
- `readinessScore`
- `useKnowledgeContext`
- `manualContext`
- `selectedUserSegmentIds`
- `selectedUserProfileIds`
- `selectedSegmentationModelIds`
- `businessGoal`
- `projectGoal`
- `featureGoal`
- `riskTags`
- `summary`
- `createdAt`
- `updatedAt`

边界规则：

- 空白澄清只创建 session，不自动创建 `Requirement` 或 `RequirementAnalysis`。
- 从需求池或需求分析发起时只写关联 ID，不改变原对象状态。
- 用户可以关闭知识库检索，也可以输入手工补充信息。

`RequirementClarificationTurn`

多轮追问记录。保存 assistant、user、system 每轮内容、问题维度、提问原因、结构化抽取、来源引用、跳过原因、readiness 前后变化、AI 执行日志。

`RequirementClarificationSlot`

槽位账本。按维度保存商业目标、项目目标、目标用户、证据账本、机会空间、方案空间、范围、业务规则、指标验收、风险合规、知识一致性等内容。每个槽位包含 `value`、`confidence`、`source`、`status`、`isHardGate`。

`RequirementClarificationSource`

上下文来源。记录知识、文档 chunk、历史 PRD、需求分析、用户群、画像、角色模拟或手工材料。手工补充信息使用 `sourceType = manual`，可参与槽位抽取和产物来源引用。

`RequirementClarificationConflict`

知识冲突记录。保存冲突来源、级别、描述、处理动作和处理原因。处理动作包括复用、修改、替换、废弃、新建、暂不处理。未解决阻塞级冲突会让 readiness 停在 `BLOCKED_BY_CONFLICT`。

`RequirementDecisionPackage`

决策包产物。保存 `do / pause / evidence_needed / experiment_first / reject` 结论、正文、结构化内容、草稿/确认状态和确认时间。后续 PRD 输入包、功能设计综合包和候选知识抽取都从已生成或已确认产物承接。

## 4. 服务层与 API

新增 `src/lib/requirement-clarification.ts` 作为澄清引擎主服务层。服务层不绑定 UI，提供可测试业务函数。

核心函数：

- `createClarificationSession`
- `assembleClarificationContext`
- `generateNextQuestions`
- `recordClarificationAnswer`
- `skipClarificationQuestion`
- `calculateClarificationReadiness`
- `resolveClarificationConflict`
- `synthesizeClarificationArtifact`
- `confirmDecisionPackage`
- `handoffClarificationToPrd`
- `extractClarificationKnowledgeCandidates`

API 路由：

- `GET/POST /api/projects/[projectId]/requirement-clarifications`
- `GET/PATCH /api/requirement-clarifications/[id]`
- `POST /api/requirement-clarifications/[id]/context`
- `POST /api/requirement-clarifications/[id]/questions`
- `POST /api/requirement-clarifications/[id]/answers`
- `POST /api/requirement-clarifications/[id]/skip`
- `POST /api/requirement-clarifications/[id]/conflicts/[conflictId]/resolve`
- `POST /api/requirement-clarifications/[id]/synthesize`
- `POST /api/requirement-decision-packages/[id]/confirm`
- `POST /api/requirement-clarifications/[id]/handoff-prd`
- `POST /api/requirement-clarifications/[id]/extract-knowledge`

## 5. 上下文规则

知识库检索不是强制项。

会话创建和编辑时支持：

- `useKnowledgeContext = true`：默认开启，检索项目知识、文档 chunk、历史 PRD、需求分析和用户洞察。
- `useKnowledgeContext = false`：跳过项目知识检索，允许继续澄清，并标记 `knowledge_not_checked` 风险。
- `manualContext`：允许输入会议纪要、用户反馈、老板要求、运营观察、临时规则或其他补充信息。

关闭知识库时：

- 可继续追问、生成需求决策包和功能设计综合包。
- 可进入 `READY_FOR_PRD`，但 PRD 风险区必须标记 `knowledge_not_checked`。
- 用户后续可以开启知识库检索并刷新上下文，系统重新计算 readiness。

手工补充信息不能自动视为已确认事实。系统必须区分事实、观点、假设、未知项和待确认项。

## 6. AI 追问与 readiness

每轮流程：

```text
用户输入/回答
-> 槽位抽取
-> 上下文装配或跳过
-> 冲突检测
-> readiness 计算
-> 下一步决策
-> 生成 1-3 个问题或产物
```

下一问优先级：

1. 阻塞级冲突或高风险问题。
2. 商业目标、项目目标、目标用户缺失。
3. 证据账本不足。
4. 机会空间不清。
5. P0 范围和非目标不清。
6. 业务规则、权限、异常、状态流不清。
7. 指标验收和上线验证不清。
8. 商业化分支或 LLM 分支的特殊缺口。

问题结构：

```json
{
  "roundGoal": "确认商业目标和目标用户",
  "questions": [
    {
      "id": "q-001",
      "dimension": "businessGoal",
      "question": "这个功能最想推动哪个业务结果？",
      "why": "目标不同会影响范围、指标和优先级。",
      "answerType": "single_choice_with_note",
      "options": ["提升活跃", "提升留存", "提升付费", "降低成本", "降低风险", "其他"],
      "blocksPrdUntilAnswered": true
    }
  ],
  "expectedSlotUpdates": ["businessGoal", "metricDirection"],
  "fallbackIfSkipped": "商业目标将保持 partial，后续只能生成待确认决策包。"
}
```

Readiness 先判断硬门槛，再计算参考分：

- `NEEDS_CONTEXT`：需求描述太少，且没有补充信息或可用上下文。
- `NEEDS_EVIDENCE`：需求方向存在，但缺用户原话、数据、运营记录、业务反馈、会议材料或明确假设。
- `NEEDS_CLARIFICATION`：有基本上下文，但关键槽位未满足。
- `BLOCKED_BY_CONFLICT`：启用知识库后发现未处理阻塞级冲突。
- `READY_FOR_SYNTHESIS`：可生成需求决策包和功能设计综合包。
- `READY_FOR_PRD`：可生成正式 PRD 输入包或 PRD blocks。
- `EXPERIMENT_FIRST`：建议先实验验证。
- `NOT_RECOMMENDED`：不建议做或暂缓。

商业化需求必须追问目标人群价值、商业指标、成本结构、风险、基线和验证路径。缺商业基线时允许继续，但标记 `baseline_missing`。

LLM/AI 需求必须先做 LLM 必要性评估。未补齐任务边界、上下文来源、引用/拒答规则、评估集、安全、成本和人工确认时，不能进入普通 `READY_FOR_PRD`。

跳过硬门槛问题后，相关槽位保持 `MISSING` 或 `PARTIAL`，产物中显示待确认项，不能静默通过。

## 7. UI 与工作流

在产品规划导航新增「需求澄清」，建议位置：

```text
产品规划
- 需求澄清
- 需求分析和业务逻辑
- 结构地图
- 需求池
- PRD
- 更新建议
```

在 `src/app/workbench.tsx` 新增 `Tab = "clarifications"` 和 `RequirementClarificationsModule`。

列表层显示：

- 会话标题
- `sessionStatus`
- `readinessStatus`
- readiness 分数
- 关联需求/分析
- 用户洞察上下文
- 风险标签
- 更新时间

详情层包含：

- 会话与上下文：关联对象、知识/文档/PRD/用户洞察来源、手工补充信息、是否启用知识库。
- 追问线程：assistant 提问、用户回答、跳过记录、换一种问法。
- 槽位与门槛：核心槽位状态、confidence、来源、当前阻塞和下一步建议。
- 产物区：决策包、功能设计综合包、PRD 输入包/待确认大纲、实验方案、候选知识抽取结果。

现有模块入口：

- 需求池条目增加「澄清需求」按钮。
- 需求分析详情增加「继续澄清」按钮。
- 用户群、画像、角色模拟增加「基于该用户澄清」按钮。
- PRD 页面遇到未达标输入时，提示回到「需求澄清」。

操作门槛：

- `NEEDS_EVIDENCE`：禁用正式 PRD，只允许待确认大纲或实验方案。
- `BLOCKED_BY_CONFLICT`：必须先处理冲突。
- `READY_FOR_SYNTHESIS`：允许生成决策包和功能设计综合包。
- 决策包人工确认后，才允许进入 `READY_FOR_PRD`、`EXPERIMENT_FIRST` 或 `NOT_RECOMMENDED`。
- `READY_FOR_PRD` 后才显示「生成 PRD 文档」。
- 候选知识抽取只从已确认产物触发。

## 8. 产物承接

`需求决策包`

在 `READY_FOR_SYNTHESIS` 后生成，结论只能是 `do / pause / evidence_needed / experiment_first / reject`。证据不足时不能输出确定性“建议做”。

`功能设计综合包`

包含功能地图、流程、对象、状态、权限、异常、指标、验收、风险和非目标。业务规则必须带来源。

`PRD 输入包 / 待确认大纲`

`READY_FOR_PRD` 才能创建正式 PRD 输入包并承接到 `PrdDocument` / `PrdBlock`。未达标时只能保存待确认大纲，不进入正式 PRD 列表。

`实验方案`

`EXPERIMENT_FIRST` 或 `NEEDS_EVIDENCE` 场景输出，包含目标、样本、方法、指标、通过门槛、失败处理和复盘时间。

`候选知识`

只从已确认决策包、已确认功能设计或已发布/确认 PRD 中抽取，写入现有 `CandidateKnowledge`，并保留 session、turn、source 原文摘录。

现有 `CandidateKnowledgeSource` 只绑定 `DocumentChunk`。P0 从澄清会话抽取候选知识时，不强行伪造 chunk source；来源引用先写入 `CandidateKnowledge.aiOutput` 的 `clarificationSourceRefs`，包含 sessionId、turnId、slot dimension、sourceId、原文摘录和人工确认状态。后续如需要统一来源表，可在 P1 扩展候选知识 source 模型。

PRD blocks 必须包含背景、目标、用户、范围、非目标、流程、功能、规则、异常、指标、验收、风险和来源。每个 block 的 `attrs.sourceRefs` 保存澄清会话、轮次、槽位、来源。若存在 `knowledge_not_checked`、`baseline_missing`、`llm_eval_missing` 等风险，必须生成风险 callout。

## 9. 错误与降级

- LLM 生成下一问失败：使用内置追问模板。
- 槽位抽取失败：保存原文，提示用户手工确认槽位。
- 产物生成失败：保留会话状态，写入 `AiExecutionLog`，允许重试。
- 检索失败：允许继续，标记 `retrieval_failed` 和知识一致性风险。
- 用户回答无关：不更新槽位，提示重新回答或跳过。
- 用户要求直接 PRD：只能生成待确认大纲，不能创建正式 PRD 文档。

## 10. 测试与验收

单元测试或脚本测试：

- readiness 纯函数覆盖各状态门槛。
- 下一问选择覆盖硬阻塞、证据、目标、范围、指标、商业化和 LLM 分支。
- 跳过处理覆盖槽位状态和待确认项。
- PRD 门槛覆盖未达标不能创建正式 PRD。

API 测试：

- 创建空白澄清会话。
- 从需求池创建关联会话。
- 关闭知识库创建会话并输入手工补充。
- 生成下一轮问题。
- 提交回答并更新槽位/readiness。
- 处理冲突。
- 生成决策包。
- `READY_FOR_PRD` 前 handoff 失败。
- `READY_FOR_PRD` 后 handoff 成功。
- 抽取候选知识进入审核流。

端到端验收链路：

- 输入“我要做勋章系统”不会直接生成 PRD。
- 回答 2-4 轮后能生成决策包和功能设计。
- 缺证据时进入 `NEEDS_EVIDENCE` 或 `EXPERIMENT_FIRST`。
- 知识冲突未处理时进入 `BLOCKED_BY_CONFLICT`。
- 关闭知识库时能继续，但产物标记 `knowledge_not_checked`。
- AI/LLM 需求必须触发 LLM 追加追问。
- 商业化需求必须触发商业指标和基线追问。
- 只有 `READY_FOR_PRD` 后才创建正式 PRD。
- 候选知识保留来源会话和轮次。

## 11. P0 不做

- 不接外部 Jira、Linear、飞书、Notion。
- 不做多人实时协作。
- 不做复杂自定义工作流。
- 不做追问模板配置。
- 不自动确认 AI 产物。
- 不自动写入正式知识库。
- 不自动创建研发任务。
- 不把用户样本或原始资料全文自动发送给 LLM。

## 12. 实施提示

由于 `src/app/workbench.tsx` 已经较大，实施时应尽量把澄清相关纯逻辑、标签、状态映射、readiness 计算、产物组装放入 `src/lib/requirement-clarification.ts` 或邻近小模块，UI 组件只负责呈现和调用 API。若单文件编辑风险过大，可在后续实施计划中优先拆分 `RequirementClarificationsModule` 到独立组件文件。
