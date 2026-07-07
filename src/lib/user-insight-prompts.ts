import type { UserInsightLlmTaskType } from "@prisma/client";
import { userInsightLlmTaskLabels } from "@/lib/user-insights";

type PromptInput = {
  project?: unknown;
  model?: unknown;
  segment?: unknown;
  profile?: unknown;
  role?: unknown;
  samples?: unknown[];
  rawMaterials?: unknown[];
  scenario?: unknown;
};

export type UserInsightPrompt = {
  system: string;
  user: string;
  promptVersion: string;
};

const promptVersion = "user-insights-p0-v1";

function compact(value: unknown) {
  return JSON.stringify(value, null, 2).slice(0, 22000);
}

function baseSystem(taskType: UserInsightLlmTaskType) {
  return [
    "你是 Knoa 用户洞察模块的辅助分析引擎。",
    `当前任务：${userInsightLlmTaskLabels[taskType]}。`,
    "必须只基于输入中的当前项目样本、原始资料、证据、分层模型、用户群或画像回答。",
    "输出必须是可解析 JSON，不要输出 Markdown。",
    "必须区分 evidence（证据）、inference（推断）、assumptions（假设）和 unknowns（未知项）。",
    "所有生成对象默认 status 使用 NEEDS_REVIEW，不能自动确认。",
  ].join("\n");
}

export function buildSegmentationSuggestionPrompt(input: PromptInput): UserInsightPrompt {
  return {
    promptVersion,
    system: baseSystem("SEGMENT_SUGGESTION"),
    user: [
      "请基于项目背景和用户样本建议 2-5 个可解释的分层模型草稿。",
      "JSON 结构：{ \"models\": [{ \"name\", \"purpose\", \"method\", \"scope\", \"relationType\", \"updateCycle\", \"evidenceRequirements\", \"qualityCriteria\", \"confidence\", \"evidence\", \"inference\", \"assumptions\", \"unknowns\" }] }",
      `输入：${compact(input)}`,
    ].join("\n\n"),
  };
}

export function buildClusterPrompt(input: PromptInput): UserInsightPrompt {
  return {
    promptVersion,
    system: baseSystem("CLUSTERING"),
    user: [
      "请把样本归纳为候选用户群。每个用户群必须有定义规则、代表特征、证据摘要、任务、痛点、机会、运营策略、需求策略、风险和关联样本编号。",
      "JSON 结构：{ \"segments\": [{ \"name\", \"definitionRules\", \"representativeTraits\", \"evidenceSummary\", \"jobs\", \"pains\", \"opportunities\", \"operationStrategy\", \"requirementStrategy\", \"risks\", \"sizeEstimate\", \"confidence\", \"sampleCodes\", \"sampleIds\", \"evidence\", \"inference\", \"assumptions\", \"unknowns\" }] }",
      `输入：${compact(input)}`,
    ].join("\n\n"),
  };
}

export function buildProfileGenerationPrompt(input: PromptInput): UserInsightPrompt {
  return {
    promptVersion,
    system: baseSystem("PROFILE_GENERATION"),
    user: [
      "请从用户群生成一张群体画像草稿。画像必须包含 JTBD、痛点、行为特征、证据摘要和适用边界。",
      "JSON 结构：{ \"profile\": { \"name\", \"type\", \"summary\", \"groupTraits\", \"background\", \"jtbd\", \"goals\", \"pains\", \"behaviors\", \"triggers\", \"successCriteria\", \"objections\", \"productImplications\", \"operationImplications\", \"evidenceSummary\", \"assumptions\", \"boundaries\", \"confidence\", \"evidenceItems\": [{ \"sourceType\", \"sourceDescription\", \"quoteOrSummary\", \"supportedClaim\", \"evidenceKind\", \"confidence\" }], \"evidence\", \"inference\", \"unknowns\" } }",
      `输入：${compact(input)}`,
    ].join("\n\n"),
  };
}

export function buildRoleGenerationPrompt(input: PromptInput): UserInsightPrompt {
  return {
    promptVersion,
    system: baseSystem("ROLE_GENERATION"),
    user: [
      "请从群体画像生成一个典型角色画像，角色可以是代表性角色、边缘角色、反对角色或决策角色。",
      "JSON 结构：{ \"role\": { \"name\", \"roleType\", \"description\", \"goals\", \"pains\", \"likelyQuestions\", \"likelyObjections\", \"acceptanceConditions\", \"validationQuestions\", \"confidence\", \"evidence\", \"inference\", \"assumptions\", \"unknowns\" } }",
      `输入：${compact(input)}`,
    ].join("\n\n"),
  };
}

export function buildRoleSimulationPrompt(input: PromptInput): UserInsightPrompt {
  return {
    promptVersion,
    system: baseSystem("ROLE_SIMULATION"),
    user: [
      "请根据画像、用户群、分层模型和场景生成一次角色模拟结果。结果不能写回画像或用户群。",
      "JSON 结构：{ \"simulation\": { \"stance\", \"keyQuestions\", \"objections\", \"acceptanceConditions\", \"requirementSuggestions\", \"metricAndAcceptanceSuggestions\", \"operationSuggestions\", \"validationQuestions\", \"evidenceNotes\", \"assumptionNotes\", \"evidence\", \"inference\", \"assumptions\", \"unknowns\" } }",
      `输入：${compact(input)}`,
    ].join("\n\n"),
  };
}
