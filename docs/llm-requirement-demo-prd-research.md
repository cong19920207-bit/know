# LLM 接入型项目与非 LLM 项目的需求到 Demo 到 PRD 调研报告

调研日期：2026-06-22

## 1. 这份报告解决什么问题

本报告从源头重做，不再讨论“用 LLM 帮产品经理写需求/PRD”。本报告讨论的是：

> 当一个业务项目本身要接入 LLM 时，它的需求分析、Demo、PRD、验收和上线闭环，和不接入 LLM 的项目有什么不同？

这里的“LLM 接入型项目”指项目产品能力中会调用大模型，例如 AI 客服、AI 搜索、AI 总结、AI 文案、AI 审核建议、AI Agent 工具执行等。

这里的“非 LLM 项目”指不调用大模型、系统行为主要由确定性规则和代码控制的项目，例如筛选、配置、权限、审批、报表、流程优化等。

Knoa 要支持的不是单一需求流程，而是先判断项目是否接入 LLM，再选择不同的分析路径。

## 2. 关键结论

### 2.1 非 LLM 项目

非 LLM 项目的核心是不确定业务问题、规则和交付边界。它的需求流程重点是：

`需求输入 -> 证据和项目知识 -> 机会/方案 -> 业务规则 -> 原型 -> PRD -> 功能验收 -> 知识沉淀`

关键产物：

- 需求决策包。
- 业务流程和对象状态。
- 权限、异常、数据口径。
- 原型或流程图。
- PRD。
- 功能验收用例。

### 2.2 LLM 接入型项目

LLM 接入型项目除了普通产品需求分析，还多了一个“模型行为层”。它的需求流程重点是：

`需求输入 -> LLM 接入识别 -> 证据和项目知识 -> 业务规则 -> 模型行为规格 -> Demo/评估集 -> LLM PRD -> 功能与模型双验收 -> 上线监控 -> 知识沉淀`

关键产物额外增加：

- 模型任务边界。
- 输入/输出规格。
- 上下文来源和检索规则。
- Prompt / system instruction 边界。
- 引用和证据展示规则。
- 失败模式。
- 拒答和不确定表达。
- 人工确认点。
- 评估集。
- 成本、延迟、限流。
- 安全、隐私、提示注入防护。
- 模型上线监控和抽检规则。

### 2.3 最大差异

非 LLM 项目的 PRD 通常可以在 Demo 前基本写清；LLM 接入型项目的 PRD 不应过早固化，必须先通过 Demo 和评估集验证模型行为是否可控。

原因是：LLM 输出不是完全确定的，真实效果取决于模型、Prompt、上下文、检索、用户输入、安全边界和上线后的数据分布。

## 3. 市场和方法调研

### 3.1 产品发现和 PRD：仍然是两类项目的共同底座

Jira Product Discovery 的定位是帮助产品团队捕获、组织、优先排序 ideas 和 insights，并把业务团队与技术团队连接起来。Atlassian PRD 方法强调 PRD 要定义产品目的、功能、行为、用户需求和成功标准，并保持团队共享理解。Productboard 强调理解客户需求、决定下一步构建什么，并围绕路线图对齐，还强调反馈和 insight 不应丢失。

对 Knoa 的启发：

- 不管是否接入 LLM，需求都不能直接进入 PRD。
- 需求必须先有证据、用户问题、目标、范围、优先级和交付承接。
- 非 LLM 和 LLM 项目都需要项目知识检索、证据账本、机会空间、方案取舍和路线图承接。

参考：

- Jira Product Discovery: https://support.atlassian.com/jira-product-discovery/docs/what-is-jira-product-discovery/
- Atlassian PRD: https://www.atlassian.com/agile/product-management/requirements
- Productboard: https://www.productboard.com/product-management-software/

### 3.2 LLM 项目必须加入评估集

OpenAI Evals 文档把 eval 定义为用来测试模型输出是否满足指定风格和内容标准的机制，并强调构建 eval 的三步：描述任务、用测试输入运行、分析结果并迭代 Prompt。Microsoft Foundry 的 GenAI observability 文档也把 evaluation、monitoring、tracing 作为 AI 应用生命周期核心能力，覆盖 groundedness、relevance、safety、tool call accuracy、task completion、token、latency、error rate 等指标。

