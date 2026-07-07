# PRD 智能云文档 Vibe Coding 技术步骤拆解

本文把 `docs/feishu-like-prd-cloud-doc-requirements.md` 拆成最小可执行工程单元。每个步骤都应能单独交给一次 Vibe Coding 执行，完成后跑最小验证，再进入下一步。

执行原则：

- 一次只做一个步骤，不跨阶段抢做。
- 每步完成后必须能启动项目或至少通过静态检查。
- 先保证旧 PRD 可用，再逐步替换为块化编辑器。
- P0 先做“本地单用户可用”，实时协同、复杂权限、画板和思维导图放到后续。
- 新能力优先复用当前 Next.js App Router、Prisma、现有 `api()` 调用风格和 `workbench.tsx` 的 UI 风格。

## 0. 当前事实

- PRD 入口在 `src/app/workbench.tsx` 的 `Prds` 组件。
- PRD 创建 API 在 `src/app/api/projects/[projectId]/prds/route.ts`。
- PRD 详情/更新/删除 API 在 `src/app/api/prds/[id]/route.ts`。
- PRD 数据模型在 `prisma/schema.prisma`：`PrdDocument`、`PrdVersion`、`PrdRequirement`。
- 当前正文是 `PrdVersion.content: LongText`，不是 block。
- 现有 Markdown 预览能力在 `workbench.tsx` 和 `.markdown-preview` CSS 中，可以被早期预览复用。

## 1. Phase A：安全地铺底座

### A-001 修复 PRD API 中文字符串和基础类型错误

目标：确保现有 PRD API 可以正常编译和返回清晰错误。

改动：

- 检查 `src/app/api/prds/[id]/route.ts`。
- 修复损坏的中文错误字符串和引号。
- 确保 `GET/PATCH/DELETE` 都能被 TypeScript 解析。

验收：

- `npm run lint` 不因为该文件报语法错误。
- 请求不存在的 PRD 时返回 `PRD 不存在`。

### A-002 给 PRD 文档增加状态字段

目标：让 PRD 有草稿、评审中、已确认、已归档等状态，为后续编辑页和发布流程做准备。

改动：

- 在 `prisma/schema.prisma` 中新增 enum `PrdStatus`。
- 给 `PrdDocument` 增加 `status PrdStatus @default(DRAFT)`。
- 新增 migration。
- API 返回时包含 `status`。

验收：

- 新建 PRD 默认 `DRAFT`。
- PRD 列表可以读取 `status`。

### A-003 增加 PRD Block 数据表

目标：为块化正文创建最小数据结构。

改动：

- 在 `prisma/schema.prisma` 新增 `PrdBlock`。
- 字段：`id`、`prdId`、`parentId`、`type`、`content Json`、`attrs Json?`、`sortOrder Int`、`createdBy`、`updatedBy`、`createdAt`、`updatedAt`。
- 在 `PrdDocument` 增加 `blocks PrdBlock[]` relation。
- 新增 migration。

验收：

- `prisma generate` 成功。
- 数据库中存在 `PrdBlock` 表。

### A-004 增加 PRD Block 类型定义文件

目标：让前后端共享 block 类型，避免散落字符串。

改动：

- 新建 `src/lib/prd-blocks.ts`。
- 定义 `PrdBlockType`、`PrdBlockContent`、`PrdBlockDto`。
- 定义 P0 block 类型常量：`paragraph`、`heading`、`quote`、`callout`、`bulleted_list`、`ordered_list`、`todo`、`table`、`code`、`markdown`、`mermaid`、`divider`、`requirement_ref`、`knowledge_ref`。
- 提供 `createDefaultBlock(type)`。

验收：

- 任意 API 或组件可从 `@/lib/prd-blocks` 导入类型。
- `createDefaultBlock("paragraph")` 返回合法 block content。

### A-005 增加旧 content 到 block 的转换函数

目标：兼容旧 PRD，不让已有 `PrdVersion.content` 失效。

改动：

- 在 `src/lib/prd-blocks.ts` 增加 `markdownToInitialBlocks(markdown: string)`。
- P0 转换规则：
  - `#` 到 `#####` 转 heading。
  - 空行跳过。
  - 普通行转 paragraph。
  - fenced code 转 code 或 mermaid。
- 增加 `blocksToMarkdown(blocks)`。

验收：

- 输入 `# 标题\n正文` 能得到 heading + paragraph。
- 输入 mermaid fenced code 能得到 `mermaid` block。

