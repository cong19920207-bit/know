# 知识库更新开发文档

## 1. 目标

建设一个独立的「知识库更新」能力，让用户在知识中心上传一份新资料后，系统自动抽取新知识点、召回相关旧知识、基于新旧原文生成变更建议，并在人工审核通过后更新正式知识库。

核心目标：

- 用户只需要上传资料，不需要预先判断资料性质。
- 系统自动找出新资料和现有知识库之间的差异。
- 新资料没有提到的旧知识默认不动。
- 所有正式知识更新都必须经过人工审核。
- 每次变更都要保留新旧原文证据、审核记录和知识版本记录。

一句话定义：

> 上传不是新增，上传是触发对比；对比不是自动更新，对比生成审核项；审核通过后才更新正式知识库。

## 2. 范围

### 2.1 第一版要做

- 在「知识中心」新增「知识库更新」入口。
- 支持用户上传一份新资料并发起分析。
- 复用现有文档解析、Chunk、向量索引和知识抽取能力。
- 从新资料中抽取新知识点。
- 为每个新知识点召回相关旧知识。
- 使用新资料原文、旧知识内容、旧知识来源原文生成变更建议。
- 提供变更审核页面，支持用户查看证据、编辑草案、批准或拒绝。
- 应用已批准的变更项，更新正式知识库。
- 记录知识版本、来源证据和审核日志。

### 2.2 第一版不做

- 不要求用户选择「全量替代 / 增量变更 / 新增业务」。
- 不自动下线新资料没提到的旧知识。
- 不做 PRD 专属入口。
- 不做自动应用正式知识更新。
- 不做复杂多角色审批流。
- 不做整份文档级别的权威源替换规则。
- 不做批量多文档同时分析。

## 3. 产品入口

入口位置：

```text
知识中心 -> 知识库更新
```

页面主动作：

```text
上传资料并分析
```

PRD、需求文档、业务说明、操作手册等未来都可以作为资料来源，但第一版不要把入口放到 PRD 页面，也不要让用户在上传前选择资料性质。

## 4. 用户流程

1. 用户进入「知识中心 / 知识库更新」。
2. 用户上传一份新资料。
3. 系统解析文档，生成 DocumentVersion。
4. 系统基于原文生成 Chunk。
5. 系统索引新 Chunk。
6. 系统从新 Chunk 中抽取新知识点。
7. 系统为每个新知识点召回相关旧知识。
8. 系统基于新旧原文生成变更建议。
9. 用户进入变更审核页面。
10. 用户逐条查看、编辑、批准或拒绝。
11. 用户点击「应用已批准项」。
12. 系统更新正式知识，并记录版本、来源证据和审核动作。

## 5. 核心规则

### 5.1 上传资料的默认含义

用户上传的新资料默认是「更新依据」，不是「新增知识」。

系统需要自动判断每个新知识点和旧知识之间的关系，而不是让用户预先选择资料性质。

### 5.2 旧知识保护规则

新资料没有提到的旧知识，默认保持不变。

只有当新资料中的某个知识点命中旧知识，并且存在明确差异、补充、替换、废弃语义时，才生成变更建议。

### 5.3 原文裁决规则

向量库只负责召回候选旧知识。

最终变更判断必须基于：

- 新资料原文片段
- 旧知识当前内容
- 旧知识绑定的旧来源原文片段

不能只用向量库摘要、候选摘要或压缩后的知识内容做裁决。

### 5.4 人工审核规则

系统只生成建议，不直接修改正式知识。

只有 `APPROVED` 的变更项可以被应用。`PENDING`、`REJECTED`、`NEEDS_REVIEW` 未处理项不能写入正式知识库。

## 6. 变更类型

第一版支持以下变更类型：

| 类型 | 含义 | 是否进入审核主列表 |
| --- | --- | --- |
| `ADD` | 新知识点没有命中旧知识，建议新增正式知识 | 是 |
| `MODIFY` | 命中旧知识，内容发生局部变化 | 是 |
| `REPLACE` | 新知识明显替代旧知识 | 是 |
| `DEPRECATE` | 新资料明确说明旧规则废弃、取消、不再支持 | 是 |
| `NEEDS_REVIEW` | 命中旧知识但关系不清，或存在冲突 | 是 |
| `NO_CHANGE` | 新旧内容基本一致 | 否，可只做统计 |

