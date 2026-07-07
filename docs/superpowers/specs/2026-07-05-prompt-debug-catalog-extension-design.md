# Prompt 调试后台补齐设计文档

## 背景

Prompt 调试页当前由 `src/lib/prompt-debug.ts` 的 `buildPromptDebugCatalog()` 静态驱动，`src/app/workbench.tsx` 只负责按分组、模板片段和调用信息渲染。现有 catalog 已覆盖需求分析、需求分析知识抽取、文档 Chunk 知识抽取、知识对话回答和本地 query 改写。

最近新增的用户洞察和文档清洗能力也会触发 DeepSeek JSON 调用，但对应提示词尚未进入 Prompt 调试后台。为避免实际 LLM 调用和调试后台脱节，需要把这些提示词补齐到同一套 catalog 中。

## 范围

本次只纳入真实 LLM 提示词，即运行时会把 system/user prompt 发送给 DeepSeek，并要求返回 JSON 的功能。

纳入范围：

| 分组 | 功能 | Prompt builder | API 入口 |
| --- | --- | --- | --- |
| 用户洞察 | 分层模型建议 | `buildSegmentationSuggestionPrompt` | `POST /api/projects/[projectId]/user-insights/generate-segmentation-models` |
| 用户洞察 | 用户分群聚类 | `buildClusterPrompt` | `POST /api/segmentation-models/[id]/cluster` |
| 用户洞察 | 用户画像生成 | `buildProfileGenerationPrompt` | `POST /api/user-segments/[id]/generate-profile` |
| 用户洞察 | 典型角色生成 | `buildRoleGenerationPrompt` | `POST /api/user-profiles/[id]/generate-role` |
| 用户洞察 | 角色模拟 | `buildRoleSimulationPrompt` | `POST /api/projects/[projectId]/role-simulations/generate` |
| 文档处理 | 文档清洗 | `buildDocumentCleaningPrompt` | `POST /api/documents/[id]/clean` |

排除范围：

| 功能 | 原因 |
| --- | --- |
| PRD 草稿生成 | 当前是 `local-rule / structured-template`，没有发送 LLM prompt。 |
| PRD 评审 | 当前是 `local-rule / readiness-check`，没有发送 LLM prompt。 |
| PRD 知识抽取 | 当前是 `local-rule / segment-extract`，没有发送 LLM prompt。 |
| 需求澄清追问、合成和知识抽取 | 当前主要由本地状态机、槽位规则和模板合成驱动，未发现独立 DeepSeek prompt builder。 |
| 语义 query 改写 | 已在现有 catalog 中作为本地规则展示，不属于遗漏项。 |

如果后续把 PRD 或需求澄清改为真实 LLM 调用，应再单独加入 Prompt 调试 catalog。

## 目标

1. Prompt 调试页能展示所有当前真实 LLM 调用的提示词后台。
2. 新增条目复用现有 prompt builder，避免复制一份可能漂移的提示词。
3. 每个条目都包含调用入口、provider、model、taskType、responseFormat、promptVersion、system prompt、user prompt 示例和输入变量结构。
4. 新增自动化检查，防止后续新增 prompt builder 后忘记加入 catalog。

## 非目标

1. 不做在线调参、实际调用、保存 prompt 版本或 A/B 实验。
2. 不调整用户洞察、文档清洗的业务流程和 LLM 输出结构。
3. 不修改数据库 schema。
4. 不把本地规则类 AI 日志强行伪装成 LLM prompt。

## 现有结构

`PromptDebugModule` 读取 `buildPromptDebugCatalog()`，按 `group` 分组展示左侧列表，右侧展示：

- `call` 转换出的“调用信息”
- system / rules / contract / template 等 `PromptPart`
- 每个 part 的 label、role、description 和 content

因此新增功能不需要改 UI。只要 catalog 新增条目，页面会自动出现新分组和新模板。

## 设计方案

推荐方案：在 `src/lib/prompt-debug.ts` 中扩展 catalog，并从 `src/lib/user-insight-prompts.ts`、`src/lib/document-cleaning.ts` 复用 builder 生成展示内容。

新增 helper：

- `promptPartsFromChatPrompt(prompt, options)`：把 `{ system, user, promptVersion? }` 转成 `PromptPart[]`。
- `userInsightInputTemplate`：展示用户洞察通用输入变量，包括 project、model、segment、profile、role、samples、rawMaterials、scenario。
- `documentCleaningInputTemplate`：展示文档清洗输入变量，包括 document、scope、outputTemplate 和 rawText。

新增 catalog key：

- `user-insight-segmentation-suggestion`
- `user-insight-clustering`
- `user-insight-profile-generation`
- `user-insight-role-generation`
- `user-insight-role-simulation`
- `document-cleaning`

每个条目统一规则：

- `group` 使用“用户洞察”或“文档处理”。
- `badges` 包含 `DeepSeek`、`JSON`，用户洞察额外包含 `user-insights-p0-v1`。
- `call.provider` 为 `deepseek`。
- `call.model` 为 `{{DEEPSEEK_MODEL|deepseek-chat}}`。
- `call.responseFormat` 为 `json_object`。
- 用户洞察 `taskType` 使用 Prisma 枚举语义：`SEGMENT_SUGGESTION`、`CLUSTERING`、`PROFILE_GENERATION`、`ROLE_GENERATION`、`ROLE_SIMULATION`。
- 文档清洗 `taskType` 使用运行时调用名：`document-cleaning`。

## 数据与隐私说明

用户洞察 LLM 调用会把被用户确认允许进入 LLM 上下文的样本、原始资料、证据、分层模型、用户群、画像或模拟场景发送给模型。调试后台只展示模板和输入结构，不发起实际调用，也不读取真实项目数据。

文档清洗 LLM 调用会把最新解析出的 `rawText` 和清洗范围发送给模型。调试后台只展示示例结构，不展示真实文档内容。

## 测试方案

新增 `scripts/test-prompt-debug-catalog.mjs`，检查：

1. catalog key 不重复。
2. 新增 6 个 key 全部存在。
3. 每个新增条目都有 `call`、`system`、`user` 或 `template` part。
4. 用户洞察条目包含 `user-insights-p0-v1` 和 JSON 输出约束。
5. 文档清洗条目包含“禁止补充原文没有的信息”、`cleanedText`、`cleaningReport`。

可运行验证：

```bash
npm run test:prompt-debug
npm run test-document-cleaning
npm run lint
```

## 风险

1. 如果 prompt-debug 直接 import 用户洞察 builder，可能把 `@prisma/client` 枚举类型带进前端 bundle。当前项目已经在客户端工作台 import `prompt-debug.ts`，实现时要确认 Next 构建能正常处理。
2. 文档清洗 builder 当前在 `document-cleaning.ts`，同文件还包含 server-only 的清洗调用逻辑。若直接 import 导致前端 bundle 不合适，应改为抽出纯 prompt builder 文件，例如 `src/lib/document-cleaning-prompts.ts`。
3. 现有 prompt 调试页是只读后台，新增条目不会自动保证运行时日志 promptVersion 完全一致；测试只能覆盖 catalog 是否齐全，不能替代真实 LLM 输出质量评估。

## 实施顺序

1. 先给 `prompt-debug.ts` 增加 catalog helper 和新增条目。
2. 如果构建提示 server/client import 边界问题，再拆出纯 prompt 文件。
3. 增加 `test:prompt-debug` 脚本。
4. 运行测试和 lint。
5. 打开工作台 Prompt 调试页，确认新增“用户洞察”和“文档处理”分组可见。
