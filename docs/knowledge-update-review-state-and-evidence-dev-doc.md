# 知识库更新审核语义与状态机修正版开发文档

## 目标

修正「知识库更新」审核闭环中的语义和交互问题：

- 审核对象是知识点，不是 Chunk。
- 审核主对比是「新知识草案 vs 旧正式知识当前版本」。
- Chunk 只作为来源证据展示。
- 审核项进入 `APPROVED` 或 `REJECTED` 后锁定。
- 多命中旧知识必须作为冲突处理，不能自动批准。

## 变更类型语义

### ADD 新增

旧知识库没有命中对应知识点，创建新的正式知识。

案例：新资料提到「支持企业微信登录」，旧知识库没有登录方式相关知识，生成 `ADD`。

### MODIFY 修改

命中同一个旧知识点，知识仍然成立，但规则、数值、条件或边界发生局部变化。

案例：旧知识是「会员到期后有 3 天宽限期」，新资料改为「7 天宽限期」，生成 `MODIFY`，旧知识版本加一。

### REPLACE 替换

新知识明确取代旧知识，旧知识不再作为当前规则，但保留为历史参考。

案例：旧知识是「积分会员等级规则」，新资料明确改为「订阅会员体系」，生成 `REPLACE`，旧知识转为 `HISTORICAL_REFERENCE`，新知识创建 `v1`。

### DEPRECATE 废弃

旧知识被明确取消、下线或不再支持，且没有新知识接替。

案例：新资料明确「手动延期功能下线，不再支持」，生成 `DEPRECATE`。

## Snapshot 数据结构

`baseSnapshot.items[].evidence` 扩展为：

```ts
{
  newKnowledgeDraft: {
    title: string;
    content: string;
    knowledgeType: string;
  };
  oldKnowledge: null | {
    id: string;
    title: string;
    currentVersion?: number;
    content: string;
    summary: string;
    status?: string;
    knowledgeType: string;
  };
  candidateOldKnowledge?: Array<{
    id: string;
    title: string;
    currentVersion?: number;
    content: string;
    status?: string;
    knowledgeType: string;
    score?: number;
  }>;
  newSource: {
    chunkId: string;
    rawText: string;
    sectionPath: string[];
  };
  oldSources: Array<{
    chunkId: string;
    documentName: string;
    chunkIndex: number;
    rawText: string;
    sectionPath: string[];
  }>;
}
```

## 审核状态机

允许的状态流转：

```text
PENDING -> APPROVED
PENDING -> REJECTED
```

禁止：

- `APPROVED` 后继续编辑、拒绝或再次批准。
- `REJECTED` 后继续编辑、批准或再次拒绝。
- `KnowledgeChangeSet.status = APPROVED` 后继续编辑任何 item。
- 有 open conflict 的 item 直接批准。

后端必须返回 400 和明确错误信息。

## 多命中冲突

一个新知识草案命中多个旧知识且匹配分接近时：

- `reviewSignal = NEEDS_REVIEW`
- 创建 `KnowledgeConflict`
- `conflictType = "MULTIPLE_KNOWLEDGE_MATCHES"`
- `baseSnapshot.items[].evidence.candidateOldKnowledge[]` 保存候选旧知识
- UI 禁用批准按钮，显示冲突处理区

第一版冲突处理支持：

- 选择一个旧知识作为目标
- 改为 `ADD`
- 拒绝该项

不实现「拆分为多个变更项」。

## UI 要求

### 动作说明

现有动作说明区增加问号提示，桌面 hover 显示，移动端点击显示。每个提示包含定义、判断标准、案例和应用结果。

### 审核卡片

主对比结构：

```text
左侧：新知识草案
右侧：旧正式知识
下方：来源证据
```

来源证据包含新资料 Chunk 和旧知识来源 Chunk。Chunk 不作为变更对象。

### 终态锁定

非 `PENDING` item：

- textarea disabled
- 动作 select disabled
- 批准/拒绝按钮 disabled
- 显示锁定提示

## 测试

- `MODIFY` 展示旧正式知识内容，不只展示旧 Chunk。
- 四类变更动作都有问号案例说明。
- `PENDING -> APPROVED` 成功。
- `PENDING -> REJECTED` 成功。
- `APPROVED -> REJECTED` 失败。
- `REJECTED -> APPROVED` 失败。
- `APPROVED` 后编辑草案失败。
- 已应用变更包下 item 修改失败。
- 多命中旧知识生成 `MULTIPLE_KNOWLEDGE_MATCHES` conflict。
- open conflict item 不能批准。
- 选择目标旧知识后可批准。
- 改为 `ADD` 后该 item 的 open conflict 被人工解决。

## 默认取舍

- 不新增 Prisma 表、字段或枚举。
- 不支持批准/拒绝后的重新打开。
- 不实现拆分变更项。
- 旧兼容路径 `/api/change-items/:id` 复用同一状态机。