说明：

- `NEEDS_REVIEW` 可以使用现有 `KnowledgeConflict` 或变更项 metadata 表达，不一定需要新增 Prisma 枚举。
- `NO_CHANGE` 第一版可以不落库，或只记录在分析结果摘要里。

## 7. 分析逻辑

### 7.1 新知识点抽取

输入：新上传资料生成的 Chunk。

输出：新知识点列表。

每个新知识点至少包含：

- 标题
- 正文草案
- 知识类型
- 来源 Chunk ID
- 新资料原文片段
- 置信度

知识类型优先复用现有 `KnowledgeType`。

### 7.2 旧知识召回

对每个新知识点召回旧知识。

召回策略：

- 优先使用正式知识向量索引。
- 同时可使用标题、关键词、模块、来源文档等结构化条件辅助过滤。
- 如果向量服务不可用，允许降级为数据库关键词检索。

召回结果至少包含：

- 旧知识 ID
- 旧知识标题
- 旧知识当前版本内容
- 旧知识来源 Chunk
- 旧来源原文片段
- 相似度或匹配分

### 7.3 新旧对比

对比输入：

- 新知识点正文
- 新资料原文片段
- 旧知识当前内容
- 旧来源原文片段

对比输出：

- 建议变更类型
- 系统判断理由
- 变更前内容
- 变更后草案
- 是否需要人工重点确认
- 置信度

判断规则：

- 没命中旧知识：生成 `ADD`。
- 命中旧知识且内容一致：生成 `NO_CHANGE`。
- 命中旧知识且新资料补充或调整局部规则：生成 `MODIFY`。
- 命中旧知识且新资料明显完整替代旧知识：生成 `REPLACE`。
- 新资料明确出现废弃、取消、下线、不再支持等语义：生成 `DEPRECATE`。
- 命中多个旧知识、语义冲突、无法判断覆盖关系：生成 `NEEDS_REVIEW`。

## 8. 数据模型建议

项目已有以下模型可复用：

- `Document`
- `DocumentVersion`
- `DocumentChunk`
- `Knowledge`
- `KnowledgeVersion`
- `KnowledgeSource`
- `CandidateKnowledge`
- `KnowledgeChangeSet`
- `KnowledgeChangeItem`
- `KnowledgeConflict`
- `ReviewAction`

第一版尽量复用现有模型，避免大规模 schema 重构。

### 8.1 KnowledgeChangeSet

一轮上传资料分析生成一个变更包。

建议字段使用：

- `projectId`：项目 ID
- `documentVersionId`：本次上传资料的文档版本 ID
- `title`：变更包标题，例如「知识库更新：{文档名}」
- `summary`：分析摘要
- `status`：整体审核状态
- `baseSnapshot`：保存分析快照和证据包

`baseSnapshot` 建议保存：

```json
{
  "source": "knowledge_update_upload",
  "comparisonBasis": "ORIGINAL_TEXT",
  "documentVersionId": "...",
  "documentTitle": "...",
  "stats": {
    "extractedItems": 0,
    "add": 0,
    "modify": 0,
    "replace": 0,
    "deprecate": 0,
    "needsReview": 0,
    "noChange": 0
  },
  "principles": [
    "上传资料触发对比，不直接新增知识",
    "新资料未提到的旧知识默认不动",
    "向量负责召回，原文负责判断，人工负责确认"
  ]
}
```

### 8.2 KnowledgeChangeItem

每个变更项对应一个新知识点和它影响的旧知识。

建议字段使用：

- `changeSetId`
- `knowledgeId`：命中的旧知识 ID；新增时为空
- `changeType`
- `knowledgeType`
- `title`
- `contentBefore`
- `contentAfter`
- `confidence`
- `status`