## 2. Phase B：后端 API 最小闭环

### B-001 PRD 创建时初始化 blocks

目标：新建 PRD 时同时生成第一批 blocks。

改动：

- 修改 `src/app/api/projects/[projectId]/prds/route.ts` 的 `POST`。
- 如果 body 带 `blocks`，写入 `PrdBlock`。
- 如果 body 只有 `content`，用 `markdownToInitialBlocks` 生成 blocks。
- 如果两者都没有，创建一个空 paragraph block。
- 继续创建 `PrdVersion`，保持旧接口兼容。

验收：

- 旧弹窗创建 PRD 后，数据库中有至少 1 个 `PrdBlock`。
- 旧列表仍能显示正文摘要。

### B-002 PRD 详情 API 返回 blocks

目标：编辑页一次拿到文档、版本、关联需求和 blocks。

改动：

- 修改 `src/app/api/prds/[id]/route.ts` 的 `GET`。
- include `blocks`，按 `sortOrder asc`。
- 如果旧 PRD 没有 blocks，则从最新 version content 生成 blocks 并写入。

验收：

- GET `/api/prds/[id]` 返回 `blocks`。
- 旧 PRD 首次打开后自动补齐 blocks。

### B-003 增加 blocks 批量保存 API

目标：支持编辑器自动保存全部 blocks。

改动：

- 新建 `src/app/api/prds/[id]/blocks/route.ts`。
- `PUT` 接收 `blocks` 数组。
- 校验 block 类型、content、sortOrder。
- 使用 transaction 删除旧 blocks 并批量创建新 blocks。
- 返回保存后的 blocks。

验收：

- PUT 后再次 GET PRD，blocks 顺序和内容保持一致。
- 非法 type 返回 400。

### B-004 增加单 block 更新 API

目标：为后续更细粒度自动保存预留接口。

改动：

- 新建 `src/app/api/prds/[id]/blocks/[blockId]/route.ts`。
- `PATCH` 支持更新 `type`、`content`、`attrs`、`sortOrder`、`parentId`。
- `DELETE` 删除单个 block。

验收：

- 修改一个 block 不影响其他 block。
- 删除最后一个 block 后，服务端自动保留一个空 paragraph，避免空文档不可编辑。

### B-005 发布版本时生成 Markdown 快照

目标：正式版本继续兼容 Markdown 快照。

改动：

- 修改 `src/app/api/prds/[id]/route.ts` 的 `PATCH`。
- 如果 body action 为 `publish`，从当前 blocks 生成 Markdown，创建新的 `PrdVersion`。
- 可先不做 `blocksSnapshot` 字段，后续步骤再补。

验收：

- 点击发布 API 后 `currentVersion + 1`。
- 最新 `PrdVersion.content` 是当前 blocks 转出的 Markdown。

## 3. Phase C：PRD 编辑页骨架

### C-001 新建 PRD 编辑页面路由

目标：创建独立页面承载云文档编辑器。

改动：

- 新建 `src/app/prds/[id]/page.tsx`。
- 页面加载 `/api/prds/[id]`。
- 渲染标题、保存状态占位、返回工作台按钮、blocks 只读列表。

验收：

- 打开 `/prds/{id}` 能看到 PRD 标题和 blocks。
- 不影响原工作台首页。

### C-002 PRD 列表打开编辑页

目标：把 PRD 列表从弹窗编辑转向文档页。

改动：

- 修改 `src/app/workbench.tsx` 的 `Prds`。
- 表格操作新增“打开文档”按钮，跳转 `/prds/${id}`。
- 暂时保留旧“编辑”弹窗，作为 fallback。

验收：

- 点击“打开文档”进入编辑页。
- 旧创建和编辑流程仍可用。

### C-003 创建 PRD 后进入编辑页

目标：创建后不再停留在弹窗。

改动：

- 修改 `Prds.submit`。
- 创建 PRD 成功后读取返回的 `id`，跳转 `/prds/${id}`。
- 编辑旧版本保存仍关闭弹窗即可。

验收：

- 新建 PRD 后自动进入文档页。

### C-004 编辑页基础布局

目标：搭出飞书式文档工作台的基本空间。

改动：

- 编辑页分为顶部栏、左侧大纲、中间文档、右侧面板。
- 新增 CSS：`.prd-doc-page`、`.prd-doc-topbar`、`.prd-doc-outline`、`.prd-doc-editor`、`.prd-doc-sidebar`。
- 右侧先显示“评论/检查/版本占位”。

