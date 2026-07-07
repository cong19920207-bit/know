"use client";

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import hljs from "highlight.js";
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ChevronDown,
  Code2,
  Copy,
  FileCode2,
  FileText,
  GripVertical,
  Hash,
  List,
  ListOrdered,
  MessageSquarePlus,
  Minus,
  Plus,
  Quote,
  Search,
  Scissors,
  Table2,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react";
import { MarkdownPreview } from "@/components/markdown-preview";
import {
  createDefaultBlock,
  inferMermaidType,
  markdownToInitialBlocks,
  normalizeBlockContent,
  type CalloutContent,
  type CodeContent,
  type HeadingContent,
  type KnowledgeRefContent,
  type ListContent,
  type MarkdownContent,
  type MermaidContent,
  type ParagraphContent,
  type PrdBlockDto,
  type PrdBlockType,
  type QuoteContent,
  type RequirementRefContent,
  type TableContent,
  type TodoContent,
} from "@/lib/prd-blocks";

type RequirementLink = {
  requirementId: string;
  requirement?: { id: string; title: string; status?: string };
};

type RetrievalResult = {
  id: string;
  sourceId?: string;
  kind?: string;
  title: string;
  content?: string;
  documentName?: string;
};

type BlockEditorProps = {
  blocks: PrdBlockDto[];
  requirementLinks: RequirementLink[];
  projectId: string;
  onChange: (blocks: PrdBlockDto[]) => void;
  onComment: (blockId: string) => void;
};

const typeLabels: Record<PrdBlockType, string> = {
  paragraph: "正文",
  heading: "标题",
  quote: "引用",
  callout: "提示",
  bulleted_list: "无序列表",
  ordered_list: "有序列表",
  todo: "任务",
  table: "表格",
  code: "代码",
  markdown: "Markdown",
  mermaid: "Mermaid",
  divider: "分割线",
  requirement_ref: "需求引用",
  knowledge_ref: "知识引用",
};

type SlashType = {
  type: PrdBlockType;
  label: string;
  hint: string;
  icon: LucideIcon;
  level?: HeadingContent["level"];
  keywords: string[];
};

type SelectionToolbarState = {
  blockId: string;
  left: number;
  top: number;
};

const slashTypes: SlashType[] = [
  { type: "paragraph", label: "正文", hint: "普通文本段落", icon: FileText, keywords: ["text", "p", "正文", "文本"] },
  { type: "heading", label: "标题 1", hint: "一级标题", icon: Hash, level: 1, keywords: ["h1", "一级", "标题1", "title"] },
  { type: "heading", label: "标题 2", hint: "二级标题", icon: Hash, level: 2, keywords: ["h2", "二级", "标题2"] },
  { type: "heading", label: "标题 3", hint: "三级标题", icon: Hash, level: 3, keywords: ["h3", "三级", "标题3"] },
  { type: "heading", label: "标题 4", hint: "四级标题", icon: Hash, level: 4, keywords: ["h4", "四级", "标题4"] },
  { type: "heading", label: "标题 5", hint: "五级标题", icon: Hash, level: 5, keywords: ["h5", "五级", "标题5"] },
  { type: "quote", label: "引用", hint: "突出引用内容", icon: Quote, keywords: ["quote", "引用"] },
  { type: "callout", label: "提示", hint: "提示、风险或待确认", icon: MessageSquarePlus, keywords: ["callout", "提示", "注意", "风险"] },
  { type: "bulleted_list", label: "无序列表", hint: "项目符号列表", icon: List, keywords: ["bullet", "list", "ul", "无序", "列表"] },
  { type: "ordered_list", label: "有序列表", hint: "编号列表", icon: ListOrdered, keywords: ["ordered", "list", "ol", "有序", "编号", "列表"] },
  { type: "todo", label: "任务", hint: "带勾选框的任务", icon: CheckSquare, keywords: ["todo", "task", "待办", "任务"] },
  { type: "code", label: "代码块", hint: "代码与语法高亮", icon: Code2, keywords: ["code", "代码"] },
  { type: "markdown", label: "Markdown", hint: "粘贴长 Markdown", icon: FileCode2, keywords: ["markdown", "md"] },
  { type: "mermaid", label: "Mermaid", hint: "流程图、时序图等", icon: FileCode2, keywords: ["mermaid", "图", "流程图"] },
  { type: "table", label: "表格", hint: "基础表格", icon: Table2, keywords: ["table", "表格"] },
  { type: "divider", label: "分割线", hint: "分隔内容", icon: Minus, keywords: ["divider", "line", "分割线"] },
  { type: "requirement_ref", label: "需求引用", hint: "插入关联需求", icon: FileText, keywords: ["需求", "requirement", "ref"] },
  { type: "knowledge_ref", label: "知识引用", hint: "引用项目知识", icon: Search, keywords: ["知识", "knowledge", "search"] },
];

