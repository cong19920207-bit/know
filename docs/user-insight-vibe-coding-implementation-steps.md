# 用户洞察模块 Vibe Coding 技术步骤拆解

本文把 `docs/user-insight-profile-segmentation-requirements.md` 拆成最小可执行工程单元。每个步骤都应能单独交给一次 Vibe Coding 执行，完成后跑最小验证，再进入下一步。

## 执行原则

- 一次只做一个步骤，不跨阶段抢做。
- P0 先做本地单用户可用，不接入需求分析、PRD、知识库或运营投放模块。
- P0 数据全部围绕当前项目 `projectId`，用户指项目正在分析的业务用户，不是 Knoa 登录用户。
- P0 保存真实业务用户样本、原始资料、分层模型、用户群、画像、典型角色、角色模拟和 LLM 运行记录到 MySQL。
- LLM 可以参与分层建议、分群归纳、聚类解释、画像生成、典型角色生成和角色模拟，但所有输出默认待确认。
- 每次把样本和原始资料发送给 LLM 前，必须有确认弹窗；支持「本项目内本次会话不再提醒」。
- 优先复用当前 Next.js App Router、Prisma、`src/lib/llm.ts`、`src/lib/storage.ts`、`workbench.tsx` 的 `api()` 和 Modal 风格。

## 0. 当前事实

- 工作台主页面在 `src/app/workbench.tsx`。
- 左侧导航由 `navSections` 和 `Tab` 类型控制。
- 项目维度 API 已有模式：`src/app/api/projects/[projectId]/.../route.ts`。
- 文件保存能力已有：`src/lib/storage.ts` 的 `saveUpload(file, projectId, documentId, version)`。
- 文档上传入口可参考 `Documents` 组件和 `src/app/api/projects/[projectId]/documents/route.ts`。
- LLM 调用能力集中在 `src/lib/llm.ts`，需求分析生成可参考 `src/app/api/requirement-analyses/[id]/generate/route.ts`。
- Prisma schema 在 `prisma/schema.prisma`，迁移目录在 `prisma/migrations/`。
- CSV Demo 模板已在 `docs/user-sample-import-demo.csv`。

## 1. Phase A：数据模型和底座

### A-001 增加用户洞察 Prisma 枚举

目标：先把状态、类型和来源枚举固化，避免后续散落字符串。

改动：

- 修改 `prisma/schema.prisma`。
- 增加样本类型 enum：终端用户、客户、决策人、使用人、运营对象、受影响人。
- 增加原始资料类型 enum：访谈、问卷、客服记录、运营备注、销售反馈、行为数据摘录、其他。
- 增加分群来源 enum：manual、rule、static_sample、llm_cluster、algorithm_candidate。
- 增加通用状态 enum：DRAFT、NEEDS_REVIEW、CONFIRMED、ARCHIVED。
- 增加 LLM 用户洞察任务类型 enum：segment_suggestion、clustering、profile_generation、role_generation、role_simulation。

验收：

- `prisma validate` 通过。
- 枚举命名和现有 Prisma 风格一致。

### A-002 增加用户样本和原始资料模型

目标：P0 可以在 MySQL 保存项目内真实业务用户样本和原始资料。

改动：

- 在 `Project` 增加 `userSamples`、`rawMaterials` relation。
- 新增 `UserSample`。
- 新增 `RawMaterial`。
- `RawMaterial` 支持 `content`、`fileName`、`filePath`、`fileType`、`fileSize`、`fileHash`。
- 单个样本最多 10 个原始资料文件的限制先放在 API 校验，不放 Prisma。

验收：

- 一个 `Project` 可以关联多个 `UserSample`。
- 一个 `UserSample` 可以关联多个 `RawMaterial`。
- 删除项目时级联删除用户样本和原始资料记录。

### A-003 增加样本证据模型

目标：把样本中的事实、原话、数据、观点、假设和未知项结构化保存。

改动：

