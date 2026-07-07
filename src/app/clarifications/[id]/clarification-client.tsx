"use client";

import Link from "next/link";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, GitBranch, HelpCircle, ListTree, Send, Sparkles } from "lucide-react";

// API resources intentionally share a lightweight row shape in this local workbench.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `${response.status} ${response.statusText}`);
  return data;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function parseAssistantPayload(turn: Row | undefined) {
  if (!turn?.content || turn.role !== "ASSISTANT") return null;
  try { return JSON.parse(turn.content); } catch { return null; }
}

function findLatestOffTopic(session: Row | null) {
  const latestUserTurn = [...(session?.turns ?? [])].reverse().find((turn: Row) => turn.role === "USER");
  const extraction = latestUserTurn?.structuredExtraction;
  return extraction?.relevance === "OFF_TOPIC" && typeof extraction.originalContent === "string"
    ? { originalContent: extraction.originalContent }
    : null;
}

function assistantDisplayContent(turn: Row) {
  const payload = parseAssistantPayload(turn);
  const question = payload?.questions?.[0];
  return [
    payload?.roundGoal,
    question?.question,
    question?.helpText ? `字段说明：${question.helpText}` : "",
    question?.why ? `为什么问：${question.why}` : "",
  ].filter(Boolean).join("\n\n") || turn.content;
}