export function BlockEditor({ blocks, requirementLinks, projectId, onChange, onComment }: BlockEditorProps) {
  const [slashState, setSlashState] = useState<{ blockId: string; query: string } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [typeMenuState, setTypeMenuState] = useState<{ blockId: string; activeIndex: number } | null>(null);
  const [selectionToolbar, setSelectionToolbar] = useState<SelectionToolbarState | null>(null);
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const editorRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});

  const emit = (next: PrdBlockDto[]) => onChange(reorder(next));

  const updateBlock = (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => {
    emit(blocks.map((block) => block.id === id ? updater(block) : block));
  };

  const convertBlock = (block: PrdBlockDto, type: PrdBlockType, level?: HeadingContent["level"]) => {
    const next = createDefaultBlock(type, block.sortOrder);
    next.id = block.id;
    next.prdId = block.prdId;
    next.parentId = block.parentId ?? null;
    next.attrs = block.attrs ?? null;
    const rawText = blockText(block);
    const text = stripSlashCommand(rawText);
    next.content = normalizeBlockContent(type, next.content);
    if (type === "heading") next.content = { level: level ?? 2, text };
    if (type === "paragraph") next.content = { text };
    if (type === "quote") next.content = { text };
    if (type === "callout") next.content = { tone: "info", emoji: "i", text };
    if (type === "bulleted_list" || type === "ordered_list") next.content = { items: [text] };
    if (type === "todo") next.content = { checked: false, text };
    if (type === "code") next.content = { language: "text", code: text, wrap: true };
    if (type === "markdown") next.content = { source: text, preview: true };
    if (type === "mermaid") next.content = { source: text || "flowchart TD\n  A-->B", diagramType: inferMermaidType(text) };
    return next;
  };

  const transform = (id: string, type: PrdBlockType, level?: HeadingContent["level"]) => {
    setSlashState(null);
    setTypeMenuState(null);
    setSelectionToolbar(null);
    updateBlock(id, (block) => convertBlock(block, type, level));
    setFocusBlockId(id);
  };

  const insertAfter = (id: string, type: PrdBlockType = "paragraph") => {
    const index = blocks.findIndex((block) => block.id === id);
    if (index < 0) return;
    const nextBlock = createDefaultBlock(type, index + 1);
    setTypeMenuState(null);
    emit([...blocks.slice(0, index + 1), nextBlock, ...blocks.slice(index + 1)]);
    setFocusBlockId(nextBlock.id);
  };

  const replaceWith = (id: string, nextBlocks: PrdBlockDto[]) => {
    const index = blocks.findIndex((block) => block.id === id);
    setSlashState(null);
    setTypeMenuState(null);
    emit([...blocks.slice(0, index), ...nextBlocks, ...blocks.slice(index + 1)]);
  };

  const remove = (id: string) => {
    const index = blocks.findIndex((block) => block.id === id);
    const next = blocks.filter((block) => block.id !== id);
    setSlashState(null);
    setTypeMenuState(null);
    emit(next.length ? next : [createDefaultBlock("paragraph", 0)]);
    const previous = blocks[Math.max(0, index - 1)];
    if (previous && next.length) setFocusBlockId(previous.id);
  };

  const move = (id: string, direction: -1 | 1) => {
    const index = blocks.findIndex((block) => block.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    setTypeMenuState(null);
    emit(next);
  };

  const updatePlainText = (block: PrdBlockDto, value: string, selectionStart = value.length) => {
    const shortcut = applyMarkdownShortcut(block, value, transform);
    if (shortcut) return;
    const stableSelectionStart = selectionStart === 0 && value.startsWith("/") ? value.length : selectionStart;
    const query = block.type === "paragraph" ? slashQuery(value, stableSelectionStart) : null;
    const keepSlashOpen = slashState?.blockId === block.id && isSlashCommandDraft(value);
    if (query !== null) {
      if (slashState?.blockId !== block.id || slashState.query !== query) setSlashIndex(0);
      setSlashState({ blockId: block.id, query });
    } else if (!keepSlashOpen) {
      setSlashState(null);
      setSlashIndex(0);
    }
    setTypeMenuState(null);
    updateBlock(block.id, (item) => withText(item, value));
  };

  const pasteMarkdown = (block: PrdBlockDto, event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData("text");
    if (!text.includes("\n")) return;
    event.preventDefault();
    replaceWith(block.id, markdownToInitialBlocks(text));
  };

  const pickSlash = (id: string, item: SlashType) => {
    setSlashState(null);
    setSlashIndex(0);
    transform(id, item.type, item.level);
  };

  const toggleTypeMenu = (block: PrdBlockDto) => {
    setSlashState(null);
    setTypeMenuState((current) => current?.blockId === block.id
      ? null
      : { blockId: block.id, activeIndex: blockTypeOptionIndex(block) });
  };

  const pickType = (id: string, item: SlashType) => {
    setTypeMenuState(null);
    transform(id, item.type, item.level);
  };

  const setTypeActiveIndex = (blockId: string, activeIndex: number) => {
    setTypeMenuState({ blockId, activeIndex });
  };

  const splitBlock = (block: PrdBlockDto, target: HTMLInputElement | HTMLTextAreaElement) => {
    const index = blocks.findIndex((item) => item.id === block.id);
    if (index < 0) return;
    const value = blockText(block);
    const start = target.selectionStart ?? value.length;
    const end = target.selectionEnd ?? start;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const nextBlock = createDefaultBlock("paragraph", index + 1);
    nextBlock.content = { text: after };
    emit([
      ...blocks.slice(0, index),
      withText(block, before),
      nextBlock,
      ...blocks.slice(index + 1),
    ]);
    setSlashState(null);
    setFocusBlockId(nextBlock.id);
  };

  const handleBackspaceAtStart = (block: PrdBlockDto, target: HTMLInputElement | HTMLTextAreaElement) => {
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    if (start !== 0 || end !== 0) return false;
    const value = blockText(block);
    if (value) return false;
    const index = blocks.findIndex((item) => item.id === block.id);
    if (block.type !== "paragraph") {
      updateBlock(block.id, (item) => convertBlock(item, "paragraph"));
      setFocusBlockId(block.id);
      return true;
    }
    if (index <= 0) return false;
    const previous = blocks[index - 1];
    emit([...blocks.slice(0, index), ...blocks.slice(index + 1)]);
    setFocusBlockId(previous.id);
    return true;
  };

  const handleTextKeyDown = (block: PrdBlockDto, event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "/" && block.type === "paragraph" && !event.altKey && !event.ctrlKey && !event.metaKey && isSlashTriggerAtCursor(event.currentTarget)) {
      setSlashState({ blockId: block.id, query: "" });
      setSlashIndex(0);
      setTypeMenuState(null);
    }
    const options = slashState?.blockId === block.id ? slashOptions(slashState.query) : [];
    if (slashState?.blockId === block.id && options.length) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((current) => (current + 1) % options.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex((current) => (current - 1 + options.length) % options.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pickSlash(block.id, options[clampMenuIndex(slashIndex, options.length)] ?? options[0]);
        return;
      }
    }
    if (event.key === "Escape" && slashState?.blockId === block.id) {
      event.preventDefault();
      setSlashState(null);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      splitBlock(block, event.currentTarget);
      return;
    }
    if (event.key === "Backspace" && handleBackspaceAtStart(block, event.currentTarget)) {
      event.preventDefault();
    }
  };

  const handleTypeMenuKeyDown = (block: PrdBlockDto, event: KeyboardEvent<HTMLButtonElement>) => {
    const isOpen = typeMenuState?.blockId === block.id;
    const activeIndex = isOpen ? typeMenuState.activeIndex : blockTypeOptionIndex(block);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setTypeMenuState({
        blockId: block.id,
        activeIndex: (activeIndex + delta + slashTypes.length) % slashTypes.length,
      });
      setSlashState(null);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!isOpen) {
        setTypeMenuState({ blockId: block.id, activeIndex });
        setSlashState(null);
        return;
      }
      pickType(block.id, slashTypes[activeIndex] ?? slashTypes[0]);
      return;
    }
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setTypeMenuState(null);
    }
  };

  const setEditorRef = (id: string, node: HTMLInputElement | HTMLTextAreaElement | null) => {
    editorRefs.current[id] = node;
  };

  const updateSelectionToolbar = (block: PrdBlockDto, target: HTMLInputElement | HTMLTextAreaElement) => {
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? start;
    if (start === end) {
      if (selectionToolbar?.blockId === block.id) setSelectionToolbar(null);
      return;
    }
    const rootRect = editorRootRef.current?.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    if (!rootRect) return;
    const toolbarWidth = 318;
    setSlashState(null);
    setTypeMenuState(null);
    setSelectionToolbar({
      blockId: block.id,
      left: Math.max(0, Math.min(targetRect.left - rootRect.left, rootRect.width - toolbarWidth)),
      top: Math.max(0, targetRect.top - rootRect.top - 54),
    });
  };

  const selectedRange = (blockId: string) => {
    const node = editorRefs.current[blockId];
    if (!node) return null;
    const start = node.selectionStart ?? 0;
    const end = node.selectionEnd ?? start;
    if (start === end) return null;
    return { node, start, end, text: node.value.slice(start, end) };
  };

  const replaceSelection = (blockId: string, replacement: string) => {
    const range = selectedRange(blockId);
    if (!range) return;
    const value = `${range.node.value.slice(0, range.start)}${replacement}${range.node.value.slice(range.end)}`;
    updateBlock(blockId, (item) => withText(item, value));
    setSelectionToolbar(null);
    setFocusBlockId(blockId);
  };

  const copySelection = async (blockId: string, cut = false) => {
    const range = selectedRange(blockId);
    if (!range) return;
    try {
      await navigator.clipboard.writeText(range.text);
    } catch {
      range.node.focus();
      range.node.setSelectionRange(range.start, range.end);
      document.execCommand("copy");
    }
    if (cut) replaceSelection(blockId, "");
  };

  useEffect(() => {
    Object.values(editorRefs.current).forEach((node) => {
      if (node instanceof HTMLTextAreaElement) fitTextarea(node);
    });
  }, [blocks]);

  useEffect(() => {
    const closeWhenOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (editorRootRef.current?.contains(target)) return;
      setSlashState(null);
      setTypeMenuState(null);
      setSelectionToolbar(null);
    };
    document.addEventListener("pointerdown", closeWhenOutside);
    return () => document.removeEventListener("pointerdown", closeWhenOutside);
  }, []);

  useEffect(() => {
    if (!focusBlockId) return;
    const node = editorRefs.current[focusBlockId];
    if (!node) return;
    if (node instanceof HTMLTextAreaElement) fitTextarea(node);
    const value = node.value;
    node.focus();
    node.setSelectionRange(value.length, value.length);
    setFocusBlockId(null);
  }, [blocks, focusBlockId]);

  return <div className="prd-block-editor" ref={editorRootRef}>
    {blocks.map((block, index) => <section className={`prd-block prd-block-${block.type}`} id={`block-${block.id}`} key={block.id}>
      <div className="prd-block-tools" aria-label="块操作">
        <button type="button" title="拖动块"><GripVertical size={14} /></button>
        <BlockTypeControl
          activeIndex={typeMenuState?.blockId === block.id ? typeMenuState.activeIndex : blockTypeOptionIndex(block)}
          block={block}
          open={typeMenuState?.blockId === block.id}
          onActive={(activeIndex) => setTypeActiveIndex(block.id, activeIndex)}
          onKeyDown={(event) => handleTypeMenuKeyDown(block, event)}
          onPick={(item) => pickType(block.id, item)}
          onToggle={() => toggleTypeMenu(block)}
        />
        <button type="button" title="上移" disabled={index === 0} onClick={() => move(block.id, -1)}><ArrowUp size={14} /></button>
        <button type="button" title="下移" disabled={index === blocks.length - 1} onClick={() => move(block.id, 1)}><ArrowDown size={14} /></button>
        <button type="button" title="添加评论" onClick={() => onComment(block.id)}><MessageSquarePlus size={14} /></button>
        <button type="button" title="删除" onClick={() => remove(block.id)}><Trash2 size={14} /></button>
      </div>
      <div className="prd-block-body">
        <BlockRenderer block={block} context={{
          projectId,
          requirementLinks,
          updateBlock,
          updatePlainText,
          pasteMarkdown,
          handleTextKeyDown,
          updateSelectionToolbar,
          setEditorRef,
          showFirstLineHint: index === 0,
        }} />
        {slashState?.blockId === block.id && <SlashMenu
          activeIndex={slashIndex}
          options={slashOptions(slashState.query)}
          onActive={setSlashIndex}
          onPick={(item) => pickSlash(block.id, item)}
        />}
      </div>
      <button className="prd-block-add" type="button" title="在下方新增正文块" onClick={() => insertAfter(block.id)}><Plus size={14} /></button>
    </section>)}
    {selectionToolbar && <SelectionToolbar
      block={blocks.find((block) => block.id === selectionToolbar.blockId) ?? null}
      position={selectionToolbar}
      onComment={(id) => {
        setSelectionToolbar(null);
        onComment(id);
      }}
      onCopy={(id) => copySelection(id)}
      onCut={(id) => copySelection(id, true)}
      onDelete={(id) => replaceSelection(id, "")}
      onTransform={(id, type, level) => transform(id, type, level)}
    />}
  </div>;
}