- 新增 `SampleEvidence`。
- 关联 `sampleId` 和可选 `rawMaterialId`。
- 字段包含 `sourceType`、`sourceDescription`、`quoteOrSummary`、`evidenceKind`、`timeRange`、`confidence`。

验收：

- 一个样本可以有多条证据。
- 一条证据可以追溯到原始资料。

### A-004 增加分层模型、用户群和样本归属模型

目标：保存分层模型、用户群、样本和用户群之间的关系。

改动：

- 新增 `SegmentationModel`。
- 新增 `UserSegment`。
- 新增多对多关系表 `SegmentSample`。
- `UserSegment` 包含 `definitionRules`、`representativeTraits`、`evidenceSummary`、`operationStrategy`、`requirementStrategy`、`risks`、`sizeEstimate`、`confidence`、`llmRunId`。

验收：

- 一个分层模型可以有多个用户群。
- 一个用户群可以关联多个样本。
- 一个样本可以属于多个用户群。

### A-005 增加画像、典型角色和模拟记录模型

目标：保存从用户群生成的画像、典型角色画像和角色模拟结果。

改动：

- 新增 `UserProfile`。
- 新增 `ProfileEvidence`。
- 新增 `SimulatedRole`。
- 新增 `RoleSimulation`。
- `UserProfile` 关联 `sourceSegmentId` 和 `sourceModelId`。
- `SimulatedRole` 关联 `sourceProfileId` 和 `sourceSegmentId`。
- `RoleSimulation` 关联 `profileId`、`segmentId` 和可选 `simulatedRoleId`。

验收：

- 一个用户群可以生成多个画像版本或多个画像草稿。
- 一个画像可以生成多个典型角色。
- 一个典型角色可以产生多次场景模拟。

### A-006 增加 LLM 分析运行记录模型

目标：每次 LLM 输入和输出都可追溯。

改动：

- 新增 `LlmAnalysisRun`。
- 字段包含 `taskType`、`provider`、`model`、`promptVersion`、`inputSampleIds`、`inputRawMaterialIds`、`inputSegmentIds`、`inputProfileIds`、`inputSummary`、`confirmationSnapshot`、`output`、`status`、`humanEdited`、`confirmedAt`。

验收：

- 每次 LLM 生成都能创建一条运行记录。
- 记录里能看到本次确认发送的样本和原始资料范围。

### A-007 生成迁移并更新 Prisma Client

目标：把 A-001 到 A-006 的 schema 变更落库。

改动：

- 新增 Prisma migration。
- 执行 `npm run db:deploy` 或项目现有迁移命令。
- 执行 Prisma generate。

验收：

- 数据库存在新增表。
- TypeScript 可以引用新增 Prisma model。

### A-008 增加用户洞察共享类型和常量

目标：前后端共享类型标签、状态标签和文件限制。

改动：

- 新建 `src/lib/user-insights.ts`。
- 定义样本类型、画像类型、分群来源、状态、LLM 任务类型 label。
- 定义原始资料允许类型：`txt`、`md`、`pdf`、`docx`、`csv`、`xlsx`、`png`、`jpg`、`jpeg`、`webp`。
- 定义 `RAW_MATERIAL_MAX_FILE_SIZE_MB = 50`。
- 定义 `RAW_MATERIAL_MAX_FILES_PER_SAMPLE = 10`。
- 定义 CSV 模板字段常量。

验收：

- API 和 UI 都从 `@/lib/user-insights` 读取这些常量。
- 不在组件里硬编码文件类型和大小。

### A-009 增加 CSV 解析和逐行校验工具

目标：支持 CSV 导入用户样本并返回逐行错误报告。

改动：

- 新建 `src/lib/user-sample-csv.ts`。
- 支持解析 UTF-8 CSV。
- 校验必填字段：`sampleCode`、`displayName`、`sampleType`。
- 校验 `sampleType` 是否在允许范围内。
- 输出 `{ validRows, rowErrors }`。
- row error 至少包含：`rowNumber`、`field`、`message`。

验收：

