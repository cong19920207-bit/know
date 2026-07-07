# 产品知识库优化产品文档

## 1. 背景和目标

本项目的产品知识库有两个核心职责：

1. 支持需求分析。新需求、优化需求或版本迭代进入分析前，需要快速看清当前产品知识状态、已有业务规则、历史决策、相关模块和可能冲突。
2. 支持产品知识问答。当成员不清楚某个业务、产品逻辑或交互逻辑时，可以用自然语言检索到可信的当前逻辑，并在需要时追溯旧逻辑和来源。

因此，知识库不能只做“文档向量搜索”。它需要覆盖：文档清洗、结构化整合、chunk 策略、候选知识审核、正式知识版本、旧逻辑治理、语义改写、召回匹配、来源追溯和需求分析联动。

## 2. 市面方案调研摘要

### 2.1 文档清洗和摄入

成熟 RAG/知识库平台通常把文档处理拆成可观测流水线：加载、解析、清洗、切分、元数据附加、向量化、入库、刷新。LlamaIndex 的 ingestion pipeline 强调用 transformations 串联解析、切分和 embedding，并支持缓存处理结果，避免重复处理。Dify、Bedrock Knowledge Bases、Azure AI Search 等产品也都把“知识库创建、文档导入、索引配置、同步更新”作为独立流程，而不是在搜索时临时处理文档。

对本项目的启发：

- 文档解析后应有清洗报告，记录删除了什么、保留了什么、无法识别什么。
- 文档版本、chunk、正式知识之间必须能追溯来源。
- OCR、表格、图片和附件如果暂时无法解析，要明确失败原因，不应静默丢失。
- 对需求分析来说，文档不是最终形态，文档只是“候选知识”的证据来源。

### 2.2 文档整合和知识抽取

市场上的产品知识类工具通常不会把所有内容都直接当成最终知识。更常见的是：

- 原始文档作为证据层。
- 解析后的 chunk 作为召回层。
- AI 抽取出的候选知识作为审核层。
- 人工确认后的知识卡片作为正式知识层。
- 版本和来源用于审计、追溯和冲突处理。

本项目已经有 `DocumentVersion`、`DocumentChunk`、`CandidateKnowledge`、`Knowledge`、`KnowledgeVersion`、`KnowledgeChangeSet` 等模型，方向是正确的。缺口在于：候选知识确认时主要是新建知识，尚未形成“新增、修改、替代、废弃、恢复”的完整审核闭环。

### 2.3 Chunk 策略

主流方案不会只按固定长度切分。Amazon Bedrock Knowledge Bases 提供 fixed-size、default、hierarchical、semantic 等 chunking 策略。Pinecone、LangChain、LlamaIndex 的实践也都强调：chunk 既要足够小以便精准召回，又要保留标题、段落、列表、表格、相邻上下文等语义边界。

对产品知识库来说，推荐采用“结构优先 + token 上限 + 少量重叠”的策略：

- 优先按 Markdown 标题、段落、列表、表格、代码块切分。
- 同一章节下的小段落可以合并，避免碎片化。
- 超长块再按句子或段落边界切分，并保留重叠上下文。
- embedding 文本应包含标题路径，例如“会员体系 / 会员到期 / 权益失效规则”。
- chunk 元数据保留 `sectionPath`、`sourceType`、`documentVersionId`、`chunkIndex` 和 `contentHash`。

### 2.4 知识更新和旧逻辑处理

成熟知识库不会简单覆盖旧知识。常见做法是：

- 当前逻辑作为默认检索对象。
- 历史逻辑保留为 historical reference，用于追溯旧版本、迁移影响和需求复盘。
- 明确废弃的错误候选或无效规则标记 deprecated，默认不参与问答。
- 新逻辑替代旧逻辑时保留 supersedes/replacement 关系。
- 每次变更通过 change set 审核，记录修改前、修改后、冲突、审批动作和来源。
- 向量索引可删除或覆盖旧 point，但数据库版本不能丢。

对本项目建议：