function BlockRenderer({ block, context }: {
  block: PrdBlockDto;
  context: {
    projectId: string;
    requirementLinks: RequirementLink[];
    updateBlock: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void;
    updatePlainText: (block: PrdBlockDto, value: string, selectionStart?: number) => void;
    pasteMarkdown: (block: PrdBlockDto, event: ClipboardEvent<HTMLTextAreaElement>) => void;
    handleTextKeyDown: (block: PrdBlockDto, event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
    updateSelectionToolbar: (block: PrdBlockDto, target: HTMLInputElement | HTMLTextAreaElement) => void;
    setEditorRef: (id: string, node: HTMLInputElement | HTMLTextAreaElement | null) => void;
    showFirstLineHint: boolean;
  };
}) {
  switch (block.type) {
    case "heading": {
      const content = block.content as HeadingContent;
      return <input
        ref={(node) => context.setEditorRef(block.id, node)}
        className={`prd-heading-input level-${content.level}`}
        value={content.text}
        placeholder="标题"
        onKeyDown={(event) => context.handleTextKeyDown(block, event)}
        onKeyUp={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onMouseUp={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onSelect={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onChange={(event) => context.updatePlainText(block, event.target.value, event.target.selectionStart ?? event.target.value.length)}
      />;
    }
    case "quote": {
      const content = block.content as QuoteContent;
      return <textarea
        ref={(node) => context.setEditorRef(block.id, node)}
        className="prd-quote-input"
        value={content.text}
        placeholder="引用内容"
        onKeyDown={(event) => context.handleTextKeyDown(block, event)}
        onKeyUp={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onMouseUp={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onSelect={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onChange={(event) => context.updatePlainText(block, event.target.value, event.target.selectionStart ?? event.target.value.length)}
      />;
    }
    case "callout":
      return <CalloutEditor block={block} onChange={context.updateBlock} />;
    case "bulleted_list":
    case "ordered_list":
      return <ListEditor block={block} onChange={context.updateBlock} ordered={block.type === "ordered_list"} />;
    case "todo":
      return <TodoEditor block={block} onChange={context.updateBlock} />;
    case "table":
      return <TableEditor block={block} onChange={context.updateBlock} />;
    case "code":
      return <CodeEditor block={block} onChange={context.updateBlock} />;
    case "markdown":
      return <MarkdownBlockEditor block={block} onChange={context.updateBlock} />;
    case "mermaid":
      return <MermaidBlockEditor block={block} onChange={context.updateBlock} />;
    case "divider":
      return <hr className="prd-divider" />;
    case "requirement_ref":
      return <RequirementRefEditor block={block} requirementLinks={context.requirementLinks} onChange={context.updateBlock} />;
    case "knowledge_ref":
      return <KnowledgeRefEditor block={block} projectId={context.projectId} onChange={context.updateBlock} />;
    case "paragraph":
    default: {
      const content = block.content as ParagraphContent;
      return <textarea
        ref={(node) => context.setEditorRef(block.id, node)}
        className="prd-line-editor"
        value={content.text}
        placeholder={context.showFirstLineHint ? "输入 / 唤起菜单，或直接粘贴 Markdown" : ""}
        onPaste={(event) => context.pasteMarkdown(block, event)}
        onKeyDown={(event) => context.handleTextKeyDown(block, event)}
        onKeyUp={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onMouseUp={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onSelect={(event) => context.updateSelectionToolbar(block, event.currentTarget)}
        onChange={(event) => context.updatePlainText(block, event.target.value, event.target.selectionStart ?? event.target.value.length)}
      />;
    }
  }
}

function SelectionToolbar({ block, position, onComment, onCopy, onCut, onDelete, onTransform }: {
  block: PrdBlockDto | null;
  position: SelectionToolbarState;
  onComment: (id: string) => void;
  onCopy: (id: string) => void;
  onCut: (id: string) => void;
  onDelete: (id: string) => void;
  onTransform: (id: string, type: PrdBlockType, level?: HeadingContent["level"]) => void;
}) {
  if (!block) return null;
  return <div
    className="prd-selection-toolbar"
    role="toolbar"
    style={{ left: position.left, top: position.top }}
    onMouseDown={(event) => event.preventDefault()}
  >
    <div className="prd-selection-toolbar-row">
      <button type="button" title="正文" onClick={() => onTransform(block.id, "paragraph")}><Type size={15} /></button>
      <button type="button" title="标题 1" onClick={() => onTransform(block.id, "heading", 1)}>H1</button>
      <button type="button" title="标题 2" onClick={() => onTransform(block.id, "heading", 2)}>H2</button>
      <button type="button" title="标题 3" onClick={() => onTransform(block.id, "heading", 3)}>H3</button>
      <button type="button" title="无序列表" onClick={() => onTransform(block.id, "bulleted_list")}><List size={15} /></button>
      <button type="button" title="有序列表" onClick={() => onTransform(block.id, "ordered_list")}><ListOrdered size={15} /></button>
      <button type="button" title="任务" onClick={() => onTransform(block.id, "todo")}><CheckSquare size={15} /></button>
      <button type="button" title="引用" onClick={() => onTransform(block.id, "quote")}><Quote size={15} /></button>
      <button type="button" title="代码" onClick={() => onTransform(block.id, "code")}><Code2 size={15} /></button>
    </div>
    <div className="prd-selection-toolbar-row">
      <button type="button" title="评论" onClick={() => onComment(block.id)}><MessageSquarePlus size={15} /></button>
      <button type="button" title="剪切" onClick={() => onCut(block.id)}><Scissors size={15} /></button>
      <button type="button" title="复制" onClick={() => onCopy(block.id)}><Copy size={15} /></button>
      <button type="button" title="删除" onClick={() => onDelete(block.id)}><Trash2 size={15} /></button>
    </div>
  </div>;
}

function BlockTypeControl({ block, open, activeIndex, onActive, onKeyDown, onPick, onToggle }: {
  block: PrdBlockDto;
  open: boolean;
  activeIndex: number;
  onActive: (index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onPick: (item: SlashType) => void;
  onToggle: () => void;
}) {
  const label = blockTypeLabel(block);
  return <div className="prd-block-type-control">
    <button
      aria-expanded={open}
      aria-haspopup="listbox"
      className="prd-block-type-button"
      title={`转换类型：${label}`}
      type="button"
      onClick={onToggle}
      onKeyDown={onKeyDown}
    >
      <span>{label}</span>
      <ChevronDown size={12} />
    </button>
    {open && <CommandMenu
      activeIndex={activeIndex}
      className="prd-type-menu"
      emptyText="没有可用类型"
      options={slashTypes}
      onActive={onActive}
      onPick={onPick}
    />}
  </div>;
}

function SlashMenu({ options, activeIndex, onActive, onPick }: { options: SlashType[]; activeIndex: number; onActive: (index: number) => void; onPick: (item: SlashType) => void }) {
  return <CommandMenu
    activeIndex={activeIndex}
    className="prd-slash-menu"
    emptyText="没有匹配的块"
    options={options}
    onActive={onActive}
    onPick={onPick}
  />;
}

function CommandMenu({ options, activeIndex, className, emptyText, onActive, onPick }: {
  options: SlashType[];
  activeIndex: number;
  className: string;
  emptyText: string;
  onActive: (index: number) => void;
  onPick: (item: SlashType) => void;
}) {
  const visibleActiveIndex = clampMenuIndex(activeIndex, options.length);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  useEffect(() => {
    itemRefs.current[visibleActiveIndex]?.scrollIntoView({ block: "nearest" });
  }, [visibleActiveIndex, options.length]);
  if (!options.length) return <div className={`${className} empty`} role="listbox">{emptyText}</div>;
  return <div className={className} role="listbox">
    {options.map((item, index) => {
      const Icon = item.icon;
      return <button
        aria-selected={visibleActiveIndex === index}
        className={visibleActiveIndex === index ? "active" : ""}
        key={`${item.type}-${item.label}`}
        ref={(node) => { itemRefs.current[index] = node; }}
        role="option"
        type="button"
        onMouseEnter={() => onActive(index)}
        onPointerDown={(event) => {
          event.preventDefault();
          onPick(item);
        }}
      >
        <Icon size={15} />
        <span><b>{item.label}</b><small>{item.hint}</small></span>
      </button>;
    })}
  </div>;
}

function CalloutEditor({ block, onChange }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as CalloutContent;
  return <div className={`prd-callout tone-${content.tone}`}>
    <input className="prd-callout-emoji" value={content.emoji} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, emoji: event.target.value.slice(0, 2) || "i" } }))} />
    <select value={content.tone} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, tone: event.target.value as CalloutContent["tone"] } }))}>
      <option value="info">提示</option>
      <option value="warning">注意</option>
      <option value="risk">风险</option>
      <option value="todo">待确认</option>
    </select>
    <textarea value={content.text} placeholder="提示内容" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, text: event.target.value } }))} />
  </div>;
}

