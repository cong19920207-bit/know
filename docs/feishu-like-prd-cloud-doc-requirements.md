# Knoa PRD 智能云文档需求文档

## 1. 背景

当前 Knoa 的 PRD 模块仍停留在“列表 + 创建/编辑弹窗 + Markdown 正文 textarea”的阶段。现有模型中，`PrdDocument` 只保存标题、版本号和关联需求，`PrdVersion.content` 是整段 `LongText`，前端 `Prds` 组件通过弹窗填写标题、正文和关联需求。这能保存 PRD，但不能承载真正的云文档体验，也难以继续接入 AI 辅助、评论协作、结构化内容和知识回写。

本需求的目标是把 PRD 从“静态 Markdown 字段”升级为“飞书云文档式的智能 PRD 工作台”：既能编辑结构化文档，又能嵌入代码、Markdown、Mermaid 图、标题 H1-H5、表格、任务、评论和版本；同时结合 Knoa 已有的需求分析、项目知识库、文档 Chunk 和候选知识流程，让 PRD 成为可追溯、可评审、可沉淀的产品交付文档。

说明：“100% 复刻飞书文档主要功能”在本项目中定义为“覆盖飞书云文档的核心使用模式和主要文档块能力”，不复制飞书品牌、UI 资产、专有交互细节或不可授权实现。

## 2. 调研结论

### 2.1 飞书云文档主要能力

基于飞书官方产品页和帮助中心，飞书云文档的核心不是单一富文本输入框，而是“多人实时协作的在线文档 + 可插入的结构化内容块 + 评论/任务/权限/版本的工作协同空间”。

主要能力包括：

- 在线文档：多人实时编辑，始终查看最新版。
- 协作互动：@ 同事、添加评论、插入任务列表。
- 结构化内容：标题、正文、列表、表格、引用、分割线、链接等基础块。
- 插入菜单：通过行首、悬浮加号、快捷键或 Markdown 语法插入特定块。
- 代码块：支持插入代码块、自动识别 70 多种编程语言、语法高亮、切换语言、一键自动换行。
- 画板：在文档中嵌入图形创作工具，用于流程图、规划图、示意图；可插入图形、图片、线条、图标、文本、便签，并支持移动/缩放画布。
- 思维导图：在文档中插入思维导图，利用画板能力用可视化方式梳理思路，并支持协同编辑。
- 任务和投票：文档事项可关联任务；投票可单选/多选、实名/匿名，并实时显示结果。
- 模板：常见文档场景可从模板创建，例如周报、会议纪要、项目方案等。
- 开放平台：飞书 Docx 文档 API 暴露了文档块相关页面，说明其文档能力在底层按块组织，而不是只保存一段纯文本。

### 2.2 云文档核心模式

Knoa 需要学习的是“云文档模式”，不是只学习某个控件：

1. **块化文档模型**
   文档由多个 block 组成，每个 block 有类型、内容、属性、顺序、父子关系和唯一 ID。标题、段落、代码、Mermaid、表格、任务、引用、图片、画板都应是 block。

2. **行级插入与转换**
   用户可以在任意行通过 `/` 菜单、悬浮加号、Markdown 快捷输入或工具栏插入块，也可以把已有段落转换为标题、代码块、引用、任务等。

3. **所见即所得与源码并存**
   普通用户需要 WYSIWYG 编辑；高级用户需要 Markdown 源码、代码块和 Mermaid 源码。两种模式必须能互相同步。

4. **结构导航**
   标题块自动生成大纲，支持点击跳转、折叠章节、定位评论和查看 PRD 完整性。

5. **协作评审**
   评论不是简单留言，而是锚定在 block 或选区上；任务可以分配负责人、截止时间和状态；版本可以回溯。

6. **对象嵌入**
   文档不是只有文本，还要能嵌入 Mermaid 图、画板、表格、需求卡片、知识引用、历史 PRD 引用和外部链接。

7. **权限与状态**
   至少需要在项目内区分草稿、评审中、已确认、已归档；后续再扩展查看、评论、编辑、管理等权限。