对 Knoa 的启发：

- LLM 接入型项目必须在 PRD 前定义评估集。
- 评估集不是测试阶段才补的东西，而是需求阶段就要确定“模型什么行为算合格”。
- LLM PRD 必须包含评估维度、测试输入、期望行为、失败等级和通过门槛。

参考：

- OpenAI Evals: https://developers.openai.com/api/docs/guides/evals
- Microsoft Foundry Observability: https://learn.microsoft.com/en-us/azure/ai-foundry/concepts/observability

### 3.3 LLM 项目必须加入安全和人工确认

OpenAI Safety Best Practices 建议使用 moderation、对抗测试、human-in-the-loop、约束输入输出、限制 token，并让人能查看原始材料来验证输出。OWASP Top 10 for LLM Applications 把 Prompt Injection、Insecure Output Handling、Sensitive Information Disclosure、Insecure Plugin Design 等列为 LLM 应用风险。

对 Knoa 的启发：

- LLM 项目 PRD 必须明确哪些场景需要拒答，哪些输出需要人工确认。
- 只要 LLM 输出可能影响用户权益、业务状态、资金、权限、合规，就不能只靠模型自动决策。
- 如果 LLM 会调用工具或改数据，需求阶段必须设计权限、审批、日志和回滚。

参考：

- OpenAI Safety Best Practices: https://developers.openai.com/api/docs/guides/safety-best-practices
- OWASP Top 10 for LLM Applications: https://owasp.org/www-project-top-10-for-large-language-model-applications/

### 3.4 LLM Demo 不等于普通原型

普通项目 Demo 多用于验证流程、页面、交互和业务规则。LLM 项目 Demo 还必须验证模型行为。否则团队很容易在 PRD 里写出“AI 自动回答”“AI 自动总结”“AI 自动推荐”，但研发后才发现上下文不足、引用错误、输出不稳定、成本过高或安全风险不可接受。

LLM 项目常见 Demo 类型：

- Prompt-only Demo：先用真实或模拟输入验证输出质量。
- Wizard of Oz Demo：用人工模拟 AI，先验证用户是否真的需要该能力。
- Clickable Prototype：验证 AI 输入、输出、编辑、确认、引用查看、回退。
- Working Prototype：验证真实模型、检索、延迟、成本、日志。
- Tool Sandbox：验证 AI 调用工具时的权限、审批、回滚和审计。

对 Knoa 的启发：

- LLM 接入型项目不应只产出 Figma/墨刀页面。
- 如果只做页面原型，没有验证模型输出，不能进入完整 PRD。
- Demo 结论必须回填到需求决策包和 PRD。

## 4. 两类项目流程拆解

### 4.1 非 LLM 项目流程

1. 需求输入
   记录来源、提出人、原始描述、目标版本、紧急程度。

2. 项目知识检索
   检索历史 PRD、已有页面、已有规则、接口、权限、异常、数据口径。

3. 证据账本
   区分事实、用户原话、数据、观点、假设和未知项。

4. 机会和问题定义
   写清用户问题、业务问题、根因、不做后果。

5. 方案空间
   至少比较 3 个方案和“不做”选项。

6. 业务规则建模
   定义对象、状态、权限、数据、异常、人工兜底。

7. 原型或流程 Demo
   验证交互、流程、状态、异常、信息结构。

8. PRD
   固化背景、目标、范围、非目标、业务规则、验收标准。

9. 功能验收
   用功能用例、权限用例、异常用例、数据一致性验证。

10. 知识库回写
   将稳定业务规则、流程、术语、数据口径进入候选知识。

### 4.2 LLM 接入型项目流程

1. 需求输入
   除普通需求字段外，记录是否调用 LLM、输出是否展示给用户、是否影响业务状态、是否调用工具。

2. LLM 接入识别
   判断为 LLM 辅助型、LLM 决策型或 LLM 执行型。

3. 项目知识检索
   除普通检索外，标出哪些知识可进入模型上下文，哪些是历史参考、废弃知识、敏感信息或禁止上下文。