function ListEditor({ block, onChange, ordered }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void; ordered: boolean }) {
  const content = block.content as ListContent;
  const updateItem = (index: number, value: string) => onChange(block.id, (item) => {
    const items = [...content.items];
    items[index] = value;
    return { ...item, content: { items } };
  });
  const removeItem = (index: number) => onChange(block.id, (item) => ({ ...item, content: { items: content.items.filter((_, itemIndex) => itemIndex !== index) } }));
  return <div className="prd-list-editor">
    {content.items.map((item, index) => <div key={index} className="prd-list-row">
      <span>{ordered ? `${index + 1}.` : "•"}</span>
      <input value={item} onChange={(event) => updateItem(index, event.target.value)} />
      <button type="button" onClick={() => removeItem(index)}><Trash2 size={13} /></button>
    </div>)}
    <button type="button" onClick={() => onChange(block.id, (item) => ({ ...item, content: { items: [...content.items, ""] } }))}><Plus size={13} />添加项</button>
  </div>;
}

function TodoEditor({ block, onChange }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as TodoContent;
  return <div className="prd-todo-editor">
    <input type="checkbox" checked={content.checked} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, checked: event.target.checked } }))} />
    <input value={content.text} placeholder="任务内容" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, text: event.target.value } }))} />
    <input value={content.assignee ?? ""} placeholder="负责人" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, assignee: event.target.value } }))} />
    <input type="date" value={content.dueDate ?? ""} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, dueDate: event.target.value } }))} />
  </div>;
}