export default function ClarificationClient({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<Row | null>(null);
  const [sessions, setSessions] = useState<Row[]>([]);
  const [draft, setDraft] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<{ questionId: string | null; values: string[] }>({ questionId: null, values: [] });
  const [message, setMessage] = useState("");
  const [treeOpen, setTreeOpen] = useState(false);

  const assistantPayload = useMemo(() => {
    const assistant = [...(session?.turns ?? [])].reverse().find((turn: Row) => turn.role === "ASSISTANT");
    return parseAssistantPayload(assistant);
  }, [session]);
  const latestOffTopic = useMemo(() => findLatestOffTopic(session), [session]);

  const routeTree = session?.workflowState?.functionDesign?.routeTree;
  const currentQuestion = assistantPayload?.questions?.[0];
  const currentQuestionId = currentQuestion?.id ?? null;
  const selectedOptionValues = selectedOptions.questionId === currentQuestionId ? selectedOptions.values : [];

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      try {
        const next = await api<Row>(`/api/requirement-clarifications/${sessionId}`);
        if (cancelled) return;
        setSession(next);
        if (next.projectId) {
          const list = await api<Row[]>(`/api/projects/${next.projectId}/requirement-clarifications`);
          if (!cancelled) setSessions(list);
        }
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "加载澄清会话失败");
      }
    }

    void loadSession();
    return () => { cancelled = true; };
  }, [sessionId]);

  const postSessionAction = async (url: string, body?: unknown) => {
    try {
      const result = await api<Row>(url, body === undefined ? { method: "POST" } : json(body));
      setSession(result.session ?? result);
      setMessage("");
      return result;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败");
      throw error;
    }
  };

  const submitAnswer = async (event: FormEvent) => {
    event.preventDefault();
    const content = [selectedOptionValues.join("；"), draft.trim()].filter(Boolean).join("\n");
    if (!content.trim()) return;
    const answerResult = await postSessionAction(`/api/requirement-clarifications/${sessionId}/answers`, { content });
    setDraft("");
    setSelectedOptions({ questionId: null, values: [] });
    if (!findLatestOffTopic(answerResult.session ?? answerResult)) {
      await postSessionAction(`/api/requirement-clarifications/${sessionId}/questions`);
    }
  };

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  if (!session) return <main className="clarification-shell"><p>加载中...</p>{message && <p>{message}</p>}</main>;

  return <main className="clarification-shell">
    <aside className="clarification-session-list">
      <Link className="quiet-link" href="/"><ArrowLeft size={16}/>返回工作台</Link>
      <div className="clarification-session-list-head">
        <h2>需求澄清</h2>
        <small>{sessions.length} 个会话</small>
      </div>
      {sessions.map((item) => <Link key={item.id} className={item.id === sessionId ? "active" : ""} href={`/clarifications/${item.id}`}>
        <b>{item.title}</b>
        <small>{item.sessionStatus} · {Math.round((item.readinessScore ?? 0) * 100)}%</small>
      </Link>)}
    </aside>

    <section className="clarification-chat-panel">
      <header className="clarification-page-header">
        <div>
          <small className="clarification-phase-pill">{session.workflowState?.phase ?? "NEED_ANALYSIS"}</small>
          <h1>{session.title}</h1>
        </div>
        <div className="clarification-header-actions">
          <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/context`)}><Sparkles size={16}/>刷新上下文</button>
          <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/questions`)}><HelpCircle size={16}/>下一问</button>
          <button type="button" className="mobile-only" onClick={() => setTreeOpen(true)}><ListTree size={16}/>决策树</button>
        </div>
      </header>

      <div className="clarification-message-list">
        {message && <div className="notice clarification-thread-notice">{message}</div>}
        {!(session.turns ?? []).length && <article className="clarification-empty-thread">
          <HelpCircle size={22}/>
          <b>从第一轮问题开始澄清</b>
          <p>点击“下一问”，或直接在底部输入你已经知道的背景、目标和限制。</p>
        </article>}
        {(session.turns ?? []).map((turn: Row) => <article key={turn.id} className={`clarification-message ${turn.role === "USER" ? "user" : "assistant"}`}>
          <b>{turn.role === "USER" ? "你" : "AI"}</b>
          <p>{turn.role === "ASSISTANT" ? assistantDisplayContent(turn) : turn.content}</p>
        </article>)}
        {latestOffTopic && <article className="clarification-message assistant">
          <b>需要确认</b>
          <p>你刚才的补充似乎没有直接回答当前问题。要把它作为补充背景记录吗？</p>
          <div className="clarification-option-row">
            <button type="button" onClick={async () => {
              await postSessionAction(`/api/requirement-clarifications/${sessionId}/answers`, { content: latestOffTopic.originalContent, recordAsBackground: true });
              setDraft("");
            }}>作为补充背景记录</button>
            <button type="button" onClick={() => setDraft(latestOffTopic.originalContent)}>重新编辑回答</button>
          </div>
        </article>}
      </div>

      <form className="clarification-composer" onSubmit={submitAnswer}>
        {(currentQuestion?.options ?? []).length > 0 && <div className="clarification-option-row">
          {currentQuestion.options.map((option: string) => <button
            type="button"
            key={option}
            className={selectedOptionValues.includes(option) ? "selected" : ""}
            onClick={() => setSelectedOptions((current) => {
              const currentValues = current.questionId === currentQuestionId ? current.values : [];
              if (currentQuestion?.answerType === "single_choice_with_note") {
                return {
                  questionId: currentQuestionId,
                  values: currentValues.includes(option) ? [] : [option],
                };
              }
              return {
                questionId: currentQuestionId,
                values: currentValues.includes(option) ? currentValues.filter((item) => item !== option) : [...currentValues, option],
              };
            })}
          >{option}</button>)}
        </div>}
        <div className="clarification-composer-box">
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleDraftKeyDown} placeholder="补充说明，或回答当前问题"/>
          <button type="submit" className="primary" aria-label="发送回答"><Send size={16}/></button>
        </div>
      </form>
    </section>

    <aside className={`clarification-tree-panel ${treeOpen ? "open" : ""}`}>
      <header>
        <h2>进度与决策树</h2>
        <button type="button" className="mobile-only" onClick={() => setTreeOpen(false)}>关闭</button>
      </header>
      <section>
        <b>当前阶段</b>
        <p>{session.workflowState?.phase ?? "NEED_ANALYSIS"}</p>
      </section>
      <section>
        <b>需求分析</b>
        <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/review`, { phase: "NEED_ANALYSIS", action: "generate" })}>生成确认问卷</button>
        {session.workflowState?.needAnalysis?.review && <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/review`, { phase: "NEED_ANALYSIS", action: "confirm", record: session.workflowState.needAnalysis.review })}><Check size={14}/>确认阶段一</button>}
      </section>
      <section>
        <b>功能设计路线树</b>
        {!routeTree && <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/route-tree`, { action: "generate" })}><GitBranch size={14}/>生成路线树</button>}
        {routeTree && !routeTree.confirmed && <button type="button" onClick={() => postSessionAction(`/api/requirement-clarifications/${sessionId}/route-tree`, { action: "confirm" })}><Check size={14}/>确认路线树</button>}
        <div className="clarification-route-tree">
          {(routeTree?.routes ?? []).map((route: Row) => <div key={route.id} className={`route ${route.status?.toLowerCase()}`}>
            <div><b>{route.title}</b><small>{route.status}</small></div>
            <p>{route.deferredReason || route.recommendationReason}</p>
            <ul>{(route.nodes ?? []).map((node: Row) => <li key={node.id}>{node.status} · {node.title}</li>)}</ul>
          </div>)}
        </div>
      </section>
      <section>
        <b>后续规划</b>
        {(routeTree?.followUpPlans ?? []).map((plan: Row) => <p key={plan.id}>{plan.title}：{plan.reason}</p>)}
      </section>
    </aside>
  </main>;
}