- 空 CSV 返回错误。
- 缺必填字段返回逐行错误。
- 示例 CSV 能解析成两条有效样本。

## 2. Phase B：后端 API 最小闭环

### B-001 用户样本列表和创建 API

目标：支持用户样本手工录入。

改动：

- 新建 `src/app/api/projects/[projectId]/user-samples/route.ts`。
- `GET` 返回当前项目样本列表，带原始资料数量、分群数量。
- `POST` 创建样本，支持基础字段和初始证据。

验收：

- 无项目或项目不存在返回 404。
- 创建样本后可在列表中看到。

### B-002 用户样本详情、更新和删除 API

目标：支持样本编辑和删除。

改动：

- 新建 `src/app/api/user-samples/[id]/route.ts`。
- `GET` 返回样本详情、原始资料、证据、所属用户群。
- `PATCH` 更新样本字段。
- `DELETE` 删除样本及关联资料/证据/分群关系。

验收：

- 编辑后再次 GET 能看到新值。
- 删除样本后列表不再出现。

### B-003 原始资料基础上传 API

目标：支持样本原始资料最基础上传。

改动：

- 新建 `src/app/api/user-samples/[id]/raw-materials/route.ts`。
- `GET` 返回样本原始资料列表。
- `POST` 接收 multipart `file` 或文本 `content`。
- 校验文件类型和单文件 50MB 限制。
- 校验单样本最多 10 个文件。
- 复用或扩展 `src/lib/storage.ts` 保存文件。

验收：

- 上传允许类型文件成功。
- 上传超 50MB 返回明确错误。
- 超过 10 个资料文件返回明确错误。

### B-004 原始资料删除 API

目标：支持删除误传资料。

改动：

- 新建 `src/app/api/raw-materials/[id]/route.ts`。
- `DELETE` 删除资料记录。
- P0 可只删除数据库记录，物理文件清理可后续补充。

验收：

- 删除后样本详情不再显示该资料。

### B-005 CSV 模板下载 API

目标：让用户在界面中下载 CSV Demo。

改动：

- 新建 `src/app/api/user-samples/import-template/route.ts`。
- 返回 `docs/user-sample-import-demo.csv` 的内容。
- 设置下载文件名 `user-sample-import-demo.csv`。

验收：

- 浏览器访问 API 会下载 CSV。
- 文件内容包含示例两行样本。

### B-006 CSV 导入 API，带逐行错误报告

目标：支持批量导入样本并给出逐行错误。

改动：

- 新建 `src/app/api/projects/[projectId]/user-samples/import/route.ts`。
- 接收 CSV 文件。
- 用 `parseUserSampleCsv()` 校验。
- 如果存在 `rowErrors`，返回 400 和完整逐行错误，不写入数据库。
- 如果全部有效，批量创建 `UserSample`、`RawMaterial` 和 `SampleEvidence`。

验收：

- 示例 CSV 导入成功。
- 缺字段 CSV 返回逐行错误。
- 有错误时数据库不新增样本。

### B-007 分层模型 CRUD API

目标：支持分层模型维护。

改动：

- 新建 `src/app/api/projects/[projectId]/segmentation-models/route.ts`。
- 新建 `src/app/api/segmentation-models/[id]/route.ts`。
- 支持列表、创建、详情、更新、删除。

验收：

- 创建模型后能在项目下列表看到。
- 删除模型时同时处理其用户群，P0 可以级联删除。

### B-008 用户群 CRUD API

目标：支持在分层模型下创建用户群。

改动：

- 新建 `src/app/api/segmentation-models/[id]/segments/route.ts`。
- 新建 `src/app/api/user-segments/[id]/route.ts`。
- 支持用户群创建、详情、更新、删除。

验收：

- 一个模型下能创建多个用户群。
- 用户群详情返回关联样本和生成画像数量。

### B-009 用户群样本归属 API

目标：支持手工把样本加入或移出用户群。

改动：

