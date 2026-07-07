# 文档清洗工作流开发设计

## 1. 背景

当前知识库链路已经支持上传文档、解析原文、生成 Chunk、索引、抽取候选知识和人工审核。现有数据模型中已经预留了 `DocumentVersion.rawText`、`DocumentVersion.cleanedText`、`DocumentVersion.cleaningReport`，`DocumentStatus` 也已经包含 `CLEANING`、`REVIEW_REQUIRED`、`CLEANED` 等状态。

本次设计只补齐“解析后、Chunk 前”的文档清洗流程。清洗的目标不是判断新增、修改、替换或废弃旧知识，也不是重写 Chunk 策略，而是把原始 PRD/产品文档改写成更干净、更结构化、更适合后续 Chunk 和知识抽取的有效文档。

## 2. 目标

- 使用 LLM 对已解析的 `rawText` 做结构化清洗与改写。
- 保留原文，清洗结果写入 `cleanedText`，清洗报告写入 `cleaningReport`。
- 清洗结果必须人工确认后才成为有效清洗文档。
- 上传文档时支持选择系统/端、模块、页面/场景等归属信息。
- 文档列表能清楚展示“原文状态”和“清洗状态”。
- 后续 Chunk 流程优先使用已确认的 `cleanedText`，没有有效清洗文档时回退 `rawText`。

## 3. 非目标

- 不在本版本实现知识库更新判断。
- 不在本版本实现新增、修改、替换、废弃旧知识的自动应用。
- 不在本版本实现跨知识点关系图。
- 不在本版本改造正式知识的数据模型。
- 不在本版本决定最终 Chunk 粒度，只保证清洗结果更利于后续 Chunk。

## 4. 核心原则

1. 原始 `rawText` 永久保留，不被清洗结果覆盖。
2. LLM 可以重排结构、修正文档表达、去除噪声、补齐结构标题，但不能编造原文没有的信息。
3. 没有写到的内容必须标记为“未提及”或 `UNKNOWN`。
4. 清洗结果必须人工确认后才写入有效状态。
5. 清洗阶段的“知识点”只作为标记和结构化提示，不创建正式知识关联。
6. 清洗只负责让文档更干净、更结构化；后续怎么 Chunk、怎么抽取知识，由文档与 Chunk、知识库更新流程处理。

## 5. 文档状态设计

现有 `DocumentStatus` 已经满足本流程需要：

| 状态 | 含义 |
| --- | --- |
| `UPLOADED` | 文件已上传，还未解析 |
| `PARSING` | 正在解析原文 |
| `PARSED` | 原文解析完成，有可用 `rawText` |
| `CLEANING` | 正在调用 LLM 清洗 |
| `REVIEW_REQUIRED` | 清洗完成，等待人工确认 |
| `CLEANED` | 人工确认清洗结果有效 |
| `INDEXING` | 后续索引流程使用 |
| `READY` | 后续流程处理完成 |
| `FAILED` | 解析或清洗失败 |

状态流转：

```mermaid
flowchart TD
  A["UPLOADED"] --> B["PARSING"]
  B --> C["PARSED"]
  B --> X["FAILED"]

  C --> D["CLEANING"]
  D --> E["REVIEW_REQUIRED"]
  D --> X

  E --> F["CLEANED"]
  E --> D
  E --> C

  F --> G["后续 Chunk 流程"]
```

## 6. 上传归属信息

上传文档时增加或保留以下输入：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `logicalName` | 文本 | 文档名称 |
| `moduleId` | 选择 | 复用现有 `ProjectModule` |
| `systemScope` | 选择 | `C端`、`管理后台`、`共用`、`暂不确定` |
| `pageName` | 文本，可选 | 文档主要页面 |
| `sceneName` | 文本，可选 | 文档主要业务场景 |

第一版不新增独立“系统”表。`Project` 仍表示产品/项目，`systemScope` 表示端归属，写入清洗报告或文档版本 metadata。

## 7. 清洗输入

清洗接口输入：

```ts
type DocumentCleaningInput = {
  documentId: string;
  documentVersionId: string;
  logicalName: string;
  rawText: string;
  systemScope: "C端" | "管理后台" | "共用" | "暂不确定";
  moduleId?: string | null;
  moduleName?: string | null;
  pageName?: string | null;
  sceneName?: string | null;
};
```

清洗前置条件：

- 文档最新版本状态必须是 `PARSED`、`REVIEW_REQUIRED` 或 `CLEANED`。
- 必须存在 `rawText`。
- 用户手动点击“清洗文档”触发，不自动清洗。

## 8. 清洗输出

清洗接口输出：

```ts
type DocumentCleaningResult = {
  cleanedText: string;
  cleaningReport: {
    version: "v1";
    validDocument: boolean;
    systemScope: string;
    moduleId?: string | null;
    moduleName?: string | null;
    pageName?: string | null;
    sceneName?: string | null;
    pages: Array<{
      pageName: string;
      sceneName?: string | null;
      logicLayers: Array<
        "client_interaction" |
        "server_logic" |
        "state_exception" |
        "config_dependency" |
        "knowledge_hint" |
        "other"
      >;
      summary: string;
    }>;
    qualityFlags: string[];
    uncertainItems: string[];
    removedNoise: string[];
    warnings: string[];
  };
};
```

`validDocument` 表示清洗结果是否足够成为后续 Chunk 输入。它不代表正式知识有效，只代表“文档清洗有效”。

## 9. 清洗文本模板

LLM 输出的 `cleanedText` 使用 Markdown。模板如下：

