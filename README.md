# Knoa - AI 产品知识库工作台

本地优先的项目知识治理工作台，完整流程为：

`项目与需求 → 文档解析 → Chunk → Qdrant 向量索引 → AI 候选知识 → 人工确认 → 正式知识语义检索`

## 已实现

- 项目、需求池、PRD Markdown 版本和知识更新建议
- DOCX、PDF、Markdown 文本解析；图片 OCR 未配置时明确失败
- 按标题、段落和 token 长度生成可追溯 Chunk
- 阿里云 Embedding 与 Qdrant Chunk/正式知识索引
- DeepSeek 候选知识抽取，候选与正式知识严格隔离
- 候选编辑、确认入库、废弃、历史参考
- 正式知识不可变版本、来源追溯与项目内语义检索
- 单用户真实工作台页面和 Task 1-5 HTTP 端到端验收

MySQL 是唯一事实来源；Qdrant 索引可根据 MySQL 重建。Redis 容器保留，但当前不执行自动后台任务。

## 本地启动

复制 `.env.example` 为 `.env`，填写 DeepSeek 和阿里云百炼密钥，然后执行：

```bash
docker compose up -d --build
```

打开：

- 工作台：<http://localhost:3000>
- 健康状态：<http://localhost:3000/api/health>
- Qdrant 管理台：<http://localhost:6333/dashboard>

不使用 Docker 运行 Web 时：

```bash
npm install
npm run db:deploy
npm run dev
```

## 验证

```bash
npm run lint
npm run build
npm run test:e2e
```

`test:e2e` 使用本地模拟 AI 服务，不会调用真实 DeepSeek 或阿里云接口，但会真实经过 Next API、MySQL、文件存储和 Qdrant。