4. 证据账本
   记录用户问题、业务证据、知识来源、模型假设和未知项。

5. 业务规则建模
   仍然要定义业务对象、状态、权限、异常和人工兜底。

6. 模型行为规格
   定义模型任务、输入、输出、上下文、引用、拒答、不确定表达、人工确认。

7. Demo 和评估集
   用 Prompt-only、Wizard of Oz、Clickable Prototype、Working Prototype 或 Tool Sandbox 验证。

8. Demo 评估
   评估准确性、引用、groundedness、格式、拒答、安全、延迟、成本。

9. LLM PRD
   固化普通 PRD 内容和模型规格。

10. 双验收
   功能验收 + 模型验收。

11. 上线监控
   监控质量、安全、延迟、成本、失败样例、人工采纳率、投诉和抽检。

12. 知识库回写
   回写业务规则，也回写模型上下文边界、拒答规则、评估样例和风险规则。

## 5. 两类项目产物对比

| 产物 | 非 LLM 项目 | LLM 接入型项目 |
| --- | --- | --- |
| 入口分诊 | 判断是否进入分析、补证据、排期 | 额外判断是否调用 LLM、输出影响、风险等级 |
| 项目知识检索 | 查规则、页面、流程、接口、权限 | 额外查上下文来源、禁止知识、废弃知识、Prompt/评估记录 |
| 需求决策包 | 证据、机会、方案、范围、业务规则 | 额外有模型任务、失败模式、人工确认、评估集 |
| Demo | 流程图、低保真、高保真、数据样例 | Prompt Demo、Wizard of Oz、可点击原型、真实模型原型、工具沙箱 |
| PRD | 功能、流程、规则、验收 | 额外有输入输出、Prompt、RAG、引用、安全、成本、监控 |
| 验收 | 功能、权限、异常、数据一致性 | 额外有准确率、引用、拒答、提示注入、延迟、成本 |
| 上线后 | 指标、错误、反馈、复盘 | 额外有抽检、漂移、质量阈值、红队、模型/Prompt 回归 |
| 知识回写 | 业务规则、流程、数据口径 | 额外有模型上下文边界、风险样例、拒答规则、评估结论 |

## 6. Knoa 应该如何落地

### 6.1 入口层

新增一个“项目是否接入 LLM”的分诊：

- 不接入 LLM。
- LLM 辅助型：AI 生成草稿或建议，人确认。
- LLM 决策型：AI 影响判断或业务决策。
- LLM 执行型：AI 调工具、改数据、触发流程。

### 6.2 问卷层

非 LLM 使用标准需求问卷：

- 目标、用户、流程、对象、状态、权限、异常、指标、验收。

LLM 接入型追加模型问卷：

- 模型任务。
- 输入输出。
- 上下文来源。
- 引用规则。
- 不确定表达。
- 拒答规则。
- 人工确认。
- 评估集。
- 成本延迟。
- 安全隐私。

### 6.3 产物层

Knoa 不需要完全拆成两个产品，而是在同一套需求决策包中根据项目类型打开不同章节。

非 LLM 章节：

- 业务目标。
- 用户流程。
- 业务规则。
- 功能验收。

LLM 追加章节：

- 模型行为规格。
- 评估集。
- Prompt/上下文边界。
- 安全与人工确认。
- 模型监控。

### 6.4 Demo 层

非 LLM Demo 产物：

- 流程图。
- 页面原型。
- 状态图。
- 数据样例。

LLM Demo 产物：

- 输入样例。
- 模型输出样例。
- 引用来源样例。
- 失败样例。
- 评估表。
- 人工确认流程。

### 6.5 PRD 层

Knoa 应输出两类 PRD 输入包：

- 标准 PRD 输入包。
- LLM PRD 输入包。

LLM PRD 输入包必须包含：

- LLM 任务边界。
- 输入/输出。
- 上下文和检索。
- 引用和证据。
- Prompt 版本。
- 失败模式。
- 拒答和人工确认。
- 评估集。
- 安全、隐私、成本、延迟。
- 上线监控。

## 7. 验证方案

### 7.1 验证目标

