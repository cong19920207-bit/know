"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  Clipboard,
  Clock3,
  FileClock,
  LoaderCircle,
  MessageSquare,
  RotateCcw,
  Save,
  SearchCheck,
  Sparkles,
  X,
} from "lucide-react";
import { BlockEditor } from "@/components/prd/block-editor";
import { MarkdownPreview } from "@/components/markdown-preview";
import { blocksToMarkdown, createDefaultBlock, markdownToInitialBlocks, type HeadingContent, type PrdBlockDto } from "@/lib/prd-blocks";
import { checkPrdReadiness } from "@/lib/prd-readiness";

type RequirementLink = {
  requirementId: string;
  requirement?: { id: string; title: string; status?: string };
};

type PrdComment = {
  id: string;
  prdId: string;
  blockId?: string | null;
  content: string;
  status: string;
  createdAt: string;
};

type PrdVersion = {
  id: string;
  version: number;
  content: string;
  blocksSnapshot?: unknown;
  summary?: string | null;
  createdAt: string;
};

type PrdDocument = {
  id: string;
  projectId: string;
  title: string;
  status: string;
  currentVersion: number;
  updatedAt: string;
  blocks: PrdBlockDto[];
  versions: PrdVersion[];
  requirementLinks: RequirementLink[];
  comments: PrdComment[];
};

type ReviewIssue = {
  type: string;
  severity: "low" | "medium" | "high";
  blockId?: string;
  message: string;
  suggestion: string;
};

type LocalDraft = {
  updatedAt: string;
  blocks: PrdBlockDto[];
};

const statusLabels: Record<string, string> = {
  DRAFT: "草稿",
  REVIEWING: "评审中",
  CONFIRMED: "已确认",
  ARCHIVED: "已归档",
};

const saveLabels: Record<string, string> = {
  idle: "已保存",
  dirty: "待保存",
  saving: "保存中",
  saved: "已保存",
  failed: "保存失败",
};