如果需要保存更丰富的证据，但 schema 暂无 metadata 字段，可以放到 `KnowledgeChangeSet.baseSnapshot.items` 中，用 change item id 或临时 key 关联。

### 8.3 KnowledgeConflict

当系统判断不确定时创建冲突记录。

建议：

- `conflictType`: `NEEDS_ORIGINAL_TEXT_REVIEW`
- `description`: 说明为什么需要人工判断
- `severity`: `MEDIUM` 或 `HIGH`
- `status`: `OPEN`

## 9. 接口建议

### 9.1 上传资料并分析

```http
POST /api/projects/:projectId/knowledge-updates/analyze
```

职责：

1. 接收上传文件或已上传 documentVersionId。
2. 解析文档。
3. 生成 Chunk。
4. 索引 Chunk。
5. 抽取新知识点。
6. 召回旧知识。
7. 生成变更包。

返回：

```json
{
  "changeSetId": "...",
  "status": "PENDING",
  "stats": {
    "add": 0,
    "modify": 0,
    "replace": 0,
    "deprecate": 0,
    "needsReview": 0,
    "noChange": 0
  }
}
```

### 9.2 获取变更包列表

```http
GET /api/projects/:projectId/knowledge-updates
```

返回项目下的知识库更新记录，包含变更包状态和统计。

### 9.3 获取变更包详情

```http
GET /api/knowledge-updates/:changeSetId
```

返回：

- 变更包信息
- 变更项列表
- 冲突列表
- 新旧原文证据
- 审核动作记录

### 9.4 更新变更项

```http
PATCH /api/knowledge-update-items/:itemId
```

支持修改：

- `changeType`
- `knowledgeType`
- `title`
- `contentAfter`
- `status`

### 9.5 应用已批准项

```http
POST /api/knowledge-updates/:changeSetId/apply
```

职责：

1. 找出 `APPROVED` 的变更项。
2. 根据变更类型更新正式知识。
3. 创建 `KnowledgeVersion`。
4. 记录 `ReviewAction`。
5. 重建受影响知识的向量索引。

## 10. 页面设计要求

### 10.1 知识库更新首页

位置：

```text
知识中心 -> 知识库更新
```

核心区域：

- 上传资料区域
- 最近更新记录
- 分析状态
- 变更统计

上传完成后，页面进入分析状态：

- 解析中
- 生成 Chunk
- 抽取知识点
- 召回旧知识
- 生成变更建议
- 分析完成

### 10.2 变更审核页

建议布局：

- 左侧：变更包列表或变更项列表
- 中间：当前变更项详情
- 右侧：旧知识和来源证据

每条变更项展示：

- 建议动作
- 知识类型
- 标题
- 置信度
- 系统判断理由
- 新资料原文
- 旧知识当前内容
- 旧来源原文
- 正式知识草案
- 审核按钮：批准、拒绝、编辑后批准

顶部提供：

- 总变更数
- 新增数
- 修改数
- 替换数
- 下线数
- 待人工判断数
- 无变化数
- 「应用已批准项」按钮

## 11. 应用规则

### 11.1 ADD

创建新 `Knowledge`。

创建版本：

- `KnowledgeVersion.version = 1`
- `status = CONFIRMED`
- `content = contentAfter`
- 关联新资料来源 Chunk

### 11.2 MODIFY

更新原 `Knowledge.currentVersion`。

创建新 `KnowledgeVersion`：

- `version = oldVersion + 1`
- `content = contentAfter`
- `status = CONFIRMED`
- 关联新资料来源 Chunk
- metadata 记录 changeSetId 和 changeItemId

### 11.3 REPLACE

将旧知识标记为历史引用，创建新知识。

建议：

- 旧 `Knowledge.status = HISTORICAL_REFERENCE`
- 新 `Knowledge.supersedesId = oldKnowledge.id`
- 新知识创建 version 1

### 11.4 DEPRECATE

将旧知识标记为已下线。

建议：

- `Knowledge.status = DEPRECATED`
- 创建一个新 `KnowledgeVersion` 记录下线原因和证据