- 默认搜索只返回 `CONFIRMED` 当前知识。
- 用户勾选“包含历史/废弃逻辑”时，才把历史逻辑纳入检索或展示。
- 旧逻辑不应物理删除，除非是误上传、合规要求或隐私数据。
- 已被正式知识引用的 chunk 不能直接重建删除；应创建新文档版本和新 chunk，再通过变更集关联。
- 后续应补充“候选知识匹配已有知识”的流程，自动建议 ADD/MODIFY/REPLACE/DEPRECATE。

### 2.5 用户搜索和匹配

市场成熟方案一般采用多路召回，而不是单次向量搜索：

- Query rewrite：把用户自然语言问题改写为业务规则、功能、流程、状态、权限、异常、历史版本等检索意图。
- Multi-query retrieval：多个改写 query 分别召回，提升覆盖率。
- Hybrid search：关键词/BM25 + 向量召回组合，兼顾术语精确命中和语义匹配。
- RRF 融合排序：对多个召回列表按排名融合，Azure AI Search 的 hybrid search 就使用 RRF 思路合并文本和向量结果。
- Rerank：对候选结果用 cross-encoder 或 LLM 重新排序。
- Contextual compression：只保留与问题相关的片段，减少无关上下文。

本项目当前检索是“原始 query -> embedding -> Qdrant -> MySQL 详情”，能力偏基础。本次先落地本地 query rewrite + 多路融合，后续再做 BM25 和 rerank。

## 3. 本项目推荐的产品方案

### 3.1 知识分层

| 层级 | 对象 | 作用 | 默认是否问答 |
| --- | --- | --- | --- |
| 原始文件层 | DocumentVersion | 保留上传文件、版本、解析结果和失败原因 | 否 |
| Chunk 证据层 | DocumentChunk | 检索召回和来源定位 | 可选 |
| 候选审核层 | CandidateKnowledge | AI 抽取后等待人工确认 | 否 |
| 正式知识层 | Knowledge + KnowledgeVersion | 当前可信产品逻辑 | 是 |
| 变更治理层 | KnowledgeChangeSet | 更新、替代、废弃、冲突和审批记录 | 否 |
| 检索评估层 | RetrievalTestCase | 保障搜索质量持续可测 | 否 |

### 3.2 文档处理流程

1. 上传文档，生成 `DocumentVersion`。
2. 解析文档，保留 `rawText`，失败时写入 `parseError`。
3. 清洗文档，输出 `cleanedText` 和 `cleaningReport`。当前代码还未实现独立清洗步骤，建议后续补充。
4. 生成 chunk：结构优先、章节合并、长块重叠切分。
5. 索引 chunk：embedding 文本包含标题路径和正文。
6. AI 抽取候选知识，候选知识引用来源 chunk。
7. 人工审核候选知识，确认入正式知识，或标记历史参考/废弃。
8. 后续迭代时通过 change set 做新增、修改、替代、废弃和冲突处理。

### 3.3 知识更新规则

| 场景 | 处理方式 |
| --- | --- |
| 新功能/新规则 | 新增 Knowledge，状态为 CONFIRMED |
| 现有规则小改 | 新增 KnowledgeVersion，旧版本保留 |
| 新规则替代旧规则 | 新知识或新版本关联 supersedes，旧知识转 HISTORICAL_REFERENCE 或 DEPRECATED |
| 旧逻辑仍需解释历史问题 | 保留 HISTORICAL_REFERENCE，默认搜索不返回 |
| 错误候选或过时且无追溯价值 | 标记 DEPRECATED，默认搜索不返回 |
| 合规/隐私问题 | 物理删除或脱敏，并记录审计动作 |

### 3.4 检索策略

默认检索流程：

1. 用户输入自然语言问题。
2. 本地 query rewrite 生成多个产品知识意图：
   - 原始问题。
   - 去掉口语化前后缀的问题。
   - 业务规则/产品逻辑意图。
   - 交互流程/状态/权限/异常意图。
   - 同义词扩展意图。
3. 每个 query 分别 embedding 并召回 Qdrant。
4. 多路结果用 RRF 风格融合排序。
5. 正式知识默认只返回 `CONFIRMED`。
6. 用户打开“包含历史/废弃逻辑”后，再展示历史参考或废弃逻辑。
7. 返回内容带来源、版本、命中意图和相似度。

后续增强：