function TableEditor({ block, onChange }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as TableContent;
  return <div className="prd-table-editor">
    <table>
      <tbody>{content.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><textarea value={cell} onChange={(event) => onChange(block.id, (item) => {
        const rows = content.rows.map((sourceRow) => [...sourceRow]);
        rows[rowIndex][cellIndex] = event.target.value;
        return { ...item, content: { rows } };
      })} /></td>)}</tr>)}</tbody>
    </table>
  </div>;
}

function CodeEditor({ block, onChange }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as CodeContent;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(content.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return <div className="prd-code-editor">
    <div className="prd-code-toolbar">
      <select value={content.language} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, language: event.target.value } }))}>
        {["typescript", "javascript", "python", "java", "go", "sql", "json", "yaml", "shell", "markdown", "text"].map((language) => <option key={language} value={language}>{language}</option>)}
      </select>
      <label><input type="checkbox" checked={content.wrap} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, wrap: event.target.checked } }))} />自动换行</label>
      <button type="button" onClick={copy}><Copy size={13} />{copied ? "已复制" : "复制"}</button>
    </div>
    <textarea value={content.code} className="code-textarea" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, code: event.target.value } }))} />
    <CodePreview code={content.code} language={content.language} wrap={content.wrap} />
  </div>;
}

function CodePreview({ code, language, wrap }: { code: string; language: string; wrap: boolean }) {
  const html = useMemo(() => {
    try {
      return hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : hljs.highlightAuto(code).value;
    } catch {
      return escapeHtml(code);
    }
  }, [code, language]);
  return <pre className={wrap ? "code-preview wrap" : "code-preview"}><code dangerouslySetInnerHTML={{ __html: html }} /></pre>;
}

