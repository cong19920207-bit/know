import { createServer } from "node:http";

const dimensions = Number(process.env.ALIYUN_EMBEDDING_DIMENSIONS ?? 1024);
const port = Number(process.env.MOCK_AI_PORT ?? 4010);

function json(response, body) {
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

createServer((request, response) => {
  let raw = "";
  request.on("data", (chunk) => { raw += chunk; });
  request.on("end", () => {
    const body = raw ? JSON.parse(raw) : {};
    if (request.url === "/embeddings") {
      const input = Array.isArray(body.input) ? body.input : [body.input];
      return json(response, {
        data: input.map((_, index) => ({
          index,
          embedding: Array.from({ length: dimensions }, (__, position) => position === index ? 1 : 0.001),
        })),
      });
    }
    if (request.url === "/chat/completions") {
      const system = body.messages?.find((message) => message.role === "system")?.content ?? "";
      const prompt = body.messages?.find((message) => message.role === "user")?.content ?? "";
      if (system.includes("产品文档清洗助手")) {
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            cleanedText: "# 清洗后文档：会员权益页 PRD\n\nscope:\n  system: \"C端\"\n  module: \"会员体系\"\n  page: \"会员权益页\"\n  scene: \"会员续费\"\n\n## 页面：会员权益页\n\n### 页面目标\n展示会员权益，并支持会员续费。\n\n### 入口与前置条件\n未提及。\n\n### 客户端交互\n用户进入页面后展示会员权益；用户提交续费时进入续费流程。\n\n### 服务端/业务规则\n提交续费时服务端校验会员状态。\n\n### 状态与异常\n未提及。\n\n### 后台配置依赖\n未提及。\n\n### 可沉淀知识提示\n会员续费需要校验会员状态。\n\n### 不确定项\nAPI 未提及。\n\n### 原文证据摘要\n用户进入页面后展示会员权益；提交续费时服务端校验会员状态。",
            cleaningReport: {
              validDocument: true,
              pages: [{
                pageName: "会员权益页",
                sceneName: "会员续费",
                logicLayers: ["client_interaction", "server_logic"],
                summary: "会员权益展示与续费校验",
              }],
              qualityFlags: ["已按页面结构化"],
              uncertainItems: ["API 未提及"],
              removedNoise: [],
              warnings: [],
            },
          }) } }],
        });
      }
      if (system.includes("产品负责人") || system.includes("需求成立性")) {
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            title: "需求成立性与产品框架",
            content: "## 需求是否成立\n\n需求部分成立，需要补充边界。\n\n## 本期做\n\n1. 固定问题模板\n2. 结构化生成\n\n## 本期不做\n\n1. 自动归档正式知识\n\n## 待确认问题\n\n1. 是否读取历史文档。",
            priority: "P1",
            riskTags: ["信息不足", "范围需确认"],
            structured: { verdict: "需求部分成立" },
          }) } }],
        });
      }
      if (system.includes("思维导图") || system.includes("结构地图")) {
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            title: "需求结构思维导图",
            content: "## Markdown 树\n\n需求名称\n├── 需求背景\n├── 本期范围\n└── 待确认问题\n\n```mermaid\nmindmap\n  root((需求名称))\n    需求背景\n    本期范围\n    待确认问题\n```",
            structured: { nodes: ["需求背景", "本期范围", "待确认问题"] },
          }) } }],
        });
      }
      if (system.includes("业务架构师")) {
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            title: "业务逻辑文档",
            content: "## 业务模式说明\n\n该需求用于需求前置判断。\n\n## 角色关系\n\n| 角色 | 行为 |\n| --- | --- |\n| 产品经理 | 创建并确认需求 |\n| AI 系统 | 生成结构化结果 |\n\n## 状态流转\n\n草稿 -> 框架已生成 -> Prompt 已生成 -> 待人工归档",
            structured: { roles: ["产品经理", "AI 系统"] },
          }) } }],
        });
      }
      if (system.includes("原型提示词") || (system.includes("Demo") && system.includes("Prompt") && system.includes("指定工具"))) {
        const tool = /"tool":\s*"([^"]+)"/.exec(prompt)?.[1] ?? "CURSOR";
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            tool,
            title: `${tool} 原型 Prompt`,
            content: `# 角色\n你是一名产品原型专家。\n\n# 目标\n根据业务逻辑绘制 ${tool} 原型。\n\n# 约束\n不要新增未确认功能。`,
            structured: { tool },
          }) } }],
        });
      }
      if (system.includes("分析文档知识抽取")) {
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            items: [{
              title: "需求分析流程规则",
              content: "需求分析需先完成固定问题模板，再生成产品框架和业务逻辑。",
              knowledgeType: "PROCESS",
              confidence: 0.93,
            }],
          }) } }],
        });
      }
      if (system.includes("知识对话回答生成") || system.includes("可追溯问答助手")) {
        return json(response, {
          choices: [{ message: { content: JSON.stringify({
            answer: "当前命中的来源显示，会员到期处理需要以正式知识为准：会员权益保留至到期当日 24:00，并应在回答中保留来源引用 [S1]。如果涉及历史逻辑，需要单独打开历史/废弃逻辑范围再判断。",
            sourceNotes: [{ sourceId: "S1", reason: "用于验证知识对话的来源引用链路" }],
            followups: ["是否需要追溯历史版本？", "是否存在异常场景？"],
          }) } }],
        });
      }
      const sourceChunkId = /CHUNK_ID=([^\n]+)/.exec(prompt)?.[1];
      const isGracePeriod = prompt.includes("7 天宽限期") || prompt.includes("7天宽限期");
      return json(response, {
        choices: [{
          message: {
            content: JSON.stringify({
              items: [{
                title: "会员到期处理规则",
                content: isGracePeriod ? "会员到期后进入 7 天宽限期，宽限期内仍可查看历史权益。" : "会员到期后，权益保留至当日 24:00。",
                knowledgeType: "BUSINESS_RULE",
                confidence: 0.96,
                sourceChunkIds: sourceChunkId ? [sourceChunkId] : [],
              }],
            }),
          },
        }],
      });
    }
    response.writeHead(404);
    response.end();
  });
}).listen(port, "127.0.0.1", () => {
  console.log(`Mock AI listening on ${port}`);
});