- 新建 `src/app/api/user-segments/[id]/samples/route.ts`。
- `POST` 接收 `sampleIds` 和 `matchReason`，批量加入。
- `DELETE` 接收 `sampleIds`，批量移除。

验收：

- 样本加入后用户群详情显示样本。
- 同一样本重复加入不会创建重复关系。

### B-010 画像 CRUD API

目标：支持画像列表、详情、编辑和确认。

改动：

- 新建 `src/app/api/projects/[projectId]/user-profiles/route.ts`。
- 新建 `src/app/api/user-profiles/[id]/route.ts`。
- 支持 `GET/POST/PATCH/DELETE`。
- `POST` 支持手工创建，也支持带 `sourceSegmentId` 创建。

验收：

- 画像可独立创建。
- 从用户群创建的画像保留来源用户群。

### B-011 典型角色和角色模拟 API

目标：保存典型角色画像和模拟记录。

改动：

- 新建 `src/app/api/user-profiles/[id]/simulated-roles/route.ts`。
- 新建 `src/app/api/simulated-roles/[id]/route.ts`。
- 新建 `src/app/api/projects/[projectId]/role-simulations/route.ts`。
- 支持创建、列表、详情。

验收：

- 一个画像可以有多个典型角色。
- 一次角色模拟保存后能在列表中查看。

## 3. Phase C：LLM 辅助能力

### C-001 增加用户洞察 Prompt 模板

目标：为 LLM 分层、分群、画像和模拟提供统一提示词。

改动：

- 新建 `src/lib/user-insight-prompts.ts`。
- 定义任务：分层建议、分群归纳、聚类解释、画像生成、典型角色生成、角色模拟。
- 每个 prompt 要求输出结构化 JSON。
- 每个 prompt 要求区分证据、推断、假设和未知项。

验收：

- 每个任务都有独立 prompt builder。
- prompt 输入包含样本、原始资料摘要、分层模型或用户群上下文。

### C-002 增加 LLM 确认快照构造函数

目标：统一记录用户确认发送给 LLM 的范围。

改动：

- 在 `src/lib/user-insights.ts` 或新文件中实现 `buildLlmConfirmationSnapshot()`。
- 输入任务类型、样本、原始资料、字段范围。
- 输出确认弹窗和 `LlmAnalysisRun.confirmationSnapshot` 可复用的 JSON。

验收：

- snapshot 包含任务类型、样本数量、资料数量、字段范围、时间。

### C-003 LLM 分层建议 API

目标：基于项目和样本建议分层模型。

改动：

- 新建 `src/app/api/projects/[projectId]/user-insights/generate-segmentation-models/route.ts`。
- 接收确认快照和样本范围。
- 调用 LLM。
- 创建 `LlmAnalysisRun`。
- 返回建议模型草稿，不自动确认。

验收：

- 有样本时能返回 2-5 个建议分层模型。
- LLM 运行记录被保存。

### C-004 LLM 分群/聚类 API

目标：基于样本生成候选用户群。

改动：

- 新建 `src/app/api/segmentation-models/[id]/cluster/route.ts`。
- 接收样本范围和确认快照。
- 调用 LLM 归纳候选用户群。
- 创建 `UserSegment` 草稿和 `SegmentSample` 关系，状态为 `NEEDS_REVIEW`。
- 保存 `LlmAnalysisRun`。

验收：

- 生成的用户群不会自动确认。
- 每个用户群有解释和关联样本。

### C-005 LLM 从用户群生成画像 API

目标：从用户群生成群体画像草稿。

改动：

- 新建 `src/app/api/user-segments/[id]/generate-profile/route.ts`。
- 收集用户群、关联样本、原始资料和证据。
- 调用 LLM。
- 创建 `UserProfile` 草稿和 `ProfileEvidence`。
- 保存 `LlmAnalysisRun`。

验收：

- 生成画像有来源用户群。
- 输出区分证据、推断和待验证问题。

### C-006 LLM 生成典型角色 API