验收：

- 桌面端三栏布局正常。
- 移动端降级为单栏，不重叠。

### C-005 大纲只读生成

目标：从 heading blocks 自动生成大纲。

改动：

- 在编辑页基于 `blocks.filter(type === "heading")` 生成 outline。
- 点击大纲项滚动到对应 block。

验收：

- H1-H5 都显示层级缩进。
- 点击能定位到 block。

## 4. Phase D：最小可编辑 Block 编辑器

### D-001 新建 BlockEditor 组件

目标：把编辑器从页面中拆出来。

改动：

- 新建 `src/app/prds/[id]/block-editor.tsx` 或 `src/components/prd/block-editor.tsx`。
- props：`blocks`、`onChange`。
- 先渲染 paragraph 和 heading 的 textarea/input。

验收：

- 修改文字能更新本地 state。

### D-002 支持 paragraph 编辑

目标：普通正文可编辑。

改动：

- paragraph block 使用 textarea。
- Enter 暂不拆 block，先保存文本。
- 空文本允许存在。

验收：

- 输入正文后自动保存或手动保存可持久化。

### D-003 支持 heading H1-H5 编辑

目标：标题块可编辑级别和文本。

改动：

- heading block 显示 level 下拉或小型工具条。
- H1-H5 对应不同字号样式。
- 大纲随文本变化更新。

验收：

- 可把 H2 改成 H4。
- 文本修改后大纲同步。

### D-004 增加“新增 block”按钮

目标：用户能继续写文档。

改动：

- 每个 block 下方提供轻量“+”按钮。
- 点击插入 paragraph block。
- sortOrder 重新计算。

验收：

- 任意位置可插入新 paragraph。

### D-005 增加 block 删除

目标：用户能移除不需要的 block。

改动：

- 每个 block hover 或右侧显示删除按钮。
- 删除后至少保留一个空 paragraph。

验收：

- 删除 block 后自动保存。
- 删除最后一个 block 后仍能继续编辑。

### D-006 增加 block 上移/下移

目标：先用按钮实现排序，拖拽后续再做。

改动：

- 每个 block 显示上移/下移按钮。
- 更新数组顺序和 sortOrder。

验收：

- 刷新后顺序保持。

### D-007 防抖自动保存

目标：编辑不用手动保存。

改动：

- 编辑页监听 blocks 变化。
- 800-1500ms debounce 调用 `PUT /api/prds/[id]/blocks`。
- 顶部显示保存状态。

验收：

- 输入后显示“保存中”，成功后显示“已保存”。
- 断网/失败时显示“保存失败”。

### D-008 本地草稿保护

目标：保存失败不丢数据。

改动：

- 保存失败时把 blocks 写入 `localStorage`。
- 页面加载时如果本地草稿更新时间晚于服务端，提示恢复。

验收：

- 模拟保存失败后刷新，能恢复未保存内容。

## 5. Phase E：P0 基础块类型

### E-001 支持 quote block

目标：引用块可插入可编辑。

改动：

- `createDefaultBlock("quote")`。
- block editor 渲染 quote textarea。
- block 类型转换菜单支持 paragraph <-> quote。

验收：

- 引用块保存后刷新仍为引用样式。

### E-002 支持 callout block

目标：支持提示、风险、待确认。

改动：

- callout content：`tone`、`emoji`、`text`。
- UI 提供 tone 选择：info、warning、risk、todo。

验收：

- 不同 tone 有不同轻量样式。

### E-003 支持 todo block

目标：实现任务列表最小版本。

改动：

- todo content：`checked`、`text`、`assignee?`、`dueDate?`。
- UI 显示 checkbox + input。

验收：

- 勾选状态保存后刷新保持。

### E-004 支持 divider block

目标：支持分割线。

改动：

- divider block 渲染 hr。
- 支持删除和上下移动。

验收：

- 插入分割线后刷新保持。

### E-005 支持 bulleted_list block

目标：无序列表可编辑。

改动：

- content：`items: string[]`。
- UI 每个 item 一个 input/textarea。
- 支持添加、删除 item。

验收：

- 列表项增删保存正常。

### E-006 支持 ordered_list block

目标：有序列表可编辑。

改动：

- 与 bulleted_list 类似，渲染数字。

验收：

- 列表项顺序保存正常。

### E-007 支持 table block 最小版本