```md
# 清洗后文档：<文档名称>

scope:
  system: "C端 | 管理后台 | 共用 | 暂不确定"
  module: "<模块名称或 UNKNOWN>"
  page: "<页面名称或 UNKNOWN>"
  scene: "<场景名称或 UNKNOWN>"

cleaningNote:
  - 原文已按页面和逻辑层重组。
  - 未提及的信息不会补全。
  - UNKNOWN 表示原文缺失或无法判断。

---

## 页面：<页面名称>

### 页面目标

说明该页面解决什么用户问题，用户在这里完成什么任务。原文未提及时写“未提及”。

### 入口与前置条件

- 入口：
- 用户身份：
- 前置条件：
- 依赖开关/配置：

### 客户端交互

- 页面展示：
- 用户操作：
- 表单校验：
- 按钮状态：
- 跳转逻辑：
- 空状态/加载/失败态：

### 服务端/业务规则

- 请求/接口：未提及时写“未提及”
- 入参：未提及时写“未提及”
- 服务端校验：
- 核心业务规则：
- 数据变更：
- 返回结果：
- 异常码/错误提示：

### 状态与异常

- 客户端状态：
- 服务端状态：
- 异常场景：
- 兜底策略：

### 后台配置依赖

仅记录会影响当前页面或 C 端流程的后台开关、运营配置、审核策略。没有则写“无”。

### 可沉淀知识提示

> 这里仅作为后续知识抽取提示，不创建正式知识关联。

- K1:
  - 类型：
  - 标题：
  - 结论：
  - 来源段落：
  - 不确定项：

### 不确定项

- UNKNOWN:

### 原文证据摘要

保留关键原文摘要或引用，便于人工审核清洗是否误伤原意。
```

## 10. LLM 清洗提示词要求

系统提示词要强调：

- 你是产品文档清洗助手，不是需求创造者。
- 允许改写、归并、重排结构，但必须保持原意。
- 禁止补充原文没有的信息。
- 对 API、后台配置、异常状态，如果原文没写，必须写“未提及”或“无”。
- 文档通常按页面编写，请优先识别页面边界。
- 同一页面下区分客户端交互、服务端/业务规则、状态异常、后台配置依赖。
- 后台通常独立，只有明确影响 C 端时才放入后台配置依赖。
- 输出必须是 Markdown cleanedText 和 JSON cleaningReport。

## 11. API 设计

### `POST /api/documents/[id]/clean`

手动触发清洗。

流程：

1. 读取文档最新版本。
2. 校验 `rawText` 存在。
3. 更新文档和版本状态为 `CLEANING`。
4. 调用 LLM 清洗。
5. 将结果暂存到 `cleanedText` 和 `cleaningReport`。
6. 状态更新为 `REVIEW_REQUIRED`。
7. 返回清洗结果供前端预览。

### `POST /api/documents/[id]/clean/confirm`

人工确认清洗结果有效。

流程：

1. 校验存在 `cleanedText`。
2. 将状态更新为 `CLEANED`。
3. 在 `cleaningReport` 中记录确认时间和确认动作。

### `POST /api/documents/[id]/clean/retry`

重新清洗。可以复用 `POST /clean`，前端只需二次确认“重新清洗会覆盖当前未确认或已确认的 cleanedText”。

## 12. UI 设计

文档上传弹窗：

- 文档名称
- 归属功能模块
- 系统/端
- 页面/场景
- 文件

文档卡片增加：

- 原文状态：是否已解析
- 清洗状态：未清洗 / 清洗中 / 待确认 / 已确认有效 / 清洗失败
- 操作按钮：解析、清洗文档、查看清洗结果、确认清洗、重新清洗、生成 Chunk

清洗结果预览：

- 左侧：清洗后文档
- 右侧：清洗报告
- 风险提示：`qualityFlags`、`uncertainItems`、`warnings`
- 操作：确认使用、重新清洗、放弃清洗结果

## 13. 后续流程衔接

本版本只保证 `cleanedText` 可用。后续流程可以按以下规则使用：

- 生成 Chunk 时，若文档版本状态为 `CLEANED` 且 `cleanedText` 非空，优先使用 `cleanedText`。
- 否则继续使用 `rawText`。
- 候选知识抽取、知识库更新、旧知识匹配等逻辑在后续流程中处理。

## 14. 验收标准

- 上传文档后可以手动触发清洗。
- 清洗过程会进入 `CLEANING` 状态。
- 清洗完成后进入 `REVIEW_REQUIRED`，不会自动变成有效文档。
- 用户确认后进入 `CLEANED`。
- `rawText` 保留不变，`cleanedText` 存储清洗后 Markdown。
- `cleaningReport.validDocument` 能标记清洗结果是否可作为有效文档。
- 清洗结果能按页面组织，并区分客户端交互、服务端/业务规则、状态异常、后台配置依赖。
- 原文未提及 API 或后台配置时，清洗结果不会编造。
- 后续 Chunk 流程可以优先使用 `cleanedText`，并能回退到 `rawText`。

## 15. 开发任务拆分建议

1. 后端：新增文档清洗 prompt 和 LLM 调用封装。
2. 后端：新增 `POST /api/documents/[id]/clean`。
3. 后端：新增清洗确认接口。
4. 后端：让 Chunk 生成优先读取已确认 `cleanedText`。
5. 前端：上传文档弹窗增加系统/端、页面/场景。
6. 前端：文档卡片展示清洗状态与操作入口。
7. 前端：清洗结果预览与确认界面。
8. 测试：补充清洗接口、状态流转、Chunk 输入回退用例。