function MarkdownBlockEditor({ block, onChange }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as MarkdownContent;
  return <div className="prd-markdown-editor">
    <label className="prd-inline-toggle"><input type="checkbox" checked={content.preview} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, preview: event.target.checked } }))} />预览</label>
    <textarea value={content.source} placeholder="Markdown 源码" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, source: event.target.value } }))} />
    {content.preview && <MarkdownPreview content={content.source} />}
  </div>;
}

function MermaidBlockEditor({ block, onChange }: { block: PrdBlockDto; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as MermaidContent;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(content.source);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return <div className="prd-mermaid-editor">
    <div className="prd-code-toolbar">
      <select value={content.diagramType} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, diagramType: event.target.value } }))}>
        {["flowchart", "sequenceDiagram", "stateDiagram-v2", "erDiagram", "journey", "gantt"].map((type) => <option key={type} value={type}>{type}</option>)}
      </select>
      <button type="button" onClick={copy}><Copy size={13} />{copied ? "已复制" : "复制源码"}</button>
    </div>
    <textarea value={content.source} onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, source: event.target.value, diagramType: inferMermaidType(event.target.value) } }))} />
    <MermaidPreview source={content.source} blockId={block.id} />
  </div>;
}

function MermaidPreview({ source, blockId }: { source: string; blockId: string }) {
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const trimmedSource = source.trim();
  useEffect(() => {
    let alive = true;
    if (!trimmedSource) return;
    import("mermaid").then(({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
      return mermaid.render(`mermaid-${blockId.replace(/[^a-zA-Z0-9_-]/g, "")}-${Date.now()}`, trimmedSource);
    }).then(({ svg: rendered }) => {
      if (!alive) return;
      setSvg(rendered);
      setError("");
    }).catch((err: unknown) => {
      if (!alive) return;
      setSvg("");
      setError(err instanceof Error ? err.message : "Mermaid 渲染失败");
    });
    return () => { alive = false; };
  }, [trimmedSource, blockId]);
  if (!trimmedSource) return <div className="prd-mermaid-preview" />;
  return <div className="prd-mermaid-preview">{error ? <p className="error">{error}</p> : <div dangerouslySetInnerHTML={{ __html: svg }} />}</div>;
}

function RequirementRefEditor({ block, requirementLinks, onChange }: { block: PrdBlockDto; requirementLinks: RequirementLink[]; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as RequirementRefContent;
  return <div className="prd-ref-editor">
    <select value={content.requirementId} onChange={(event) => {
      const link = requirementLinks.find((item) => item.requirementId === event.target.value || item.requirement?.id === event.target.value);
      const requirement = link?.requirement;
      onChange(block.id, (item) => ({ ...item, content: { requirementId: requirement?.id ?? event.target.value, title: requirement?.title ?? "需求引用", status: requirement?.status ?? "" } }));
    }}>
      <option value="">选择关联需求</option>
      {requirementLinks.map((link) => <option key={link.requirementId} value={link.requirement?.id ?? link.requirementId}>{link.requirement?.title ?? link.requirementId}</option>)}
    </select>
    <b>{content.title}</b>
    {content.status && <span className="tag">{content.status}</span>}
  </div>;
}

function KnowledgeRefEditor({ block, projectId, onChange }: { block: PrdBlockDto; projectId: string; onChange: (id: string, updater: (block: PrdBlockDto) => PrdBlockDto) => void }) {
  const content = block.content as KnowledgeRefContent;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RetrievalResult[]>([]);
  const [error, setError] = useState("");
  const search = async () => {
    setError("");
    try {
      const response = await fetch(`/api/projects/${projectId}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, type: "knowledge", limit: 5 }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "搜索失败");
      setResults(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "搜索失败");
    }
  };
  const pick = (result: RetrievalResult) => onChange(block.id, (item) => ({
    ...item,
    content: {
      sourceType: result.kind ?? "knowledge",
      sourceId: result.sourceId ?? result.id,
      title: result.title,
      excerpt: result.content ?? result.documentName ?? "",
    },
  }));
  return <div className="prd-knowledge-ref-editor">
    <input value={content.title} placeholder="知识标题" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, title: event.target.value } }))} />
    <textarea value={content.excerpt ?? ""} placeholder="摘要" onChange={(event) => onChange(block.id, (item) => ({ ...item, content: { ...content, excerpt: event.target.value } }))} />
    <div className="prd-ref-search">
      <input value={query} placeholder="搜索项目知识" onChange={(event) => setQuery(event.target.value)} />
      <button type="button" onClick={search}><Search size={13} />搜索</button>
    </div>
    {error && <p className="error">{error}</p>}
    {!!results.length && <div className="prd-ref-results">{results.map((result) => <button key={result.id} type="button" onClick={() => pick(result)}><b>{result.title}</b><span>{(result.content ?? "").slice(0, 90)}</span></button>)}</div>}
  </div>;
}

function applyMarkdownShortcut(block: PrdBlockDto, value: string, transform: (id: string, type: PrdBlockType, level?: HeadingContent["level"]) => void) {
  const heading = /^(#{1,5})\s$/.exec(value);
  if (heading) {
    transform(block.id, "heading", heading[1].length as HeadingContent["level"]);
    return true;
  }
  if (value === "- " || value === "* " || value === "+ ") {
    transform(block.id, "bulleted_list");
    return true;
  }
  if (value === "1. ") {
    transform(block.id, "ordered_list");
    return true;
  }
  if (value === "- [ ] ") {
    transform(block.id, "todo");
    return true;
  }
  if (value === "> ") {
    transform(block.id, "quote");
    return true;
  }
  if (value === "---") {
    transform(block.id, "divider");
    return true;
  }
  if (value === "```mermaid") {
    transform(block.id, "mermaid");
    return true;
  }
  if (/^```[\w-]*$/.test(value)) {
    transform(block.id, "code");
    return true;
  }
  return false;
}

function blockText(block: PrdBlockDto) {
  const content = block.content;
  if ("text" in content && typeof content.text === "string") return content.text;
  if ("items" in content && Array.isArray(content.items)) return content.items.join("\n");
  if ("code" in content && typeof content.code === "string") return content.code;
  if ("source" in content && typeof content.source === "string") return content.source;
  return "";
}

function withText(block: PrdBlockDto, text: string): PrdBlockDto {
  if (block.type === "heading") {
    const content = block.content as HeadingContent;
    return { ...block, content: { ...content, text } };
  }
  if (block.type === "quote") return { ...block, content: { text } };
  return { ...block, content: { text } };
}

function stripSlashCommand(value: string) {
  const singleLine = !value.includes("\n");
  if (singleLine && value.trim().startsWith("/")) return "";
  return value;
}

function slashQuery(value: string, selectionStart: number) {
  const safeSelectionStart = Math.min(Math.max(selectionStart, 0), value.length);
  const beforeCursor = value.slice(0, safeSelectionStart);
  const lineStart = beforeCursor.lastIndexOf("\n") + 1;
  const line = beforeCursor.slice(lineStart);
  if (!line.startsWith("/") && isSlashCommandDraft(value)) return value.trim().slice(1).toLowerCase();
  if (!line.startsWith("/")) return null;
  if (line.includes(" ")) return null;
  return line.slice(1).trim().toLowerCase();
}

function isSlashCommandDraft(value: string) {
  const trimmed = value.trim();
  return trimmed.startsWith("/") && !trimmed.includes(" ");
}

function isSlashTriggerAtCursor(target: HTMLInputElement | HTMLTextAreaElement) {
  const start = target.selectionStart ?? 0;
  const end = target.selectionEnd ?? start;
  if (start !== end) return false;
  const beforeCursor = target.value.slice(0, start);
  const lineStart = beforeCursor.lastIndexOf("\n") + 1;
  return beforeCursor.slice(lineStart).trim() === "";
}

function slashOptions(query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return slashTypes;
  return slashTypes.filter((item) => {
    const haystack = [item.label, item.hint, item.type, ...item.keywords].join(" ").toLowerCase();
    return haystack.includes(normalized);
  });
}

function blockTypeOptionIndex(block: PrdBlockDto) {
  if (block.type === "heading") {
    const level = (block.content as HeadingContent).level;
    const index = slashTypes.findIndex((item) => item.type === "heading" && item.level === level);
    return index >= 0 ? index : 1;
  }
  const index = slashTypes.findIndex((item) => item.type === block.type && item.level === undefined);
  return index >= 0 ? index : 0;
}

function blockTypeLabel(block: PrdBlockDto) {
  if (block.type === "heading") return `H${(block.content as HeadingContent).level}`;
  return typeLabels[block.type];
}

function clampMenuIndex(index: number, length: number) {
  if (length <= 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}

function fitTextarea(node: HTMLTextAreaElement) {
  node.style.height = "0px";
  node.style.height = `${Math.max(28, node.scrollHeight)}px`;
}

function reorder(blocks: PrdBlockDto[]) {
  return blocks.map((block, index) => ({ ...block, sortOrder: index }));
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char);
}