8. **AI 与知识闭环**
   Knoa 的差异化不在于“像飞书一样写字”，而是 PRD 能从需求分析、正式知识、文档 Chunk、候选知识和历史 PRD 中生成、校验和沉淀。

## 3. 产品目标

### 3.1 一句话目标

把 Knoa 的 PRD 模块升级为一个面向产品经理的智能云文档编辑器：支持飞书式主流文档编辑、结构化 PRD 内容、代码/Markdown/Mermaid/标题 H1-H5，并能从项目知识中生成和校验 PRD。

### 3.2 成功标准

- 用户创建 PRD 后进入完整文档编辑页，而不是只打开弹窗。
- PRD 可由多个 block 组成，并支持 H1-H5、段落、列表、任务、引用、表格、代码块、Markdown 块、Mermaid 图、分割线、链接、图片/附件占位、需求引用和知识引用。
- 用户可以通过 `/` 菜单、Markdown 快捷输入和工具栏插入或转换 block。
- 代码块至少支持语言选择、语法高亮、复制、自动换行。
- Mermaid 图至少支持源码编辑、实时预览、错误提示和重新渲染。
- PRD 自动生成大纲，并支持点击定位。
- PRD 支持版本快照、版本对比入口和恢复指定版本。
- PRD 支持 block/选区评论、评论状态和评审决议。
- AI 可基于关联需求、需求分析产物、正式知识和文档 Chunk 生成 PRD 初稿、补全章节、检查缺失项和输出验收标准。
- PRD 中的稳定结论可以抽取为候选知识，继续走人工确认入库流程。

## 4. 用户与场景

### 4.1 目标用户

- 产品经理：编写、评审、迭代 PRD。
- 研发负责人：查看需求边界、接口影响、验收标准和技术风险。
- 测试负责人：从 PRD 中提取验收点、异常流和回归范围。
- 设计师：查看流程、信息架构、原型说明和 Mermaid/画板图。
- 项目负责人：查看 PRD 状态、版本、评审结论和上线范围。

### 4.2 核心场景

- 从一个或多个需求分析产物一键创建 PRD。
- 在 PRD 中编写业务背景、目标、范围、用户流程、功能说明、规则、异常、指标、验收。
- 插入代码片段、接口示例、JSON Schema、SQL、Prompt 或配置。
- 插入 Mermaid 流程图、时序图、状态图或 ER 图。
- 使用 Markdown 快捷输入快速写标题、列表、代码块、引用和表格。
- 团队成员围绕某一段规则评论、提出修改建议并标记已解决。
- 产品经理发布新版本，并保留历史版本。
- AI 检查 PRD 是否缺少目标、范围、用户、规则、异常、指标、验收、监控或知识来源。
- 已确认 PRD 结论沉淀为候选知识，进入现有知识审核流程。

## 5. 功能需求