目标：PRD 可以写基本表格。

改动：

- content：`rows: string[][]`。
- 默认 3 列 3 行。
- 支持编辑单元格。
- P0 可先不做增删行列。

验收：

- 表格内容保存后刷新保持。

## 6. Phase F：Slash 菜单和 Markdown 快捷输入

### F-001 增加 block 类型转换菜单

目标：不用删除重建即可换类型。

改动：

- 每个 block 左侧或顶部显示类型按钮。
- 可转换为 paragraph、heading、quote、callout、todo、code、markdown、mermaid、divider。

验收：

- paragraph 转 heading 后内容尽量保留。

### F-002 增加 Slash 菜单 UI

目标：输入 `/` 时弹出插入菜单。

改动：

- 在 paragraph 空文本或光标处输入 `/` 时显示菜单。
- 菜单项：正文、标题 1-5、引用、提示、任务、代码、Markdown、Mermaid、表格、分割线。
- 点击菜单项替换当前 block 类型。

验收：

- 输入 `/` 后可选择“代码块”并转为 code block。

### F-003 支持 Markdown 标题快捷输入

目标：`# ` 到 `##### ` 自动转 heading。

改动：

- paragraph 输入匹配 `/^(#{1,5})\\s$/` 时转 heading。
- level 等于 `#` 数量。

验收：

- 输入 `### ` 后变成 H3。

### F-004 支持列表快捷输入

目标：`- `、`1. `、`- [ ] ` 自动转列表/任务。

改动：

- paragraph 匹配 `- ` 转 bulleted_list。
- 匹配 `1. ` 转 ordered_list。
- 匹配 `- [ ] ` 转 todo。

验收：

- 三种快捷输入都能转换并保存。

### F-005 支持代码围栏快捷输入

目标：三反引号自动转 code 或 mermaid。

改动：

- paragraph 输入 ``` 或 ```ts 转 code。
- 输入 ```mermaid 转 mermaid。

验收：

- 输入 ```mermaid 后出现 Mermaid 编辑块。

## 7. Phase G：代码块

### G-001 渲染 code block 编辑 UI

目标：支持代码块源码编辑。

改动：

- code content：`language`、`code`、`wrap`。
- UI：语言 select、自动换行 checkbox、复制按钮、textarea。

验收：

- 语言、源码、wrap 保存后刷新保持。

### G-002 代码块只读预览样式

目标：代码块看起来像文档里的代码。

改动：

- 保存 textarea 下方或切换按钮显示 `<pre><code>` 预览。
- CSS 控制横向滚动和 wrap。

验收：

- 长代码在 wrap off 时横向滚动，wrap on 时换行。

### G-003 引入轻量语法高亮

目标：代码块有基本高亮。

改动：

- 评估并安装 `highlight.js` 或 `shiki`。
- P0 建议 `highlight.js`，接入成本较低。
- 支持 JS/TS/Python/Java/Go/SQL/JSON/YAML/Shell/Markdown。

验收：

- TypeScript 和 JSON 至少能高亮。

### G-004 复制代码

目标：代码块可一键复制。

改动：

- 点击复制按钮调用 Clipboard API。
- 成功后显示短暂“已复制”。

验收：

- 粘贴结果和源码一致。

## 8. Phase H：Markdown 块和导入

### H-001 渲染 markdown block

目标：长 Markdown 可以作为源码块编辑。

改动：

- markdown content：`source`、`preview`。
- UI：源码 textarea + 预览切换。
- 预览可复用现有 markdown preview renderer。

验收：

- Markdown 源码保存后刷新保持。

### H-002 抽出 MarkdownPreview 组件

目标：复用现有预览逻辑。

改动：

- 从 `workbench.tsx` 抽出当前 Markdown 预览函数到独立组件。
- 保持需求分析页面预览不回退。

验收：

- 需求分析 artifact 预览仍正常。
- PRD Markdown block 可用同一组件预览。

### H-003 粘贴 Markdown 自动拆 block

目标：从外部粘贴 Markdown 时变成文档块。

改动：

- 在编辑器 paste 事件中识别多行 Markdown。
- 调用 `markdownToInitialBlocks`。
- 替换当前 block 或插入到当前 block 后。

验收：

