import { NextResponse } from "next/server";
import { ApiError, jsonError, requiredString } from "@/lib/api";
import { db } from "@/lib/db";
import { generateKnowledgeChatAnswer } from "@/lib/llm";
import { retrieveKnowledgeConversationContext, type RetrievalSource } from "@/lib/retrieval";

type Context = { params: Promise<{ projectId: string }> };

const MAX_CHAT_TABS = 3;
const MAX_STORED_MESSAGES = 40;
const HISTORY_MESSAGES_FOR_CONTEXT = 8;
const HISTORY_CHAR_BUDGET = 5000;

function compact(value: string, max = 420) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > max ? `${normalized.slice(0, max)}...` : normalized;
}

function fallbackAnswer(query: string, sources: RetrievalSource[]) {
  if (!sources.length) {
    return {
      answer: `没有在当前项目知识库中定位到足够相关的证据来回答“${query}”。建议先降低最低相似度、扩大 Top-K，或补充相关文档后重建索引。`,
      sourceNotes: [],
      followups: ["这个问题可能属于哪个产品模块？", "是否需要包含历史/废弃逻辑一起追溯？"],
      generated: false,
    };
  }
  const bullets = sources.slice(0, 5).map((source, index) => {
    const sourceId = `S${index + 1}`;
    const scope = source.kind === "knowledge"
      ? `正式知识${source.status ? `，状态 ${source.status}` : ""}`
      : `原文 Chunk${source.documentName ? `，来自《${source.documentName}》` : ""}`;
    return `- ${source.title}：${compact(source.content)} [${sourceId}]\n  证据范围：${scope}`;
  }).join("\n");
  return {
    answer: `当前环境未配置可用的 LLM Key，因此先给出基于召回证据的摘录式回答。\n\n${bullets}\n\n建议由产品负责人结合以上来源确认最终口径；如果要得到 NotebookLM 式综合回答，请配置 DEEPSEEK_API_KEY。`,
    sourceNotes: sources.slice(0, 5).map((source, index) => ({
      sourceId: `S${index + 1}`,
      reason: source.kind === "knowledge" ? "命中的正式知识，可作为默认回答依据" : "命中的原文片段，可用于回溯上下文",
    })),
    followups: ["这些规则是否只适用于当前版本？", "是否存在历史逻辑或废弃逻辑会影响判断？"],
    generated: false,
  };
}

function estimateTokens(value: string) {
  return Math.ceil(value.length / 3);
}

function titleFromQuery(query: string) {
  return query.replace(/\s+/g, " ").trim().slice(0, 28) || "知识对话";
}

function buildHistoryForContext(messages: Array<{ role: string; content: string }>) {
  const picked = messages.slice(-HISTORY_MESSAGES_FOR_CONTEXT);
  let remaining = HISTORY_CHAR_BUDGET;
  const result: Array<{ role: string; content: string }> = [];

  for (let index = picked.length - 1; index >= 0; index -= 1) {
    if (remaining <= 0) break;
    const message = picked[index];
    const content = message.content.slice(-remaining);
    remaining -= content.length;
    result.unshift({ role: message.role, content });
  }

  return result;
}

async function pruneOldMessages(sessionId: string) {
  const count = await db.knowledgeChatMessage.count({ where: { sessionId } });
  if (count <= MAX_STORED_MESSAGES) return;
  const oldMessages = await db.knowledgeChatMessage.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
    take: count - MAX_STORED_MESSAGES,
    select: { id: true },
  });
  if (oldMessages.length) {
    await db.knowledgeChatMessage.deleteMany({ where: { id: { in: oldMessages.map((message) => message.id) } } });
  }
}