- 增加 MySQL FULLTEXT 或独立 BM25 索引做混合召回。
- 增加 rerank 阶段，提升 Top 5 精度。
- 增加检索评估集，持续计算 recall@k、MRR、命中稳定性。
- 根据模块、页面、知识类型、状态做过滤。

## 4. 本次已完成的代码优化

### 4.1 Chunk 生成优化

修改文件：`src/lib/chunking.ts`

完成内容：

- 识别 Markdown 标题路径。
- 识别段落、列表、表格、代码块。
- 同一章节下的小块自动合并。
- 超长块按段落/句子边界切分，并保留上下文重叠。
- 输出 `sourceType`，便于后续分析 chunk 来源质量。

收益：

- 产品规则、交互流程和表格规则不会被粗暴切碎。
- embedding 能获得更完整的上下文。
- 需求分析查当前知识状态时，召回结果更稳定。

### 4.2 索引文本和 payload 优化

修改文件：`src/lib/indexing.ts`

完成内容：

- chunk embedding 文本加入 `sectionPath`。
- chunk payload 加入 `sourceType`。
- formal knowledge payload 加入 `knowledgeStatus` 和 `currentVersion`。

收益：

- “某模块/某章节里的规则”更容易被召回。
- 后续做状态过滤、版本过滤和索引治理时更容易扩展。

### 4.3 产品语义改写和多路融合检索

新增文件：`src/lib/query-rewrite.ts`

修改文件：`src/app/api/projects/[projectId]/search/route.ts`

完成内容：

- 对用户问题生成产品知识查询变体。
- 支持关闭改写：`rewriteMode: "off"`。
- 多个 query 分别向量召回。
- 用 RRF 风格的分数融合排序。
- 返回 `matchedQueries` 和 `retrievalScore`。
- 正式知识默认只返回 `CONFIRMED`，历史/废弃需 `includeHistory: true`。

收益：

- 用户问“这个业务怎么处理”“会员到期权益什么时候失效”时，不只依赖字面 embedding。
- 默认问答聚焦当前可信逻辑，不把旧逻辑误当成现行规则。
- 需要追溯时仍能打开历史逻辑。

### 4.4 搜索 UI 优化

修改文件：`src/app/workbench.tsx`

完成内容：

- 搜索配置中增加“产品语义/关闭”开关。
- 增加“包含历史/废弃逻辑”开关。
- 搜索结果展示命中意图。

收益：

- 产品经理可以在“当前逻辑问答”和“历史逻辑追溯”之间切换。
- 检索行为更透明。

## 5. 后续建议路线

### P0

- 完成候选知识和已有正式知识的匹配，给出 ADD/MODIFY/REPLACE/DEPRECATE 建议。
- 审核变更集时自动生成新 `KnowledgeVersion`，并处理旧逻辑状态。
- 增加清洗报告：标题恢复、页眉页脚剔除、重复段落、空表格、解析失败块。
- 给需求分析入口增加“相关当前知识”和“潜在冲突知识”自动检索。

### P1

- 增加混合检索：关键词召回 + 向量召回 + RRF。
- 增加知识状态、模块、页面、知识类型过滤。
- 增加检索评估页面，维护典型问题和期望命中知识。
- 增加候选知识冲突检测。

### P2

- 增加 OCR 和表格结构化解析。
- 增加知识图谱关系展示。
- 增加自动摘要、问答答案生成和引用片段高亮。

## 6. 参考资料

- LlamaIndex Ingestion Pipeline: https://docs.llamaindex.ai/en/stable/module_guides/loading/ingestion_pipeline/
- LlamaIndex Document Management: https://docs.llamaindex.ai/en/stable/module_guides/indexing/document_management/
- Amazon Bedrock Knowledge Base Chunking: https://docs.aws.amazon.com/bedrock/latest/userguide/kb-chunking.html
- Azure AI Search Hybrid Search: https://learn.microsoft.com/en-us/azure/search/hybrid-search-overview
- Azure AI Search Change and Deletion Detection: https://learn.microsoft.com/en-us/azure/search/search-howto-index-changed-deleted-blobs
- LangChain Query Analysis and Retrieval: https://python.langchain.com/docs/concepts/retrieval/
- Qdrant Hybrid Search: https://qdrant.tech/documentation/beginner-tutorials/hybrid-search-fastembed/