### 11.5 NEEDS_REVIEW

不能直接应用。

用户必须先修改为 `ADD / MODIFY / REPLACE / DEPRECATE`，并批准后才可以应用。

## 12. 幂等与重复保护

### 12.1 重复分析

同一个 `DocumentVersion` 如果已经存在未完成的 `KnowledgeChangeSet`，再次点击分析时应返回已有变更包，而不是重复生成。

### 12.2 已应用变更包

已应用的变更包不能再次应用。

### 12.3 文件内容重复

如果上传文件 hash 与已有 DocumentVersion 相同，可以提示用户已有相同资料，并允许直接查看已有分析结果。

## 13. 错误处理

- 文档解析失败：提示解析失败原因，不生成变更包。
- Chunk 生成失败：提示无法生成可分析内容。
- 知识抽取为空：提示未识别到可沉淀知识。
- 向量召回失败：降级为关键词召回；如果仍失败，按新增建议处理，并提示召回能力异常。
- 应用变更失败：不应部分静默成功；需要返回失败项和原因。
- 索引更新失败：正式知识可先更新成功，但需记录 indexError 并允许后续重建索引。

## 14. 验收标准

### 14.1 主流程

- 用户可以从「知识中心 / 知识库更新」上传资料。
- 上传后系统能完成解析、Chunk、抽取、召回、对比。
- 系统能生成知识变更包。
- 用户能看到每条变更的新旧原文证据。
- 用户能编辑变更草案并批准。
- 用户能应用已批准项。
- 应用后正式知识创建新版本或变更状态。

### 14.2 安全规则

- 新资料没有提到的旧知识不会被自动修改、删除或下线。
- 未批准的变更项不会写入正式知识。
- `NEEDS_REVIEW` 未处理前不能应用。
- 已应用的变更包不能重复应用。

### 14.3 证据追溯

- 每个应用后的知识版本都能追溯到来源文档。
- 审核页能展示新资料原文。
- 审核页能展示旧知识来源原文。
- 变更包能保留系统判断理由和审核动作。

## 15. 建议开发顺序

1. 新增知识库更新入口和页面壳。
2. 抽象通用知识更新分析服务，不依赖 PRD。
3. 实现上传资料后生成 DocumentVersion、Chunk 和索引。
4. 实现新知识点抽取。
5. 实现旧知识召回。
6. 实现新旧原文对比和变更项生成。
7. 实现变更审核页面。
8. 实现批准、拒绝、编辑变更项。
9. 实现应用已批准项。
10. 补充幂等、错误处理和测试。

## 16. 测试建议

至少覆盖以下测试：

- 新资料没有命中旧知识时生成 `ADD`。
- 新资料命中旧知识且内容变化时生成 `MODIFY`。
- 新资料明确下线旧规则时生成 `DEPRECATE`。
- 新旧内容一致时不生成审核项或标记 `NO_CHANGE`。
- 命中多个旧知识且无法判断时生成 `NEEDS_REVIEW`。
- 未批准的变更项不能应用。
- 已应用的变更包不能重复应用。
- 应用 `MODIFY` 后正式知识版本号递增。
- 应用 `ADD` 后创建新的正式知识。
- 新资料没提到的旧知识保持不变。

## 17. 给 Codex 的实现提示

开发时优先复用现有能力：

- 文档解析：`src/lib/parsing.ts`
- Chunk：`src/lib/chunking.ts`
- 索引：`src/lib/indexing.ts`
- 召回：`src/lib/retrieval.ts`
- LLM 抽取：`src/lib/llm.ts`
- 候选知识确认：`src/lib/candidates.ts`
- 现有变更模型：`KnowledgeChangeSet`、`KnowledgeChangeItem`、`KnowledgeConflict`

建议新增通用服务文件：

- `src/lib/knowledge-update-analysis.ts`
- `src/lib/knowledge-update-server.ts`

不要把新实现绑定到 PRD。PRD 以后可以作为来源之一接入，但第一版知识库更新应该只依赖「上传资料 -> 对比正式知识库」这条通用链路。
