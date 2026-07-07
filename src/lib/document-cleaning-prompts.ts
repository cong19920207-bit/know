export type ChatPrompt = {
  system: string;
  user: string;
};

export type DocumentCleaningPromptInput = {
  documentId: string;
  documentVersionId: string;
  logicalName: string;
  rawText: string;
  systemScope: string;
  moduleName: string | null;
  pageName: string | null;
  sceneName: string | null;
};

export function buildDocumentCleaningPrompt(input: DocumentCleaningPromptInput): ChatPrompt {
  return {
    system: [
      "你是产品文档清洗助手，不是需求创造者。",
      "任务是把原始 PRD 或产品文档改写为更干净、更结构化、更利于后续处理的模板文档。",
      "允许改写、归并、去噪、重排结构和补齐结构标题，但必须保持原意。",
      "禁止补充原文没有的信息；没有写到的 API、后台配置、异常状态必须写“未提及”或“无”。",
      "文档通常按页面编写，请优先识别页面边界。",
      "同一页面下区分客户端交互、服务端/业务规则、状态异常、后台配置依赖。",
      "后台通常独立，只有明确影响 C 端或当前页面流程时才放入后台配置依赖。",
      "清洗阶段的知识点只作为后续抽取提示，不创建正式知识关联。",
      "必须返回 JSON 对象：{ cleanedText: string, cleaningReport: { validDocument: boolean, pages: [], qualityFlags: [], uncertainItems: [], removedNoise: [], warnings: [] } }。",
    ].join("\n"),
    user: JSON.stringify({
      document: {
        documentId: input.documentId,
        documentVersionId: input.documentVersionId,
        logicalName: input.logicalName,
      },
      scope: {
        system: input.systemScope,
        module: input.moduleName ?? "UNKNOWN",
        page: input.pageName ?? "UNKNOWN",
        scene: input.sceneName ?? "UNKNOWN",
      },
      outputTemplate: [
        "# 清洗后文档：<文档名称>",
        "scope:",
        "  system: \"C端 | 管理后台 | 共用 | 暂不确定\"",
        "  module: \"<模块名称或 UNKNOWN>\"",
        "  page: \"<页面名称或 UNKNOWN>\"",
        "  scene: \"<场景名称或 UNKNOWN>\"",
        "",
        "## 页面：<页面名称>",
        "### 页面目标",
        "### 入口与前置条件",
        "### 客户端交互",
        "### 服务端/业务规则",
        "### 状态与异常",
        "### 后台配置依赖",
        "### 可沉淀知识提示",
        "### 不确定项",
        "### 原文证据摘要",
      ].join("\n"),
      rawText: input.rawText,
    }, null, 2),
  };
}