- 粘贴 `# 标题\n正文\n```js` 能拆成 heading、paragraph、code。

### H-004 Markdown 导出当前 PRD

目标：先支持复制/下载 Markdown。

改动：

- 顶部更多菜单增加“复制 Markdown”。
- 调用 `blocksToMarkdown`。

验收：

- 复制结果包含标题、列表、代码围栏和 Mermaid 围栏。

## 9. Phase I：Mermaid 图

### I-001 渲染 mermaid block 编辑 UI

目标：支持 Mermaid 源码编辑。

改动：

- mermaid content：`source`、`diagramType`。
- UI：diagram type select、源码 textarea、预览区域。

验收：

- Mermaid 源码保存后刷新保持。

### I-002 安装并接入 Mermaid

目标：源码能渲染为图。

改动：

- 安装 `mermaid`。
- 在客户端组件中动态 import，避免 SSR 问题。
- 渲染 SVG 到预览区。

验收：

- `flowchart TD; A-->B;` 正确渲染。

### I-003 Mermaid 错误提示

目标：语法错时不丢源码。

改动：

- 捕获 mermaid render error。
- 预览区显示错误摘要。

验收：

- 输入错误语法后显示错误，textarea 内容不变。

### I-004 Mermaid 复制源码

目标：Mermaid block 可复用。

改动：

- 增加复制源码按钮。

验收：

- 复制内容与 source 一致。

## 10. Phase J：来源引用块

### J-001 支持 requirement_ref block

目标：PRD 内嵌需求卡片。

改动：

- requirement_ref content：`requirementId`、`title`、`status`。
- 编辑器渲染为引用卡片。
- 初期只读，不做选择器。

验收：

- 从已有关联需求创建引用 block 后显示需求标题。

### J-002 增加需求引用插入器

目标：用户能从关联需求插入引用。

改动：

- Slash 菜单“需求引用”打开小弹窗。
- 读取 PRD 的 `requirementLinks`。
- 选择后插入 requirement_ref block。

验收：

- 插入后刷新仍显示引用。

### J-003 支持 knowledge_ref block

目标：PRD 可引用正式知识或文档 Chunk。

改动：

- knowledge_ref content：`sourceType`、`sourceId`、`title`、`excerpt`。
- 先只支持手动粘贴 title/excerpt。

验收：

- 知识引用块显示标题和摘要。

### J-004 接入项目知识搜索作为引用来源

目标：引用块真正接入 Knoa 知识库。

改动：

- 在插入知识引用弹窗中调用现有项目搜索 API。
- 选择结果后插入 knowledge_ref。

验收：

- 能搜索当前项目知识并插入引用。

## 11. Phase K：模板和创建流程

### K-001 定义 PRD 模板 blocks

目标：创建 PRD 不再是空 textarea。

改动：

- 在 `src/lib/prd-templates.ts` 定义模板。
- 模板：空白、标准 PRD、LLM PRD、接口协作 PRD。
- 每个模板返回 blocks。

验收：

- 单元调用模板函数能得到合法 blocks。

### K-002 新建 PRD 弹窗改为选择模板

目标：创建入口变成文档创建向导。

改动：

- 修改 `Prds` 的创建弹窗。
- 字段：标题、模板、关联需求。
- 正文 textarea 降级为“初始说明”可选。

验收：

- 选择标准 PRD 后创建，编辑页有完整章节。

### K-003 创建 API 支持 templateKey

目标：服务端也能按模板创建 blocks。

改动：

- `POST /api/projects/[projectId]/prds` 支持 `templateKey`。
- 使用 `createPrdTemplateBlocks(templateKey)`。

验收：

- 通过 API 传 templateKey 可创建对应 blocks。

### K-004 PRD 列表展示状态和评论占位

目标：让列表更像文档管理页。

改动：

- 表格增加状态列。
- 增加“未解决评论”列占位，先显示 0。

验收：

- 列表信息不挤压，移动端不重叠。

## 12. Phase L：AI 生成 PRD 初稿

### L-001 定义 AI 输出 block schema

目标：让 AI 输出结构化 blocks。

改动：

- 在 `src/lib/prd-blocks.ts` 或新文件中定义 Zod schema。
- 校验 AI 输出 blocks。

验收：

- 非法 AI 输出被拒绝并返回错误。

### L-002 增加生成 PRD 初稿 API

目标：基于关联需求和项目知识生成 blocks。

改动：

- 新建 `src/app/api/prds/[id]/generate/route.ts`。
- 读取 PRD、关联需求、需求分析 artifacts、项目知识/搜索结果。
- 调用现有 `llm.ts`。
- 返回候选 blocks，不直接覆盖。

验收：

- API 返回结构化 blocks。
- AI 失败时有明确错误。

### L-003 编辑页增加“AI 生成初稿”

目标：用户可以从空白文档生成。

改动：

- 顶部栏增加按钮。
- 调用 generate API。
- 显示预览确认弹窗。
- 用户确认后替换当前 blocks。

验收：

- 空白 PRD 可一键生成章节。

### L-004 AI 生成来源标记

目标：生成内容可追溯。

改动：

- AI blocks 的 `attrs` 中写入 `sourceRefs` 或 `aiGenerated: true`。
- 引用来源以 knowledge_ref 或 callout 展示。

验收：

- AI 生成的重要段落能看到来源或待确认标记。

## 13. Phase M：完整性检查和冲突提示

### M-001 本地完整性检查

目标：不依赖 AI 也能做基础检查。

改动：

- 新建 `src/lib/prd-readiness.ts`。
- 检查是否包含背景、目标、范围、流程、功能、验收等 heading。
- 返回缺失项列表。

验收：

- 标准 PRD 模板检查通过大部分项。
- 空白 PRD 显示缺失项。

### M-002 编辑页右侧显示完整性检查

目标：右侧面板有可行动反馈。

改动：

- 右侧面板增加“完整性”区域。
- 显示缺失项和通过项。

验收：

- 修改标题后检查结果实时变化。

### M-003 AI 完整性检查 API

目标：让 AI 帮忙发现缺失、矛盾和风险。

改动：

- 新建 `src/app/api/prds/[id]/review/route.ts`。
- 输入当前 blocks markdown、来源、项目知识。
- 输出 issues：type、severity、blockId、message、suggestion。

验收：

- API 能返回问题列表。

### M-004 右侧显示 AI 检查结果

目标：用户可看到 AI 评审意见。

改动：

- 编辑页“检查 PRD”按钮。
- 右侧按严重级别显示 issues。
- 点击 issue 滚动到 block。

验收：

- 检查结果可定位到对应 block。

## 14. Phase N：评论评审

### N-001 新增 PrdComment 模型

目标：支持 block 级评论。

改动：

- `prisma/schema.prisma` 新增 `PrdComment`。
- `PrdDocument` 增加 comments relation。
- migration。

验收：

- 数据库存在 `PrdComment`。

### N-002 评论 API

目标：评论可增删改查。

改动：

- 新建 `src/app/api/prds/[id]/comments/route.ts`。
- GET 返回评论。
- POST 创建评论。
- 新建 `src/app/api/prd-comments/[commentId]/route.ts` 支持 PATCH 状态、DELETE。

验收：

- 能给 blockId 创建评论。
- 评论可标记 resolved。

### N-003 Block 上添加评论入口

目标：用户能对 block 评论。

改动：

- 每个 block 操作区增加评论按钮。
- 点击打开评论输入。
- POST 成功后右侧刷新。

验收：

- 某个 block 评论后，右侧显示。

### N-004 右侧评论面板

目标：集中处理未解决评论。

改动：

- 右侧显示 open/resolved tab。
- 点击评论定位 block。
- 提供解决按钮。

验收：

- resolved 评论从 open 列表消失。

## 15. Phase O：版本历史

### O-001 PrdVersion 增加快照字段

目标：版本能保留 block 快照。

改动：

- `PrdVersion` 增加 `blocksSnapshot Json?`、`summary String?`。
- migration。

验收：

- 新发布版本写入 blocksSnapshot。

### O-002 发布版本弹窗

目标：发布时填写说明。

改动：

- 编辑页顶部“发布版本”打开弹窗。
- 输入 summary。
- 调用 publish API。

验收：

- 发布后版本号增加，summary 可见。

### O-003 版本历史面板

目标：用户能查看历史版本。

改动：

- 右侧版本 tab 列出 versions。
- 显示版本号、summary、创建时间。

验收：

- 旧版本按倒序显示。

### O-004 版本只读预览

目标：查看历史版本不影响当前草稿。

改动：

- 点击版本后打开 modal。
- 用 blocksSnapshot 渲染只读预览。
- 如果没有 blocksSnapshot，则渲染 Markdown content。

验收：

- 查看历史版本不会修改当前 blocks。

### O-005 恢复版本为草稿

目标：支持回退。

改动：

- 版本预览 modal 增加“恢复为当前草稿”。
- 将 blocksSnapshot 写回当前 blocks。
- 不自动发布新版本。

验收：

- 恢复后顶部显示未发布草稿，用户可再发布。

## 16. Phase P：知识回写

### P-001 PRD blocks 转知识抽取输入

目标：复用已有候选知识流程。

改动：

- 新建 `src/lib/prd-knowledge.ts`。
- 将 blocks 转成带 blockId 的文本段落。

验收：

- 输出包含 blockId、headingPath、text。

### P-002 PRD 候选知识抽取 API

目标：从 PRD 生成候选知识。

改动：

- 新建 `src/app/api/prds/[id]/extract-knowledge/route.ts`。
- 调用 LLM 或先规则抽取。
- 创建 `candidateKnowledge`，source 记录 PRD id/version/blockId。

验收：

- 发布后的 PRD 可生成候选知识。

### P-003 编辑页增加“抽取候选知识”

目标：让产品经理从 PRD 回写知识库。

改动：

- 顶部更多菜单增加按钮。
- 调用 extract API。
- 显示创建数量和跳转候选审核入口。

验收：

- 点击后候选知识列表出现新候选。

## 17. Phase Q：质量和端到端验证

### Q-001 增加 PRD block 转换测试脚本

目标：保护 Markdown/block 转换。

改动：

- 如项目暂无测试框架，可先加 `scripts/test-prd-blocks.mjs`。
- 覆盖 heading、code、mermaid、list。

验收：

- `node scripts/test-prd-blocks.mjs` 通过。

### Q-002 增加 API smoke test

目标：确保创建、读取、保存、发布闭环可用。

改动：

- 扩展现有 `scripts/e2e.mjs` 或新增脚本。
- 创建项目、创建 PRD、保存 blocks、发布版本。

验收：

- 脚本通过，且不依赖真实 LLM。

### Q-003 浏览器手工验收清单

目标：给 Vibe Coding 每轮收尾用。

检查：

- 创建 PRD 后进入编辑页。
- H1-H5 进入大纲。
- paragraph 自动保存。
- code block 语言和源码保存。
- markdown block 预览正常。
- mermaid block 渲染和错误提示正常。
- 发布版本后版本历史出现。

验收：

- 文档中勾选清单全部通过后再进入下一 Phase。

## 18. 推荐执行顺序总览

严格建议按以下顺序推进：

1. A-001 到 A-005：修现有 API，建立 block 类型和转换底座。
2. B-001 到 B-005：完成后端 block 保存和发布闭环。
3. C-001 到 C-005：建立独立 PRD 编辑页和大纲。
4. D-001 到 D-008：做最小可编辑 block 编辑器和自动保存。
5. E-001 到 E-007：补齐 P0 基础块。
6. F-001 到 F-005：补 Slash 菜单和 Markdown 快捷输入。
7. G-001 到 G-004：完成代码块体验。
8. H-001 到 H-004：完成 Markdown 块和导入导出。
9. I-001 到 I-004：完成 Mermaid。
10. J-001 到 J-004：完成需求和知识引用。
11. K-001 到 K-004：完善模板化创建。
12. L-001 到 L-004：接 AI 生成 PRD。
13. M-001 到 M-004：接完整性检查和冲突提示。
14. N-001 到 N-004：接评论评审。
15. O-001 到 O-005：接版本历史。
16. P-001 到 P-003：接知识回写。
17. Q-001 到 Q-003：补测试和验收脚本。

## 19. 单步 Vibe Coding Prompt 模板

每次执行一个步骤时，可以按下面格式发给编码助手：

```text
请只执行步骤 {步骤编号}：{步骤标题}。

背景：
- 当前项目是 Next.js + Prisma 的 Knoa。
- 需求文档：docs/feishu-like-prd-cloud-doc-requirements.md
- 技术拆解：docs/feishu-like-prd-cloud-doc-implementation-steps.md

本次只允许完成：
- {粘贴该步骤的“目标”和“改动”}

不要做：
- 不要提前实现后续步骤。
- 不要重构无关模块。
- 不要删除旧 PRD content 兼容逻辑。

完成后请验证：
- {粘贴该步骤的“验收”}
```

## 20. 第一轮建议

第一轮最适合从 A-001 开始，因为当前 `src/app/api/prds/[id]/route.ts` 已经出现中文编码和字符串损坏迹象。先修现有 PRD API，再铺 block 模型，会比直接做编辑器稳很多。
