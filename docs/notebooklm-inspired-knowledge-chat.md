# NotebookLM 式知识对话改造文档

## 1. 结论

本次改造不把语义检索继续做成“相似结果列表”，而是改成“可追溯知识对话”：

1. 用户用自然语言提问。
2. 系统在当前项目内同时召回正式知识和原文 Chunk。
3. LLM 只阅读这些命中的证据，生成面向产品经理的回答。
4. 每个回答都带 `[S1]` 这类来源编号，左侧来源面板展示来源类型、相似度、文档和 Chunk 位置。
5. 默认只把 `CONFIRMED` 正式知识作为当前有效规则；历史/废弃逻辑必须显式开启，且只能作为追溯说明。

这更符合本项目“产品知识库服务需求分析和产品决策”的目标：我们不是泛用研究笔记工具，也不做 NotebookLM 的右侧 Studio、音频、视频或学习卡片，而是借鉴它的“对话定位知识 + 引用回源”的核心机制。

## 2. NotebookLM 功能拆解

Google 官方在 NotebookLM 介绍中把它描述为一个基于用户已有内容的 AI-first notebook，并强调它可以在用户选择的来源上进行 grounding。用户上传或选择来源后，可以让 NotebookLM 总结、解释、提问和生成想法；当回答涉及多个来源时，回答会附带引用，帮助用户回到原始来源核对。参考：Google Blog, Introducing NotebookLM, 2023-07-12。

NotebookLM 不是简单返回原文搜索结果。它的交互更接近 RAG：

1. 来源进入 notebook。
2. 用户在聊天中提问。
3. 系统定位与问题相关的来源片段。
4. 语言模型基于片段综合生成回答。
5. 回答附带引用，用户可以反查原始 quote 或来源。

所以，对用户问题“他们对话中输出的知识是原文档的，还是经过 LLM？”的判断是：输出主体是 LLM 生成的综合回答，不是原文逐字返回；但回答必须被来源片段约束，并通过引用回到原文档或来源摘录。来源不足时，产品应该提示证据不足，而不是装作知道。

对“他们对话是联动搜索一个项目中的多个知识库总结出来的么？”的判断是：NotebookLM 的基本单元是 notebook，回答围绕当前 notebook 中用户选择或加入的多份来源展开。2026 年的更新还强调可以在聊天中帮助构建来源库、发现和加入相关网络来源，但仍强调用户控制加入的来源，并保持清晰归因。映射到本项目，不应跨项目乱搜，而应在“当前项目”内联动正式知识、原文 Chunk、需求分析产物和后续变更记录。

## 3. 可借鉴但不照搬的设计

### 3.1 借鉴点

- 对话是主入口，不要求用户先懂关键词。
- 来源面板常驻，让用户知道回答来自哪里。
- 引用是答案的一部分，不是事后装饰。
- 多来源综合时，答案应该先给结论，再说明关键规则、例外和不确定点。
- 用户可以控制来源范围，避免过时或不可信来源污染回答。

### 3.2 不照搬点

- 不做右侧 Studio。我们的目标不是把知识变成音频、视频、学习指南或幻灯片。
- 不做全网研究入口。当前阶段只服务项目内产品知识，外部资料应先进入文档或候选知识流程。
- 不把所有 Chunk 都当作同等可信来源。正式知识优先，原文 Chunk 用于证据补充。
- 不把历史/废弃逻辑默认混入当前答案。历史逻辑只在用户显式追溯时出现。

## 4. 本项目改造后的用户流程

1. 产品经理进入“知识对话”。
2. 输入问题，例如“会员到期后权益什么时候失效？需要哪些异常处理？”
3. 后端生成产品语义 query variants，包括原始问题、去口语化问题、业务规则意图、交互/状态/权限/异常意图和同义词扩展。
4. 系统分别检索 `formal_knowledge` 和 `document_chunks` 两类向量集合。
5. 多路结果用 RRF 风格分数融合。
6. 正式知识默认过滤为 `CONFIRMED`；勾选“包含历史/废弃逻辑”后才加入历史状态。
7. LLM 读取命中的来源，生成结构化回答，并在关键判断后标注 `[S1]`。
8. 左侧来源面板显示本轮来源，用户可看到来源是正式知识还是原文 Chunk。
9. 如果未配置 LLM Key，本地环境返回摘录式回答，仍保留来源和引用，方便验证召回质量。

## 5. 技术实现

### 5.1 新增共享召回层

新增 `src/lib/retrieval.ts`：

- `fusedVectorSearch`：执行 query rewrite 后的多路向量召回。
- `retrieveProjectKnowledge`：按 `knowledge` 或 `chunks` 返回统一来源结构。
- `retrieveKnowledgeConversationContext`：同时召回正式知识和 Chunk，供对话 API 使用。

这样旧搜索 API 和新知识对话 API 使用同一套召回逻辑，避免策略分叉。

### 5.2 新增知识对话 API

新增 `POST /api/projects/[projectId]/knowledge-chat`：

- 入参：`query`、`rewriteMode`、`includeHistory`、`candidateLimit`、`minScore`、`limit`。
- 出参：`answer`、`sources`、`sourceNotes`、`followups`、`retrieval`。
- LLM 可用时调用 DeepSeek 生成 grounded answer。
- 未配置 `DEEPSEEK_API_KEY` 时返回证据摘录式 fallback。

### 5.3 LLM 提示约束

新增 `generateKnowledgeChatAnswer`：

- 只能依据提供来源回答。
- 每个关键判断都要标注 `[S1]`。
- 历史/废弃知识只能用于追溯，不得写成当前有效规则。
- 来源不足时必须说明缺口。
- 输出 JSON，便于前端稳定渲染。

### 5.4 前端界面

`SemanticSearch` 改为“知识对话”：

- 顶部是自然语言提问框。
- 检索配置保留在折叠面板里。
- 主体为左侧来源面板、右侧对话线程。
- 来源展示来源编号、标题、类型、文档/状态、Chunk 位置、相似度和命中意图。
- 对话回答展示正文、引用来源和建议追问。

## 6. 后续路线

### P0

- 让来源 citation 可点击并滚动定位到左侧来源卡片。
- 对答案中的 `[S1]` 做高亮和 hover 预览。
- 把知识对话接入需求分析入口，自动生成“相关当前知识”和“潜在冲突知识”。
- 给对话回答增加保存为需求分析证据的动作。

### P1

- 加入关键词/BM25，与向量召回做 hybrid search。
- 对 Top-K 来源加 rerank，提高回答前 5 个来源质量。
- 增加模块、知识类型、文档范围过滤。
- 增加检索评估集，记录 recall@k、MRR 和人工命中反馈。

### P2

- 知识关系图谱联动，把一个答案涉及的规则、流程、约束和历史替代关系串起来。
- 支持跨需求分析产物的问答，但仍限制在当前项目内。
- 对高风险回答要求“证据充足度”评分和待确认列表。

## 7. 参考资料

- Google Blog: Introducing NotebookLM, 2023-07-12, https://blog.google/innovation-and-ai/technology/ai/notebooklm-google-ai/
- Google Blog: Do better research with NotebookLM, 2026-06-08, https://blog.google/innovation-and-ai/products/notebooklm/better-research-notebooklm/