验证 Knoa 的分流方案是否真的有效，而不是增加无意义流程。

### 7.2 验证样本

准备 10 个需求：

非 LLM 5 个：

- 后台列表筛选。
- 权限角色调整。
- 报表字段新增。
- 审批流优化。
- 会员权益配置。

LLM 接入型 5 个：

- AI 客服回复建议。
- AI 知识库问答。
- AI 文案生成。
- AI 审核建议。
- AI Agent 调用后台工具。

### 7.3 验证动作

1. 分类一致性
   产品、研发、测试分别分类，对比 Knoa 分类建议。

2. 产物差异
   每个样本输出需求决策包摘要，检查 LLM 项目是否多出模型行为规格和评估集。

3. Demo 有效性
   非 LLM 样本做流程/页面 Demo；LLM 样本做 Prompt/评估 Demo。

4. PRD 可交付性
   研发和测试评审 PRD 输入包，判断是否能进入技术方案和测试计划。

5. 风险提前暴露
   统计有多少风险在 PRD 前被发现。

### 7.4 通过标准

- 分类一致率 >= 80%。
- 所有 LLM 执行型需求都被识别。
- 非 LLM 项目不被迫填写模型字段。
- LLM 项目不能缺少模型行为规格和评估集。
- 至少发现 3 个旧流程容易遗漏的 LLM 风险。
- 研发和测试认为 PRD 输入包可承接的比例 >= 80%。

## 8. 推荐执行方案

### P0：先确认分流方案

- 确认 LLM / 非 LLM 分类规则。
- 确认两套问卷。
- 确认两套 Demo 策略。
- 确认两套 PRD 输入包模板。
- 用 10 个样本做纸面走查。

### P1：产品原型

- 在需求入口增加“是否接入 LLM”判断。
- 需求分析页按类型展示不同问卷。
- 产物页按类型生成不同章节。
- LLM 项目增加评估集录入和 Demo 评估表。

### P2：自动化能力

- LLM 项目接入批量 eval。
- 接入模型调用日志。
- 接入延迟、成本、失败样例、人工采纳率监控。
- 与知识库回写流程打通。

## 9. 最终判断

正确的产品方向不是“把所有需求分析都 AI 化”，而是：

> Knoa 先识别项目是否接入 LLM；如果不接入，走标准产品需求分析；如果接入，走标准产品需求分析 + 模型行为规格 + Demo 评估 + LLM PRD + 模型上线监控。

这能避免两个常见错误：

- 把普通项目复杂化，强行要求模型字段。
- 把 LLM 项目当普通功能做，只写页面和业务规则，遗漏模型质量、安全、引用、成本和人工确认。

## 10. 参考资料

- OpenAI Evals：说明 LLM 应用需要通过测试输入、测试标准和结果分析来验证输出是否符合预期。https://developers.openai.com/api/docs/guides/evals
- OpenAI Safety Best Practices：说明 LLM 应用需要 moderation、对抗测试、human-in-the-loop、输入输出约束和安全标识。https://developers.openai.com/api/docs/guides/safety-best-practices
- Microsoft Foundry Observability：说明 GenAI 应用生命周期需要 evaluation、monitoring、tracing，并关注 groundedness、relevance、safety、latency、token consumption 等指标。https://learn.microsoft.com/en-us/azure/ai-foundry/concepts/observability
- OWASP Top 10 for LLM Applications：说明 LLM 应用需要关注 prompt injection、insecure output handling、sensitive information disclosure、insecure plugin design 等风险。https://owasp.org/www-project-top-10-for-large-language-model-applications/
- Jira Product Discovery：说明产品发现阶段需要捕获、组织、优先排序 ideas 和 insights，并连接业务与技术团队。https://support.atlassian.com/jira-product-discovery/docs/what-is-jira-product-discovery/
- Atlassian PRD：说明 PRD 应定义产品目的、功能、行为、用户需求和成功标准，并保持团队共享理解。https://www.atlassian.com/agile/product-management/requirements
- Productboard：说明产品管理需要理解客户需求、优先决定构建内容，并围绕路线图和反馈闭环对齐。https://www.productboard.com/product-management-software/