目标：从群体画像生成代表性角色、边缘角色、反对角色或决策角色。

改动：

- 新建 `src/app/api/user-profiles/[id]/generate-role/route.ts`。
- 支持 roleType 参数。
- 创建 `SimulatedRole` 草稿。
- 保存 `LlmAnalysisRun`。

验收：

- 一个画像可以生成多个角色。
- 角色默认待确认。

### C-007 LLM 角色模拟 API

目标：根据画像、用户群、分层模型和场景生成模拟结果。

改动：

- 新建 `src/app/api/projects/[projectId]/role-simulations/generate/route.ts`。
- 接收 `profileId`、`segmentId`、`simulatedRoleId?`、场景、目标和约束。
- 调用 LLM。
- 创建 `RoleSimulation`。
- 保存 `LlmAnalysisRun`。

验收：

- 生成结果包含关心问题、反对理由、接受条件、需求建议和验证问题。
- 取消确认时不调用该 API。

## 4. Phase D：前端 UI 最小闭环

### D-001 左侧导航新增用户洞察

目标：显示新一级类型和 5 个入口。

改动：

- 修改 `src/app/workbench.tsx` 的 `Tab` 类型。
- 在 `navSections` 中把「用户洞察」放到「产品规划」上方。
- 增加 tabs：`user-samples`、`segmentation-models`、`user-segments`、`user-profiles`、`role-simulations`。

验收：

- 左侧出现「用户洞察」分组。
- 未选择项目时点击入口仍回到项目管理。

### D-002 工作区加载用户洞察数据

目标：切换项目时能加载用户洞察基础数据。

改动：

- 扩展 `loadWorkspace()` 的 API 列表。
- 加载 user samples、segmentation models、segments、profiles、role simulations。
- 初期可分 tab 懒加载，避免一次拉太多。

验收：

- 切换项目后各 tab 显示当前项目数据。

### D-003 用户样本列表和手工创建 UI

目标：用户能手工维护样本。

改动：

- 新增 `UserSamplesModule`。
- 列表展示样本编号、名称、类型、来源、原始资料数量、分群数量、更新时间。
- 新增/编辑弹窗包含样本基础字段。

验收：

- 可以创建样本。
- 创建后列表刷新。

### D-004 原始资料基础上传 UI

目标：在样本详情中上传原始资料。

改动：

- 样本详情弹窗或详情区展示原始资料列表。
- 支持上传文件。
- accept 限制：`.txt,.md,.pdf,.docx,.csv,.xlsx,.png,.jpg,.jpeg,.webp`。
- 展示文件大小限制 50MB。

验收：

- 上传成功后资料列表出现。
- 超限或非法类型显示错误提示。

### D-005 CSV 导入 UI 和模板下载

目标：支持批量导入并展示逐行错误。

改动：

- 用户样本页增加「下载 CSV 模板」按钮。
- 增加「CSV 导入」按钮。
- 上传 CSV 后调用导入 API。
- 若失败，展示逐行错误表格：行号、字段、错误说明。

验收：

- 点击模板按钮可下载 demo CSV。
- 导入错误 CSV 时，不新增样本，并显示逐行错误。

### D-006 分层模型 UI

目标：创建和管理分层模型。

改动：

- 新增 `SegmentationModelsModule`。
- 列表展示模型名称、目的、方法、分群数量、状态。
- 新增/编辑弹窗包含模型字段。

验收：

- 可创建模型。
- 可编辑模型状态和方法。

### D-007 用户群 UI

目标：管理用户群和样本归属。

改动：

- 新增 `UserSegmentsModule`。
- 列表展示用户群、所属模型、来源、样本数量、画像数量、状态。
- 用户群详情展示定义规则、策略、风险和关联样本。
- 支持把样本加入/移出用户群。

验收：

- 可手工创建用户群。
- 可把样本加入用户群。

### D-008 LLM 确认弹窗组件

目标：所有 LLM 动作共用确认体验。

改动：