### 5.1 P0：云文档基础编辑

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-001 | 创建 PRD 后进入独立编辑页 | 点击“创建 PRD”后进入 `/prds/[id]` 或工作台内全屏编辑视图，不再只停留在弹窗 textarea |
| R-002 | 块化数据结构 | PRD 正文以 block 数组保存；每个 block 有 `id`、`type`、`content`、`attrs`、`order`、`parentId`、`createdAt`、`updatedAt` |
| R-003 | 基础文本块 | 支持 paragraph、heading、quote、divider、bulleted_list、ordered_list、todo、callout |
| R-004 | H1-H5 标题 | 用户可通过工具栏、快捷键或 Markdown 输入 `#` 到 `#####` 创建 H1-H5；标题进入大纲 |
| R-005 | Markdown 快捷输入 | 支持 `#`、`##`、`-`、`1.`、`>`、`---`、```、`[]` 或 `- [ ]` 等常用输入转换 |
| R-006 | Slash 菜单 | 输入 `/` 后弹出插入菜单，至少包含标题、正文、列表、任务、引用、代码块、Mermaid、表格、分割线、需求引用、知识引用 |
| R-007 | 悬浮工具栏 | 选中文本时展示加粗、斜体、删除线、行内代码、链接、颜色、评论入口 |
| R-008 | 行级操作 | 每个 block 支持拖拽排序、上方/下方插入、复制、删除、转换类型 |
| R-009 | 自动保存 | 编辑后 1-3 秒防抖自动保存；页面刷新后内容不丢失 |
| R-010 | 保存状态 | 顶部显示“已保存 / 保存中 / 保存失败”，失败时保留本地草稿并可重试 |

### 5.2 P0：代码、Markdown 与 Mermaid

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-011 | 代码块 | 支持选择语言、语法高亮、复制代码、自动换行开关、横向滚动 |
| R-012 | 代码语言 | P0 支持 JavaScript、TypeScript、Python、Java、Go、SQL、JSON、YAML、Markdown、Shell、Plain Text；后续扩展更多语言 |
| R-013 | Markdown 块 | 支持插入 Markdown 源码块，并提供预览模式；适合粘贴长段 Markdown |
| R-014 | Markdown 导入 | 粘贴 Markdown 时自动拆分为 block；无法识别的内容保留为 Markdown 块 |
| R-015 | Mermaid 块 | 支持 `flowchart`、`sequenceDiagram`、`stateDiagram-v2`、`erDiagram`、`journey`、`gantt` 的源码编辑与预览 |
| R-016 | Mermaid 错误提示 | Mermaid 语法错误时不丢源码，显示行列或渲染错误摘要 |
| R-017 | Mermaid 导出 | Mermaid 块支持复制源码、复制 SVG/PNG 占位能力，至少 P0 支持复制源码 |
| R-018 | PRD 模板内置 Mermaid | 用户从“流程类 PRD”“接口类 PRD”“AI 功能 PRD”模板创建时，自动带有流程图或时序图占位 |

### 5.3 P0：PRD 专属智能能力

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-019 | 从需求分析创建 PRD | 在需求分析产物中点击“生成 PRD 文档”，自动创建带结构目录的 PRD |
| R-020 | 知识来源引用 | PRD 内可插入正式知识、文档 Chunk、历史 PRD、需求分析产物作为引用块 |
| R-021 | AI 生成初稿 | AI 基于关联需求、需求分析、项目知识和文档 Chunk 生成结构化 PRD 初稿 |
| R-022 | AI 补全章节 | 对空章节或当前选区执行“补全/改写/总结/提炼验收标准” |
| R-023 | PRD 完整性检查 | 检查目标、范围、用户、流程、规则、异常、权限、数据、指标、验收、风险、监控是否缺失 |
| R-024 | 冲突提示 | 如果 PRD 内容与已有正式知识或历史 PRD 冲突，提示来源、冲突点和处理建议 |
| R-025 | 候选知识抽取 | 已确认 PRD 可抽取候选知识，并复用现有候选知识审核流程 |

### 5.4 P1：协作评审

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-026 | 评论锚点 | 支持对 block 或文本选区添加评论 |
| R-027 | 评论状态 | 评论支持 open、resolved、reopened，并记录处理人和时间 |
| R-028 | 评审任务 | 评论或任务块可指定负责人、截止日期和状态 |
| R-029 | 评审视图 | PRD 右侧展示未解决评论、待确认项、缺失项和冲突项 |
| R-030 | 提及能力 | 支持 `@` 项目成员或角色占位；本地单用户阶段可先保存文本提及 |

### 5.5 P1：版本与发布

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-031 | 自动草稿版本 | 自动保存不增加正式版本号 |
| R-032 | 手动发布版本 | 用户点击“发布版本”后生成 `PrdVersion` 快照并递增版本 |
| R-033 | 版本说明 | 发布版本时填写更新说明 |
| R-034 | 版本对比 | 支持选择两个版本查看新增、删除、修改的 block |
| R-035 | 恢复版本 | 用户可从历史版本恢复为当前草稿，再手动发布 |

### 5.6 P1：模板与结构

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-036 | 标准 PRD 模板 | 包含背景、目标、范围、用户、流程、功能、规则、异常、数据、埋点、验收、风险 |
| R-037 | LLM PRD 模板 | 在标准模板基础上增加模型任务、输入输出、Prompt、RAG、评估集、安全、人工确认、监控 |
| R-038 | 接口/技术协作模板 | 包含接口示例、JSON Schema、错误码、幂等、权限、回滚 |
| R-039 | 章节折叠 | 标题下方内容可折叠，折叠状态本地保存 |
| R-040 | 大纲导航 | 右侧或左侧展示标题层级，点击可跳转 |

### 5.7 P2：更接近飞书的增强能力

| 编号 | 需求 | 验收标准 |
| --- | --- | --- |
| R-041 | 表格高级编辑 | 支持增删行列、单元格类型、复制粘贴表格 |
| R-042 | 画板占位 | 插入画板 block，P2 可先支持 Excalidraw/白板组件或图片占位 |
| R-043 | 思维导图 | 插入思维导图 block，支持节点增删、拖拽、展开收起 |
| R-044 | 投票块 | 支持单选/多选、匿名/实名配置和结果统计 |
| R-045 | 权限角色 | 项目内支持查看、评论、编辑、管理四类权限 |
| R-046 | 实时协同 | 多人同时编辑、光标、在线状态、冲突合并；可基于 Yjs/CRDT 评估 |
| R-047 | 导入导出 | 支持 Markdown 导入导出，后续支持 DOCX/PDF 导出 |
| R-048 | 外部嵌入 | 支持链接预览、Figma/墨刀/接口文档等外部资源卡片 |

## 6. 信息架构与页面

### 6.1 PRD 列表页

保留现有 PRD 列表，但调整为文档入口：

- 标题、状态、版本、关联需求、负责人、未解决评论数、更新时间。
- 操作：新建、打开、复制、删除、发布状态筛选。
- 新建时不再要求用户在弹窗里写完整正文；只选择模板、关联需求和初始生成方式。

### 6.2 PRD 编辑页

页面布局：

- 顶部栏：返回、文档标题、状态、保存状态、发布版本、AI 操作、更多。
- 左侧：大纲、PRD 完整性、关联需求/知识来源。
- 中间：块化编辑器。
- 右侧：评论、待确认项、AI 检查结果、版本历史。
- 底部/浮层：Slash 菜单、选区工具栏、块操作菜单。

### 6.3 创建 PRD 流程

1. 用户点击“创建 PRD”。
2. 选择创建方式：
   - 空白 PRD。
   - 从模板创建。
   - 从需求分析生成。
   - 从已有 PRD 复制。
3. 选择关联需求和模板。
4. 进入编辑页。
5. 如果选择 AI 生成，则先展示“待确认初稿”，用户确认后写入 block。

## 7. 数据模型建议

### 7.1 保留模型

继续保留：

- `PrdDocument`：PRD 文档主表。
- `PrdVersion`：正式版本快照。
- `PrdRequirement`：PRD 与需求的关联。

### 7.2 新增模型

建议新增：

```prisma
model PrdBlock {
  id          String   @id @default(cuid())
  prdId       String
  parentId    String?
  type        String
  content     Json
  attrs       Json?
  sortOrder   Int
  createdBy   String   @default("local-user")
  updatedBy   String   @default("local-user")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  prd         PrdDocument @relation(fields: [prdId], references: [id], onDelete: Cascade)

  @@index([prdId, parentId, sortOrder])
}