async function serializeSession(sessionId: string) {
  return db.knowledgeChatSession.findUnique({
    where: { id: sessionId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
}

async function createSession(projectId: string, title = "知识对话") {
  const activeCount = await db.knowledgeChatSession.count({ where: { projectId, archivedAt: null } });
  if (activeCount >= MAX_CHAT_TABS) throw new ApiError("最多只能同时开启 3 个知识对话 tab，请先关闭一个旧 tab。", 409);
  return db.knowledgeChatSession.create({
    data: {
      projectId,
      title: title || `知识对话 ${activeCount + 1}`,
      position: activeCount,
    },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
}

async function getActiveSession(projectId: string, sessionId?: unknown) {
  if (typeof sessionId === "string" && sessionId.trim()) {
    const session = await db.knowledgeChatSession.findFirst({
      where: { id: sessionId.trim(), projectId, archivedAt: null },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!session) throw new ApiError("对话 tab 不存在或已关闭", 404);
    return session;
  }
  return createSession(projectId);
}

export async function GET(_request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const sessions = await db.knowledgeChatSession.findMany({
      where: { projectId, archivedAt: null },
      orderBy: [{ position: "asc" }, { updatedAt: "desc" }],
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    return NextResponse.json({
      sessions,
      limits: {
        maxTabs: MAX_CHAT_TABS,
        maxStoredMessages: MAX_STORED_MESSAGES,
        historyMessagesForContext: HISTORY_MESSAGES_FOR_CONTEXT,
        historyCharBudget: HISTORY_CHAR_BUDGET,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { projectId } = await params;
    const body = await request.json();

    if (body.action === "create") {
      const session = await createSession(projectId, typeof body.title === "string" ? body.title.trim() : "知识对话");
      return NextResponse.json({ session });
    }

    if (body.action === "archive") {
      const sessionId = requiredString(body.sessionId, "对话 tab");
      await db.knowledgeChatSession.updateMany({
        where: { id: sessionId, projectId, archivedAt: null },
        data: { archivedAt: new Date() },
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "delete") {
      const sessionId = requiredString(body.sessionId, "对话 tab");
      await db.knowledgeChatSession.deleteMany({
        where: { id: sessionId, projectId },
      });
      return NextResponse.json({ ok: true });
    }

    const query = requiredString(body.query, "问题");
    const session = await getActiveSession(projectId, body.sessionId);
    const history = buildHistoryForContext(session.messages.map((message) => ({
      role: message.role,
      content: message.content,
    })));
    const { sources, options } = await retrieveKnowledgeConversationContext({
      projectId,
      query,
      candidateLimit: body.candidateLimit,
      minScore: body.minScore,
      limit: body.limit ?? 12,
      rewriteMode: body.rewriteMode,
      includeHistory: body.includeHistory === true,
    });

    let answer;
    try {
      const generated = await generateKnowledgeChatAnswer({ query, sources, history });
      answer = { ...generated, generated: true };
    } catch (error) {
      if (error instanceof Error && !error.message.includes("DEEPSEEK_API_KEY")) throw error;
      answer = fallbackAnswer(query, sources);
    }

    const citedSources = sources.map((source, index) => ({ ...source, citationId: `S${index + 1}` }));
    await db.$transaction(async (tx) => {
      await tx.knowledgeChatMessage.create({
        data: {
          sessionId: session.id,
          role: "user",
          content: query,
          tokenEstimate: estimateTokens(query),
        },
      });
      await tx.knowledgeChatMessage.create({
        data: {
          sessionId: session.id,
          role: "assistant",
          content: answer.answer,
          sources: citedSources,
          sourceNotes: answer.sourceNotes,
          followups: answer.followups,
          generated: answer.generated,
          tokenEstimate: estimateTokens(answer.answer),
        },
      });
      if (!session.messages.length) {
        await tx.knowledgeChatSession.update({
          where: { id: session.id },
          data: { title: titleFromQuery(query) },
        });
      } else {
        await tx.knowledgeChatSession.update({
          where: { id: session.id },
          data: { updatedAt: new Date() },
        });
      }
    });
    await pruneOldMessages(session.id);
    const updatedSession = await serializeSession(session.id);

    return NextResponse.json({
      session: updatedSession,
      query,
      answer: answer.answer,
      sourceNotes: answer.sourceNotes,
      followups: answer.followups,
      generated: answer.generated,
      sources: citedSources,
      retrieval: {
        rewriteMode: options.rewriteMode,
        includeHistory: options.includeHistory,
        candidateLimit: options.candidateLimit,
        minScore: options.minScore,
        limit: options.limit,
      },
      contextPolicy: {
        storedMessageLimit: MAX_STORED_MESSAGES,
        historyMessagesUsed: history.length,
        historyCharBudget: HISTORY_CHAR_BUDGET,
      },
    });
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError(new ApiError("请求格式无效"));
    return jsonError(error);
  }
}