export function PrdDocumentClient({ id }: { id: string }) {
  const [prd, setPrd] = useState<PrdDocument | null>(null);
  const [title, setTitle] = useState("");
  const [blocks, setBlocks] = useState<PrdBlockDto[]>([]);
  const [comments, setComments] = useState<PrdComment[]>([]);
  const [issues, setIssues] = useState<ReviewIssue[]>([]);
  const [sideTab, setSideTab] = useState<"comments" | "check" | "versions">("check");
  const [saveStatus, setSaveStatus] = useState<keyof typeof saveLabels>("idle");
  const [error, setError] = useState("");
  const [localDraft, setLocalDraft] = useState<LocalDraft | null>(null);
  const [commentBlockId, setCommentBlockId] = useState("");
  const [commentText, setCommentText] = useState("");
  const [draftBlocks, setDraftBlocks] = useState<PrdBlockDto[] | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [summary, setSummary] = useState("");
  const [versionPreview, setVersionPreview] = useState<PrdVersion | null>(null);
  const [busy, setBusy] = useState("");
  const loadedRef = useRef(false);
  const dirtyRef = useRef(false);
  const draftKey = `prd-draft-${id}`;

  const outline = useMemo(() => blocks.filter((block) => block.type === "heading").map((block) => ({
    id: block.id,
    level: (block.content as HeadingContent).level,
    text: (block.content as HeadingContent).text || "未命名标题",
  })), [blocks]);

  const readiness = useMemo(() => checkPrdReadiness(blocks), [blocks]);
  const openComments = comments.filter((comment) => comment.status !== "RESOLVED");
  const resolvedComments = comments.filter((comment) => comment.status === "RESOLVED");

  const saveBlocks = useCallback(async () => {
    if (!dirtyRef.current) return true;
    setSaveStatus("saving");
    try {
      const saved = await request<PrdBlockDto[]>(`/api/prds/${id}/blocks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocks }),
      });
      setBlocks(saved);
      setPrd((current) => current ? { ...current, blocks: saved, updatedAt: new Date().toISOString() } : current);
      localStorage.removeItem(draftKey);
      dirtyRef.current = false;
      setSaveStatus("saved");
      return true;
    } catch (err) {
      localStorage.setItem(draftKey, JSON.stringify({ updatedAt: new Date().toISOString(), blocks }));
      setSaveStatus("failed");
      setError(err instanceof Error ? err.message : "保存失败，本地草稿已保留");
      return false;
    }
  }, [blocks, draftKey, id]);

  useEffect(() => {
    loadPrd();
    async function loadPrd() {
      setBusy("loading");
      setError("");
      try {
        const data = await request<PrdDocument>(`/api/prds/${id}`);
        setPrd(data);
        setTitle(data.title);
        setBlocks(data.blocks?.length ? data.blocks : [createDefaultBlock("paragraph", 0)]);
        setComments(data.comments ?? []);
        const stored = readLocalDraft(draftKey);
        if (stored && new Date(stored.updatedAt).getTime() > new Date(data.updatedAt).getTime()) setLocalDraft(stored);
        loadedRef.current = true;
        dirtyRef.current = false;
        setSaveStatus("saved");
      } catch (err) {
        setError(err instanceof Error ? err.message : "加载 PRD 失败");
      } finally {
        setBusy("");
      }
    }
  }, [draftKey, id]);

  useEffect(() => {
    if (!loadedRef.current || !dirtyRef.current) return;
    setSaveStatus("dirty");
    const timer = setTimeout(() => { void saveBlocks(); }, 1000);
    return () => clearTimeout(timer);
  }, [blocks, saveBlocks]);

  const updateBlocks = (next: PrdBlockDto[]) => {
    dirtyRef.current = true;
    setBlocks(next);
  };

  const saveTitle = async () => {
    if (!prd || title.trim() === prd.title) return;
    setBusy("title");
    try {
      const updated = await request<PrdDocument>(`/api/prds/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      setPrd(updated);
      setTitle(updated.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : "标题保存失败");
    } finally {
      setBusy("");
    }
  };

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const saved = await saveBlocks();
    if (!saved) return;
    setBusy("publish");
    try {
      const updated = await request<PrdDocument>(`/api/prds/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish", summary }),
      });
      setPrd(updated);
      setSummary("");
      setPublishOpen(false);
      setSideTab("versions");
    } catch (err) {
      setError(err instanceof Error ? err.message : "发布失败");
    } finally {
      setBusy("");
    }
  };

  const copyMarkdown = async () => {
    await navigator.clipboard.writeText(blocksToMarkdown(blocks));
    setSaveStatus("saved");
  };

  const generateDraft = async () => {
    setBusy("generate");
    try {
      const data = await request<{ blocks: PrdBlockDto[] }>(`/api/prds/${id}/generate`, { method: "POST" });
      setDraftBlocks(data.blocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成初稿失败");
    } finally {
      setBusy("");
    }
  };

  const runReview = async () => {
    setBusy("review");
    try {
      const data = await request<{ issues: ReviewIssue[] }>(`/api/prds/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocks }),
      });
      setIssues(data.issues);
      setSideTab("check");
    } catch (err) {
      setError(err instanceof Error ? err.message : "检查失败");
    } finally {
      setBusy("");
    }
  };

  const extractKnowledge = async () => {
    const saved = await saveBlocks();
    if (!saved) return;
    setBusy("extract");
    try {
      const data = await request<unknown[]>(`/api/prds/${id}/extract-knowledge`, { method: "POST" });
      window.alert(`已创建 ${data.length} 条候选知识`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "抽取失败");
    } finally {
      setBusy("");
    }
  };

  const addComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!commentBlockId || !commentText.trim()) return;
    setBusy("comment");
    try {
      const comment = await request<PrdComment>(`/api/prds/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blockId: commentBlockId, content: commentText }),
      });
      setComments((current) => [comment, ...current]);
      setCommentText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "评论失败");
    } finally {
      setBusy("");
    }
  };

  const resolveComment = async (commentId: string) => {
    const updated = await request<PrdComment>(`/api/prd-comments/${commentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RESOLVED" }),
    });
    setComments((current) => current.map((comment) => comment.id === commentId ? updated : comment));
  };

  const restoreVersion = (version: PrdVersion) => {
    const snapshot = Array.isArray(version.blocksSnapshot) ? version.blocksSnapshot as PrdBlockDto[] : markdownToInitialBlocks(version.content);
    updateBlocks(snapshot);
    setVersionPreview(null);
  };

  if (busy === "loading" && !prd) return <main className="prd-doc-page loading"><LoaderCircle className="spin" size={20} />正在加载 PRD</main>;
  if (!prd) return <main className="prd-doc-page"><p className="error">{error || "PRD 不存在"}</p></main>;

  return <main className="prd-doc-page">
    <header className="prd-doc-topbar">
      <Link href={`/?project=${prd.projectId}&tab=prds`}><ArrowLeft size={15} />返回工作台</Link>
      <input className="prd-title-input" value={title} onBlur={saveTitle} onChange={(event) => setTitle(event.target.value)} />
      <span className="tag">{statusLabels[prd.status] ?? prd.status}</span>
      <span className={`save-state ${saveStatus}`}><Save size={14} />{saveLabels[saveStatus]}</span>
      <button type="button" onClick={() => setPublishOpen(true)}><FileClock size={14} />发布版本</button>
      <button type="button" disabled={busy === "generate"} onClick={generateDraft}><Sparkles size={14} />AI 初稿</button>
      <button type="button" disabled={busy === "review"} onClick={runReview}><SearchCheck size={14} />检查 PRD</button>
      <button type="button" onClick={copyMarkdown}><Clipboard size={14} />复制 Markdown</button>
      <button type="button" disabled={busy === "extract"} onClick={extractKnowledge}><Archive size={14} />抽取候选知识</button>
    </header>

    {error && <div className="prd-doc-alert"><span>{error}</span><button type="button" onClick={() => setError("")}>关闭</button></div>}
    {localDraft && <div className="prd-doc-alert draft">
      <span>发现较新的本地草稿，保存于 {dateText(localDraft.updatedAt)}</span>
      <button type="button" onClick={() => { updateBlocks(localDraft.blocks); setLocalDraft(null); }}>恢复</button>
      <button type="button" onClick={() => { localStorage.removeItem(draftKey); setLocalDraft(null); }}>丢弃</button>
    </div>}

    <section className="prd-doc-shell">
      <aside className="prd-doc-outline">
        <h2>大纲</h2>
        {outline.length ? outline.map((item) => <button key={item.id} style={{ paddingLeft: 8 + item.level * 10 }} type="button" onClick={() => scrollToBlock(item.id)}>{item.text}</button>) : <p>暂无标题</p>}
        <h2>完整性</h2>
        <div className="prd-readiness-list">{readiness.map((item) => <span className={item.passed ? "passed" : ""} key={item.key}>{item.passed ? <Check size={13} /> : <X size={13} />}{item.label}</span>)}</div>
      </aside>

      <section className="prd-doc-editor">
        <BlockEditor blocks={blocks} requirementLinks={prd.requirementLinks ?? []} projectId={prd.projectId} onChange={updateBlocks} onComment={(blockId) => { setCommentBlockId(blockId); setSideTab("comments"); }} />
      </section>

      <aside className="prd-doc-sidebar">
        <div className="prd-sidebar-tabs">
          <button className={sideTab === "comments" ? "active" : ""} type="button" onClick={() => setSideTab("comments")}><MessageSquare size={14} />评论</button>
          <button className={sideTab === "check" ? "active" : ""} type="button" onClick={() => setSideTab("check")}><SearchCheck size={14} />检查</button>
          <button className={sideTab === "versions" ? "active" : ""} type="button" onClick={() => setSideTab("versions")}><Clock3 size={14} />版本</button>
        </div>
        {sideTab === "comments" && <section className="prd-side-panel">
          <h3>未解决评论 {openComments.length}</h3>
          {commentBlockId && <form className="prd-comment-form" onSubmit={addComment}>
            <textarea value={commentText} placeholder="输入评论" onChange={(event) => setCommentText(event.target.value)} />
            <button type="submit" disabled={busy === "comment"}>提交评论</button>
          </form>}
          <CommentList comments={openComments} onResolve={resolveComment} />
          {!!resolvedComments.length && <details><summary>已解决 {resolvedComments.length}</summary><CommentList comments={resolvedComments} /></details>}
        </section>}
        {sideTab === "check" && <section className="prd-side-panel">
          <h3>完整性检查</h3>
          <div className="prd-readiness-list">{readiness.map((item) => <span className={item.passed ? "passed" : ""} key={item.key}>{item.passed ? <Check size={13} /> : <X size={13} />}{item.label}</span>)}</div>
          <h3>AI 检查结果</h3>
          {issues.length ? issues.map((issue, index) => <button className={`prd-issue ${issue.severity}`} key={`${issue.type}-${index}`} type="button" onClick={() => issue.blockId && scrollToBlock(issue.blockId)}>
            <b>{issue.message}</b><span>{issue.suggestion}</span>
          </button>) : <p>点击“检查 PRD”获取问题列表。</p>}
        </section>}
        {sideTab === "versions" && <section className="prd-side-panel">
          <h3>版本历史</h3>
          {prd.versions.map((version) => <article className="prd-version-item" key={version.id}>
            <button type="button" onClick={() => setVersionPreview(version)}><b>v{version.version}</b><span>{version.summary || "无版本说明"}</span></button>
            <small>{dateText(version.createdAt)}</small>
          </article>)}
        </section>}
      </aside>
    </section>

    {draftBlocks && <Modal title="AI 生成初稿" onClose={() => setDraftBlocks(null)}>
      <div className="prd-preview-modal-body"><MarkdownPreview content={blocksToMarkdown(draftBlocks)} /></div>
      <div className="modal-actions"><button type="button" onClick={() => setDraftBlocks(null)}>取消</button><button className="primary" type="button" onClick={() => { updateBlocks(draftBlocks); setDraftBlocks(null); }}>替换当前 blocks</button></div>
    </Modal>}

    {publishOpen && <Modal title="发布版本" onClose={() => setPublishOpen(false)}>
      <form className="form" onSubmit={publish}>
        <label>版本说明<textarea value={summary} placeholder="本次更新说明" onChange={(event) => setSummary(event.target.value)} /></label>
        <div className="modal-actions"><button type="button" onClick={() => setPublishOpen(false)}>取消</button><button className="primary" disabled={busy === "publish"}>发布</button></div>
      </form>
    </Modal>}

    {versionPreview && <Modal title={`版本 v${versionPreview.version}`} onClose={() => setVersionPreview(null)}>
      <div className="prd-preview-modal-body"><MarkdownPreview content={blocksToMarkdown(Array.isArray(versionPreview.blocksSnapshot) ? versionPreview.blocksSnapshot as PrdBlockDto[] : markdownToInitialBlocks(versionPreview.content))} /></div>
      <div className="modal-actions"><button type="button" onClick={() => setVersionPreview(null)}>关闭</button><button className="primary" type="button" onClick={() => restoreVersion(versionPreview)}><RotateCcw size={14} />恢复为当前草稿</button></div>
    </Modal>}
  </main>;
}

function CommentList({ comments, onResolve }: { comments: PrdComment[]; onResolve?: (id: string) => void }) {
  if (!comments.length) return <p>暂无评论</p>;
  return <div className="prd-comment-list">{comments.map((comment) => <article key={comment.id}>
    <button type="button" onClick={() => comment.blockId && scrollToBlock(comment.blockId)}>{comment.content}</button>
    <small>{dateText(comment.createdAt)}</small>
    {onResolve && <button type="button" onClick={() => onResolve(comment.id)}>解决</button>}
  </article>)}</div>;
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={onClose}>
    <section className="modal surface prd-doc-modal" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-head"><h2>{title}</h2><button type="button" onClick={onClose}><X size={15} /></button></div>
      {children}
    </section>
  </div>;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error ?? "请求失败");
  return data as T;
}

function readLocalDraft(key: string) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as LocalDraft;
    return value?.updatedAt && Array.isArray(value.blocks) ? value : null;
  } catch {
    return null;
  }
}

function scrollToBlock(id: string) {
  document.getElementById(`block-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

function dateText(value: string) {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}