model PrdComment {
  id          String   @id @default(cuid())
  prdId       String
  blockId     String?
  range       Json?
  content     String   @db.Text
  status      String   @default("OPEN")
  createdBy   String   @default("local-user")
  resolvedBy  String?
  resolvedAt  DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  prd         PrdDocument @relation(fields: [prdId], references: [id], onDelete: Cascade)

  @@index([prdId, status])
  @@index([blockId])
}

model PrdSourceRef {
  id          String   @id @default(cuid())
  prdId       String
  blockId     String?
  sourceType  String
  sourceId    String
  title       String
  excerpt     String?  @db.Text
  createdAt   DateTime @default(now())

  prd         PrdDocument @relation(fields: [prdId], references: [id], onDelete: Cascade)

  @@index([prdId, sourceType])
  @@index([blockId])
}
```

### 7.3 `PrdVersion` 调整

`PrdVersion.content` 可继续保留 Markdown 快照，新增：

- `blocksSnapshot Json`：正式版本的 block 快照。
- `summary String?`：版本说明。
- `sourceSnapshot Json?`：当时引用的知识/文档来源。

这样既保留现有 Markdown 版本兼容性，又能支持块级版本对比。

## 8. Block 类型清单

P0 必须支持：

| 类型 | 用途 | 关键字段 |
| --- | --- | --- |
| `paragraph` | 普通正文 | text、marks |
| `heading` | H1-H5 | level、text、folded |
| `quote` | 引用 | text |
| `callout` | 提示/风险/待确认 | emoji、tone、text |
| `bulleted_list` | 无序列表 | items |
| `ordered_list` | 有序列表 | items |
| `todo` | 任务列表 | checked、text、assignee、dueDate |
| `table` | 表格 | rows、columns、cells |
| `code` | 代码块 | language、code、wrap |
| `markdown` | Markdown 源码块 | source、preview |
| `mermaid` | Mermaid 图 | source、diagramType、renderStatus |
| `divider` | 分割线 | 无 |
| `link_preview` | 链接卡片 | url、title、description |
| `requirement_ref` | 需求引用 | requirementId、title、status |
| `knowledge_ref` | 知识引用 | knowledgeId/chunkId、title、excerpt |

P1/P2 再支持：

- `image`
- `file`
- `board`
- `mindmap`
- `vote`
- `embed`

## 9. AI 能力设计

### 9.1 生成 PRD 初稿

输入：

- 关联需求。
- 需求分析 artifacts。
- 项目正式知识。
- 文档 Chunk。
- 历史 PRD。
- 用户选择的模板。

输出：

- 结构化 blocks，而不是一整段 Markdown。
- 每个关键结论附带来源引用或标记为 AI 假设。
- Mermaid 图可以作为 `mermaid` block 输出。
- 未能确定的信息输出为 `callout` 待确认块。

### 9.2 PRD 完整性检查

检查维度：

- 用户和场景是否明确。
- 业务目标和成功指标是否明确。
- 范围和非范围是否明确。
- 流程是否完整。
- 权限、状态、数据口径、异常处理是否完整。
- 验收标准是否可测试。
- 是否存在与正式知识冲突的表述。
- 是否有 AI 假设未确认。
- LLM 项目是否包含模型行为、评估集、安全、人工确认和监控。

### 9.3 知识回写

PRD 发布后可执行“抽取候选知识”：

- 只抽取已确认章节。
- 每条候选知识必须保留 PRD、版本、blockId、引用来源。
- 不直接写正式知识库，继续进入候选知识审核。

## 10. 非功能需求

- 性能：1000 个 block 的 PRD 首屏打开不超过 2 秒；编辑输入延迟低于 80ms。
- 可靠性：自动保存失败时不得丢失本地编辑内容。
- 可追溯：AI 生成和修改必须记录输入来源、模型、提示版本和输出。
- 兼容性：旧 PRD 的 `content` 可以自动转成 Markdown block 或全文 Markdown block。
- 安全：Mermaid 和 Markdown 渲染必须防 XSS；外链预览不得执行任意脚本。
- 可维护：编辑器 block schema 要版本化，便于后续迁移。

## 11. 实施阶段

### Phase 1：可用的智能 PRD 编辑器

- 独立 PRD 编辑页。
- block 存储模型。
- H1-H5、段落、列表、任务、引用、表格、代码、Markdown、Mermaid。
- Slash 菜单、Markdown 快捷输入、自动保存。
- 大纲导航。
- 从需求分析生成 PRD 初稿。

### Phase 2：评审与版本

- 评论锚点。
- 未解决评论面板。
- 手动发布版本、版本说明、版本历史。
- PRD 完整性检查。
- 冲突检测。
- 候选知识抽取。

### Phase 3：接近飞书完整云文档体验

- 画板/思维导图/投票/外部嵌入。
- 表格高级编辑。
- 项目内权限角色。
- 实时协同编辑。
- Markdown/DOCX/PDF 导入导出。

## 12. 当前代码差距

当前实现与目标能力的差距：

- `src/app/workbench.tsx` 的 `Prds` 组件只有列表和弹窗，缺少编辑页、编辑器布局、大纲、评论、版本侧栏。
- `src/app/api/projects/[projectId]/prds/route.ts` 只接收 `title`、`content`、`requirementIds`，无法保存 block。
- `src/app/api/prds/[id]/route.ts` 以整段 content 创建新版本，无法自动保存草稿、保存 block、评论或来源引用。
- `prisma/schema.prisma` 中 `PrdVersion.content` 是单字段 LongText，无法支持块级编辑、块级评论、块级引用和结构化版本对比。
- 现有 Markdown 预览样式主要服务需求分析 artifacts，可以复用一部分，但不足以支撑 PRD 云文档编辑器。

## 13. 验收用例

1. 用户创建空白 PRD，进入编辑页，输入 `# 背景` 后自动生成 H1，并在大纲出现“背景”。
2. 用户输入 `/代码块`，插入代码块，选择 TypeScript，粘贴代码后高亮展示，点击复制可复制源码。
3. 用户输入三引号代码围栏后自动转换为代码块。
4. 用户输入 `/Mermaid`，插入 Mermaid block，粘贴 `flowchart TD` 图，预览区正确渲染。
5. Mermaid 源码错误时，页面提示错误且源码不丢失。
6. 用户从需求分析点击“生成 PRD”，系统创建包含标题、背景、目标、范围、流程、功能、规则、验收的结构化 PRD。
7. PRD 中每个 AI 生成的重要结论显示来源引用或“待确认”标记。
8. 用户对某一条业务规则添加评论，右侧评论面板出现该评论，解决后状态变为 resolved。
9. 用户发布 v2，历史版本中出现 v2，并保留版本说明。
10. 用户执行完整性检查，系统列出缺失章节、冲突知识和待确认假设。
11. 已确认 PRD 执行候选知识抽取，候选知识保留 PRD 版本和 block 来源。