- 新增 `LlmSendConfirmModal` 或工作台内部组件。
- 展示任务类型、样本数量、原始资料数量、字段范围、风险提示。
- 支持「本项目内本次会话不再提醒」。
- 该设置用 `sessionStorage`，key 包含 projectId。

验收：

- 首次 LLM 动作弹窗。
- 勾选不再提醒后，本项目本次会话不再弹。
- 刷新浏览器后按 sessionStorage 行为处理。

### D-009 LLM 分群/聚类 UI

目标：从分层模型页触发 LLM 聚类。

改动：

- 分层模型详情增加「LLM 辅助分群」按钮。
- 可选择样本范围，P0 可先支持全选/手动勾选。
- 确认后调用聚类 API。
- 生成用户群后刷新列表。

验收：

- 取消确认不调用接口。
- 生成后用户群状态为待确认。

### D-010 用户画像 UI

目标：查看、编辑和从用户群生成画像。

改动：

- 新增 `UserProfilesModule`。
- 列表展示画像名称、类型、来源用户群、状态、可信度。
- 用户群详情增加「生成画像」按钮。
- 画像详情展示 JTBD、痛点、行为、证据、假设、适用边界。

验收：

- 可从用户群生成画像。
- P0 支持画像类型字段。

### D-011 典型角色和角色模拟 UI

目标：从画像生成典型角色，并进行场景模拟。

改动：

- 画像详情增加「生成典型角色」。
- 角色模拟页支持选择画像、用户群、分层模型、场景、目标和约束。
- 调用 LLM 生成模拟记录。
- 列表展示历史模拟。

验收：

- 可生成典型角色。
- 可生成并保存一次角色模拟。

## 5. Phase E：质量、验证和文档收尾

### E-001 最小 API 验证脚本

目标：用脚本验证 P0 主要 API。

改动：

- 新建 `scripts/test-user-insights.mjs`。
- 覆盖：创建样本、上传资料、导入 CSV、创建分层模型、创建用户群、关联样本、创建画像。
- LLM 相关接口可用 mock 或跳过真实调用。

验收：

- 脚本能在本地跑通核心非 LLM 流程。

### E-002 工作台冒烟验证

目标：确认 UI 不影响旧模块。

验证：

- 打开工作台。
- 选择项目。
- 进入用户样本页，创建样本。
- 下载 CSV 模板。
- 导入示例 CSV。
- 上传一个原始资料文件。
- 创建分层模型和用户群。
- 从用户群生成画像。

验收：

- 旧的项目管理、需求分析、PRD、知识中心仍可打开。
- 用户洞察 P0 主链路可走通。

### E-003 LLM 确认弹窗验证

目标：确保不会无提示发送样本和资料。

验证：

- 首次点击 LLM 辅助分群，必须出现确认弹窗。
- 取消后不创建 LLM 运行记录。
- 确认后创建 LLM 运行记录。
- 勾选本项目本次会话不再提醒后，同项目后续 LLM 动作不再弹窗。

验收：

- 确认弹窗行为和文档一致。

### E-004 更新产品进度文档

目标：实现后记录版本进展。

改动：

- 更新 `docs/knoa-progress-log.md`。
- 增加用户洞察 P0 的版本记录。

验收：

- 进度文档有本次用户洞察模块记录。

## 6. 建议执行顺序

1. A-001 到 A-009：先完成数据库、类型、CSV 解析和文件限制。
2. B-001 到 B-006：先让用户样本、原始资料和 CSV 导入跑通。
3. D-001 到 D-005：先把用户样本 UI 做出来。
4. B-007 到 B-011：补分层、用户群、画像、角色模拟的非 LLM API。
5. D-006 到 D-011：补完整用户洞察 UI。
6. C-001 到 C-007：接入 LLM 辅助生成和确认弹窗。
7. E-001 到 E-004：验证、修边、补进度记录。

这套顺序可以保证每一步都能独立运行：先有 MySQL 资产，再有样本录入，再有分层分群，再有画像和模拟，最后接 LLM。