## 14. 调研来源

- 飞书云文档产品页：<https://www.feishu.cn/product/docs>
- 飞书帮助中心：在文档中插入代码块：<https://www.feishu.cn/hc/zh-CN/articles/603012886054-%E5%9C%A8%E6%96%87%E6%A1%A3%E4%B8%AD%E6%8F%92%E5%85%A5%E4%BB%A3%E7%A0%81%E5%9D%97>
- 飞书帮助中心：编辑画板：<https://www.feishu.cn/hc/zh-CN/articles/725144504032-%E5%9C%A8%E6%96%87%E6%A1%A3%E4%B8%AD%E6%8F%92%E5%85%A5%E7%94%BB%E6%9D%BF>
- 飞书帮助中心：在文档中插入思维导图：<https://www.feishu.cn/hc/zh-CN/articles/208000775550-%E5%9C%A8%E6%96%87%E6%A1%A3%E4%B8%AD%E7%BC%96%E8%BE%91%E6%80%9D%E7%BB%B4%E5%AF%BC%E5%9B%BE>
- 飞书开放平台 Docx 文档块 API 页面：<https://open.feishu.cn/document/server-docs/docs/docs/docx-v1/document-block/list>
- 飞书开放平台创建文档块 API 页面：<https://open.feishu.cn/document/server-docs/docs/docs/docx-v1/block/create>
- Mermaid 官方文档：<https://mermaid.js.org/intro/>
