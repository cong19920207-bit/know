"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive, BookOpen, Boxes, Check, ChevronRight, ClipboardList, Code2, Download, Eye, FileText, FolderKanban, Map as MapIcon,
  HelpCircle, Lightbulb, LoaderCircle, MessageSquareText, Network, Pencil, Plus, Search, Send, SlidersHorizontal, Sparkles, Trash2, Upload, UserRound, Users, X,
} from "lucide-react";
import {
  analysisPriorityLabels,
  buildAnalysisMarkdown,
  getRequirementProjectTypeLabel,
  getRequirementQuestionGroups,
  getRequirementQuestions,
  prototypeToolLabels,
  requirementAnalysisResearchReferences,
  requirementTypeOptions,
  sourceOptions,
  urgencyOptions,
} from "@/lib/requirement-analysis";
import { buildPromptDebugCatalog } from "@/lib/prompt-debug";
import { MarkdownPreview } from "@/components/markdown-preview";
import { PRD_TEMPLATE_KEYS, prdTemplateLabels } from "@/lib/prd-templates";
import {
  RAW_MATERIAL_ACCEPT,
  RAW_MATERIAL_MAX_FILE_SIZE_MB,
  buildLlmConfirmationSnapshot,
  rawMaterialTypeLabels,
  segmentSourceLabels,
  segmentationRelationTypeLabels,
  simulatedRoleTypeLabels,
  userInsightStatusLabels,
  userProfileTypeLabels,
  userSampleTypeLabels,
} from "@/lib/user-insights";

// API resources intentionally share a lightweight row shape in this local workbench.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Tab = "projects" | "prompts" | "user-samples" | "segmentation-models" | "user-segments" | "user-profiles" | "role-simulations" | "clarifications" | "analysis" | "structure" | "requirements" | "prds" | "changes" | "knowledge-updates" | "documents" | "candidates" | "knowledge" | "search";
type Run = (name: string, action: () => Promise<unknown>) => Promise<void>;
type OpenClarificationFor = (payload: Row) => Promise<void>;

const navSections: Array<{ label: string; items: Array<[Tab, string, typeof FolderKanban]> }> = [
  { label: "工作空间", items: [["projects", "项目管理", FolderKanban], ["prompts", "Prompt 调试", Code2]] },
  { label: "用户洞察", items: [["user-samples", "用户样本", Users], ["segmentation-models", "分层模型", Network], ["user-segments", "用户分群/聚类", Boxes], ["user-profiles", "用户画像", UserRound], ["role-simulations", "角色模拟", MessageSquareText]] },
  { label: "产品规划", items: [["analysis", "需求分析和业务逻辑", ClipboardList], ["requirements", "需求池", Lightbulb], ["prds", "PRD", FileText], ["changes", "更新建议", Boxes]] },
  { label: "知识中心", items: [["knowledge-updates", "知识库更新", Upload], ["documents", "文档与 Chunk", FileText], ["candidates", "候选知识审核", Check], ["knowledge", "知识库", BookOpen], ["search", "语义检索", Search]] },
];
navSections[2]?.items.splice(1, 0, ["structure", "结构地图", MapIcon]);
navSections[2]?.items.unshift(["clarifications", "需求澄清", HelpCircle]);
const tabMeta = Object.fromEntries(navSections.flatMap((section) => section.items.map(([key, label]) => [key, label])));
const labels: Record<string, string> = {
  PLANNING: "规划中", DEVELOPING: "开发中", LIVE: "已上线", ITERATING: "迭代中", ARCHIVED: "已归档",
  BACKLOG: "待规划", PLANNED: "已规划", IN_PROGRESS: "进行中", DONE: "已完成",
  UPLOADED: "已上传", PARSING: "解析中", PARSED: "已解析", CLEANING: "清洗中", REVIEW_REQUIRED: "待确认清洗", CLEANED: "已清洗", FAILED: "失败", READY: "已就绪",
  PENDING: "待处理", INDEXING: "索引中", INDEXED: "已索引", PENDING_CONFIRM: "待审核",
  CONFIRMED: "已确认", DEPRECATED: "已废弃", HISTORICAL_REFERENCE: "历史参考",
  REVIEWING: "评审中",
  DRAFT: "草稿", NEEDS_INPUT: "待补充", INFO_CONFIRMED: "信息已确认", FRAMEWORK_GENERATED: "决策包已生成",
  FRAMEWORK_CONFIRMED: "决策包已确认", MINDMAP_GENERATED: "结构地图已生成",
  BUSINESS_LOGIC_GENERATED: "业务逻辑已生成", PROTOTYPE_PROMPT_GENERATED: "Prompt 已生成", READY_FOR_ARCHIVE: "待人工归档",
  FRAMEWORK: "需求决策包", MINDMAP: "结构地图", BUSINESS_LOGIC: "业务逻辑规格", PROTOTYPE_PROMPT: "原型 Prompt",
};
Object.assign(labels, {
  ADD: "新增",
  MODIFY: "修改",
  REPLACE: "替换",
  DEPRECATE: "废弃",
  RESTORE: "恢复",
  APPROVED: "已批准",
  REJECTED: "已拒绝",
  CONTEXT_READY: "上下文就绪",
  ASKING: "追问中",
  SYNTHESIZING: "合成中",
  DECISION_REVIEW: "决策评审",
  PRD_DRAFT_CREATED: "PRD 草稿已创建",
  NEEDS_CONTEXT: "待补上下文",
  NEEDS_EVIDENCE: "待补证据",
  NEEDS_CLARIFICATION: "继续澄清",
  BLOCKED_BY_CONFLICT: "冲突阻塞",
  READY_FOR_SYNTHESIS: "可生成决策包",
  READY_FOR_PRD: "可承接 PRD",
  EXPERIMENT_FIRST: "先实验",
  NOT_RECOMMENDED: "不建议推进",
  DO: "建议做",
  PAUSE: "暂缓",
  EVIDENCE_NEEDED: "补证据",
  REJECT: "拒绝",
});

const knowledgeTypes: Record<string, string> = {
  BUSINESS_RULE: "业务规则", PRODUCT_FEATURE: "产品功能", PROCESS: "流程", TERM: "术语",
  CONSTRAINT: "约束", DECISION: "决策", OTHER: "其他",
};
const priorityLabels = ["普通", "较高", "高", "紧急"];
const clarificationDimensionLabels: Record<string, string> = {
  originalNeed: "原始需求",
  businessGoal: "商业目标",
  projectGoal: "项目目标",
  targetUsers: "目标用户",
  evidenceLedger: "证据账本",
  opportunitySpace: "机会空间",
  solutionSpace: "方案空间",
  featureScope: "功能范围",
  businessRules: "业务规则",
  metricsAcceptance: "指标验收",
  riskCompliance: "风险合规",
  knowledgeConsistency: "知识一致性",
  llmEvaluation: "LLM 评估",
};
const prdGateClarificationDimensions = ["businessGoal", "targetUsers", "featureScope", "businessRules", "metricsAcceptance", "riskCompliance"];
const percentText = (value?: number | null) => `${Math.round(Number(value ?? 0) * 100)}%`;

const analysisMethodGuides = [
  {
    title: "证据账本",
    detail: "事实 / 原话 / 数据 / 观点 / 假设分层",
    description: "把所有需求输入拆成可追溯的证据层，避免把事实、观点和未经验证的假设混在一起做决策。",
    fields: [
      ["事实", "已经发生且可以核验的信息，例如现有流程、已上线能力、明确限制。"],
      ["原话", "用户、客户、老板或一线同学的原始表达，用来保留真实语境。"],
      ["数据", "埋点、转化率、工单量、样本规模、频次等可量化依据。"],
      ["观点", "干系人的判断、偏好或解释，需要标注来源和角色。"],
      ["假设", "当前还没有被证明的判断，后续要进入验证闭环。"],
    ],
  },
  {
    title: "机会树",
    detail: "Outcome -> Opportunity -> Solution -> Experiment",
    description: "先明确目标结果，再识别机会空间，最后才讨论方案和实验，防止一上来就锁死功能形态。",
    fields: [
      ["Outcome", "想影响的业务或用户结果，例如留存、转化、效率、满意度。"],
      ["Opportunity", "导致目标未达成的用户问题、场景缺口或流程断点。"],
      ["Solution", "针对机会提出的候选方案，不在此阶段过早承诺实现范围。"],
      ["Experiment", "验证机会或方案是否成立的最小实验、访谈或灰度动作。"],
    ],
  },
  {
    title: "评分决策",
    detail: "RICE / ICE / WSJF + confidence",
    description: "用可解释的评分把优先级显性化，重点不是制造精确数字，而是暴露最脆弱的参数。",
    fields: [
      ["RICE", "Reach、Impact、Confidence、Effort，用覆盖人数、影响、信心和成本计算优先级。"],
      ["ICE", "Impact、Confidence、Ease，适合早期快速比较多个机会或方案。"],
      ["WSJF", "Cost of Delay / Job Size，适合评估延期成本和实施规模。"],
      ["confidence", "证据可靠度；样本少、数据弱或争议大时要降低优先级可信度。"],
    ],
  },
  {
    title: "范围切片",
    detail: "P0 / P1 / P2、非目标、灰度和回滚",
    description: "把方案拆成本期必须做、建议做、后续做和明确不做，控制范围膨胀并保留上线退路。",
    fields: [
      ["P0", "本期必须交付的最小闭环，缺少它就无法验证核心价值。"],
      ["P1", "本版本建议包含，但可以在时间、风险或证据不足时降级。"],
      ["P2", "后续版本再排期的增强项或规模化能力。"],
      ["非目标", "本期明确不解决的场景，帮助团队减少隐性承诺。"],
      ["灰度和回滚", "上线人群、开关、兼容策略、异常兜底和撤回标准。"],
    ],
  },
  {
    title: "验证闭环",
    detail: "指标、实验、监控、复盘和停止标准",
    description: "为上线前后设定验证路径，确保需求不是交付即结束，而是能被观察、复盘和迭代。",
    fields: [
      ["指标", "要观察的成功指标、护栏指标和反向指标。"],
      ["实验", "访谈、可用性测试、A/B、灰度或人工验证方案。"],
      ["监控", "上线后的数据看板、告警、异常样本和反馈入口。"],
      ["复盘", "在固定时间回看目标是否达成、假设是否被证伪。"],
      ["停止标准", "继续投入、降级、回滚或停止需求的触发条件。"],
    ],
  },
];

const tabKeys: Tab[] = ["projects", "prompts", "user-samples", "segmentation-models", "user-segments", "user-profiles", "role-simulations", "clarifications", "analysis", "structure", "requirements", "prds", "changes", "knowledge-updates", "documents", "candidates", "knowledge", "search"];
const isTab = (value: string | null): value is Tab => !!value && tabKeys.includes(value as Tab);
const readInitialProjectId = () => typeof window === "undefined"
  ? ""
  : new URLSearchParams(window.location.search).get("project") || window.localStorage.getItem("knoa.projectId") || "";
const readInitialTab = (): Tab => {
  if (typeof window === "undefined") return "projects";
  const params = new URLSearchParams(window.location.search);
  const urlTab = params.get("tab");
  const savedTab = window.localStorage.getItem("knoa.tab");
  return isTab(urlTab) ? urlTab : isTab(savedTab) ? savedTab : "projects";
};

async function api<T = Row>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error ?? "请求失败");
  return data as T;
}
const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const dateText = (value?: string) => value ? new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value)) : "-";
const dateTimeText = (value?: string) => value ? new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "-";

function Status({ value }: { value?: string }) {
  return <span className={`status ${value === "FAILED" || value === "DEPRECATED" ? "bad" : ""}`}>{labels[value ?? ""] ?? value ?? "-"}</span>;
}
function Empty({ children }: { children: string }) { return <div className="empty">{children}</div>; }

export default function Workbench() {
  const pathname = usePathname();
  const router = useRouter();
  const [projects, setProjects] = useState<Row[]>([]);
  const [projectId, setProjectId] = useState("");
  const [tab, setTab] = useState<Tab>("projects");
  const [browserStateLoaded, setBrowserStateLoaded] = useState(false);
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const project = projects.find((item) => item.id === projectId);
  const handleTabChange = (nextTab: Tab) => {
    if (nextTab !== "projects" && !projectId) {
      setTab("projects");
      setMessage("请先创建或选择一个项目，再进入该工作区。");
      return;
    }
    setMessage("");
    setTab(nextTab);
  };

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setProjectId(readInitialProjectId());
      setTab(readInitialTab());
      setBrowserStateLoaded(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!browserStateLoaded) return;
    const params = new URLSearchParams(window.location.search);
    if (projectId) params.set("project", projectId);
    else params.delete("project");
    params.set("tab", tab);
    const query = params.toString();
    const nextPath = query ? `${pathname}?${query}` : pathname;
    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (currentPath !== nextPath) router.replace(nextPath, { scroll: false });
    window.localStorage.setItem("knoa.tab", tab);
    if (projectId) window.localStorage.setItem("knoa.projectId", projectId);
    else window.localStorage.removeItem("knoa.projectId");
  }, [browserStateLoaded, pathname, projectId, router, tab]);

  const loadProjects = useCallback(async () => {
    const rows = await api<Row[]>("/api/projects");
    setProjects(rows);
    setProjectId((current) => rows.some((item) => item.id === current) ? current : rows[0]?.id || "");
  }, []);
  const loadWorkspace = useCallback(async () => {
    if (!projectId) { setData({}); return; }
    const names = ["user-samples", "segmentation-models", "user-segments", "user-profiles", "role-simulations", "requirement-clarifications", "requirements", "requirement-analyses", "documents", "candidates", "knowledge", "prds", "changesets", "knowledge-updates"];
    const rows = await Promise.all(names.map((name) => api<Row[]>(`/api/projects/${projectId}/${name}`)));
    setData(Object.fromEntries(names.map((name, index) => [name === "changesets" ? "changes" : name === "requirement-analyses" ? "analysis" : name === "requirement-clarifications" ? "clarifications" : name, rows[index]])));
  }, [projectId]);
  useEffect(() => {
    async function start() { try { await loadProjects(); } catch (error) { setMessage(error instanceof Error ? error.message : "加载项目失败"); } }
    void start();
  }, [loadProjects]);
  useEffect(() => {
    async function start() { try { await loadWorkspace(); } catch (error) { setMessage(error instanceof Error ? error.message : "加载项目数据失败"); } }
    void start();
  }, [loadWorkspace]);

  async function run(name: string, action: () => Promise<unknown>) {
    setBusy(name); setMessage("");
    try { await action(); setMessage(`${name}完成`); await Promise.all([loadProjects(), loadWorkspace()]); }
    catch (error) { setMessage(error instanceof Error ? error.message : `${name}失败`); }
    finally { setBusy(""); }
  }
  const openClarificationFor: OpenClarificationFor = async (payload) => {
    let savedId = "";
    await run("启动需求澄清对话", async () => {
      const initialMessage = [payload.title, payload.manualContext].filter(Boolean).join("\n\n");
      const saved = await api<Row>(`/api/projects/${projectId}/requirement-clarifications`, json({
        title: payload.title,
        initialMessage,
        requirementId: payload.requirementId,
        analysisId: payload.analysisId,
        manualContext: payload.manualContext,
        useKnowledgeContext: payload.useKnowledgeContext ?? true,
        selectedUserSegmentIds: payload.selectedUserSegmentIds ?? [],
        selectedUserProfileIds: payload.selectedUserProfileIds ?? [],
        selectedSegmentationModelIds: payload.selectedSegmentationModelIds ?? [],
      }));
      savedId = saved.id;
    });
    if (savedId) window.location.href = `/clarifications/${savedId}`;
  };
  async function deleteProject(item: Row) {
    if (!window.confirm(`确定彻底删除项目“${item.name}”吗？项目下的全部数据都会被删除且无法恢复。`)) return;
    await run("删除项目", async () => { await api(`/api/projects/${item.id}`, { method: "DELETE" }); setProjectId(""); setData({}); });
  }

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Sparkles size={17}/></span><div>Knoa<small>产品知识工作台</small></div></div>
      <label className="project-picker"><small>当前项目</small><select value={projectId} disabled={!projects.length} onChange={(event) => setProjectId(event.target.value)}>{projects.length ? projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>) : <option>暂无项目</option>}</select></label>
      <nav>{navSections.map((section) => <section className="nav-section" key={section.label}><p>{section.label}</p>{section.items.map(([key, title, Icon]) => <button key={key} className={tab === key ? "nav active" : "nav"} onClick={() => handleTabChange(key)}><Icon size={16}/><span>{title}</span>{tab === key && <ChevronRight className="nav-arrow" size={14}/>}</button>)}</section>)}</nav>
      <div className="service"><span/><div><b>服务运行中</b><small>MySQL 数据 · Qdrant 索引</small></div></div>
    </aside>
    <section className={tab === "knowledge" ? "workspace knowledge-workspace" : "workspace"}>
      <header><div><p className="eyebrow">{tabMeta[tab]}</p><h1>{tab === "projects" ? "项目管理" : project?.name}</h1><p>{tab === "projects" ? "项目概览、状态与工作空间入口" : project?.description || "项目知识生命周期工作台"}</p></div>{tab !== "projects" && <Status value={project?.stage}/>}</header>
      {message && <div className="notice">{message}</div>}
      {tab === "projects" && <ProjectManagement projects={projects} project={project} setProjectId={setProjectId} deleteProject={deleteProject} run={run} busy={busy}/>}
      {tab === "prompts" && <PromptDebugModule/>}
      {tab === "user-samples" && <UserSamplesModule rows={data["user-samples"] ?? []} projectId={projectId} run={run} busy={busy}/>}
      {tab === "segmentation-models" && <SegmentationModelsModule rows={data["segmentation-models"] ?? []} samples={data["user-samples"] ?? []} projectId={projectId} run={run}/>}
      {tab === "user-segments" && <UserSegmentsModule rows={data["user-segments"] ?? []} models={data["segmentation-models"] ?? []} samples={data["user-samples"] ?? []} projectId={projectId} run={run} openClarificationFor={openClarificationFor}/>}
      {tab === "user-profiles" && <UserProfilesModule rows={data["user-profiles"] ?? []} segments={data["user-segments"] ?? []} projectId={projectId} run={run} openClarificationFor={openClarificationFor}/>}
      {tab === "role-simulations" && <RoleSimulationsModule rows={data["role-simulations"] ?? []} profiles={data["user-profiles"] ?? []} segments={data["user-segments"] ?? []} models={data["segmentation-models"] ?? []} projectId={projectId} run={run} openClarificationFor={openClarificationFor}/>}
      {tab === "clarifications" && <RequirementClarificationsModule rows={data.clarifications ?? []} requirements={data.requirements ?? []} analyses={data.analysis ?? []} segments={data["user-segments"] ?? []} profiles={data["user-profiles"] ?? []} models={data["segmentation-models"] ?? []} projectId={projectId} run={run}/>}
      {tab === "analysis" && <RequirementAnalysisModule rows={data.analysis ?? []} requirements={data.requirements ?? []} modules={project?.modules ?? []} projectId={projectId} run={run} openClarificationFor={openClarificationFor}/>}
      {tab === "structure" && <StructureMapModule rows={data.analysis ?? []}/>}
      {tab === "requirements" && <Requirements rows={data.requirements ?? []} modules={project?.modules ?? []} projectId={projectId} run={run} openClarificationFor={openClarificationFor}/>}
      {tab === "knowledge-updates" && <KnowledgeUpdates rows={data["knowledge-updates"] ?? []} projectId={projectId} run={run} busy={busy}/>}
      {tab === "documents" && <Documents rows={data.documents ?? []} modules={project?.modules ?? []} projectId={projectId} run={run} busy={busy}/>}
      {tab === "candidates" && <Candidates rows={data.candidates ?? []} run={run}/>}
      {tab === "knowledge" && <Knowledge rows={data.knowledge ?? []} run={run}/>}
      {tab === "prds" && <Prds rows={data.prds ?? []} requirements={data.requirements ?? []} projectId={projectId} run={run}/>}
      {tab === "search" && <SemanticSearch projectId={projectId}/>}
      {tab === "changes" && <Changes rows={data.changes ?? []} projectId={projectId} run={run}/>}
    </section>
  </main>;
}

function ProjectManagement({ projects, project, setProjectId, deleteProject, run, busy }: { projects: Row[]; project?: Row; setProjectId:(id:string)=>void; deleteProject:(item:Row)=>Promise<void>; run:Run; busy:string }) {
  const [modal, setModal] = useState<Row | null | undefined>(undefined);
  const counts = project?._count ?? {};
  const portfolio = projects.reduce((total, item) => {
    const itemCounts = item._count ?? {};
    total.modules += itemCounts.modules ?? item.modules?.length ?? 0;
    total.requirements += itemCounts.requirements ?? 0;
    total.analyses += itemCounts.requirementAnalyses ?? 0;
    total.documents += itemCounts.documents ?? 0;
    total.knowledge += itemCounts.knowledge ?? 0;
    total.prds += itemCounts.prds ?? 0;
    if (item.stage !== "ARCHIVED") total.active += 1;
    return total;
  }, { active: 0, modules: 0, requirements: 0, analyses: 0, documents: 0, knowledge: 0, prds: 0 });
  const currentModules: Row[] = project?.modules ?? [];
  const currentReadiness = [
    { label: "模块地图", value: currentModules.length, hint: "产品边界是否清楚" },
    { label: "需求池", value: counts.requirements ?? 0, hint: "待判断机会数量" },
    { label: "分析链路", value: counts.requirementAnalyses ?? 0, hint: "已进入决策分析" },
    { label: "知识沉淀", value: counts.knowledge ?? 0, hint: "可复用正式知识" },
  ];
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const moduleIds = form.getAll("moduleId");
    const moduleNames = form.getAll("moduleName");
    const moduleDescriptions = form.getAll("moduleDescription");
    const modules = moduleNames.map((name, index) => ({
      id: typeof moduleIds[index] === "string" ? moduleIds[index] : "",
      name,
      description: moduleDescriptions[index] ?? "",
    }));
    const body = { name: form.get("name"), description: form.get("description"), stage: form.get("stage"), modules };
    run(modal ? "更新项目" : "创建项目", async () => {
      const saved = await api<Row>(modal ? `/api/projects/${modal.id}` : "/api/projects", { ...json(body), method: modal ? "PATCH" : "POST" });
      if (!modal) setProjectId(saved.id); setModal(undefined);
    });
  };
  return <section className="stack">
    <section className="executive-board">
      <article className="surface executive-hero">
        <div>
          <span className="tag">组合态势</span>
          <h2>{project ? project.name : "暂无当前项目"}</h2>
          <p>{project?.description || "选择一个项目后，可在这里查看模块、需求、分析、文档和知识沉淀的推进情况。"}</p>
        </div>
        <div className="executive-actions">
          {project && <button onClick={() => run("重建项目索引", () => api(`/api/projects/${project.id}/index`, { method:"POST" }))}>重建项目索引</button>}
          <button className="primary" onClick={() => setModal(null)}><Plus size={15}/>新建项目</button>
        </div>
      </article>
      <section className="executive-metrics">
        {[["项目总数", projects.length, `${portfolio.active} 个进行中`], ["产品模块", portfolio.modules, "用于归属需求和分析"], ["需求/分析", `${portfolio.requirements}/${portfolio.analyses}`, "需求池与决策链路"], ["知识资产", portfolio.knowledge + portfolio.documents, `${portfolio.documents} 文档 · ${portfolio.knowledge} 知识`]].map(([label, value, hint]) => <article className="surface executive-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{hint}</small></article>)}
      </section>
    </section>
    {project && <section className="surface current-project-panel">
      <div className="current-project-main">
        <div className="heading"><div><span className="tag">当前工作重点</span><h2>{project.name}</h2></div><Status value={project.stage}/></div>
        <p>{project.description || "暂无项目说明，建议补充目标用户、业务目标和本期边界，便于评审时快速理解上下文。"}</p>
        <div className="module-chip-list">{currentModules.length ? currentModules.slice(0, 8).map((item) => <span key={item.id}>{item.name}</span>) : <span>还没有维护产品模块</span>}</div>
      </div>
      <div className="readiness-grid">{currentReadiness.map((item) => <div key={item.label}><span>{item.label}</span><strong>{item.value}</strong><small>{item.hint}</small></div>)}</div>
    </section>}
    <div className="management-toolbar"><div><h2>项目组合</h2><p>面向管理评审，快速比较每个项目的模块覆盖、需求输入和知识沉淀。</p></div><button className="primary" onClick={() => setModal(null)}><Plus size={15}/>新建项目</button></div>
    <section className="surface portfolio-table-wrap">{projects.length ? <table className="portfolio-table"><thead><tr><th>项目</th><th>状态</th><th>模块</th><th>需求</th><th>分析</th><th>文档</th><th>知识</th><th>PRD</th><th/></tr></thead><tbody>{projects.map((item) => <tr className={project?.id === item.id ? "selected" : ""} key={item.id}>
      <td><b>{item.name}</b><small>{item.description || "暂无项目说明"}</small></td>
      <td><Status value={item.stage}/></td>
      <td>{item._count?.modules ?? item.modules?.length ?? 0}</td>
      <td>{item._count?.requirements ?? 0}</td>
      <td>{item._count?.requirementAnalyses ?? 0}</td>
      <td>{item._count?.documents ?? 0}</td>
      <td>{item._count?.knowledge ?? 0}</td>
      <td>{item._count?.prds ?? 0}</td>
      <td><div className="row-actions"><button className={project?.id === item.id ? "primary" : ""} onClick={() => setProjectId(item.id)}>{project?.id === item.id ? "当前" : "进入"}</button><button onClick={() => setModal(item)}><Pencil size={13}/></button><button className="danger" disabled={!!busy} onClick={() => deleteProject(item)}><Trash2 size={13}/></button></div></td>
    </tr>)}</tbody></table> : <section className="empty">还没有项目，创建一个开始工作</section>}</section>
    {modal !== undefined && <Modal title={modal ? "编辑项目" : "新建项目"} onClose={() => setModal(undefined)}><form className="form" onSubmit={submit}><input name="name" defaultValue={modal?.name} placeholder="项目名称" required/><textarea name="description" defaultValue={modal?.description} placeholder="项目说明"/>{modal && <select name="stage" defaultValue={modal.stage}>{["PLANNING","DEVELOPING","LIVE","ITERATING","ARCHIVED"].map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select>}<ProjectModuleEditor modules={modal?.modules ?? []}/><div className="modal-actions"><button type="button" onClick={() => setModal(undefined)}>取消</button><button className="primary">保存项目</button></div></form></Modal>}
  </section>;
}

function ProjectModuleEditor({ modules }: { modules: Row[] }) {
  const [items, setItems] = useState(() => modules.length ? modules : [{ id: "", name: "", description: "" }]);
  return <section className="module-editor">
    <div className="form-block-head"><span className="tag">模块管理</span><p>维护这个产品下的功能模块，后续需求和分析会从这里选择归属。</p></div>
    <div className="module-editor-list">{items.map((item, index) => <div className="module-editor-row" key={item.id || index}>
      <input type="hidden" name="moduleId" value={item.id || ""}/>
      <input name="moduleName" value={item.name || ""} placeholder="模块名称，例如：会员体系" onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))}/>
      <input name="moduleDescription" value={item.description || ""} placeholder="模块说明，可选" onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, description: event.target.value } : row))}/>
      <button type="button" className="danger" onClick={() => setItems((current) => current.filter((_, rowIndex) => rowIndex !== index))}><Trash2 size={13}/></button>
    </div>)}</div>
    <button type="button" onClick={() => setItems((current) => [...current, { id: "", name: "", description: "" }])}><Plus size={14}/>添加模块</button>
  </section>;
}

function Requirements({ rows, modules, projectId, run, openClarificationFor }: { rows:Row[]; modules:Row[]; projectId:string; run:Run; openClarificationFor: OpenClarificationFor }) {
  const [modal, setModal] = useState<Row | null | undefined>(undefined);
  const [filter, setFilter] = useState("ALL");
  const visible = filter === "ALL" ? rows : rows.filter((item) => item.status === filter);
  const submit = (event:FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const body = { title:form.get("title"), moduleId:form.get("moduleId"), description:form.get("description"), status:form.get("status"), priority:Number(form.get("priority")), targetVersion:form.get("targetVersion"), completedAt:form.get("completedAt") || null };
    run(modal ? "更新需求" : "创建需求", async () => { await api(modal ? `/api/requirements/${modal.id}` : `/api/projects/${projectId}/requirements`, { ...json(body), method:modal ? "PATCH" : "POST" }); setModal(undefined); });
  };
  return <section className="stack">
    <div className="management-toolbar"><div><h2>需求池</h2><p>用列表统一管理状态、版本与完成时间</p></div><button className="primary" onClick={() => setModal(null)}><Plus size={15}/>创建需求</button></div>
    <div className="filter-bar">{["ALL","BACKLOG","PLANNED","IN_PROGRESS","DONE"].map((value) => <button className={filter === value ? "active" : ""} key={value} onClick={() => setFilter(value)}>{value === "ALL" ? `全部 ${rows.length}` : `${labels[value]} ${rows.filter((item) => item.status === value).length}`}</button>)}</div>
    <section className="surface table-wrap"><table><thead><tr><th>需求</th><th>所属模块</th><th>状态</th><th>优先级</th><th>对应版本</th><th>完成时间</th><th>更新时间</th><th/></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><b>{item.title}</b><small>{item.description || "暂无说明"}</small></td><td>{item.module?.name || "-"}</td><td><Status value={item.status}/></td><td><span className={`priority p${item.priority}`}>{priorityLabels[item.priority] ?? item.priority}</span></td><td>{item.targetVersion || "-"}</td><td>{dateText(item.completedAt)}</td><td>{dateText(item.updatedAt)}</td><td><div className="row-actions"><button type="button" onClick={() => openClarificationFor({ title:item.title, requirementId:item.id, manualContext:item.description })}><HelpCircle size={13}/>澄清需求</button><button onClick={() => setModal(item)}><Pencil size={13}/></button><button className="danger" onClick={() => run("删除需求", () => api(`/api/requirements/${item.id}`, {method:"DELETE"}))}><Trash2 size={13}/></button></div></td></tr>)}</tbody></table>{!visible.length && <Empty>当前筛选下没有需求</Empty>}</section>
    {modal !== undefined && <Modal title={modal ? "编辑需求" : "创建需求"} onClose={() => setModal(undefined)}><form className="form" onSubmit={submit}><label>需求标题<input name="title" defaultValue={modal?.title} required/></label><label>所属模块<select name="moduleId" defaultValue={modal?.moduleId ?? ""} required={!!modules.length} disabled={!modules.length}><option value="">{modules.length ? "请选择模块" : "请先在项目编辑中添加模块"}</option>{modules.map((module) => <option key={module.id} value={module.id}>{module.name}</option>)}</select></label><label>需求说明<textarea name="description" defaultValue={modal?.description}/></label><div className="form-row"><label>状态<select name="status" defaultValue={modal?.status ?? "BACKLOG"}>{["BACKLOG","PLANNED","IN_PROGRESS","DONE"].map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label><label>优先级<select name="priority" defaultValue={modal?.priority ?? 0}>{priorityLabels.map((label,index) => <option value={index} key={label}>{label}</option>)}</select></label></div><div className="form-row"><label>对应版本<input name="targetVersion" defaultValue={modal?.targetVersion} placeholder="例如 v2.3"/></label><label>完成时间<input name="completedAt" type="date" defaultValue={modal?.completedAt?.slice(0,10)}/></label></div><div className="modal-actions"><button type="button" onClick={() => setModal(undefined)}>取消</button><button className="primary">保存需求</button></div></form></Modal>}
  </section>;
}

function RequirementClarificationsModule({
  rows, requirements, analyses, segments, profiles, models, projectId, run,
}: {
  rows: Row[]; requirements: Row[]; analyses: Row[]; segments: Row[]; profiles: Row[]; models: Row[]; projectId: string; run: Run;
}) {
  const [detail, setDetail] = useState<Row | null>(null);
  const [answer, setAnswer] = useState("");
  const formStrings = (form: FormData, name: string) => form.getAll(name).filter((item): item is string => typeof item === "string" && !!item);
  const optionalFormString = (value: FormDataEntryValue | null) => typeof value === "string" && value.trim() ? value : undefined;
  const closeDetail = () => {
    setDetail(null);
    setAnswer("");
  };
  const applySessionResult = (result: Row) => setDetail(result.session ?? result);
  const action = async (name: string, url: string, body?: unknown, method = "POST") => {
    let succeeded = false;
    await run(name, async () => {
      const result = await api<Row>(url, body === undefined ? { method } : { ...json(body), method });
      applySessionResult(result);
      succeeded = true;
    });
    return succeeded;
  };
  const createSession = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      initialMessage: form.get("initialMessage"),
      requirementId: optionalFormString(form.get("requirementId")),
      analysisId: optionalFormString(form.get("analysisId")),
      useKnowledgeContext: form.get("useKnowledgeContext") === "on",
      manualContext: form.get("manualContext"),
      selectedUserSegmentIds: formStrings(form, "selectedUserSegmentIds"),
      selectedUserProfileIds: formStrings(form, "selectedUserProfileIds"),
      selectedSegmentationModelIds: formStrings(form, "selectedSegmentationModelIds"),
    };
    run("启动需求澄清对话", async () => {
      const saved = await api<Row>(`/api/projects/${projectId}/requirement-clarifications`, json(body));
      window.location.href = `/clarifications/${saved.id}`;
    });
  };
  const parseTurnPayload = (turn: Row) => {
    if (typeof turn.content !== "string" || turn.role !== "ASSISTANT") return null;
    try {
      const parsed = JSON.parse(turn.content);
      return parsed && typeof parsed === "object" ? parsed as Row : null;
    } catch {
      return null;
    }
  };
  const latestQuestionPayload = [...(detail?.turns ?? [])].reverse().map(parseTurnPayload).find(Boolean);
  const latestQuestions = Array.isArray(latestQuestionPayload?.questions) ? latestQuestionPayload.questions as Row[] : [];
  const unresolvedConflicts = (detail?.conflicts ?? []).filter((conflict: Row) => !conflict.resolvedAt);
  const confirmedPackage = (detail?.decisionPackages ?? []).find((item: Row) => item.status === "CONFIRMED");
  const pendingPrdSlots = (detail?.slots ?? []).filter((slot: Row) =>
    prdGateClarificationDimensions.includes(slot.dimension) && !["CONFIRMED", "NOT_APPLICABLE"].includes(slot.status));
  const canHandoffPrd = Boolean(confirmedPackage && detail?.readinessStatus === "READY_FOR_PRD");
  const submitAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail?.id || !answer.trim()) return;
    void action("提交澄清回答", `/api/requirement-clarifications/${detail.id}/answers`, { content: answer.trim() })
      .then((succeeded) => { if (succeeded) setAnswer(""); });
  };
  const skipQuestion = (question: Row) => {
    if (!detail?.id || !question?.dimension) return;
    const reason = window.prompt("跳过原因", "暂时没有足够信息");
    if (!reason?.trim()) return;
    void action("跳过当前问题", `/api/requirement-clarifications/${detail.id}/skip`, { dimension: question.dimension, reason });
  };

  const updateSlotStatus = (slot: Row, status: "CONFIRMED" | "NOT_APPLICABLE") => {
    if (!detail?.id || !slot?.dimension) return;
    void action("更新澄清槽位", `/api/requirement-clarifications/${detail.id}/slots/${encodeURIComponent(slot.dimension)}`, {
      status,
      value: slot.value || (status === "NOT_APPLICABLE" ? "not_applicable" : undefined),
    }, "PATCH");
  };
  const editSlotValue = (slot: Row) => {
    if (!detail?.id || !slot?.dimension) return;
    const current = typeof slot.value === "string" ? slot.value : slot.value ? JSON.stringify(slot.value) : "";
    const value = window.prompt("槽位内容", current);
    if (!value?.trim()) return;
    void action("编辑澄清槽位", `/api/requirement-clarifications/${detail.id}/slots/${encodeURIComponent(slot.dimension)}`, {
      status: slot.status === "MISSING" ? "PARTIAL" : slot.status,
      value: value.trim(),
    }, "PATCH");
  };

  return <section className="stack clarification-page">
    <div className="management-toolbar">
      <div><h2>需求澄清</h2><p>从模糊想法进入多轮追问、readiness 门槛、决策包、PRD 和候选知识承接。</p></div>
    </div>
    <form className="clarification-agent-starter" onSubmit={createSession}>
      <div className="form-block-head">
        <span className="tag">需求澄清 agent</span>
        <p>先说你想做什么。系统会把这句话作为第一轮对话，并继续追问关键问题。</p>
      </div>
      <textarea name="initialMessage" required placeholder="例如：我想做一个会员勋章体系，用来提升创作者发布活跃，但现在只有一个模糊想法，需要帮我判断值不值得做。"/>
      <div className="clarification-starter-footer">
        <label className="form-switch"><input name="useKnowledgeContext" type="checkbox" defaultChecked/><span>使用项目知识库检索</span></label>
        <button className="primary"><Send size={15}/>开始分析</button>
      </div>
      <details>
        <summary>关联已有上下文</summary>
        <div className="form-row">
          <label>关联需求<select name="requirementId" defaultValue=""><option value="">不关联需求</option>{requirements.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>关联分析<select name="analysisId" defaultValue=""><option value="">不关联分析</option>{analyses.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        </div>
        <label>其他补充信息<textarea name="manualContext" placeholder="会议纪要、用户反馈、运营观察、业务约束或暂时无法入库的信息"/></label>
        <div className="clarification-checks">
          <div><b>用户群</b><div className="checks">{segments.map((item) => <label key={item.id}><input type="checkbox" name="selectedUserSegmentIds" value={item.id}/>{item.name}</label>)}</div></div>
          <div><b>用户画像</b><div className="checks">{profiles.map((item) => <label key={item.id}><input type="checkbox" name="selectedUserProfileIds" value={item.id}/>{item.name}</label>)}</div></div>
          <div><b>分层模型</b><div className="checks">{models.map((item) => <label key={item.id}><input type="checkbox" name="selectedSegmentationModelIds" value={item.id}/>{item.name}</label>)}</div></div>
        </div>
      </details>
    </form>
    <section className="clarification-session-table" aria-label="需求澄清会话列表">
      <div className="clarification-session-table-head">
        <span>会话</span>
        <span>状态</span>
        <span>关联</span>
        <span>更新</span>
        <span/>
      </div>
      {rows.length ? rows.map((item) => <article className="clarification-session-row" key={item.id}>
        <div className="clarification-session-main">
          <b>{item.title}</b>
          <p>{item.summary || item.manualContext || item.requirement?.description || "尚未形成摘要"}</p>
        </div>
        <div className="clarification-session-status">
          <Status value={item.readinessStatus}/>
          <small>{labels[item.sessionStatus] ?? item.sessionStatus} · {percentText(item.readinessScore)}</small>
        </div>
        <small>{item.requirement?.title || item.analysis?.title || "独立会话"}</small>
        <time>{dateText(item.updatedAt)}</time>
        <a className="button-like" href={`/clarifications/${item.id}`}><Eye size={13}/>打开</a>
      </article>) : <Empty>还没有需求澄清会话</Empty>}
    </section>

    {detail && <Modal title="需求澄清详情" className="clarification-modal" onClose={closeDetail}>
      <section className="clarification-layout">
        <section className="stack">
          <article className="form-block">
            <div className="heading"><b>{detail.title}</b><Status value={detail.readinessStatus}/></div>
            <div className="readiness-grid clarification-readiness">
              <div><span>会话状态</span><strong>{labels[detail.sessionStatus] ?? detail.sessionStatus}</strong><small>{percentText(detail.readinessScore)}</small></div>
              <div><span>知识库</span><strong>{detail.useKnowledgeContext ? "启用" : "未启用"}</strong><small>{detail.useKnowledgeContext ? "会检索项目知识" : "产物会标记未检查知识库"}</small></div>
            </div>
            <p>{detail.manualContext || "暂无补充信息"}</p>
          </article>
          <div className="actions">
            <button type="button" onClick={() => action("刷新澄清上下文", `/api/requirement-clarifications/${detail.id}/context`)}><Search size={14}/>刷新上下文</button>
            <button type="button" onClick={() => action("生成下一轮问题", `/api/requirement-clarifications/${detail.id}/questions`)}><HelpCircle size={14}/>生成问题</button>
            <button type="button" onClick={() => action("生成决策包", `/api/requirement-clarifications/${detail.id}/synthesize`, { kind: "decision_package" })}><Sparkles size={14}/>生成决策包</button>
            <button type="button" disabled={!canHandoffPrd} onClick={() => action("PRD 承接", `/api/requirement-clarifications/${detail.id}/handoff-prd`)}><FileText size={14}/>生成 PRD</button>
            <button type="button" disabled={!confirmedPackage} onClick={() => action("抽取候选知识", `/api/requirement-clarifications/${detail.id}/extract-knowledge`)}><BookOpen size={14}/>抽取知识</button>
          </div>
          <article className="form-block">
            <div className="form-block-head"><span className="tag">当前问题</span><p>{latestQuestionPayload?.roundGoal || "还没有生成问题"}</p></div>
            {latestQuestions.length ? latestQuestions.map((question) => <div className="clarification-question" key={question.id ?? question.dimension}>
              <div className="heading"><b>{clarificationDimensionLabels[question.dimension] ?? question.dimension}</b><button type="button" onClick={() => skipQuestion(question)}>跳过</button></div>
              <p>{question.question}</p>
              <small>{question.why}</small>
            </div>) : <Empty>点击“生成问题”开始追问</Empty>}
            <form className="form" onSubmit={submitAnswer}>
              <textarea value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="回答当前问题，也可以补充新的背景或约束"/>
              <div className="modal-actions"><button className="primary">提交回答</button></div>
            </form>
          </article>
          <article className="form-block">
            <div className="form-block-head"><span className="tag">上下文来源</span><p>{detail.sources?.length ?? 0} 条来源</p></div>
            <div className="mini-list">{(detail.sources ?? []).slice(0, 8).map((source: Row) => <div key={source.id}><div className="heading"><b>{source.title || source.sourceType}</b><small>{source.sourceType}</small></div><p>{source.excerpt || "暂无摘录"}</p></div>)}{!(detail.sources ?? []).length && <Empty>暂无上下文来源</Empty>}</div>
          </article>
        </section>

        <section className="stack">
          <article className="form-block">
            <div className="form-block-head"><span className="tag">槽位 readiness</span><p>PRD 门槛由后端重新计算，前端只展示当前材料。</p></div>
            <div className="clarification-slot-grid">{(detail.slots ?? []).map((slot: Row) => <div key={slot.id ?? slot.dimension}>
              <span>{clarificationDimensionLabels[slot.dimension] ?? slot.dimension}</span>
              <strong>{labels[slot.status] ?? slot.status}</strong>
              <small>{slot.source || "pending"} · {slot.confidence == null ? "-" : percentText(slot.confidence)}</small>
              <div className="clarification-slot-actions">
                <button type="button" onClick={() => editSlotValue(slot)}>编辑</button>
                {slot.status !== "CONFIRMED" && <button type="button" onClick={() => updateSlotStatus(slot, "CONFIRMED")}>确认</button>}
                {slot.status !== "NOT_APPLICABLE" && <button type="button" onClick={() => updateSlotStatus(slot, "NOT_APPLICABLE")}>不适用</button>}
              </div>
            </div>)}</div>
          </article>
          <article className="form-block">
            <div className="form-block-head"><span className="tag">冲突</span><p>{unresolvedConflicts.length} 个未处理</p></div>
            <div className="mini-list">{(detail.conflicts ?? []).map((conflict: Row) => <div key={conflict.id}>
              <div className="heading"><b>{labels[conflict.conflictLevel] ?? conflict.conflictLevel}</b><Status value={conflict.resolvedAt ? "DONE" : "PENDING"}/></div>
              <p>{conflict.description || conflict.action || "暂无冲突说明"}</p>
              {!conflict.resolvedAt && <button type="button" onClick={() => action("处理澄清冲突", `/api/requirement-clarifications/${detail.id}/conflicts/${conflict.id}/resolve`, { action: "resolved", reason: "人工在工作台标记已处理" })}>标记已处理</button>}
            </div>)}{!(detail.conflicts ?? []).length && <Empty>暂无冲突</Empty>}</div>
          </article>
          <article className="form-block">
            <div className="form-block-head"><span className="tag">对话轮次</span><p>{detail.turns?.length ?? 0} 轮</p></div>
            <div className="mini-list clarification-turns">{(detail.turns ?? []).slice(-8).map((turn: Row) => <div key={turn.id}><div className="heading"><b>{turn.role === "USER" ? "用户" : "系统"}</b><small>#{turn.turnIndex}</small></div><p>{turn.role === "ASSISTANT" ? (parseTurnPayload(turn)?.roundGoal || turn.content) : turn.content}</p></div>)}</div>
          </article>
        </section>

        <section className="stack">
          <article className="form-block">
            <div className="form-block-head"><span className="tag">决策包</span><p>{detail.decisionPackages?.length ?? 0} 个产物</p></div>
            <div className="mini-list clarification-packages">{(detail.decisionPackages ?? []).map((pkg: Row) => <div key={pkg.id}>
              <div className="heading"><b>{pkg.title}</b><Status value={pkg.status}/></div>
              <small>{labels[pkg.decision] ?? pkg.decision} · {dateText(pkg.confirmedAt || pkg.createdAt)}</small>
              <p>{pkg.content?.slice(0, 520) || "暂无内容"}</p>
              {pkg.status !== "CONFIRMED" && <button type="button" onClick={() => action("确认决策包", `/api/requirement-decision-packages/${pkg.id}/confirm`)}><Check size={13}/>确认</button>}
            </div>)}{!(detail.decisionPackages ?? []).length && <Empty>还没有决策包</Empty>}</div>
          </article>
          <article className="form-block">
            <div className="form-block-head"><span className="tag">承接结果</span><p>确认决策包后再生成 PRD 或候选知识。</p></div>
            {pendingPrdSlots.length > 0 && <p className="form-caption">待确认 PRD 门槛：{pendingPrdSlots.map((slot: Row) => clarificationDimensionLabels[slot.dimension] ?? slot.dimension).join("、")}</p>}
            <div className="clarification-next-actions">
              <button type="button" disabled={!canHandoffPrd} onClick={() => action("PRD 承接", `/api/requirement-clarifications/${detail.id}/handoff-prd`)}><FileText size={14}/>生成 PRD 草稿</button>
              <button type="button" disabled={!confirmedPackage} onClick={() => action("抽取候选知识", `/api/requirement-clarifications/${detail.id}/extract-knowledge`)}><BookOpen size={14}/>抽取候选知识</button>
            </div>
          </article>
        </section>
      </section>
    </Modal>}
  </section>;
}

function RequirementAnalysisModule({ rows, requirements, modules, projectId, run, openClarificationFor }: { rows:Row[]; requirements:Row[]; modules:Row[]; projectId:string; run:Run; openClarificationFor: OpenClarificationFor }) {
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [promptTools, setPromptTools] = useState<string[]>(["CURSOR"]);
  const [activeMethodHelp, setActiveMethodHelp] = useState("");
  const [createRequirementId, setCreateRequirementId] = useState("");
  const [createModuleId, setCreateModuleId] = useState("");
  const [activeArtifactKey, setActiveArtifactKey] = useState("");
  const [artifactView, setArtifactView] = useState<"preview" | "markdown">("preview");
  const [generatingKeys, setGeneratingKeys] = useState<string[]>([]);
  const selected = rows.find((item) => item.id === selectedId) ?? rows[0];
  const selectedArtifacts = useMemo(() => latestArtifacts(selected?.artifacts ?? []), [selected?.artifacts]);
  const artifactTabs = useMemo(() => buildArtifactTabs(selectedArtifacts, generatingKeys), [selectedArtifacts, generatingKeys]);
  const visibleActiveArtifactKey = artifactTabs.some((artifact) => artifact.key === activeArtifactKey) ? activeArtifactKey : artifactTabs[0]?.key ?? "";
  const activeArtifact = artifactTabs.find((artifact) => artifact.key === visibleActiveArtifactKey) ?? artifactTabs[0];
  const isGenerating = generatingKeys.length > 0;
  const answers = (selected?.answers ?? {}) as Record<string, { options?: string[]; note?: string }>;
  const projectType = getRequirementProjectTypeLabel(answers, selected?.typeOptions);
  const questionGroups = getRequirementQuestionGroups(answers, selected?.typeOptions);
  const visibleQuestions = questionGroups.flatMap((group) => group.questions);
  const llmIntentWarning = selected?.typeOptions?.includes?.("AI 能力") && projectType.intent === "未提出 LLM";
  const llmAlternativeNotice = projectType.intent === "明确提出 LLM" && projectType.decision === "不建议采用 LLM";
  const llmExperimentNotice = projectType.decision === "先实验验证";
  const linkedCreateRequirement = requirements.find((item) => item.id === createRequirementId);
  const effectiveCreateModuleId = createModuleId || linkedCreateRequirement?.moduleId || "";
  const submitCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run("创建需求分析", async () => {
      const saved = await api<Row>(`/api/projects/${projectId}/requirement-analyses`, json({
        requirementId: form.get("requirementId"),
        title: form.get("title"),
        moduleId: effectiveCreateModuleId,
        moduleName: modules.find((module) => module.id === effectiveCreateModuleId)?.name || form.get("moduleName"),
        sourceOptions: form.getAll("sourceOptions"),
        typeOptions: form.getAll("typeOptions"),
        targetVersion: form.get("targetVersion"),
        urgency: form.get("urgency"),
        linkHistory: form.get("linkHistory") === "on",
        supplemental: form.get("supplemental"),
      }));
      setSelectedId(saved.id);
      setCreating(false);
      setCreateRequirementId("");
      setCreateModuleId("");
    });
  };
  const saveAnswers = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const rawAnswers = Object.fromEntries(visibleQuestions.map((question) => [
      question.id,
      { options: form.getAll(`${question.id}.options`), note: form.get(`${question.id}.note`) },
    ]));
    const nextVisibleQuestions = getRequirementQuestions(rawAnswers, selected.typeOptions);
    const visibleIds = new Set(nextVisibleQuestions.map((question) => question.id));
    const nextAnswers = Object.fromEntries(Object.entries(rawAnswers).filter(([id]) => visibleIds.has(id)));
    const hasInput = Object.values(nextAnswers).some((answer) => {
      const value = answer as { options: FormDataEntryValue[]; note: FormDataEntryValue | null };
      return value.options.length || (typeof value.note === "string" && !!value.note.trim());
    });
    run("保存分析输入", () => api(`/api/requirement-analyses/${selected.id}`, {
      ...json({ answers: nextAnswers, status: hasInput ? "INFO_CONFIRMED" : "NEEDS_INPUT" }),
      method: "PATCH",
    }));
  };
  const generate = async (kind: string, tools?: string[]) => {
    if (!selected || isGenerating) return;
    const nextKeys = generationArtifactKeys(kind, tools);
    setGeneratingKeys(nextKeys);
    setActiveArtifactKey(nextKeys[0] ?? "");
    setArtifactView("preview");
    await run("AI 生成", () => api(`/api/requirement-analyses/${selected.id}/generate`, json({ kind, tools })));
    setGeneratingKeys((current) => current.filter((key) => !nextKeys.includes(key)));
  };
  const exportMarkdown = () => {
    if (!selected) return;
    const markdown = buildAnalysisMarkdown(selected as Parameters<typeof buildAnalysisMarkdown>[0]);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selected.title.replace(/[\\/:*?"<>|]/g, "_")}-需求分析.md`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return <section className="analysis-layout">
    <aside className="surface analysis-list">
      <div className="analysis-list-head"><div><h2>需求分析</h2><p>{rows.length} 个分析条目</p></div><button className="primary" onClick={() => { setCreateRequirementId(""); setCreateModuleId(""); setCreating(true); }}><Plus size={14}/>新建</button></div>
      <div className="analysis-items">{rows.length ? rows.map((item) => <article key={item.id} className={selected?.id === item.id ? "analysis-item active" : "analysis-item"}>
        <button
          type="button"
          style={{ display:"block", width:"100%", minHeight:0, padding:0, border:0, borderRadius:0, background:"transparent", color:"inherit", textAlign:"left" }}
          onClick={() => { setSelectedId(item.id); setActiveArtifactKey(""); setGeneratingKeys([]); }}
        >
          <div className="heading"><b>{item.title}</b><Status value={item.status}/></div>
          <p>{item.supplemental || item.moduleName}</p>
          <small>{item.module?.name || item.moduleName} · {item.analysisPriority ? analysisPriorityLabels[item.analysisPriority] ?? item.analysisPriority : "未定级"} · {dateText(item.updatedAt)}</small>
        </button>
        <div className="row-actions"><button type="button" onClick={() => openClarificationFor({ title:item.title, analysisId:item.id, manualContext:item.supplemental })}><HelpCircle size={13}/>继续澄清</button></div>
      </article>) : <Empty>还没有需求分析条目</Empty>}</div>
    </aside>
    <section className="analysis-workspace">
      {selected ? <>
        <section className="surface analysis-hero">
          <div><div className="heading"><h2>{selected.title}</h2><Status value={selected.status}/></div><p>{selected.supplemental || "补齐证据、机会、方案、评分、范围和验证计划；若需求声称需要 LLM，先评估是否真的需要，再决定是否进入模型行为分析。"}</p><div className="module-chip-list"><span>LLM 意图：{projectType.intent}</span><span>LLM 评估结论：{projectType.decision}</span></div></div>
          <div className="analysis-actions"><button onClick={exportMarkdown}><Download size={14}/>导出 Markdown</button><button onClick={() => run("标记待归档", () => api(`/api/requirement-analyses/${selected.id}`, { ...json({ status:"READY_FOR_ARCHIVE" }), method:"PATCH" }))}>人工归档就绪</button><button onClick={() => run("抽取候选知识", () => api(`/api/requirement-analyses/${selected.id}/extract-knowledge`, { method:"POST" }))}>抽取候选知识</button></div>
        </section>
        {(llmIntentWarning || llmAlternativeNotice || llmExperimentNotice) && <section className="surface notice">
          {llmIntentWarning && <p>需求类型包含“AI 能力”，但 LLM 意图仍是“未提出 LLM”。请确认这是规则/流程/模板类需求，还是需要进入 LLM 必要性评估。</p>}
          {llmAlternativeNotice && <p>该需求虽然明确提出 LLM，但评估结论为“不建议采用 LLM”。后续生成会优先输出非 LLM 替代方案和 PRD 输入包。</p>}
          {llmExperimentNotice && <p>当前结论是“先实验验证”。决策包应输出 LLM 必要性 Demo、实验指标和通过门槛，而不是直接承诺完整 LLM PRD。</p>}
        </section>}
        <section className="surface analysis-method">
          <div className="analysis-method-head"><div><span className="tag">新版分析逻辑</span><h3>从需求收集改为产品发现决策链路</h3></div><small>{requirementAnalysisResearchReferences.map((item) => item.name).join(" · ")}</small></div>
          <div className="method-steps">{analysisMethodGuides.map((guide) => {
            const isOpen = activeMethodHelp === guide.title;
            return <div className={isOpen ? "method-step open" : "method-step"} key={guide.title}>
              <div className="method-step-title">
                <b>{guide.title}</b>
                <button
                  aria-expanded={isOpen}
                  aria-label={`查看${guide.title}说明`}
                  className="method-help-trigger"
                  type="button"
                  onClick={() => setActiveMethodHelp((current) => current === guide.title ? "" : guide.title)}
                >
                  <HelpCircle size={14}/>
                </button>
              </div>
              <span>{guide.detail}</span>
              <div className="method-help-popover" role="tooltip">
                <p><strong>{guide.title}：</strong>{guide.description}</p>
                <dl>{guide.fields.map(([name, value]) => <div key={name}><dt>{name}：</dt><dd>{value}</dd></div>)}</dl>
              </div>
            </div>;
          })}</div>
        </section>
        <section className="analysis-grid">
          <form className="surface analysis-step" key={selected.id} onSubmit={saveAnswers}>
            <div className="analysis-step-head"><span>Input</span><h3>需求发现输入</h3><p>先判断需求是否声称需要 LLM，再评估是否真的需要；只有评估建议采用 LLM 时才补模型接入分析。</p></div>
            <div className="question-stack">{questionGroups.map((group) => <section key={group.id} className="question-group">
              <div className="question-group-head"><span className="tag">{group.title}</span><p>{group.description}</p></div>
              {group.questions.map((question) => {
                const answer = answers[question.id] ?? {};
                const singleChoice = question.id === "llmIntent" || question.id === "llmNecessityDecision";
                return <fieldset key={question.id} className="question-card"><legend>{question.title}</legend><p>{question.question}</p><div className="chip-grid">{question.options.map((option) => <label key={option} className="check-chip"><input type={singleChoice ? "radio" : "checkbox"} name={`${question.id}.options`} value={option} defaultChecked={answer.options?.includes(option)}/><span>{option}</span></label>)}</div><textarea name={`${question.id}.note`} defaultValue={answer.note} placeholder={question.placeholder}/></fieldset>;
              })}
            </section>)}</div>
            <div className="analysis-actions"><button className="primary">保存分析输入</button><button type="button" disabled={isGenerating} onClick={() => generate("framework")}>{generatingKeys.includes("FRAMEWORK:") ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}生成决策包</button></div>
          </form>
          <section className="analysis-results">
            <section className="surface generator-panel" aria-busy={isGenerating}>
              <div><h3>生成动作</h3><p>{isGenerating ? `${artifactLabel(generatingKeys[0])}正在生成，完成前已暂时锁定其它生成动作。` : "按“决策包、结构地图、业务/模型逻辑规格、原型/Demo Prompt”推进，也可以在补充信息后重新生成。"}</p></div>
              <div className="generator-actions">
                <button disabled={isGenerating} onClick={() => generate("framework")}>{generatingKeys.includes("FRAMEWORK:") ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}需求决策包</button>
                <button disabled={isGenerating} onClick={() => generate("mindmap")}>{generatingKeys.includes("MINDMAP:") ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}结构地图</button>
                <button disabled={isGenerating} onClick={() => generate("business_logic")}>{generatingKeys.includes("BUSINESS_LOGIC:") ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}业务/模型逻辑规格</button>
              </div>
              <div className="tool-picks">{Object.entries(prototypeToolLabels).map(([tool,label]) => <label key={tool}><input type="checkbox" disabled={isGenerating} checked={promptTools.includes(tool)} onChange={(event) => setPromptTools((current) => event.target.checked ? [...current, tool] : current.filter((item) => item !== tool))}/>{label}</label>)}<button className="primary" disabled={isGenerating || !promptTools.length} onClick={() => generate("prototype_prompt", promptTools)}>{generatingKeys.some((key) => key.startsWith("PROTOTYPE_PROMPT:")) ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}生成原型/Demo Prompt</button></div>
            </section>
            {artifactTabs.length ? <ArtifactPanel
              activeArtifact={activeArtifact}
              artifactTabs={artifactTabs}
              artifactView={artifactView}
              run={run}
              setActiveArtifactKey={setActiveArtifactKey}
              setArtifactView={setArtifactView}
            /> : <section className="surface empty">右侧会展示 AI 生成结果</section>}
          </section>
        </section>
      </> : <section className="surface empty">创建一个需求分析条目开始</section>}
    </section>
    {creating && <Modal title="新建需求分析" className="analysis-create-modal" onClose={() => setCreating(false)}><form className="form analysis-create-form" onSubmit={submitCreate}>
      <section className="form-block"><div className="form-block-head"><span className="tag">入口信息</span><p>先定义分析对象，决定它是独立分析还是承接需求池条目。</p></div><label>关联已有需求<select name="requirementId" value={createRequirementId} onChange={(event) => { const nextId = event.target.value; setCreateRequirementId(nextId); const nextRequirement = requirements.find((item) => item.id === nextId); setCreateModuleId(nextRequirement?.moduleId || ""); }}><option value="">不关联，创建独立分析</option>{requirements.map((item) => <option value={item.id} key={item.id}>{item.module?.name ? `${item.title}（${item.module.name}）` : item.title}</option>)}</select></label><div className="form-row"><label>需求标题<input name="title" defaultValue={linkedCreateRequirement?.title ?? ""} required placeholder="用一句话描述要分析的问题或机会"/></label><label>所属模块<select name="moduleId" value={effectiveCreateModuleId} onChange={(event) => setCreateModuleId(event.target.value)} required={!!modules.length} disabled={!modules.length}><option value="">{modules.length ? "请选择模块" : "请先在项目编辑中添加模块"}</option>{modules.map((module) => <option key={module.id} value={module.id}>{module.name}</option>)}</select><input type="hidden" name="moduleName" value={modules.find((module) => module.id === effectiveCreateModuleId)?.name || ""}/></label></div><div className="form-row"><label>期望版本<input name="targetVersion" placeholder="例如 V0.1"/></label><label>紧急程度<select name="urgency" defaultValue="中">{urgencyOptions.map((option) => <option key={option}>{option}</option>)}</select></label></div></section>
      <section className="form-block"><div className="form-block-head"><span className="tag">发现信号</span><p>勾选来源和类型，后续会进入证据账本、机会树和优先级评分。</p></div><div><p className="form-caption">需求来源</p><div className="checks inline">{sourceOptions.map((option) => <label key={option}><input type="checkbox" name="sourceOptions" value={option}/>{option}</label>)}</div></div><div><p className="form-caption">需求类型</p><div className="checks inline">{requirementTypeOptions.map((option) => <label key={option}><input type="checkbox" name="typeOptions" value={option}/>{option}</label>)}</div></div></section>
      <section className="form-block"><div className="form-block-head"><span className="tag">承接方式</span><p>补充背景会作为 AI 生成决策包的第一手上下文。</p></div><label className="form-switch"><input type="checkbox" name="linkHistory"/><span>关联历史文档作为人工参考</span></label><label>补充说明<textarea name="supplemental" placeholder="补充背景、老板要求、用户反馈、竞品启发、已有承诺、时间压力或不做后果"/></label></section>
      <div className="modal-actions"><button type="button" onClick={() => setCreating(false)}>取消</button><button className="primary">创建并进入分析</button></div>
    </form></Modal>}
  </section>;
}

function latestArtifacts(artifacts: Row[]) {
  const seen = new Set<string>();
  return artifacts.filter((artifact) => {
    const key = `${artifact.artifactType}:${artifact.tool ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type ArtifactTabItem = {
  key: string;
  artifactType: string;
  tool?: string | null;
  label: string;
  title: string;
  content: string;
  id?: string;
  version?: number;
  pending?: boolean;
};

function artifactKey(artifactType: string, tool?: string | null) {
  return `${artifactType}:${tool ?? ""}`;
}

function artifactLabel(key: string) {
  const [artifactType, tool] = key.split(":");
  return `${labels[artifactType] ?? artifactType}${tool ? ` · ${prototypeToolLabels[tool] ?? tool}` : ""}`;
}

function generationArtifactKeys(kind: string, tools: string[] = []) {
  const types: Record<string, string> = {
    framework: "FRAMEWORK",
    mindmap: "MINDMAP",
    business_logic: "BUSINESS_LOGIC",
    prototype_prompt: "PROTOTYPE_PROMPT",
  };
  const artifactType = types[kind];
  if (!artifactType) return [];
  if (kind === "prototype_prompt") return tools.map((tool) => artifactKey(artifactType, tool));
  return [artifactKey(artifactType)];
}

function buildArtifactTabs(artifacts: Row[], generatingKeys: string[]): ArtifactTabItem[] {
  const pending = new Set(generatingKeys);
  const tabs: ArtifactTabItem[] = artifacts.map((artifact) => {
    const key = artifactKey(artifact.artifactType, artifact.tool);
    return {
      key,
      artifactType: artifact.artifactType,
      tool: artifact.tool,
      label: artifactLabel(key),
      title: artifact.title,
      content: artifact.content,
      id: artifact.id,
      version: artifact.version,
      pending: pending.has(key),
    };
  });
  const existing = new Set(tabs.map((tab) => tab.key));
  generatingKeys.forEach((key) => {
    if (existing.has(key)) return;
    const [artifactType, tool] = key.split(":");
    tabs.push({
      key,
      artifactType,
      tool: tool || null,
      label: artifactLabel(key),
      title: `${artifactLabel(key)}生成中`,
      content: "",
      pending: true,
    });
  });
  return tabs;
}

function ArtifactPanel({
  activeArtifact,
  artifactTabs,
  artifactView,
  run,
  setActiveArtifactKey,
  setArtifactView,
}: {
  activeArtifact?: ArtifactTabItem;
  artifactTabs: ArtifactTabItem[];
  artifactView: "preview" | "markdown";
  run: Run;
  setActiveArtifactKey: (key: string) => void;
  setArtifactView: (view: "preview" | "markdown") => void;
}) {
  if (!activeArtifact) return <section className="surface empty">右侧会展示 AI 生成结果</section>;
  return <article className="surface artifact-card artifact-tabs-panel">
    <div className="artifact-tabs-head">
      <div className="artifact-tabs" role="tablist">{artifactTabs.map((artifact) => <button
        aria-selected={activeArtifact.key === artifact.key}
        className={activeArtifact.key === artifact.key ? "active" : ""}
        key={artifact.key}
        onClick={() => setActiveArtifactKey(artifact.key)}
        role="tab"
        type="button"
      >{artifact.pending && <LoaderCircle className="spin" size={13}/>}<span>{artifact.label}</span>{artifact.version ? <small>v{artifact.version}</small> : null}</button>)}</div>
      <div className="view-toggle" role="group">
        <button className={artifactView === "preview" ? "active" : ""} onClick={() => setArtifactView("preview")} type="button"><Eye size={14}/>预览</button>
        <button className={artifactView === "markdown" ? "active" : ""} onClick={() => setArtifactView("markdown")} type="button"><Code2 size={14}/>Markdown</button>
      </div>
    </div>
    <div className="artifact-title-row"><div><span className="tag">{activeArtifact.label}</span><h3>{activeArtifact.title}</h3></div>{activeArtifact.version ? <small>v{activeArtifact.version}</small> : <small>生成中</small>}</div>
    {activeArtifact.pending && <div className="artifact-loading"><LoaderCircle className="spin" size={15}/>正在生成最新内容，完成后会自动展示在当前标签页。</div>}
    {activeArtifact.content ? artifactView === "preview"
      ? <MarkdownPreview content={activeArtifact.content}/>
      : <textarea key={activeArtifact.id ?? activeArtifact.key} defaultValue={activeArtifact.content} disabled={!activeArtifact.id} onBlur={(event) => activeArtifact.id && event.target.value !== activeArtifact.content && run("保存生成内容", () => api(`/api/requirement-analysis-artifacts/${activeArtifact.id}`, { ...json({ content:event.target.value }), method:"PATCH" }))}/>
      : <div className="artifact-pending-empty"><LoaderCircle className="spin" size={18}/>生成请求已提交</div>}
  </article>;
}

type StructureNode = {
  id: string;
  label: string;
  level: number;
  children: StructureNode[];
};

function StructureMapModule({ rows }: { rows: Row[] }) {
  const [selectedId, setSelectedId] = useState("");
  const [view, setView] = useState<"map" | "mermaid" | "markdown">("map");
  const items = useMemo(() => rows.map((analysis) => {
    const artifact = latestArtifacts(analysis.artifacts ?? []).find((item) => item.artifactType === "MINDMAP");
    return { analysis, artifact, nodes: artifact ? parseStructureMap(artifact.content) : [] };
  }), [rows]);
  const selected = items.find((item) => item.analysis.id === selectedId) ?? items.find((item) => item.artifact) ?? items[0];
  const mermaid = selected?.artifact ? extractMermaidMindmap(selected.artifact.content) : "";

  return <section className="structure-map-layout">
    <aside className="surface structure-map-list">
      <div className="structure-map-list-head">
        <div><h2>结构地图</h2><p>{items.filter((item) => item.artifact).length} 个已生成</p></div>
      </div>
      <div className="analysis-items">{items.length ? items.map((item) => <button
        className={selected?.analysis.id === item.analysis.id ? "analysis-item active" : "analysis-item"}
        key={item.analysis.id}
        onClick={() => setSelectedId(item.analysis.id)}
        type="button"
      >
        <div className="heading"><b>{item.analysis.title}</b><Status value={item.analysis.status}/></div>
        <p>{item.artifact ? item.artifact.title : "还没有生成结构地图"}</p>
        <small>{item.analysis.module?.name || item.analysis.moduleName || "-"} · {item.artifact ? `v${item.artifact.version ?? 1}` : "待生成"} · {dateText(item.analysis.updatedAt)}</small>
      </button>) : <Empty>还没有需求分析</Empty>}</div>
    </aside>
    <section className="surface structure-map-detail">
      {selected ? <>
        <div className="structure-map-head">
          <div><span className="tag">MINDMAP 联动视图</span><h2>{selected.analysis.title}</h2><p>{selected.artifact ? "从最新 Mermaid 思维导图自动转换为传统层级视图。" : "请先在需求分析中生成结构地图。"}</p></div>
          <div className="view-toggle" role="group">
            <button className={view === "map" ? "active" : ""} onClick={() => setView("map")} type="button"><MapIcon size={14}/>结构图</button>
            <button className={view === "mermaid" ? "active" : ""} onClick={() => setView("mermaid")} type="button"><MapIcon size={14}/>Mermaid</button>
            <button className={view === "markdown" ? "active" : ""} onClick={() => setView("markdown")} type="button"><Code2 size={14}/>Markdown</button>
          </div>
        </div>
        {selected.artifact ? view === "map"
          ? selected.nodes.length ? <StructureMindMapView nodes={selected.nodes} title={selected.artifact.title || selected.analysis.title}/> : <section className="empty">暂时没有识别到可转换的结构节点</section>
          : view === "mermaid"
            ? <pre className="structure-code"><code>{mermaid || "未识别到 Mermaid mindmap 代码块"}</code></pre>
            : <MarkdownPreview content={selected.artifact.content}/>
          : <section className="empty">这个需求分析还没有 MINDMAP 产物</section>}
      </> : <section className="empty">还没有可查看的结构地图</section>}
    </section>
  </section>;
}

type MindmapSide = "left" | "right";
type MindmapNodeBox = {
  id: string;
  label: string;
  lines: string[];
  depth: number;
  side: MindmapSide | "center";
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  children: MindmapNodeBox[];
};
type MeasuredStructureNode = Omit<StructureNode, "children"> & {
  boxWidth: number;
  boxHeight: number;
  lines: string[];
  subtreeHeight: number;
  children: MeasuredStructureNode[];
};

const mindmapColors = ["#8f73ff", "#f073a7", "#42c9a4", "#f2ac39", "#5ea4ff", "#a46cf0", "#60b56b", "#ee7b63"];
const mindmapDepthGap = 220;
const mindmapBranchGap = 18;
const mindmapMargin = 72;

function StructureMindMapView({ nodes, title }: { nodes: StructureNode[]; title: string }) {
  const layout = useMemo(() => buildMindmapLayout(nodes, title), [nodes, title]);
  return <div className="structure-mindmap-view">
    <svg aria-label={layout.root.label} role="img" viewBox={`0 0 ${layout.width} ${layout.height}`} width={layout.width} height={layout.height}>
      <defs>
        <pattern id="structure-map-dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.15" fill="#e8e4f0" />
        </pattern>
        <filter id="structure-map-shadow" x="-20%" y="-50%" width="140%" height="200%">
          <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#5d536d" floodOpacity=".12" />
        </filter>
      </defs>
      <rect width={layout.width} height={layout.height} fill="url(#structure-map-dots)" />
      {layout.links.map((link) => <path d={link.path} fill="none" key={link.id} opacity={link.depth === 1 ? ".88" : ".64"} stroke={link.color} strokeLinecap="round" strokeWidth={link.depth === 1 ? 3 : 2} />)}
      {layout.branchMarkers.map((marker) => <g key={marker.id} transform={`translate(${marker.x} ${marker.y})`}>
        <circle r="10" fill="#fff" stroke={marker.color} strokeWidth="1.6" />
        <path d="M-4 0H4M0-4V4" stroke={marker.color} strokeLinecap="round" strokeWidth="1.5" />
      </g>)}
      {layout.nodes.map((node) => <MindmapNode node={node} key={node.id} />)}
    </svg>
  </div>;
}

function MindmapNode({ node }: { node: MindmapNodeBox }) {
  const radius = node.side === "center" ? 18 : 13;
  const isCenter = node.side === "center";
  const textX = node.x;
  const textY = node.y - ((node.lines.length - 1) * 16) / 2;
  return <g className={isCenter ? "mindmap-node mindmap-node-center" : "mindmap-node"} filter={isCenter ? "url(#structure-map-shadow)" : undefined}>
    <rect
      fill="#fff"
      height={node.height}
      rx={radius}
      stroke={node.color}
      strokeWidth={isCenter ? 2.2 : 1.7}
      width={node.width}
      x={node.x - node.width / 2}
      y={node.y - node.height / 2}
    />
    <text fill={isCenter ? "#20222a" : "#4e5660"} fontSize={isCenter ? 17 : 13} fontWeight={isCenter ? 760 : 680} textAnchor="middle">
      {node.lines.map((line, index) => <tspan dominantBaseline="middle" key={index} x={textX} y={textY + index * 16}>{line}</tspan>)}
    </text>
  </g>;
}

function buildMindmapLayout(nodes: StructureNode[], title: string) {
  const sourceRoot = nodes.length === 1 ? nodes[0] : null;
  const rootLabel = sourceRoot?.label || title || "结构地图";
  const branches = sourceRoot ? sourceRoot.children : nodes;
  const splitIndex = branches.length <= 1 ? 0 : Math.ceil(branches.length / 2);
  const leftBranches = branches.slice(0, splitIndex);
  const rightBranches = branches.slice(splitIndex);
  const leftMeasured = leftBranches.map((node) => measureMindmapNode(node, 1));
  const rightMeasured = rightBranches.map((node) => measureMindmapNode(node, 1));
  const maxLeftDepth = maxMeasuredDepth(leftMeasured);
  const maxRightDepth = maxMeasuredDepth(rightMeasured);
  const sideHeight = Math.max(totalMeasuredHeight(leftMeasured), totalMeasuredHeight(rightMeasured));
  const height = Math.max(540, sideHeight + mindmapMargin * 2);
  const rootSize = measureMindmapLabel(rootLabel, 0);
  const maxBoxWidth = 182;
  const rootX = mindmapMargin + maxLeftDepth * mindmapDepthGap + maxBoxWidth / 2;
  const centerY = height / 2;
  const width = Math.max(900, rootX + maxRightDepth * mindmapDepthGap + maxBoxWidth / 2 + mindmapMargin);
  const root: MindmapNodeBox = {
    id: "mindmap-root",
    label: rootLabel,
    lines: rootSize.lines,
    depth: 0,
    side: "center",
    color: "#7f6df2",
    x: rootX,
    y: centerY,
    width: rootSize.width,
    height: rootSize.height,
    children: [],
  };
  const leftNodes = layoutMindmapSide(leftMeasured, "left", rootX, centerY, totalMeasuredHeight(leftMeasured), 0);
  const rightNodes = layoutMindmapSide(rightMeasured, "right", rootX, centerY, totalMeasuredHeight(rightMeasured), leftMeasured.length);
  const laidOutNodes = [root, ...flattenMindmapNodes(leftNodes), ...flattenMindmapNodes(rightNodes)];
  const links = [...leftNodes, ...rightNodes].flatMap((node) => collectMindmapLinks(root, node));
  const branchMarkers = [...leftNodes, ...rightNodes].map((node) => ({
    id: `marker-${node.id}`,
    color: node.color,
    x: root.x + (node.side === "right" ? root.width / 2 + 18 : -root.width / 2 - 18),
    y: node.y,
  }));
  return { width, height, root, nodes: laidOutNodes, links, branchMarkers };
}

function layoutMindmapSide(nodes: MeasuredStructureNode[], side: MindmapSide, rootX: number, centerY: number, sideHeight: number, colorOffset: number) {
  const startY = centerY - sideHeight / 2;
  let cursor = startY;
  return nodes.map((node, index) => {
    const color = mindmapColors[(index + colorOffset) % mindmapColors.length];
    const box = layoutMeasuredNode(node, side, rootX, cursor, color);
    cursor += node.subtreeHeight + mindmapBranchGap;
    return box;
  });
}

function layoutMeasuredNode(node: MeasuredStructureNode, side: MindmapSide, rootX: number, top: number, color: string): MindmapNodeBox {
  const x = rootX + (side === "right" ? node.level : -node.level) * mindmapDepthGap;
  const childTop = top + Math.max(0, (node.subtreeHeight - totalMeasuredHeight(node.children)) / 2);
  let cursor = childTop;
  const children = node.children.map((child) => {
    const box = layoutMeasuredNode(child, side, rootX, cursor, color);
    cursor += child.subtreeHeight + mindmapBranchGap;
    return box;
  });
  const y = children.length
    ? children.reduce((sum, child) => sum + child.y, 0) / children.length
    : top + node.subtreeHeight / 2;
  return {
    id: node.id,
    label: node.label,
    lines: node.lines,
    depth: node.level,
    side,
    color,
    x,
    y,
    width: node.boxWidth,
    height: node.boxHeight,
    children,
  };
}

function collectMindmapLinks(parent: MindmapNodeBox, child: MindmapNodeBox): Array<{ id: string; path: string; color: string; depth: number }> {
  const path = mindmapConnectorPath(parent, child);
  return [
    { id: `${parent.id}-${child.id}`, path, color: child.color, depth: child.depth },
    ...child.children.flatMap((grandchild) => collectMindmapLinks(child, grandchild)),
  ];
}

function mindmapConnectorPath(parent: MindmapNodeBox, child: MindmapNodeBox) {
  const direction = child.side === "right" ? 1 : -1;
  const startX = parent.x + direction * parent.width / 2;
  const endX = child.x - direction * child.width / 2;
  const handle = Math.max(42, Math.abs(endX - startX) * .48);
  const controlA = startX + direction * handle;
  const controlB = endX - direction * handle;
  return `M ${startX} ${parent.y} C ${controlA} ${parent.y}, ${controlB} ${child.y}, ${endX} ${child.y}`;
}

function flattenMindmapNodes(nodes: MindmapNodeBox[]): MindmapNodeBox[] {
  return nodes.flatMap((node) => [node, ...flattenMindmapNodes(node.children)]);
}

function measureMindmapNode(node: StructureNode, fallbackLevel: number): MeasuredStructureNode {
  const level = Math.max(1, node.level || fallbackLevel);
  const size = measureMindmapLabel(node.label, level);
  const children = node.children.map((child) => measureMindmapNode(child, level + 1));
  const childHeight = totalMeasuredHeight(children);
  return { ...node, level, lines: size.lines, boxWidth: size.width, boxHeight: size.height, subtreeHeight: Math.max(size.height, childHeight), children };
}

function measureMindmapLabel(label: string, depth: number) {
  const maxChars = depth === 0 ? 13 : depth === 1 ? 12 : 10;
  const lines = wrapMindmapLabel(label, maxChars).slice(0, 3);
  const longest = Math.max(...lines.map((line) => estimateMindmapTextUnits(line)), 4);
  const width = Math.min(depth === 0 ? 190 : depth === 1 ? 168 : 150, Math.max(depth === 0 ? 132 : 98, longest * 8 + 28));
  const height = Math.max(depth === 0 ? 42 : 32, lines.length * 17 + 16);
  return { lines, width, height };
}

function wrapMindmapLabel(label: string, maxChars: number) {
  const clean = cleanStructureLabel(label);
  if (!clean) return ["-"];
  const parts: string[] = [];
  let current = "";
  Array.from(clean).forEach((char) => {
    const next = `${current}${char}`;
    if (estimateMindmapTextUnits(next) > maxChars && current) {
      parts.push(current);
      current = char;
    } else {
      current = next;
    }
  });
  if (current) parts.push(current);
  return parts.length > 3 ? [...parts.slice(0, 2), `${parts.slice(2).join("").slice(0, maxChars - 1)}…`] : parts;
}

function estimateMindmapTextUnits(value: string) {
  return Array.from(value).reduce((sum, char) => sum + (/[\x00-\xff]/.test(char) ? .58 : 1), 0);
}

function maxMeasuredDepth(nodes: MeasuredStructureNode[]): number {
  return Math.max(1, ...nodes.map((node) => Math.max(node.level, maxMeasuredDepth(node.children))));
}

function totalMeasuredHeight(nodes: MeasuredStructureNode[]) {
  return nodes.reduce((sum, node, index) => sum + node.subtreeHeight + (index ? mindmapBranchGap : 0), 0);
}

function parseStructureMap(content: string): StructureNode[] {
  const mermaid = extractMermaidMindmap(content);
  return parseMermaidMindmap(mermaid) || parseMarkdownTree(content);
}

function extractMermaidMindmap(content: string) {
  const blocks = [...content.matchAll(/```(?:mermaid)?\s*([\s\S]*?)```/gi)].map((match) => match[1].trim());
  const block = blocks.find((item) => /\bmindmap\b/i.test(item));
  if (block) return block;
  return /^\s*mindmap\b/i.test(content) ? content.trim() : "";
}

function parseMermaidMindmap(source: string): StructureNode[] | null {
  if (!source) return null;
  const lines = source.replace(/\r\n/g, "\n").split("\n")
    .filter((line) => line.trim() && !/^```/.test(line.trim()) && !/^\s*%%/.test(line))
    .filter((line) => !/^\s*mindmap\b/i.test(line));
  return buildStructureTree(lines.map((line, index) => ({
    label: cleanMermaidLabel(line.trim()),
    level: Math.floor((line.match(/^\s*/)?.[0].length ?? 0) / 2),
    id: `m-${index}`,
  })).filter((item) => item.label));
}

function parseMarkdownTree(content: string): StructureNode[] {
  const withoutCode = content.replace(/```[\s\S]*?```/g, "");
  const lines = withoutCode.replace(/\r\n/g, "\n").split("\n")
    .map((line, index) => ({ raw: line, index }))
    .filter(({ raw }) => raw.trim() && !/^#{1,6}\s/.test(raw.trim()))
    .map(({ raw, index }) => markdownLineToStructureItem(raw, index))
    .filter((item): item is { id: string; label: string; level: number } => !!item);
  return buildStructureTree(lines.filter((item) => item.label && !/^Markdown\s*树/i.test(item.label)));
}

function buildStructureTree(items: Array<{ id: string; label: string; level: number }>) {
  const roots: StructureNode[] = [];
  const stack: StructureNode[] = [];
  items.forEach((item) => {
    const node: StructureNode = { ...item, children: [] };
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(node);
    else roots.push(node);
    stack.push(node);
  });
  return roots;
}

function cleanMermaidLabel(value: string) {
  const withoutClass = value.replace(/:::[\w-]+/g, "").trim();
  const withoutId = withoutClass.replace(/^[A-Za-z0-9_-]+(?=[[(])/, "");
  const shaped = withoutId.match(/\(\((.*?)\)\)|\[\[(.*?)\]\]|\[(.*?)\]|\((.*?)\)/);
  const label = shaped ? shaped.slice(1).find(Boolean) ?? withoutId : withoutId;
  return cleanStructureLabel(label);
}

function markdownLineToStructureItem(raw: string, index: number) {
  const trimmed = raw.trim();
  if (!trimmed || /^\|/.test(trimmed) || /^[-:|\s]+$/.test(trimmed)) return null;
  const bullet = raw.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/);
  if (bullet) return {
    id: `t-${index}`,
    label: cleanStructureLabel(bullet[2]),
    level: Math.max(0, Math.floor(bullet[1].replace(/\t/g, "  ").length / 2)),
  };
  if (/[├└│─]/.test(raw)) {
    const prefix = raw.match(/^[\s│├└─]*/)?.[0] ?? "";
    const treeDepth = Math.max(prefix.split(/[├└]/)[0]?.length ?? 0, prefix.length);
    const label = raw.replace(/^[\s│├└─]+/, "");
    return { id: `t-${index}`, label: cleanStructureLabel(label), level: Math.max(0, Math.floor(treeDepth / 2)) };
  }
  const indented = raw.match(/^(\s{2,})(\S.*)$/);
  if (indented) return {
    id: `t-${index}`,
    label: cleanStructureLabel(indented[2]),
    level: Math.max(0, Math.floor(indented[1].replace(/\t/g, "  ").length / 2)),
  };
  if (/^[^\s|#*-].{0,80}$/.test(trimmed)) return { id: `t-${index}`, label: cleanStructureLabel(trimmed), level: 0 };
  return null;
}

function cleanStructureLabel(value: string) {
  return value
    .replace(/^[-*+]\s+/, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[(.*?)\]\([^)]*\)/g, "$1")
    .replace(/^["']|["']$/g, "")
    .trim();
}

function PromptDebugModule() {
  const [selectedKey, setSelectedKey] = useState("requirement-framework");
  const [activePartId, setActivePartId] = useState("");
  const catalog = useMemo(() => buildPromptDebugCatalog(), []);
  const selected = catalog.find((item) => item.key === selectedKey) ?? catalog[0]!;
  const grouped = catalog.reduce<Record<string, typeof catalog>>((groups, item) => {
    groups[item.group] = [...(groups[item.group] ?? []), item];
    return groups;
  }, {});
  const activePart = selected.parts.find((part) => part.id === activePartId) ?? selected.parts[0]!;

  return <section className="prompt-debug-layout">
    <aside className="surface prompt-debug-list">
      <div className="prompt-debug-controls">
        <div><span className="tag">Prompt 后台</span><h2>功能模板管理</h2><p>按功能维护通用 prompt、调用入口、输入变量结构和输出契约。</p></div>
      </div>
      <div className="prompt-function-groups">{Object.entries(grouped).map(([group, items]) => <section key={group}><p>{group}</p>{items.map((item) => <button className={selected.key === item.key ? "active" : ""} key={item.key} onClick={() => setSelectedKey(item.key)}><span>{item.title}</span><small>{item.badges?.join(" / ")}</small></button>)}</section>)}</div>
    </aside>
    <section className="surface prompt-debug-detail">
      <div className="prompt-debug-head">
        <div><span className="tag">{selected.group}</span><h2>{selected.title}</h2><p>{selected.description}</p></div>
        <div className="prompt-badges">{selected.badges?.map((badge) => <span key={badge}>{badge}</span>)}</div>
      </div>
      <div className="prompt-part-tabs" role="tablist">{selected.parts.map((part) => <button className={activePart.id === part.id ? "active" : ""} key={part.id} onClick={() => setActivePartId(part.id)} role="tab" type="button"><span>{part.label}</span><small>{part.role}</small></button>)}</div>
      <div className="prompt-part-body">
        <div className="heading"><div><b>{activePart.label}</b>{activePart.description && <p>{activePart.description}</p>}</div><span className="tag">{activePart.role}</span></div>
        <textarea readOnly value={activePart.content}/>
      </div>
    </section>
  </section>;
}

function Documents({ rows, modules, projectId, run, busy }: { rows:Row[]; modules:Row[]; projectId:string; run:Run; busy:string }) {
  const [uploading,setUploading] = useState(false);
  const [rawPreview,setRawPreview] = useState<Row | null>(null);
  const [cleanPreview,setCleanPreview] = useState<Row | null>(null);
  const working = (name: string) => busy === name;
  const reportList = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const workflow = [
    ["解析原文", "从 DOCX/PDF/Markdown 提取 rawText，失败原因写回版本记录。"],
    ["清洗文档", "LLM 把原文改写为模板文档，只做去噪、重排和结构化，不补充原文没有的信息。"],
    ["人工确认", "清洗结果先进入待确认，确认后才标记为有效模板文档。"],
    ["生成 Chunk", "确认后的 cleanedText 才能手动生成 Chunk；rawText 只用于溯源。"],
  ];
  const updatePlan = [
    ["三层保留", "rawText、cleanedText 和 chunks 都保留，可分别查看。"],
    ["归属", "上传时选择系统、模块、页面和场景，写入清洗报告 scopeInput。"],
    ["一致性", "已有 Chunk 的文档禁止重新清洗，避免清洗文档与 Chunk 不一致。"],
  ];
  const rawPreviewVersion = rawPreview?.versions?.[0] ?? {};
  const previewVersion = cleanPreview?.versions?.[0] ?? {};
  const previewReport = previewVersion.cleaningReport ?? {};
  const previewScope = previewReport.scopeInput ?? {};
  const previewPages: Row[] = Array.isArray(previewReport.pages) ? previewReport.pages : [];
  return <section className="stack">
    <div className="management-toolbar"><div><h2>文档与清洗</h2><p>先把原始文档清洗成稳定模板文档，后续 Chunk 和知识更新仍手动处理</p></div><button className="primary" disabled={!!busy} onClick={() => setUploading(true)}><Upload size={14}/>上传文档</button></div>
    <section className="surface document-flow">
      <div className="document-flow-head"><div><h3>原文清洗闭环</h3><p>上传后的文档先解析 rawText，再由 LLM 清洗为模板文档；清洗完成后只等待人工确认，不自动生成 Chunk 或候选知识。</p></div><span className="tag">终点：CLEANED</span></div>
      <div className="document-flow-grid">{workflow.map(([title, detail], index) => <div key={title}><span>{index + 1}</span><b>{title}</b><p>{detail}</p></div>)}</div>
      <div className="document-update-plan">{updatePlan.map(([stage, detail]) => <p key={stage}><b>{stage}</b>{detail}</p>)}</div>
    </section>
    <div className="cards">{rows.length ? rows.map((item) => {
      const version = item.versions?.[0];
      const report = version?.cleaningReport ?? {};
      const scopeInput = report.scopeInput ?? {};
      const chunks: Row[] = item.chunks ?? [];
      const candidates: Row[] = version?.candidates ?? [];
      const candidateTotal = version?._count?.candidates ?? candidates.length;
      const pendingCandidates = candidates.filter((candidate) => candidate.status === "PENDING_CONFIRM").length;
      const hasRawText = !!version?.rawText;
      const hasCleanedText = !!version?.cleanedText;
      const cleanable = ["PARSED", "REVIEW_REQUIRED", "CLEANED", "FAILED"].includes(version?.status);
      const cleanStatus = version?.status === "CLEANING" || version?.status === "REVIEW_REQUIRED" || version?.status === "CLEANED" ? version.status : (hasCleanedText ? "REVIEW_REQUIRED" : "");
      const hasChunks = chunks.length > 0;
      const canGenerate = version?.status === "CLEANED" && hasCleanedText && !busy;
      const canExtract = hasChunks && !busy;
      const canIndex = hasChunks && !busy;
      const canClean = hasRawText && cleanable && !hasChunks && !busy;
      const canConfirmClean = hasCleanedText && version?.status === "REVIEW_REQUIRED" && !busy;
      return <article className="surface document-row" key={item.id}>
        <div className="doc-icon"><FileText size={18}/></div>
        <div className="document-main">
          <div className="heading"><b>{item.logicalName}</b><Status value={item.status}/></div>
          <p>{version?.fileName} · {item.module?.name || "未归类模块"} · {chunks.length} 个当前 Chunk · {candidateTotal} 条候选知识 · v{item.currentVersion}</p>
          <div className="document-status-row">
            <span>原文<Status value={hasRawText ? "PARSED" : version?.status}/></span>
            <span>清洗{cleanStatus ? <Status value={cleanStatus}/> : <span className="status">未清洗</span>}</span>
            <span>系统<span className="tag">{scopeInput.systemScope || "暂不确定"}</span></span>
            {(scopeInput.pageName || scopeInput.sceneName) && <span>页面/场景<span className="tag">{[scopeInput.pageName, scopeInput.sceneName].filter(Boolean).join(" / ")}</span></span>}
          </div>
          {pendingCandidates > 0 && <span className="tag">待审核 {pendingCandidates}</span>}
          {version?.parseError && <div className="error">{version.parseError}</div>}
          <div className="actions document-actions">
            <button disabled={!!busy || item.status === "PARSING"} title="提取文档纯文本，写入当前文档版本" onClick={() => run("解析文档", () => api(`/api/documents/${item.id}/parse`, {method:"POST"}))}>{working("解析文档") ? <LoaderCircle className="spin" size={14}/> : <FileText size={14}/>}解析</button>
            {hasRawText && <button disabled={!!busy} title="查看解析后的 rawText，原文只用于溯源" onClick={() => setRawPreview(item)}><Eye size={14}/>查看原文</button>}
            <button disabled={!canClean} title={hasChunks ? "该文档已经生成 Chunk，不能重新清洗" : (hasRawText ? "把 rawText 清洗成模板文档，结果需要人工确认" : "请先解析文档")} onClick={() => run("清洗文档", () => api(`/api/documents/${item.id}/clean`, {method:"POST"}))}>{working("清洗文档") ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}清洗文档</button>
            {hasCleanedText && <button disabled={!!busy} title="查看清洗后的模板文档和清洗报告" onClick={() => setCleanPreview(item)}><Eye size={14}/>查看清洗结果</button>}
            {hasCleanedText && <button disabled={!canConfirmClean} title="人工确认清洗结果，不触发 Chunk 或知识流程" onClick={() => run("确认清洗", () => api(`/api/documents/${item.id}/clean/confirm`, {method:"POST"}))}>{working("确认清洗") ? <LoaderCircle className="spin" size={14}/> : <Check size={14}/>}确认清洗</button>}
            {hasCleanedText && <button disabled={!canClean} title="重新清洗会覆盖当前 cleanedText 和 cleaningReport" onClick={() => window.confirm("重新清洗会覆盖当前清洗结果，并需要再次人工确认。继续吗？") && run("重新清洗文档", () => api(`/api/documents/${item.id}/clean`, {method:"POST"}))}>{working("重新清洗文档") ? <LoaderCircle className="spin" size={14}/> : <HelpCircle size={14}/>}重新清洗</button>}
            <button disabled={!canGenerate} title={canGenerate ? "基于 cleanedText 自动生成或复用 Chunk，并写入向量索引" : "请先清洗并确认文档"} onClick={() => run("生成 Chunk", () => api(`/api/documents/${item.id}/chunks`, {method:"POST"}))}>{working("生成 Chunk") ? <LoaderCircle className="spin" size={14}/> : <Boxes size={14}/>}生成 Chunk</button>
            <button disabled={!canExtract} title={hasChunks ? "生成候选知识；如果本版本已有候选会直接复用" : "请先生成 Chunk"} onClick={() => run(candidateTotal ? "复用候选知识" : "抽取知识", () => api(`/api/documents/${item.id}/extract`, {method:"POST"}))}>{working("抽取知识") || working("复用候选知识") ? <LoaderCircle className="spin" size={14}/> : <Sparkles size={14}/>}{candidateTotal ? "复用抽取" : "抽取知识"}</button>
            {candidateTotal > 0 && <button disabled={!canExtract} title="重新调用 AI；已有已处置候选时后端会阻止覆盖" onClick={() => window.confirm("重新抽取会替换未审核候选知识，已审核候选不会被覆盖。继续吗？") && run("重新抽取知识", () => api(`/api/documents/${item.id}/extract`, { ...json({ force:true }), method:"POST" }))}>{working("重新抽取知识") ? <LoaderCircle className="spin" size={14}/> : <HelpCircle size={14}/>}重新抽取</button>}
            <button disabled={!canIndex} title={hasChunks ? "根据数据库里的 Chunk 重建 Qdrant 向量" : "该文档没有 Chunk"} onClick={() => run("重建索引", () => api(`/api/documents/${item.id}/index`, {method:"POST"}))}>{working("重建索引") ? <LoaderCircle className="spin" size={14}/> : <Search size={14}/>}重建索引</button>
            <button className="danger" disabled={!!busy} onClick={() => window.confirm(`确定删除文档“${item.logicalName}”吗？已被正式知识引用的文档后端会拒绝删除。`) && run("删除文档", () => api(`/api/documents/${item.id}`, {method:"DELETE"}))}><Trash2 size={14}/>删除</button>
          </div>
          {hasChunks && <details><summary><Eye size={14}/>查看 Chunk 与索引状态</summary><div className="mini-list">{chunks.map((chunk:Row) => <div key={chunk.id}><div className="heading"><span>#{chunk.chunkIndex} · {chunk.tokenCount} tokens</span><Status value={chunk.indexStatus}/></div><p>{chunk.content}</p></div>)}</div></details>}
        </div>
      </article>;
    }) : <Empty>还没有文档</Empty>}</div>
    {rawPreview && <Modal title="原文 rawText" className="cleaning-preview-modal" onClose={() => setRawPreview(null)}>
      <div className="cleaning-preview">
        <div className="cleaning-preview-meta">
          <span>文档：{rawPreview.logicalName}</span>
          <span>用途：溯源/对比</span>
          <span>版本：v{rawPreview.currentVersion}</span>
        </div>
        {rawPreviewVersion.rawText ? <pre className="raw-preview-content">{rawPreviewVersion.rawText}</pre> : <Empty>没有原文</Empty>}
      </div>
    </Modal>}
    {cleanPreview && <Modal title="清洗结果" className="cleaning-preview-modal" onClose={() => setCleanPreview(null)}>
      <div className="cleaning-preview">
        <div className="cleaning-preview-meta">
          <span>系统：{previewScope.systemScope || previewReport.systemScope || "暂不确定"}</span>
          <span>模块：{previewScope.moduleName || cleanPreview.module?.name || "未归类模块"}</span>
          <span>页面：{previewScope.pageName || "未提及"}</span>
          <span>场景：{previewScope.sceneName || "未提及"}</span>
          <span>LLM 判断：{previewReport.llmValidDocument ? "有效" : "需人工判断"}</span>
          <span>人工确认：{previewReport.validDocument ? "已确认" : "未确认"}</span>
        </div>
        {previewVersion.cleanedText ? <MarkdownPreview content={previewVersion.cleanedText}/> : <Empty>没有清洗结果</Empty>}
        <section className="source-panel">
          <div className="heading"><h3>清洗报告</h3><Status value={previewVersion.status}/></div>
          {previewPages.length > 0 && <div className="mini-list">{previewPages.map((page, index) => <div key={`${page.pageName}-${index}`}><div className="heading"><b>{page.pageName || "UNKNOWN"}</b><span>{Array.isArray(page.logicLayers) ? page.logicLayers.join(" / ") : "other"}</span></div><p>{page.summary || "未提及"}</p></div>)}</div>}
          <div className="cleaning-report-grid">
            <div><b>质量标记</b><p>{reportList(previewReport.qualityFlags).join("；") || "无"}</p></div>
            <div><b>不确定项</b><p>{reportList(previewReport.uncertainItems).join("；") || "无"}</p></div>
            <div><b>移除噪音</b><p>{reportList(previewReport.removedNoise).join("；") || "无"}</p></div>
            <div><b>警告</b><p>{reportList(previewReport.warnings).join("；") || "无"}</p></div>
          </div>
        </section>
      </div>
    </Modal>}
    {uploading && <Modal title="上传文档" onClose={() => setUploading(false)}><form className="form" onSubmit={(event) => { event.preventDefault(); const form=new FormData(event.currentTarget); run("上传文档", async () => { await api(`/api/projects/${projectId}/documents`, {method:"POST",body:form}); setUploading(false); }); }}><input name="logicalName" placeholder="文档名称（可选）"/><label>系统归属<select name="systemScope" defaultValue="C端"><option value="C端">C端</option><option value="管理后台">管理后台</option><option value="共用">共用</option><option value="暂不确定">暂不确定</option></select></label><label>归属功能模块<select name="moduleId" defaultValue=""><option value="">未归类，稍后再整理</option>{modules.map((module) => <option key={module.id} value={module.id}>{module.name}</option>)}</select></label><div className="form-row"><input name="pageName" placeholder="页面名称（可选）"/><input name="sceneName" placeholder="场景名称（可选）"/></div><input name="file" type="file" required accept=".docx,.pdf,.md,.png,.jpg,.jpeg,.webp"/><div className="modal-actions"><button type="button" onClick={() => setUploading(false)}>取消</button><button className="primary" disabled={!!busy}>上传</button></div></form></Modal>}
  </section>;
}

function Candidates({ rows, run }: { rows:Row[]; run:Run }) {
  const [status,setStatus] = useState("ALL");
  const [type,setType] = useState("ALL");
  const [moduleFilter,setModuleFilter] = useState("ALL");
  const [documentFilter,setDocumentFilter] = useState("ALL");
  const [selection,setSelection] = useState<{ key:string; ids:string[] }>({ key:"", ids:[] });
  const filtered = useMemo(() => rows.filter((item) => {
    const sources: Row[] = item.sources ?? [];
    const matchesStatus = status === "ALL" || item.status === status;
    const matchesType = type === "ALL" || item.knowledgeType === type;
    const matchesModule = moduleFilter === "ALL" || (moduleFilter === "NONE" ? sources.some((source) => !source.chunk?.document?.moduleId) : sources.some((source) => source.chunk?.document?.moduleId === moduleFilter));
    const matchesDocument = documentFilter === "ALL" || sources.some((source) => source.chunk?.documentId === documentFilter);
    return matchesStatus && matchesType && matchesModule && matchesDocument;
  }), [documentFilter, moduleFilter, rows, status, type]);
  const [selectedId,setSelectedId] = useState("");
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  const sourceChunks = selected?.sources ?? [];
  const statusCount = status === "ALL" ? rows.length : rows.filter((item) => item.status === status).length;
  const sourceDocuments = Array.from(new Set(sourceChunks.map((source:Row) => source.chunk?.document?.logicalName).filter(Boolean)));
  const sourceSections = Array.from(new Set(sourceChunks.flatMap((source:Row) => Array.isArray(source.chunk?.sectionPath) ? [source.chunk.sectionPath.join(" / ")] : []).filter(Boolean)));
  const typeOptions = Object.entries(knowledgeTypes).filter(([key]) => rows.some((item) => item.knowledgeType === key));
  const moduleOptions = Array.from(new Map(rows.flatMap((item) => (item.sources ?? []).map((source:Row) => source.chunk?.document?.module).filter(Boolean)).map((module:Row) => [module.id, module])).values());
  const documentOptions = Array.from(new Map(rows.flatMap((item) => (item.sources ?? []).map((source:Row) => source.chunk?.document).filter(Boolean)).map((document:Row) => [document.id, document])).values());
  const candidateStatusOptions = [
    { value:"ALL", label:"全部状态" },
    { value:"PENDING_CONFIRM", label:"待审核" },
    { value:"CONFIRMED", label:"已确认" },
    { value:"HISTORICAL_REFERENCE", label:"历史参考" },
    { value:"DEPRECATED", label:"已废弃" },
  ];
  const candidateTypeOptions = [{ value:"ALL", label:"全部类型" }, ...typeOptions.map(([key,label]) => ({ value:key, label }))];
  const candidateModuleOptions = [{ value:"ALL", label:"全部模块" }, { value:"NONE", label:"未归类模块" }, ...moduleOptions.map((module) => ({ value:module.id, label:module.name }))];
  const candidateDocumentOptions = [{ value:"ALL", label:"全部来源文档" }, ...documentOptions.map((document) => ({ value:document.id, label:document.logicalName }))];
  const pendingFilteredIds = useMemo(() => filtered.filter((item) => item.status === "PENDING_CONFIRM").map((item) => item.id), [filtered]);
  const pendingFilteredIdSet = useMemo(() => new Set(pendingFilteredIds), [pendingFilteredIds]);
  const pendingFilteredKey = pendingFilteredIds.join("|");
  const selectedIds = selection.key === pendingFilteredKey ? selection.ids : pendingFilteredIds;
  const selectedPendingIds = selectedIds.filter((id) => pendingFilteredIdSet.has(id));
  const allPendingSelected = pendingFilteredIds.length > 0 && selectedPendingIds.length === pendingFilteredIds.length;
  const resetFilters = () => {
    setStatus("ALL"); setType("ALL"); setModuleFilter("ALL"); setDocumentFilter("ALL"); setSelectedId("");
  };
  const toggleCandidateSelection = (id: string, checked: boolean) => {
    setSelection({ key: pendingFilteredKey, ids: checked ? Array.from(new Set([...selectedIds, id])) : selectedIds.filter((item) => item !== id) });
  };
  const toggleAllPending = (checked: boolean) => {
    setSelection({ key: pendingFilteredKey, ids: checked ? pendingFilteredIds : selectedIds.filter((id) => !pendingFilteredIdSet.has(id)) });
  };
  const bulkConfirm = () => {
    if (!selectedPendingIds.length) return;
    if (!window.confirm(`确认将选中的 ${selectedPendingIds.length} 条候选知识批量入库吗？`)) return;
    run("批量确认入库", async () => {
      await api("/api/candidates/bulk-action", json({ action:"confirm", ids:selectedPendingIds }));
      setSelection({ key: pendingFilteredKey, ids:[] });
    });
  };
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ id:string; action:string }>).detail;
      const nextStatus:Record<string,string> = { confirm:"CONFIRMED", historical_reference:"HISTORICAL_REFERENCE", deprecated:"DEPRECATED" };
      if (!detail?.id || !nextStatus[detail.action]) return;
      setStatus(nextStatus[detail.action]); setSelectedId(detail.id);
      setSelection((current) => ({ ...current, ids: current.ids.filter((id) => id !== detail.id) }));
    };
    window.addEventListener("candidate-moved", listener);
    return () => window.removeEventListener("candidate-moved", listener);
  }, []);
  return <section className="review-layout"><aside className="surface review-list"><div className="review-list-head candidate-review-head"><div><div className="candidate-title-row"><h2>候选知识审核</h2><div className="candidate-help"><button type="button" className="method-help-trigger" aria-label="候选知识字段说明"><HelpCircle size={14}/></button><div className="candidate-help-popover"><dl><div><dt>候选知识是什么</dt><dd>AI 从一个或多个 Chunk 证据中提炼出的待审核知识，不是正式知识。</dd></div><div><dt>标题代表</dt><dd>一个可入库的知识单元，通常是规则、流程、约束、决策或功能点。</dd></div><div><dt>类型用途</dt><dd>用于审核筛选、正式知识分类和后续检索过滤，不直接替代人工判断。</dd></div><div><dt>证据范围</dt><dd>这条知识背后关联的来源 Chunk，可能来自同一文档的多个段落。</dd></div></dl></div></div></div><p>{filtered.length} 条符合当前筛选，{statusCount} 条属于当前状态</p></div><button type="button" onClick={resetFilters}>全选筛选</button></div><div className="candidate-filter-groups" aria-label="候选知识筛选"><CandidateFilterGroup label="状态" value={status} options={candidateStatusOptions} onChange={(next) => { setStatus(next); setSelectedId(""); }}/><CandidateFilterGroup label="类型" value={type} options={candidateTypeOptions} onChange={(next) => { setType(next); setSelectedId(""); }}/><CandidateFilterGroup label="模块" value={moduleFilter} options={candidateModuleOptions} onChange={(next) => { setModuleFilter(next); setSelectedId(""); }}/><CandidateFilterGroup label="来源" value={documentFilter} options={candidateDocumentOptions} onChange={(next) => { setDocumentFilter(next); setSelectedId(""); }}/></div><div className="candidate-bulk-bar"><label><input type="checkbox" checked={allPendingSelected} disabled={!pendingFilteredIds.length} onChange={(event) => toggleAllPending(event.target.checked)}/>全选当前待审核 {pendingFilteredIds.length} 条</label><button type="button" className="primary" disabled={!selectedPendingIds.length} onClick={bulkConfirm}><Check size={14}/>批量确认入库 {selectedPendingIds.length ? `(${selectedPendingIds.length})` : ""}</button></div><div className="review-items">{filtered.map((item) => { const itemSources: Row[] = item.sources ?? []; const firstSource = itemSources[0]?.chunk; const sectionPath = Array.isArray(firstSource?.sectionPath) ? firstSource.sectionPath.join(" / ") : ""; const canSelect = item.status === "PENDING_CONFIRM"; return <article key={item.id} className={selected?.id === item.id ? "candidate-review-item active" : "candidate-review-item"}><label className="candidate-select" title={canSelect ? "选择候选知识" : "仅待审核候选可批量入库"}><input type="checkbox" checked={selectedIds.includes(item.id)} disabled={!canSelect} onChange={(event) => toggleCandidateSelection(item.id, event.target.checked)}/></label><button type="button" className="review-item" onClick={() => setSelectedId(item.id)}><div className="heading"><b>{item.title}</b><Status value={item.status}/></div><div className="candidate-card-meta"><span>{knowledgeTypes[item.knowledgeType]}</span><span>{firstSource?.document?.module?.name || "未归类模块"}</span><span>AI 提炼标题</span><span>置信度 {item.confidence == null ? "-" : `${Math.round(item.confidence*100)}%`}</span></div><p>{item.content}</p><small>{firstSource?.document?.logicalName || "来源文档"}{sectionPath ? ` · ${sectionPath}` : ""} · {itemSources.length} 个 Chunk 证据</small></button></article>; })}{!filtered.length && <Empty>当前没有候选知识</Empty>}</div></aside>
    <section className="surface review-detail">{selected ? <><div className="review-detail-head"><div><span className="tag">{knowledgeTypes[selected.knowledgeType]}</span><h2>{selected.title}</h2><p>{sourceDocuments.length ? `来源：${sourceDocuments.join(" / ")} · ${sourceChunks.length} 个 Chunk 证据` : "暂无来源文档"}</p></div><Status value={selected.status}/></div><label className="content-editor">候选知识内容<textarea defaultValue={selected.content} key={selected.id} onBlur={(event) => event.target.value !== selected.content && run("保存候选知识", () => api(`/api/candidates/${selected.id}`, {...json({content:event.target.value}),method:"PATCH"}))}/><small>可在确认入库前修正条件、边界和异常。</small></label><section className="source-panel"><div className="heading"><div><h3>原文证据</h3>{sourceSections.length > 0 && <p>{sourceSections.slice(0, 2).join(" / ")}</p>}</div><span>{sourceChunks.length} 个 Chunk</span></div>{sourceChunks.length ? sourceChunks.map((source:Row,index:number) => <details key={source.chunkId} open={index === 0}><summary>{source.chunk?.document?.logicalName || "来源文档"} · Chunk #{source.chunk?.chunkIndex}</summary><p>{source.quote || source.chunk?.content}</p></details>) : <Empty>没有关联来源</Empty>}</section>{selected.status === "PENDING_CONFIRM" && <div className="review-actions"><button className="primary" onClick={() => candidateAction(selected.id,"confirm","确认入库",run)}><Check size={14}/>确认入库</button><button onClick={() => candidateAction(selected.id,"historical_reference","标记历史参考",run)}><Archive size={14}/>历史参考</button><button className="danger" onClick={() => candidateAction(selected.id,"deprecated","废弃候选知识",run)}><Trash2 size={14}/>废弃</button></div>}</> : <Empty>从左侧选择一条候选知识开始审核</Empty>}</section>
  </section>;
}
function CandidateFilterGroup({ label, value, options, onChange }: { label:string; value:string; options:{ value:string; label:string }[]; onChange:(value:string) => void }) {
  return <fieldset className="candidate-filter-group">
    <legend>{label}</legend>
    <div className="candidate-filter-options">
      {options.map((option) => <button type="button" key={option.value} className={option.value === value ? "active" : ""} aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </fieldset>;
}
function candidateAction(id:string, action:string, name:string, run:Run) {
  return run(name, () => api(`/api/candidates/${id}/action`, json({action})))
    .then(() => window.dispatchEvent(new CustomEvent("candidate-moved", { detail: { id, action } })));
}

function Knowledge({ rows, run }: { rows:Row[]; run:Run }) {
  const [type,setType] = useState("ALL");
  const [moduleFilter,setModuleFilter] = useState("ALL");
  const [documentFilter,setDocumentFilter] = useState("ALL");
  const [indexFilter,setIndexFilter] = useState("ALL");
  const [sourceModal,setSourceModal] = useState<Row | null>(null);
  const [traceModal,setTraceModal] = useState<Row | null>(null);
  const [editing,setEditing] = useState<Row | null>(null);
  const currentVersion = useCallback((item:Row) => item.versions?.[0] ?? {}, []);
  const currentSources = useCallback((item:Row): Row[] => currentVersion(item).sources ?? [], [currentVersion]);
  const filtered = useMemo(() => rows.filter((item) => {
    const version = currentVersion(item);
    const sources = currentSources(item);
    const matchesType = type === "ALL" || item.knowledgeType === type;
    const matchesModule = moduleFilter === "ALL" || (moduleFilter === "NONE" ? sources.some((source) => !source.chunk?.document?.moduleId) : sources.some((source) => source.chunk?.document?.moduleId === moduleFilter));
    const matchesDocument = documentFilter === "ALL" || sources.some((source) => source.chunk?.documentId === documentFilter);
    const matchesIndex = indexFilter === "ALL" || version.indexStatus === indexFilter;
    return matchesType && matchesModule && matchesDocument && matchesIndex;
  }), [currentSources, currentVersion, documentFilter, indexFilter, moduleFilter, rows, type]);
  const typeOptions = Object.entries(knowledgeTypes).filter(([key]) => rows.some((item) => item.knowledgeType === key));
  const moduleOptions = Array.from(new Map(rows.flatMap((item) => currentSources(item).map((source:Row) => source.chunk?.document?.module).filter(Boolean)).map((module:Row) => [module.id, module])).values());
  const documentOptions = Array.from(new Map(rows.flatMap((item) => currentSources(item).map((source:Row) => source.chunk?.document).filter(Boolean)).map((document:Row) => [document.id, document])).values());
  const indexOptions = ["PENDING","INDEXING","INDEXED","FAILED"].filter((value) => rows.some((item) => currentVersion(item).indexStatus === value));
  const resetFilters = () => { setType("ALL"); setModuleFilter("ALL"); setDocumentFilter("ALL"); setIndexFilter("ALL"); };
  const sourceSummary = (sources:Row[]) => {
    const documents = Array.from(new Set(sources.map((source) => source.chunk?.document?.logicalName).filter(Boolean)));
    return documents.length ? `${documents.slice(0, 2).join(" / ")}${documents.length > 2 ? ` 等 ${documents.length} 个文档` : ""}` : "暂无来源文档";
  };
  const traceDate = (item:Row) => item.traceSummary?.latestVersionCreatedAt || currentVersion(item).createdAt || item.updatedAt;
  const traceChangeLabel = (item:Row) => {
    const version = currentVersion(item);
    if (version.metadata?.source === "manual_edit") return "手动编辑";
    const changeType = item.traceSummary?.latestChangeType || version.metadata?.changeType;
    return labels[changeType] ?? (changeType === "HISTORICAL_DATA" ? "历史数据" : changeType || "历史数据");
  };
  const traceEntryLabel = (entry:Row) => entry.changeType === "HISTORICAL_DATA" ? "历史数据" : labels[entry.changeType] ?? entry.changeType ?? "历史数据";
  const openTrace = (item:Row) => run("打开版本日志", async () => setTraceModal(await api<Row>(`/api/knowledge/${item.id}`)));
  const oldSourceText = (entry:Row) => {
    const oldSources: Row[] = entry.evidence?.oldSources ?? [];
    return oldSources.length ? oldSources.map((source) => source.rawText).filter(Boolean).join("\n\n") : entry.changeItem?.contentBefore || "";
  };
  const newSourceText = (entry:Row) => entry.evidence?.newSource?.rawText || entry.sourceChunks?.[0]?.rawText || entry.changeItem?.contentAfter || entry.content || "";
  return <section className="stack knowledge-list-page">
    <section className="surface knowledge-management-panel">
      <div className="management-toolbar">
      <div><h2>知识库</h2><p>正式知识改为列表维护，正文摘要、标签和重建操作直接外显，来源 Chunk 进入弹层查看。</p></div>
      <button type="button" onClick={resetFilters}>重置筛选</button>
      </div>
      <div className="candidate-filter-bar knowledge-filter-bar">
        <label><span>类型</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="ALL">全部类型</option>{typeOptions.map(([key,label]) => <option value={key} key={key}>{label}</option>)}</select></label>
        <label><span>模块</span><select value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}><option value="ALL">全部模块</option><option value="NONE">未归类模块</option>{moduleOptions.map((module) => <option value={module.id} key={module.id}>{module.name}</option>)}</select></label>
        <label><span>来源</span><select value={documentFilter} onChange={(event) => setDocumentFilter(event.target.value)}><option value="ALL">全部来源文档</option>{documentOptions.map((document) => <option value={document.id} key={document.id}>{document.logicalName}</option>)}</select></label>
        <label><span>索引</span><select value={indexFilter} onChange={(event) => setIndexFilter(event.target.value)}><option value="ALL">全部索引状态</option>{indexOptions.map((value) => <option value={value} key={value}>{labels[value]}</option>)}</select></label>
      </div>
      <p>{filtered.length} / {rows.length} 条正式知识</p>
    </section>
    <section className="knowledge-card-list">
      {filtered.map((item) => {
          const version = currentVersion(item);
          const sources = currentSources(item);
          const content = version.content ?? "";
          const modules = Array.from(new Map(sources.map((source:Row) => source.chunk?.document?.module).filter(Boolean).map((module:Row) => [module.id, module])).values());
          return <article className="surface knowledge-card" key={item.id}>
            <div className="knowledge-card-head">
              <h3><span>{item.title}</span><span className="knowledge-version-badge">v{item.currentVersion}</span></h3>
              <div className="row-actions knowledge-card-actions"><button type="button" onClick={() => openTrace(item)}><Archive size={13}/>版本日志</button><button type="button" onClick={() => setEditing(item)}><Pencil size={13}/>编辑</button><button type="button" onClick={() => run("重建知识向量", () => api(`/api/knowledge/${item.id}/index`, {method:"POST"}))}><Search size={13}/>重建</button></div>
            </div>
            <p className="knowledge-card-summary">{content.slice(0, 150) || "暂无正文"}</p>
            <div className="knowledge-card-trace"><span>当前版本 v{item.currentVersion}</span><span>最新更新 {dateTimeText(traceDate(item))}</span><span>最近变更 {traceChangeLabel(item)}</span></div>
            <div className="knowledge-card-meta">
              <div className="knowledge-card-tags"><span className="tag">{knowledgeTypes[item.knowledgeType] ?? item.knowledgeType}</span><span className="tag">v{item.currentVersion}</span><Status value={version.indexStatus}/>{modules.length ? modules.slice(0, 3).map((module) => <span className="tag" key={module.id}>{module.name}</span>) : <span className="tag">未归类模块</span>}</div>
              <button className="knowledge-source-pill" type="button" title={sourceSummary(sources)} onClick={() => setSourceModal(item)}><Eye size={13}/>来源证据 ({sources.length})</button>
              <time>{dateTimeText(traceDate(item))}</time>
            </div>
          </article>;
        })}
      {!filtered.length && <Empty>{rows.length ? "当前筛选下没有正式知识" : "还没有正式知识"}</Empty>}
    </section>
    {sourceModal && (() => {
      const item = sourceModal;
      const version = currentVersion(item);
      const sources = currentSources(item);
      return <Modal title="来源证据" className="knowledge-source-modal" onClose={() => setSourceModal(null)}>
        <section className="source-panel knowledge-source-modal-body">
          <div className="heading"><div><h3>{item.title}</h3><p>{knowledgeTypes[item.knowledgeType]} · v{item.currentVersion} · {sources.length} 个 Chunk</p></div><Status value={version.indexStatus}/></div>
          {sources.length ? sources.map((source:Row,index:number) => {
            const chunk = source.chunk ?? {};
            const sectionPath = Array.isArray(chunk.sectionPath) ? chunk.sectionPath.join(" / ") : "";
            return <details key={source.chunkId ?? index} open={index === 0}>
              <summary>{chunk.document?.logicalName || "来源文档"} · Chunk #{chunk.chunkIndex ?? "-"}{chunk.document?.module?.name ? ` · ${chunk.document.module.name}` : ""}</summary>
              {sectionPath && <small>{sectionPath}</small>}
              <p>{source.quote || chunk.content || "暂无原文内容"}</p>
              <small>{chunk.tokenCount ? `${chunk.tokenCount} tokens` : "未记录 token"} · {labels[chunk.indexStatus] ?? chunk.indexStatus ?? "未索引"}</small>
            </details>;
          }) : <Empty>没有关联来源</Empty>}
        </section>
      </Modal>;
    })()}
    {traceModal && (() => {
      const item = traceModal;
      const version = currentVersion(item);
      const timeline: Row[] = item.timeline ?? [];
      const sourceChunks: Row[] = timeline.flatMap((entry) => entry.sourceChunks ?? []);
      return <Modal title="版本日志" className="knowledge-trace-modal" onClose={() => setTraceModal(null)}>
        <section className="knowledge-trace-overview">
          <div><span>当前版本</span><b>v{item.currentVersion}</b></div>
          <div><span>最新更新</span><b>{dateTimeText(traceDate(item))}</b></div>
          <div><span>最近变更</span><b>{traceChangeLabel(item)}</b></div>
          <div><span>状态</span><Status value={item.status}/></div>
        </section>
        <section className="knowledge-current-content">
          <div className="heading"><b>当前内容</b><small>{knowledgeTypes[item.knowledgeType] ?? item.knowledgeType}</small></div>
          <p>{version.content || "暂无正文"}</p>
        </section>
        <section>
          <div className="heading"><b>版本日志</b><small>{timeline.length} 条记录</small></div>
          <div className="knowledge-version-timeline">
            {timeline.length ? timeline.map((entry,index) => {
              const oldText = oldSourceText(entry);
              const newText = newSourceText(entry);
              return <details key={entry.id ?? entry.version ?? index} open={index === 0}>
                <summary><span>v{entry.version}</span><b>{traceEntryLabel(entry)}</b><time>{dateTimeText(entry.createdAt)}</time></summary>
                <p>{entry.reason}</p>
                <div className="knowledge-trace-meta">
                  <span>{entry.changeSet?.title || "历史数据"}</span>
                  <span>{entry.sourceDocument?.title || "未记录来源资料"}</span>
                  <span>{entry.createdBy || "system"}</span>
                </div>
                <div className="knowledge-trace-evidence">
                  <article><h4>新资料原文</h4><p>{newText || "暂无新资料原文"}</p></article>
                  <article><h4>旧知识原文</h4><p>{oldText || "暂无旧知识原文"}</p></article>
                </div>
                {entry.reviewActions?.length ? <div className="knowledge-review-log">{entry.reviewActions.map((action:Row) => <small key={action.id}>{labels[action.action] ?? action.action} · {action.actor || "owner"} · {dateTimeText(action.createdAt)}</small>)}</div> : null}
              </details>;
            }) : <Empty>暂无版本日志</Empty>}
          </div>
        </section>
        <section>
          <div className="heading"><b>来源证据</b><small>{sourceChunks.length} 个 Chunk</small></div>
          <div className="knowledge-trace-sources">
            {sourceChunks.length ? sourceChunks.map((chunk,index) => <details key={`${chunk.chunkId ?? index}-${index}`} open={index === 0}>
              <summary>{chunk.documentTitle || "来源资料"} · Chunk #{chunk.chunkIndex ?? "-"}</summary>
              {chunk.sectionPath?.length ? <small>{chunk.sectionPath.join(" / ")}</small> : null}
              <p>{chunk.rawText || chunk.quote || "暂无原文"}</p>
            </details>) : <Empty>暂无来源证据</Empty>}
          </div>
        </section>
      </Modal>;
    })()}
    {editing && (() => {
      const item = editing;
      const version = currentVersion(item);
      return <Modal title="编辑知识" className="knowledge-editor-modal" onClose={() => setEditing(null)}>
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          run("保存知识新版本", async () => {
            await api(`/api/knowledge/${item.id}`, { ...json({ title:form.get("title"), knowledgeType:form.get("knowledgeType"), content:form.get("content") }), method:"PATCH" });
            setEditing(null);
          });
        }}>
          <label>知识标题<input name="title" defaultValue={item.title} required/></label>
          <label>知识类型<select name="knowledgeType" defaultValue={item.knowledgeType}>{Object.entries(knowledgeTypes).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>知识正文<textarea name="content" className="large" defaultValue={version.content} required/></label>
          <div className="modal-actions"><button type="button" onClick={() => setEditing(null)}>取消</button><button className="primary">保存新版本</button></div>
        </form>
      </Modal>;
    })()}
  </section>;
}

function Prds({ rows, requirements, projectId, run }: { rows:Row[]; requirements:Row[]; projectId:string; run:Run }) {
  const [modal,setModal] = useState<Row | null | undefined>(undefined);
  const router = useRouter();
  const submit = (event:FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(modal ? "保存 PRD 新版本" : "创建 PRD", async () => {
      const created = await api<Row>(modal ? `/api/prds/${modal.id}` : `/api/projects/${projectId}/prds`, {
        ...json(modal
          ? { title:form.get("title"), content:form.get("content"), requirementIds:form.getAll("requirementIds") }
          : { title:form.get("title"), templateKey:form.get("templateKey"), content:form.get("content"), requirementIds:form.getAll("requirementIds") }),
        method: modal ? "PATCH" : "POST",
      });
      setModal(undefined);
      if (!modal && created?.id) router.push(`/prds/${created.id}`);
    });
  };
  return <section className="stack">
    <div className="management-toolbar"><div><h2>PRD</h2><p>用列表管理版本、关联需求和正文编辑入口</p></div><button className="primary" onClick={() => setModal(null)}><Plus size={14}/>创建 PRD</button></div>
    <section className="surface table-wrap"><table><thead><tr><th>PRD</th><th>状态</th><th>版本</th><th>关联需求</th><th>正文摘要</th><th>未解决评论</th><th>更新时间</th><th/></tr></thead><tbody>{rows.map((item) => {
      const content = item.versions?.[0]?.content ?? "";
      return <tr key={item.id}><td><b>{item.title}</b><small>创建于 {dateText(item.createdAt)}</small></td><td><Status value={item.status}/></td><td>v{item.currentVersion}</td><td className="td-tags">{item.requirementLinks?.length ? item.requirementLinks.map((link:Row) => <span className="tag" key={link.requirement.id}>{link.requirement.title}</span>) : <span className="muted-cell">无</span>}</td><td><small>{content.slice(0, 88) || "暂无正文"}</small></td><td>0</td><td>{dateText(item.updatedAt)}</td><td><div className="row-actions"><button onClick={() => router.push(`/prds/${item.id}`)}><FileText size={13}/>打开文档</button><button onClick={() => setModal(item)}><Pencil size={13}/>编辑</button><button onClick={() => run("生成知识变更包", () => api(`/api/prds/${item.id}/analyze-changes`, { method:"POST" }))}><Sparkles size={13}/>分析变更</button><button className="danger" onClick={() => run("删除 PRD", () => api(`/api/prds/${item.id}`, { method:"DELETE" }))}><Trash2 size={13}/></button></div></td></tr>;
    })}</tbody></table>{!rows.length && <Empty>还没有 PRD</Empty>}</section>
    {modal !== undefined && <Modal title={modal ? "编辑 PRD" : "创建 PRD"} className="prd-editor-modal" onClose={() => setModal(undefined)}><form className="form" onSubmit={submit}><label>PRD 标题<input name="title" defaultValue={modal?.title} placeholder="PRD 标题" required/></label>{modal ? <label>PRD 正文<textarea name="content" className="large" defaultValue={modal?.versions?.[0]?.content} placeholder="# PRD 正文" required/></label> : <><label>模板<select name="templateKey" defaultValue="blank">{PRD_TEMPLATE_KEYS.map((key) => <option key={key} value={key}>{prdTemplateLabels[key]}</option>)}</select></label><label>初始说明<textarea name="content" className="large" placeholder="可选：写一点背景或创建说明"/></label></>}<div><p className="form-caption">关联需求</p><div className="checks prd-requirement-checks">{requirements.map((item) => <label key={item.id}><input type="checkbox" name="requirementIds" value={item.id} defaultChecked={modal?.requirementLinks?.some((link:Row) => link.requirementId === item.id)}/>{item.title}</label>)}</div></div><div className="modal-actions"><button type="button" onClick={() => setModal(undefined)}>取消</button><button className="primary">{modal ? "保存新版本" : "创建并打开"}</button></div></form></Modal>}
  </section>;
}

function SemanticSearch({ projectId }: { projectId:string }) {
  const welcomeMessage = useMemo(() => ({
    id: "welcome",
    role: "assistant",
    content: "输入一个产品问题，我会先在当前项目的正式知识和原文 Chunk 中定位证据，再基于这些来源给出可追溯回答。",
    sources: [],
    generated: false,
  }), []);
  const [sessions,setSessions]=useState<Row[]>([]);
  const [activeSessionId,setActiveSessionId]=useState("");
  const [draft,setDraft]=useState("");
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [sourceModal,setSourceModal]=useState<Row|null>(null);
  const [settings,setSettings]=useState({ preset:"balanced", rewriteMode:"product", candidateLimit:30, minScore:0.4, limit:12, includeHistory:false });
  const [limits,setLimits]=useState<Row>({ maxTabs: 3, maxStoredMessages: 40, historyMessagesForContext: 8, historyCharBudget: 5000 });
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [pendingQuestion,setPendingQuestion]=useState("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? sessions[0];
  const baseMessages = activeSession?.messages?.length ? activeSession.messages : [welcomeMessage];
  const pendingMessages = pendingQuestion ? [
    ...baseMessages,
    { id: "pending-user", role: "user", content: pendingQuestion },
    { id: "pending-assistant", role: "assistant", content: "", pending: true },
  ] : baseMessages;
  const messages = pendingMessages;
  const sources = [...messages].reverse().find((message) => Array.isArray(message.sources) && message.sources.length)?.sources ?? [];
  const remainingTabs = Math.max(0, Number(limits.maxTabs ?? 3) - sessions.length);
  const sourceOriginalChunks = (source: Row | null) => {
    if (!source) return [];
    if (source.kind === "knowledge") return Array.isArray(source.sourceChunks) ? source.sourceChunks : [];
    return [{
      chunkId: source.sourceId || source.id,
      documentName: source.documentName || source.title,
      chunkIndex: source.chunkIndex,
      sectionPath: source.sectionPath,
      content: source.content,
    }];
  };
  const sectionText = (sectionPath: unknown) => Array.isArray(sectionPath) ? sectionPath.filter((part) => typeof part === "string").join(" / ") : "";
  const sourceModalChunks = sourceOriginalChunks(sourceModal);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);
  useEffect(() => {
    async function start() {
      if (!projectId) return;
      try {
        const response = await api<Row>(`/api/projects/${projectId}/knowledge-chat`);
        const nextSessions = response.sessions ?? [];
        setSessions(nextSessions);
        setLimits(response.limits ?? { maxTabs: 3, maxStoredMessages: 40, historyMessagesForContext: 8, historyCharBudget: 5000 });
        setActiveSessionId((current) => nextSessions.some((session:Row) => session.id === current) ? current : nextSessions[0]?.id || "");
      } catch(caught) {
        setError(caught instanceof Error ? caught.message : "加载对话历史失败");
      }
    }
    void start();
  }, [projectId]);
  const applyPreset = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const presets:Record<string,[number,number,number]>={precise:[20,0.5,5],balanced:[30,0.4,10],broad:[50,0.25,20]};
    const values=presets[event.target.value];
    if(!values)return;
    setSettings((current) => ({ ...current, preset:event.target.value, candidateLimit:values[0], minScore:values[1], limit:values[2] }));
  };
  const upsertSession = (session: Row) => {
    setSessions((current) => {
      const exists = current.some((item) => item.id === session.id);
      return exists ? current.map((item) => item.id === session.id ? session : item) : [...current, session];
    });
    setActiveSessionId(session.id);
  };
  const createTab = async () => {
    setError("");
    setBusy(true);
    try {
      const response = await api<Row>(`/api/projects/${projectId}/knowledge-chat`, json({ action: "create", title: `知识对话 ${sessions.length + 1}` }));
      upsertSession(response.session);
    } catch(caught) {
      setError(caught instanceof Error ? caught.message : "创建对话 tab 失败");
    } finally {
      setBusy(false);
    }
  };
  const deleteTab = async (sessionId: string) => {
    if (!window.confirm("删除这个对话后，对话内容会从数据库中一并清空，确定删除吗？")) return;
    setError("");
    setBusy(true);
    try {
      await api<Row>(`/api/projects/${projectId}/knowledge-chat`, json({ action: "delete", sessionId }));
      setSessions((current) => current.filter((session) => session.id !== sessionId));
      setActiveSessionId((current) => current === sessionId ? "" : current);
    } catch(caught) {
      setError(caught instanceof Error ? caught.message : "删除对话失败");
    } finally {
      setBusy(false);
    }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const query = draft.trim();
    if (!query || busy) return;
    setDraft("");
    setPendingQuestion(query);
    setBusy(true);
    try {
      const response = await api<Row>(`/api/projects/${projectId}/knowledge-chat`, json({
        sessionId: activeSession?.id,
        query,
        rewriteMode:settings.rewriteMode,
        includeHistory:settings.includeHistory,
        candidateLimit:settings.candidateLimit,
        minScore:settings.minScore,
        limit:settings.limit,
      }));
      upsertSession(response.session);
    } catch(caught) {
      setError(caught instanceof Error ? caught.message : "知识对话失败");
      setDraft((current) => current || query);
    } finally {
      setPendingQuestion("");
      setBusy(false);
    }
  };
  const handleDraftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };
  return <section className="knowledge-chat-page">
    <section className="surface knowledge-chat-hero">
      <div>
        <h2>知识对话</h2>
      </div>
      <div className="chat-limit-strip">
        <span>最多 {limits.maxTabs ?? 3} 个 tab</span>
        <span>每个 tab 保留 {limits.maxStoredMessages ?? 40} 条</span>
        <span>上下文取最近 {limits.historyMessagesForContext ?? 8} 条</span>
      </div>
    </section>
    {error&&<div className="error">{error}</div>}
    <section className="knowledge-chat-layout">
      <aside className="knowledge-source-dock">
        <div className="heading"><div><h3>本次来源</h3><p>{sources.length ? `${sources.length} 个命中来源` : "提问后显示来源"}</p></div></div>
        <div className="knowledge-source-list">{sources.length ? sources.map((source:Row) => <button type="button" key={`${source.citationId}-${source.id}`} className="knowledge-source-item" onClick={() => setSourceModal(source)}><div className="heading"><b>[{source.citationId}] {source.title}</b><span>{source.kind==="knowledge"?"知识":"原文"}</span></div><p>{source.content}</p><small className="source-card-meta">{source.documentName || source.status || "正式知识"}{source.chunkIndex !== undefined ? ` / Chunk #${source.chunkIndex}` : ""} · 置信度 {Math.round((source.score ?? 0)*100)}%</small>{source.matchedQueries?.length>0&&<small className="source-card-path">{source.matchedQueries.map((query:Row)=>query.strategy).join(" / ")}</small>}<small className="source-open-hint"><Eye size={12}/>查看原文</small></button>) : <Empty>还没有对话来源</Empty>}</div>
      </aside>
      <section className="surface knowledge-chat-panel">
        <div className="chat-tab-bar">
          <div className="chat-tabs">{sessions.map((session) => <div className={activeSession?.id === session.id ? "chat-tab active" : "chat-tab"} key={session.id}><button type="button" onClick={() => setActiveSessionId(session.id)}><span>{session.title || "知识对话"}</span><small>{session.messages?.length ?? 0} 条</small></button><button type="button" className="chat-tab-close" onClick={() => deleteTab(session.id)} aria-label="删除对话"><Trash2 size={13}/></button></div>)}</div>
          <div className="chat-panel-actions">
            <button type="button" className="icon-button" onClick={() => setSettingsOpen(true)} aria-label="打开检索配置"><SlidersHorizontal size={15}/></button>
            <button type="button" onClick={createTab} disabled={busy || remainingTabs <= 0}><Plus size={14}/>新对话</button>
          </div>
        </div>
        <section className="knowledge-chat-thread">
          {messages.map((message:Row) => <article key={message.id} className={`chat-message ${message.role}`}><div className="chat-bubble">{message.pending ? <div className="chat-thinking" aria-live="polite" aria-label="AI 正在思考"><span className="chat-thinking-dot"/><span className="chat-thinking-dot"/><span className="chat-thinking-dot"/><em>正在检索知识并组织回答</em></div> : <p>{message.content}</p>}{!message.pending && message.role==="assistant" && message.sources?.length>0 && <div className="chat-citations"><span className="chat-section-label">引用来源</span>{message.sources.slice(0,6).map((source:Row) => <button type="button" key={`${message.id}-${source.citationId}`} onClick={() => setSourceModal(source)}>[{source.citationId}] {source.title}</button>)}</div>}{!message.pending && message.followups?.length>0&&<div className="chat-followups"><span className="chat-section-label">推荐追问</span>{message.followups.map((item:string) => <button type="button" key={item} onClick={() => setDraft(item)}>{item}</button>)}</div>}</div></article>)}
          <div ref={chatEndRef} className="chat-scroll-anchor" aria-hidden="true" />
        </section>
        <form className="knowledge-chat-compose" onSubmit={submit}>
          <textarea name="query" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleDraftKeyDown} placeholder="开始输入..." required/>
          <span>{settings.limit} 个来源</span>
          <button className="primary chat-send-button" disabled={busy} aria-label="发送问题">{busy?<LoaderCircle className="spin" size={17}/>:<ChevronRight size={20}/>}</button>
        </form>
      </section>
    </section>
    {settingsOpen && <Modal title="检索配置" className="chat-settings-modal" onClose={() => setSettingsOpen(false)}>
      <form className="form" onSubmit={(event) => { event.preventDefault(); setSettingsOpen(false); }}>
        <label>预设<select value={settings.preset} onChange={applyPreset}><option value="precise">精准</option><option value="balanced">均衡</option><option value="broad">宽松</option></select></label>
        <label>语义改写<select value={settings.rewriteMode} onChange={(event) => setSettings((current) => ({ ...current, rewriteMode:event.target.value }))}><option value="product">产品语义</option><option value="off">关闭</option></select></label>
        <div className="form-row"><label>候选 Top-K<input type="number" min="1" max="100" value={settings.candidateLimit} onChange={(event) => setSettings((current) => ({ ...current, candidateLimit:Number(event.target.value) }))}/></label><label>最大来源数<input type="number" min="1" max="30" value={settings.limit} onChange={(event) => setSettings((current) => ({ ...current, limit:Number(event.target.value) }))}/></label></div>
        <label>最低相似度<input type="number" min="0" max="1" step="0.01" value={settings.minScore} onChange={(event) => setSettings((current) => ({ ...current, minScore:Number(event.target.value) }))}/></label>
        <label className="form-switch"><input type="checkbox" checked={settings.includeHistory} onChange={(event) => setSettings((current) => ({ ...current, includeHistory:event.target.checked }))}/>包含历史/废弃逻辑</label>
        <p className="form-caption">默认优先回答当前正式知识；打开历史开关后，历史/废弃逻辑只用于追溯，不作为当前规则直接采信。</p>
        <div className="modal-actions"><button type="button" onClick={() => setSettingsOpen(false)}>取消</button><button className="primary">保存配置</button></div>
      </form>
    </Modal>}
    {sourceModal && <Modal title="来源原文" className="source-origin-modal" onClose={() => setSourceModal(null)}>
      <div className="source-origin">
        <div className="source-origin-summary">
          <span className="tag">[{sourceModal.citationId}] {sourceModal.kind === "knowledge" ? "正式知识" : "原文 Chunk"}</span>
          <h3>{sourceModal.title}</h3>
          {sourceModal.kind === "knowledge" && <p>{sourceModal.content}</p>}
        </div>
        <section className="source-origin-chunks">
          <div className="heading"><h3>原文定位</h3><span>{sourceModalChunks.length} 个 Chunk</span></div>
          {sourceModalChunks.length ? sourceModalChunks.map((chunk:Row, index:number) => {
            const section = sectionText(chunk.sectionPath);
            return <article key={chunk.chunkId || index} className="source-origin-chunk">
              <div className="heading"><b>{chunk.documentName || sourceModal.documentName || "来源文档"}</b><span>Chunk #{chunk.chunkIndex ?? "-"}</span></div>
              {section && <small>{section}</small>}
              {chunk.quote && <p className="source-origin-quote">{chunk.quote}</p>}
              <p>{chunk.content || chunk.quote || "暂无原文内容"}</p>
            </article>;
          }) : <Empty>这条正式知识还没有关联原文 Chunk</Empty>}
        </section>
      </div>
    </Modal>}
  </section>;
}

function labelFrom(map: Record<string, string>, value?: string) {
  return value ? map[value] ?? labels[value] ?? value : "-";
}

function InsightStatus({ value }: { value?: string }) {
  return <span className={`status ${value === "ARCHIVED" ? "bad" : ""}`}>{labelFrom(userInsightStatusLabels, value)}</span>;
}

function labelOptions(map: Record<string, string>) {
  return Object.entries(map).map(([value, label]) => <option value={value} key={value}>{label}</option>);
}

function sampleRawMaterials(sample: Row) {
  return Array.isArray(sample.rawMaterials) ? sample.rawMaterials : [];
}

function sampleCountText(rows: Row[]) {
  return `${rows.length} 个样本 · ${rows.reduce((total, sample) => total + sampleRawMaterials(sample).length, 0)} 个原始资料`;
}

function llmSessionKey(projectId: string) {
  return `knoa.userInsights.llmConfirm.${projectId}`;
}

function shouldSkipLlmConfirm(projectId: string) {
  return typeof window !== "undefined" && window.sessionStorage.getItem(llmSessionKey(projectId)) === "1";
}

function rememberLlmConfirm(projectId: string) {
  if (typeof window !== "undefined") window.sessionStorage.setItem(llmSessionKey(projectId), "1");
}

type LlmConfirmState = {
  snapshot: Row;
  onConfirm: (snapshot: Row) => Promise<void>;
};

function LlmSendConfirmModal({ projectId, state, onClose }: { projectId:string; state:LlmConfirmState; onClose:()=>void }) {
  const [skip, setSkip] = useState(false);
  const confirm = async () => {
    if (skip) rememberLlmConfirm(projectId);
    await state.onConfirm(state.snapshot);
    onClose();
  };
  return <Modal title="发送给 LLM 前确认" onClose={onClose}>
    <div className="form">
      <section className="form-block">
        <div className="heading"><b>{state.snapshot.taskLabel}</b><span className="tag">{state.snapshot.taskType}</span></div>
        <p className="form-caption">{state.snapshot.riskNotice}</p>
        <div className="insight-metrics">
          <span>样本数<b>{state.snapshot.sampleCount}</b></span>
          <span>原始资料<b>{state.snapshot.rawMaterialCount}</b></span>
          <span>字段范围<b>{state.snapshot.fieldScope?.length ?? 0}</b></span>
        </div>
        <div className="mini-list">{(state.snapshot.fieldScope ?? []).map((field:string) => <div key={field}>{field}</div>)}</div>
      </section>
      <label className="form-switch"><input type="checkbox" checked={skip} onChange={(event) => setSkip(event.target.checked)}/>本项目内本次会话不再提醒</label>
      <div className="modal-actions"><button type="button" onClick={onClose}>取消</button><button className="primary" type="button" onClick={confirm}>确认发送</button></div>
    </div>
  </Modal>;
}

function UserSamplesModule({ rows, projectId, run, busy }: { rows:Row[]; projectId:string; run:Run; busy:string }) {
  const [modal, setModal] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [importing, setImporting] = useState(false);
  const [csvErrors, setCsvErrors] = useState<Row[]>([]);
  const submitSample = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      sampleCode: form.get("sampleCode"),
      displayName: form.get("displayName"),
      sampleType: form.get("sampleType"),
      attributes: form.get("attributes"),
      behaviorSummary: form.get("behaviorSummary"),
      jobs: form.get("jobs"),
      goals: form.get("goals"),
      pains: form.get("pains"),
      quotes: form.get("quotes"),
      sourceType: form.get("sourceType"),
      sourceDescription: form.get("sourceDescription"),
      allowLlmContext: form.get("allowLlmContext") === "on",
      initialEvidence: form.get("quotes") ? { sourceType: form.get("sourceType"), sourceDescription: form.get("sourceDescription"), quoteOrSummary: form.get("quotes"), evidenceKind: "QUOTE" } : undefined,
    };
    run(modal?.id ? "更新用户样本" : "创建用户样本", async () => {
      await api(modal?.id ? `/api/user-samples/${modal.id}` : `/api/projects/${projectId}/user-samples`, { ...json(body), method: modal?.id ? "PATCH" : "POST" });
      setModal(null);
    });
  };
  const uploadRawMaterial = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) return;
    const form = new FormData(event.currentTarget);
    run("上传原始资料", async () => {
      await api(`/api/user-samples/${detail.id}/raw-materials`, { method: "POST", body: form });
      setDetail(await api(`/api/user-samples/${detail.id}`));
    });
  };
  const importCsv = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run("导入 CSV", async () => {
      const response = await fetch(`/api/projects/${projectId}/user-samples/import`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) {
        setCsvErrors(Array.isArray(data.rowErrors) ? data.rowErrors : [{ rowNumber:"-", field:"file", message:data.error ?? "CSV 导入失败" }]);
        throw new Error(data.error ?? "CSV 导入失败");
      }
      setCsvErrors([]);
      setImporting(false);
    });
  };
  return <section className="stack">
    <div className="management-toolbar"><div><h2>用户样本</h2><p>当前项目真实业务用户样本、证据和原始资料</p></div><div className="toolbar-actions"><button onClick={() => window.location.href = "/api/user-samples/import-template"}><Download size={14}/>下载 CSV 模板</button><button onClick={() => setImporting(true)}><Upload size={14}/>CSV 导入</button><button className="primary" onClick={() => setModal({ allowLlmContext:true, sampleType:"END_USER", sourceType:"INTERVIEW" })}><Plus size={14}/>新增样本</button></div></div>
    <section className="surface table-wrap"><table><thead><tr><th>样本</th><th>类型</th><th>来源</th><th>原始资料</th><th>分群</th><th>更新时间</th><th/></tr></thead><tbody>{rows.map((item) => <tr key={item.id}><td><b>{item.sampleCode} · {item.displayName}</b><small>{item.behaviorSummary || item.jobs || "暂无行为和任务摘要"}</small></td><td>{labelFrom(userSampleTypeLabels, item.sampleType)}</td><td>{labelFrom(rawMaterialTypeLabels, item.sourceType)}</td><td>{item._count?.rawMaterials ?? item.rawMaterials?.length ?? 0}</td><td>{item._count?.segmentLinks ?? 0}</td><td>{dateText(item.updatedAt)}</td><td><div className="row-actions"><button onClick={() => setDetail(item)}><Eye size={13}/></button><button onClick={() => setModal(item)}><Pencil size={13}/></button><button className="danger" onClick={() => run("删除用户样本", () => api(`/api/user-samples/${item.id}`, { method:"DELETE" }))}><Trash2 size={13}/></button></div></td></tr>)}</tbody></table>{!rows.length && <Empty>还没有用户样本</Empty>}</section>
    {modal && <Modal title={modal.id ? "编辑用户样本" : "新增用户样本"} className="insight-modal" onClose={() => setModal(null)}><form className="form" onSubmit={submitSample}>
      <div className="form-row"><label>样本编号<input name="sampleCode" defaultValue={modal.sampleCode ?? ""} required/></label><label>样本名称<input name="displayName" defaultValue={modal.displayName ?? ""} required/></label></div>
      <div className="form-row"><label>样本类型<select name="sampleType" defaultValue={modal.sampleType ?? "END_USER"}>{labelOptions(userSampleTypeLabels)}</select></label><label>来源类型<select name="sourceType" defaultValue={modal.sourceType ?? "INTERVIEW"}>{labelOptions(rawMaterialTypeLabels)}</select></label></div>
      <label>基本属性<input name="attributes" defaultValue={typeof modal.attributes === "string" ? modal.attributes : ""} placeholder="行业=SaaS;规模=200人;地区=华东"/></label>
      <label>行为摘要<textarea name="behaviorSummary" defaultValue={modal.behaviorSummary ?? ""}/></label>
      <div className="form-row"><label>任务<input name="jobs" defaultValue={modal.jobs ?? ""}/></label><label>目标<input name="goals" defaultValue={modal.goals ?? ""}/></label></div>
      <div className="form-row"><label>痛点<textarea name="pains" defaultValue={modal.pains ?? ""}/></label><label>原话<textarea name="quotes" defaultValue={modal.quotes ?? ""}/></label></div>
      <label>来源说明<input name="sourceDescription" defaultValue={modal.sourceDescription ?? ""}/></label>
      <label className="form-switch"><input name="allowLlmContext" type="checkbox" defaultChecked={modal.allowLlmContext !== false}/>允许进入 LLM 上下文</label>
      <div className="modal-actions"><button type="button" onClick={() => setModal(null)}>取消</button><button className="primary">保存</button></div>
    </form></Modal>}
    {detail && <Modal title="用户样本详情" className="insight-modal" onClose={() => setDetail(null)}><div className="stack">
      <section className="form-block"><div className="heading"><b>{detail.sampleCode} · {detail.displayName}</b><InsightStatus value={detail.status}/></div><p>{detail.pains || detail.behaviorSummary || "暂无样本摘要"}</p></section>
      <section className="form-block"><div className="heading"><b>原始资料</b><span className="tag">{sampleRawMaterials(detail).length}/{10}</span></div><div className="mini-list">{sampleRawMaterials(detail).map((material:Row) => <div key={material.id} className="heading"><span>{material.title || material.fileName}<small>{labelFrom(rawMaterialTypeLabels, material.materialType)} · {material.fileName || "文本"}</small></span><button className="danger" onClick={() => run("删除原始资料", async () => { await api(`/api/raw-materials/${material.id}`, { method:"DELETE" }); setDetail(await api(`/api/user-samples/${detail.id}`)); })}><Trash2 size={13}/></button></div>)}</div>{!sampleRawMaterials(detail).length && <Empty>暂无原始资料</Empty>}</section>
      <form className="form" onSubmit={uploadRawMaterial}><div className="form-row"><label>资料标题<input name="title" placeholder="例如 访谈记录"/></label><label>资料类型<select name="materialType" defaultValue="INTERVIEW">{labelOptions(rawMaterialTypeLabels)}</select></label></div><input name="file" type="file" accept={RAW_MATERIAL_ACCEPT}/><textarea name="content" placeholder="也可以直接粘贴文本资料"/><small>支持 {RAW_MATERIAL_ACCEPT}，单文件上限 {RAW_MATERIAL_MAX_FILE_SIZE_MB}MB。</small><div className="modal-actions"><button className="primary" disabled={!!busy}>上传资料</button></div></form>
    </div></Modal>}
    {importing && <Modal title="CSV 导入用户样本" onClose={() => setImporting(false)}><form className="form" onSubmit={importCsv}><input name="file" type="file" accept=".csv" required/><div className="modal-actions"><button type="button" onClick={() => setImporting(false)}>取消</button><button className="primary">导入</button></div>{csvErrors.length > 0 && <section className="surface table-wrap"><table><thead><tr><th>行号</th><th>字段</th><th>错误说明</th></tr></thead><tbody>{csvErrors.map((error, index) => <tr key={index}><td>{error.rowNumber}</td><td>{error.field}</td><td>{error.message}</td></tr>)}</tbody></table></section>}</form></Modal>}
  </section>;
}

function SegmentationModelsModule({ rows, samples, projectId, run }: { rows:Row[]; samples:Row[]; projectId:string; run:Run }) {
  const [modal, setModal] = useState<Row | null>(null);
  const [clusterModel, setClusterModel] = useState<Row | null>(null);
  const [selectedSampleIds, setSelectedSampleIds] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<LlmConfirmState | null>(null);
  const submitModel = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    run(modal?.id ? "更新分层模型" : "创建分层模型", async () => {
      await api(modal?.id ? `/api/segmentation-models/${modal.id}` : `/api/projects/${projectId}/segmentation-models`, { ...json(body), method: modal?.id ? "PATCH" : "POST" });
      setModal(null);
    });
  };
  const triggerCluster = () => {
    if (!clusterModel) return;
    const selected = selectedSampleIds.length ? samples.filter((sample) => selectedSampleIds.includes(sample.id)) : samples;
    const snapshot = buildLlmConfirmationSnapshot({ taskType:"CLUSTERING", samples:selected, fieldScope:["样本基础字段", "行为摘要", "任务目标", "痛点原话", "原始资料", "证据账本"] });
    const action = (confirmationSnapshot: Row) => run("LLM 辅助分群", async () => {
      await api(`/api/segmentation-models/${clusterModel.id}/cluster`, json({ sampleIds:selected.map((sample) => sample.id), confirmationSnapshot }));
      setClusterModel(null);
    });
    if (shouldSkipLlmConfirm(projectId)) void action(snapshot);
    else setConfirm({ snapshot, onConfirm: action });
  };
  return <section className="stack">
    <div className="management-toolbar"><div><h2>分层模型</h2><p>定义当前项目用什么维度理解用户</p></div><button className="primary" onClick={() => setModal({ relationType:"OVERLAPPING", status:"DRAFT" })}><Plus size={14}/>新增模型</button></div>
    <Cards rows={rows} empty="还没有分层模型">{(item) => <><div className="heading"><b>{item.name}</b><InsightStatus value={item.status}/></div><p>{item.purpose}</p><small>{labelFrom(segmentationRelationTypeLabels, item.relationType)} · {item._count?.segments ?? 0} 个用户群 · {item._count?.profiles ?? 0} 张画像</small><div className="row-actions"><button onClick={() => { setSelectedSampleIds(samples.map((sample) => sample.id)); setClusterModel(item); }}><Sparkles size={13}/>LLM 辅助分群</button><button onClick={() => setModal(item)}><Pencil size={13}/>编辑</button><button className="danger" onClick={() => run("删除分层模型", () => api(`/api/segmentation-models/${item.id}`, { method:"DELETE" }))}><Trash2 size={13}/></button></div></>}</Cards>
    {modal && <Modal title={modal.id ? "编辑分层模型" : "新增分层模型"} className="insight-modal" onClose={() => setModal(null)}><form className="form" onSubmit={submitModel}><input name="name" defaultValue={modal.name ?? ""} placeholder="模型名称" required/><label>模型目的<textarea name="purpose" defaultValue={modal.purpose ?? ""} required/></label><div className="form-row"><label>分层方法<textarea name="method" defaultValue={modal.method ?? ""} required/></label><label>适用范围<textarea name="scope" defaultValue={modal.scope ?? ""} required/></label></div><div className="form-row"><label>分层关系<select name="relationType" defaultValue={modal.relationType ?? "OVERLAPPING"}>{labelOptions(segmentationRelationTypeLabels)}</select></label><label>状态<select name="status" defaultValue={modal.status ?? "DRAFT"}>{labelOptions(userInsightStatusLabels)}</select></label></div><label>更新周期<input name="updateCycle" defaultValue={modal.updateCycle ?? ""}/></label><label>证据要求<textarea name="evidenceRequirements" defaultValue={modal.evidenceRequirements ?? ""}/></label><label>质量门槛<textarea name="qualityCriteria" defaultValue={modal.qualityCriteria ?? ""} required/></label><div className="modal-actions"><button type="button" onClick={() => setModal(null)}>取消</button><button className="primary">保存</button></div></form></Modal>}
    {clusterModel && <Modal title="LLM 辅助分群" onClose={() => setClusterModel(null)}><div className="form"><p className="form-caption">{sampleCountText(samples)}，P0 支持全选或手动勾选样本。</p><div className="checks">{samples.map((sample) => <label key={sample.id}><input type="checkbox" checked={selectedSampleIds.includes(sample.id)} onChange={(event) => setSelectedSampleIds((current) => event.target.checked ? [...current, sample.id] : current.filter((id) => id !== sample.id))}/>{sample.sampleCode} · {sample.displayName}</label>)}</div><div className="modal-actions"><button type="button" onClick={() => setClusterModel(null)}>取消</button><button className="primary" onClick={triggerCluster} disabled={!samples.length}>确认范围</button></div></div></Modal>}
    {confirm && <LlmSendConfirmModal projectId={projectId} state={confirm} onClose={() => setConfirm(null)}/>}
  </section>;
}

function UserSegmentsModule({ rows, models, samples, projectId, run, openClarificationFor }: { rows:Row[]; models:Row[]; samples:Row[]; projectId:string; run:Run; openClarificationFor: OpenClarificationFor }) {
  const [modal, setModal] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [confirm, setConfirm] = useState<LlmConfirmState | null>(null);
  const submitSegment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const modelId = String(form.get("modelId") || modal?.modelId || "");
    const body = Object.fromEntries(form.entries());
    delete body.modelId;
    run(modal?.id ? "更新用户群" : "创建用户群", async () => {
      await api(modal?.id ? `/api/user-segments/${modal.id}` : `/api/segmentation-models/${modelId}/segments`, { ...json(body), method: modal?.id ? "PATCH" : "POST" });
      setModal(null);
    });
  };
  const addSamples = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) return;
    const form = new FormData(event.currentTarget);
    const selectedIds = form.getAll("sampleIds").filter((item): item is string => typeof item === "string");
    const existingIds = (detail.sampleLinks ?? []).map((link:Row) => link.sampleId).filter(Boolean);
    const removedIds = existingIds.filter((id:string) => !selectedIds.includes(id));
    run("维护样本归属", async () => {
      if (selectedIds.length) await api(`/api/user-segments/${detail.id}/samples`, json({ sampleIds:selectedIds, matchReason:form.get("matchReason") }));
      if (removedIds.length) await api(`/api/user-segments/${detail.id}/samples`, { ...json({ sampleIds:removedIds }), method:"DELETE" });
      setDetail(await api(`/api/user-segments/${detail.id}`));
    });
  };
  const generateProfile = (segment: Row) => {
    const linkedSamples = (segment.sampleLinks ?? []).map((link:Row) => link.sample).filter(Boolean);
    const snapshot = buildLlmConfirmationSnapshot({ taskType:"PROFILE_GENERATION", samples:linkedSamples, fieldScope:["用户群定义", "关联样本", "原始资料", "证据摘要", "策略与风险"] });
    const action = (confirmationSnapshot: Row) => run("从用户群生成画像", async () => {
      await api(`/api/user-segments/${segment.id}/generate-profile`, json({ confirmationSnapshot }));
    });
    if (shouldSkipLlmConfirm(projectId)) void action(snapshot);
    else setConfirm({ snapshot, onConfirm: action });
  };
  return <section className="stack"><div className="management-toolbar"><div><h2>用户分群/聚类</h2><p>维护用户群定义、证据摘要和样本归属</p></div><button className="primary" onClick={() => setModal({ sourceType:"MANUAL", status:"DRAFT", modelId:models[0]?.id })}><Plus size={14}/>新增用户群</button></div>
    <Cards rows={rows} empty="还没有用户群">{(item) => <><div className="heading"><b>{item.name}</b><InsightStatus value={item.status}/></div><p>{item.definitionRules}</p><small>{item.model?.name || "未关联模型"} · {labelFrom(segmentSourceLabels, item.sourceType)} · {item._count?.sampleLinks ?? item.sampleLinks?.length ?? 0} 个样本 · {item._count?.profiles ?? item.profiles?.length ?? 0} 张画像</small><div className="row-actions"><button type="button" onClick={() => openClarificationFor({ title:`基于${item.name}的需求澄清`, manualContext:item.requirementStrategy || item.evidenceSummary, selectedUserSegmentIds:[item.id] })}><HelpCircle size={13}/>基于该用户澄清</button><button onClick={() => setDetail(item)}><Eye size={13}/>详情</button><button onClick={() => generateProfile(item)}><Sparkles size={13}/>生成画像</button><button onClick={() => setModal(item)}><Pencil size={13}/>编辑</button><button className="danger" onClick={() => run("删除用户群", () => api(`/api/user-segments/${item.id}`, { method:"DELETE" }))}><Trash2 size={13}/></button></div></>}</Cards>
    {modal && <Modal title={modal.id ? "编辑用户群" : "新增用户群"} className="insight-modal" onClose={() => setModal(null)}><form className="form" onSubmit={submitSegment}><div className="form-row"><label>所属模型<select name="modelId" defaultValue={modal.modelId ?? models[0]?.id} disabled={!!modal.id}>{models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}</select></label><label>分群来源<select name="sourceType" defaultValue={modal.sourceType ?? "MANUAL"}>{labelOptions(segmentSourceLabels)}</select></label></div><input name="name" defaultValue={modal.name ?? ""} placeholder="用户群名称" required/><label>定义规则<textarea name="definitionRules" defaultValue={modal.definitionRules ?? ""} required/></label><label>代表特征<textarea name="representativeTraits" defaultValue={modal.representativeTraits ?? ""}/></label><label>证据摘要<textarea name="evidenceSummary" defaultValue={modal.evidenceSummary ?? ""}/></label><div className="form-row"><label>用户任务<textarea name="jobs" defaultValue={modal.jobs ?? ""}/></label><label>痛点与机会<textarea name="pains" defaultValue={modal.pains ?? ""}/></label></div><div className="form-row"><label>运营策略<textarea name="operationStrategy" defaultValue={modal.operationStrategy ?? ""}/></label><label>需求策略<textarea name="requirementStrategy" defaultValue={modal.requirementStrategy ?? ""}/></label></div><label>风险提示<textarea name="risks" defaultValue={modal.risks ?? ""}/></label><div className="form-row"><label>状态<select name="status" defaultValue={modal.status ?? "DRAFT"}>{labelOptions(userInsightStatusLabels)}</select></label><label>规模估计<input name="sizeEstimate" defaultValue={modal.sizeEstimate ?? ""}/></label></div><div className="modal-actions"><button type="button" onClick={() => setModal(null)}>取消</button><button className="primary">保存</button></div></form></Modal>}
    {detail && <Modal title="用户群详情" className="insight-modal" onClose={() => setDetail(null)}><div className="stack"><section className="form-block"><div className="heading"><b>{detail.name}</b><InsightStatus value={detail.status}/></div><p>{detail.evidenceSummary || detail.definitionRules}</p><small>{detail.operationStrategy || detail.requirementStrategy || "暂无策略"}</small></section><form className="form" onSubmit={addSamples}><b>关联样本</b><div className="checks">{samples.map((sample) => <label key={sample.id}><input type="checkbox" name="sampleIds" value={sample.id} defaultChecked={(detail.sampleLinks ?? []).some((link:Row) => link.sampleId === sample.id)}/>{sample.sampleCode} · {sample.displayName}</label>)}</div><input name="matchReason" placeholder="归属理由"/><div className="modal-actions"><button className="primary">保存样本归属</button></div></form></div></Modal>}
    {confirm && <LlmSendConfirmModal projectId={projectId} state={confirm} onClose={() => setConfirm(null)}/>}
  </section>;
}

function UserProfilesModule({ rows, segments, projectId, run, openClarificationFor }: { rows:Row[]; segments:Row[]; projectId:string; run:Run; openClarificationFor: OpenClarificationFor }) {
  const [modal, setModal] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [roleProfile, setRoleProfile] = useState<Row | null>(null);
  const [roleType, setRoleType] = useState("TYPICAL_ROLE");
  const [confirm, setConfirm] = useState<LlmConfirmState | null>(null);
  const submitProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    run(modal?.id ? "更新用户画像" : "创建用户画像", async () => {
      await api(modal?.id ? `/api/user-profiles/${modal.id}` : `/api/projects/${projectId}/user-profiles`, { ...json(body), method: modal?.id ? "PATCH" : "POST" });
      setModal(null);
    });
  };
  const generateRole = () => {
    if (!roleProfile) return;
    const snapshot = buildLlmConfirmationSnapshot({ taskType:"ROLE_GENERATION", samples:[], fieldScope:["画像字段", "来源用户群", "证据摘要", "假设与边界"] });
    const action = (confirmationSnapshot: Row) => run("生成典型角色", async () => {
      await api(`/api/user-profiles/${roleProfile.id}/generate-role`, json({ roleType, confirmationSnapshot }));
      setRoleProfile(null);
    });
    if (shouldSkipLlmConfirm(projectId)) void action(snapshot);
    else setConfirm({ snapshot, onConfirm: action });
  };
  return <section className="stack"><div className="management-toolbar"><div><h2>用户画像</h2><p>查看、编辑和从用户群生成群体画像</p></div><button className="primary" onClick={() => setModal({ type:"RESEARCH", status:"DRAFT" })}><Plus size={14}/>新增画像</button></div>
    <Cards rows={rows} empty="还没有用户画像，建议先创建分层模型和用户群">{(item) => <><div className="heading"><b>{item.name}</b><InsightStatus value={item.status}/></div><p>{item.summary || item.jtbd || "暂无画像描述"}</p><small>{labelFrom(userProfileTypeLabels, item.type)} · 来源：{item.sourceSegment?.name || "手工创建"} · 可信度 {item.confidence ?? "-"}</small><div className="row-actions"><button type="button" onClick={() => openClarificationFor({ title:`基于${item.name}的需求澄清`, manualContext:item.productImplications || item.summary, selectedUserProfileIds:[item.id] })}><HelpCircle size={13}/>基于该画像澄清</button><button onClick={() => setDetail(item)}><Eye size={13}/>查看</button><button onClick={() => { setRoleProfile(item); setRoleType("TYPICAL_ROLE"); }}><Sparkles size={13}/>生成典型角色</button><button onClick={() => setModal(item)}><Pencil size={13}/>编辑</button><button className="danger" onClick={() => run("删除用户画像", () => api(`/api/user-profiles/${item.id}`, { method:"DELETE" }))}><Trash2 size={13}/></button></div></>}</Cards>
    {modal && <Modal title={modal.id ? "编辑用户画像" : "新增用户画像"} className="insight-modal" onClose={() => setModal(null)}><form className="form" onSubmit={submitProfile}><div className="form-row"><label>画像名称<input name="name" defaultValue={modal.name ?? ""} required/></label><label>画像类型<select name="type" defaultValue={modal.type ?? "RESEARCH"}>{labelOptions(userProfileTypeLabels)}</select></label></div><label>来源用户群<select name="sourceSegmentId" defaultValue={modal.sourceSegmentId ?? ""}><option value="">手工创建，不关联用户群</option>{segments.map((segment) => <option key={segment.id} value={segment.id}>{segment.name}</option>)}</select></label><label>一句话描述<textarea name="summary" defaultValue={modal.summary ?? ""}/></label><label>JTBD<textarea name="jtbd" defaultValue={modal.jtbd ?? ""}/></label><div className="form-row"><label>主要痛点<textarea name="pains" defaultValue={modal.pains ?? ""}/></label><label>行为特征<textarea name="behaviors" defaultValue={modal.behaviors ?? ""}/></label></div><label>证据摘要<textarea name="evidenceSummary" defaultValue={modal.evidenceSummary ?? ""}/></label><label>适用边界<textarea name="boundaries" defaultValue={modal.boundaries ?? ""}/></label><label>假设与未知项<textarea name="assumptions" defaultValue={modal.assumptions ?? ""}/></label><div className="form-row"><label>状态<select name="status" defaultValue={modal.status ?? "DRAFT"}>{labelOptions(userInsightStatusLabels)}</select></label><label>可信度<input name="confidence" type="number" min="0" max="1" step="0.1" defaultValue={modal.confidence ?? ""}/></label></div><div className="modal-actions"><button type="button" onClick={() => setModal(null)}>取消</button><button className="primary">保存</button></div></form></Modal>}
    {detail && <Modal title="用户画像详情" className="insight-modal" onClose={() => setDetail(null)}><div className="stack"><section className="form-block"><div className="heading"><b>{detail.name}</b><InsightStatus value={detail.status}/></div><p>{detail.summary || "暂无一句话描述"}</p></section>{[["JTBD", detail.jtbd], ["痛点", detail.pains], ["行为特征", detail.behaviors], ["证据摘要", detail.evidenceSummary], ["假设与未知项", detail.assumptions], ["适用边界", detail.boundaries]].map(([title, value]) => <section className="form-block" key={title}><b>{title}</b><p>{value || "暂无内容"}</p></section>)}<div className="modal-actions"><button onClick={() => { setRoleProfile(detail); setRoleType("TYPICAL_ROLE"); setDetail(null); }}><Sparkles size={13}/>生成典型角色</button></div></div></Modal>}
    {roleProfile && <Modal title="生成典型角色" onClose={() => setRoleProfile(null)}><div className="form"><label>角色类型<select value={roleType} onChange={(event) => setRoleType(event.target.value)}>{labelOptions(simulatedRoleTypeLabels)}</select></label><div className="modal-actions"><button type="button" onClick={() => setRoleProfile(null)}>取消</button><button className="primary" onClick={generateRole}>继续</button></div></div></Modal>}
    {confirm && <LlmSendConfirmModal projectId={projectId} state={confirm} onClose={() => setConfirm(null)}/>}
  </section>;
}

function RoleSimulationsModule({ rows, profiles, segments, models, projectId, run, openClarificationFor }: { rows:Row[]; profiles:Row[]; segments:Row[]; models:Row[]; projectId:string; run:Run; openClarificationFor: OpenClarificationFor }) {
  const [confirm, setConfirm] = useState<LlmConfirmState | null>(null);
  const [draft, setDraft] = useState({ profileId:"", segmentId:"", modelId:"", scenarioType:"新功能需求判断", scenarioDescription:"", goal:"", constraints:"", purpose:"需求分析" });
  const generate = () => {
    const profile = profiles.find((item) => item.id === draft.profileId);
    const segment = segments.find((item) => item.id === draft.segmentId);
    const snapshot = buildLlmConfirmationSnapshot({ taskType:"ROLE_SIMULATION", samples:[], fieldScope:["画像", "用户群", "分层模型", "场景", "目标", "约束"] });
    const action = (confirmationSnapshot: Row) => run("生成角色模拟", async () => {
      await api(`/api/projects/${projectId}/role-simulations/generate`, json({ ...draft, profileId:profile?.id, segmentId:segment?.id, segmentationModelIds:[draft.modelId || segment?.modelId].filter(Boolean), confirmationSnapshot }));
    });
    if (shouldSkipLlmConfirm(projectId)) void action(snapshot);
    else setConfirm({ snapshot, onConfirm: action });
  };
  return <section className="stack"><section className="surface panel"><div className="panel-title"><h2>角色模拟</h2><p>组合画像、用户群、分层模型和场景，生成观点模拟和待验证问题</p></div><div className="form"><div className="form-row"><label>用户画像<select value={draft.profileId} onChange={(event) => setDraft((current) => ({ ...current, profileId:event.target.value }))}><option value="">请选择画像</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label><label>用户群<select value={draft.segmentId} onChange={(event) => { const segment = segments.find((item) => item.id === event.target.value); setDraft((current) => ({ ...current, segmentId:event.target.value, modelId:segment?.modelId || current.modelId })); }}><option value="">请选择用户群</option>{segments.map((segment) => <option key={segment.id} value={segment.id}>{segment.name}（{segment.model?.name || "分层模型"}）</option>)}</select></label></div><div className="form-row"><label>分层模型<select value={draft.modelId} onChange={(event) => setDraft((current) => ({ ...current, modelId:event.target.value }))}><option value="">使用用户群所属模型</option>{models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}</select></label><label>场景模板<select value={draft.scenarioType} onChange={(event) => setDraft((current) => ({ ...current, scenarioType:event.target.value }))}>{["新功能需求判断","方案评审","运营触达","流失风险","付费转化","原型评审","用户访谈"].map((item) => <option key={item}>{item}</option>)}</select></label></div><label>模拟用途<input value={draft.purpose} onChange={(event) => setDraft((current) => ({ ...current, purpose:event.target.value }))}/></label><label>场景说明<textarea value={draft.scenarioDescription} onChange={(event) => setDraft((current) => ({ ...current, scenarioDescription:event.target.value }))}/></label><div className="form-row"><label>目标<textarea value={draft.goal} onChange={(event) => setDraft((current) => ({ ...current, goal:event.target.value }))}/></label><label>约束<textarea value={draft.constraints} onChange={(event) => setDraft((current) => ({ ...current, constraints:event.target.value }))}/></label></div><div className="modal-actions"><button className="primary" onClick={generate} disabled={!draft.profileId || !draft.segmentId}><Sparkles size={14}/>生成模拟</button></div></div></section>
    <Cards rows={rows} empty="还没有角色模拟记录">{(item) => <><div className="heading"><b>{item.scenarioType}</b><span className="tag">{item.profile?.name || "画像"}</span></div><p>{typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? {}).slice(0, 180)}</p><small>{item.segment?.name || "用户群"} · {dateText(item.createdAt)}</small><div className="row-actions"><button type="button" onClick={() => openClarificationFor({ title:`基于${item.scenarioType}的需求澄清`, manualContext:typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? {}), selectedUserProfileIds:[item.profileId].filter(Boolean), selectedUserSegmentIds:[item.segmentId].filter(Boolean) })}><HelpCircle size={13}/>基于模拟澄清</button></div></>}</Cards>
    {confirm && <LlmSendConfirmModal projectId={projectId} state={confirm} onClose={() => setConfirm(null)}/>}
  </section>;
}

function KnowledgeUpdates({ rows, projectId, run, busy }: { rows:Row[]; projectId:string; run:Run; busy:string }) {
  const analysisSteps = [
    ["解析资料", "提取上传资料原文，生成 DocumentVersion。"],
    ["生成 Chunk", "按结构切分原文，并写入向量索引。"],
    ["抽取知识点", "从新资料中识别可沉淀的知识点。"],
    ["召回旧知识", "用向量和关键词找到相关正式知识。"],
    ["生成建议", "基于新旧原文生成待审核变更项。"],
  ];
  const actionGuides = [
    {
      type: "ADD",
      title: "新增",
      detail: "旧知识库没有命中的新知识点，建议创建正式知识。",
      example: "企业微信登录是新知识：旧知识库没有企业微信登录规则，新资料首次说明支持企业微信扫码登录。",
    },
    {
      type: "MODIFY",
      title: "修改",
      detail: "命中同一条旧知识，但规则、边界或条件发生局部变化。",
      example: "宽限期 3 天改 7 天：仍然是会员到期宽限期规则，只是天数发生变化。",
    },
    {
      type: "REPLACE",
      title: "替换",
      detail: "新规则明确取代旧规则，旧知识转为历史参考。",
      example: "积分会员体系被订阅会员体系取代：旧体系不再作为当前规则，只保留历史追溯。",
    },
    {
      type: "DEPRECATE",
      title: "废弃",
      detail: "新资料明确说明旧规则取消、下线或不再支持。",
      example: "手动延期功能下线：旧知识仍可追溯，但当前状态变为已废弃。",
    },
  ];
  const [uploading, setUploading] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [openGuide, setOpenGuide] = useState("");
  const selected = rows.find((item) => item.id === selectedId) ?? rows[0];
  const snapshot = selected?.baseSnapshot ?? {};
  const snapshotItems: Row[] = Array.isArray(snapshot.items) ? snapshot.items : [];
  const stats = snapshot.stats ?? {};
  const computedStats = {
    add: selected?.items?.filter((item: Row) => item.changeType === "ADD").length ?? 0,
    modify: selected?.items?.filter((item: Row) => item.changeType === "MODIFY").length ?? 0,
    replace: selected?.items?.filter((item: Row) => item.changeType === "REPLACE").length ?? 0,
    deprecate: selected?.items?.filter((item: Row) => item.changeType === "DEPRECATE").length ?? 0,
    needsReview: selected?.conflicts?.filter((item: Row) => item.status === "OPEN").length ?? 0,
    noChange: 0,
  };
  const stat = (key: string) => Number(stats[key] ?? computedStats[key as keyof typeof computedStats] ?? 0);
  const approvedCount = selected?.items?.filter((item: Row) => item.status === "APPROVED").length ?? 0;
  const actionableItems: Row[] = selected?.items ?? [];
  const visibleItems = actionableItems.filter((item) => {
    const statusOk = statusFilter === "ALL" || item.status === statusFilter;
    const typeOk = typeFilter === "ALL" || item.changeType === typeFilter;
    return statusOk && typeOk;
  });
  const openConflictForItem = (item: Row) => (selected?.conflicts ?? []).find((entry: Row) => entry.changeItemId === item.id && entry.status === "OPEN");
  const visibleApprovableItems = visibleItems.filter((item) => item.status === "PENDING" && !openConflictForItem(item));
  const snapshotForItem = (item: Row, index: number) => {
    const byId = snapshotItems.find((snapshotItem) => snapshotItem.itemId === item.id);
    const actionableSnapshot = snapshotItems.filter((snapshotItem) => snapshotItem.changeType !== "NO_CHANGE");
    return byId ?? actionableSnapshot[index] ?? {};
  };
  const reviewItem = (item: Row, body: Row, name: string) => run(name, () => api(`/api/knowledge-update-items/${item.id}`, { ...json(body), method:"PATCH" }));
  const bulkApproveVisible = () => run("批量批准可见项", () => Promise.all(visibleApprovableItems.map((item) => api(`/api/knowledge-update-items/${item.id}`, { ...json({ status:"APPROVED" }), method:"PATCH" }))));
  const submitUpload = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run("分析知识库更新", async () => {
      const changeSet = await api<Row>(`/api/projects/${projectId}/knowledge-updates/analyze`, { method:"POST", body:form });
      setSelectedId(changeSet.id);
      setUploading(false);
    });
  };
  const applyApproved = () => selected && run("应用已批准项", () => api(`/api/knowledge-updates/${selected.id}/apply`, { method:"POST" }));
  return <section className="knowledge-update-review">
    <aside className="surface knowledge-update-sidebar">
      <div className="knowledge-update-sidebar-head">
        <div><h2>知识变更包</h2><p>{rows.length} 个变更包，{rows.reduce((count, item) => count + (item.items?.length ?? 0), 0)} 个审核项</p></div>
        <button className="primary" onClick={() => setUploading(true)} disabled={!!busy}><Upload size={14}/>上传分析</button>
      </div>
      <div className="knowledge-update-list">{rows.map((item) => {
        const itemStats = item.baseSnapshot?.stats ?? {};
        const count = Number(itemStats.add ?? 0) + Number(itemStats.modify ?? 0) + Number(itemStats.replace ?? 0) + Number(itemStats.deprecate ?? 0);
        return <button type="button" className={selected?.id === item.id ? "knowledge-update-list-item active" : "knowledge-update-list-item"} key={item.id} onClick={() => setSelectedId(item.id)}>
          <div className="heading"><b>{item.title}</b><Status value={item.status}/></div>
          <p>{item.summary || "暂无摘要"}</p>
          <small>{count || item.items?.length || 0} 个变更项 · {Number(itemStats.noChange ?? 0)} 个无变化 · {dateText(item.createdAt)}</small>
        </button>;
      })}{!rows.length && <Empty>还没有知识库更新记录</Empty>}</div>
    </aside>
    <section className="knowledge-update-main">
      <div className="knowledge-update-guide">
        <section className="surface knowledge-update-guide-panel">
          <div className="heading"><div><h2>资料分析流程</h2><p>上传资料只触发对比，不直接写入正式知识。</p></div></div>
          <div className="knowledge-update-step-list">{analysisSteps.map(([title, detail], index) => <div key={title}><span>{index + 1}</span><b>{title}</b><p>{detail}</p></div>)}</div>
        </section>
        <section className="surface knowledge-update-guide-panel">
          <div className="heading"><div><h2>变更动作说明</h2><p>系统给出建议动作，人工确认后才会应用。</p></div></div>
          <div className="knowledge-update-action-guide">{actionGuides.map((guide) => <div className={openGuide === guide.type ? "knowledge-update-action-help open" : "knowledge-update-action-help"} key={guide.type}>
            <span className={`change-type ${guide.type.toLowerCase()}`}>{guide.type}</span>
            <b>{guide.title}</b>
            <button type="button" className="method-help-trigger" aria-label={`${guide.title}案例说明`} onClick={() => setOpenGuide((current) => current === guide.type ? "" : guide.type)}><HelpCircle size={14}/></button>
            <p>{guide.detail}</p>
            <div className="method-help-popover" role="tooltip"><b>案例</b><p>{guide.example}</p></div>
          </div>)}</div>
        </section>
      </div>
      {selected ? <>
        <div className="surface knowledge-update-topbar">
          <div className="knowledge-update-title">
            <span className="tag">上传资料对比</span>
            <h2>{selected.title}</h2>
            <p>{selected.summary || "等待生成分析摘要"}</p>
          </div>
          <div className="knowledge-update-counters">
            {[["变更项", stat("add") + stat("modify") + stat("replace") + stat("deprecate")], ["已批准", approvedCount], ["待审", actionableItems.filter((item) => item.status === "PENDING").length], ["已拒绝", actionableItems.filter((item) => item.status === "REJECTED").length], ["冲突", stat("needsReview")]].map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
          </div>
          <div className="knowledge-update-actions">
            <button onClick={bulkApproveVisible} disabled={!visibleApprovableItems.length}><Check size={14}/>批量可见项</button>
            <button className="primary" onClick={applyApproved} disabled={!approvedCount || selected.status === "APPROVED"}><Check size={14}/>应用已批准项 {approvedCount ? `(${approvedCount})` : ""}</button>
          </div>
        </div>
        <div className="surface knowledge-update-filter">
          <label><span>状态</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">全部</option><option value="PENDING">待审</option><option value="APPROVED">已批准</option><option value="REJECTED">已拒绝</option></select></label>
          <label><span>动作</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="ALL">全部</option>{["ADD","MODIFY","REPLACE","DEPRECATE"].map((value) => <option value={value} key={value}>{labels[value]}</option>)}</select></label>
          <div className="knowledge-update-stat-strip">{[["新增", stat("add")], ["修改", stat("modify")], ["替换", stat("replace")], ["下线", stat("deprecate")], ["无变化", stat("noChange")]].map(([label, value]) => <span key={label}>{label}<b>{value}</b></span>)}</div>
        </div>
        <section className="knowledge-update-items">{visibleItems.map((item, index) => {
          const snapshotItem = snapshotForItem(item, index);
          const evidence = snapshotItem.evidence ?? {};
          const newSource = evidence.newSource ?? {};
          const oldSources: Row[] = Array.isArray(evidence.oldSources) ? evidence.oldSources : [];
          const oldKnowledge = evidence.oldKnowledge ?? {};
          const newKnowledgeDraft = evidence.newKnowledgeDraft ?? { title:item.title, content:item.contentAfter, knowledgeType:item.knowledgeType };
          const candidateOldKnowledge: Row[] = Array.isArray(evidence.candidateOldKnowledge) ? evidence.candidateOldKnowledge : [];
          const conflict = openConflictForItem(item);
          const hasOpenConflict = Boolean(conflict);
          const isLocked = item.status !== "PENDING" || selected.status === "APPROVED";
          return <article className="surface knowledge-update-card" key={item.id}>
            <div className="knowledge-update-card-head">
              <div>
                <div className="knowledge-update-badges"><span className={`change-type ${String(item.changeType).toLowerCase()}`}>{labels[item.changeType] ?? item.changeType}</span><span className="tag">{knowledgeTypes[item.knowledgeType] ?? item.knowledgeType}</span>{conflict && <span className="status bad">需人工确认</span>}</div>
                <h3>{item.title}</h3>
                <p>{snapshotItem.reason || "系统已基于新旧原文生成变更建议"} · 置信度 {item.confidence == null ? "-" : percentText(item.confidence)}</p>
              </div>
              <Status value={item.status}/>
            </div>
            <div className="knowledge-update-compare">
              <section>
                <div className="heading"><b>新知识草案</b><small>{knowledgeTypes[newKnowledgeDraft.knowledgeType] ?? newKnowledgeDraft.knowledgeType ?? "知识点"}</small></div>
                <h4>{newKnowledgeDraft.title || item.title}</h4>
                <label>正式知识草案<textarea disabled={isLocked} defaultValue={item.contentAfter ?? newKnowledgeDraft.content ?? ""} onBlur={(event) => event.target.value !== item.contentAfter && reviewItem(item, { contentAfter:event.target.value }, "保存变更草案")}/></label>
              </section>
              <section>
                <div className="heading"><b>旧正式知识</b><small>{oldKnowledge.currentVersion ? `v${oldKnowledge.currentVersion}` : oldKnowledge.id ? "当前版本" : "未命中旧知识"}</small></div>
                {oldKnowledge.id ? <><h4>{oldKnowledge.title}</h4><p>{oldKnowledge.content || oldKnowledge.summary || item.contentBefore || "暂无旧知识内容"}</p></> : <p>没有命中旧正式知识，按新增建议处理。</p>}
              </section>
            </div>
            <section className="knowledge-update-evidence">
              <div className="heading"><b>来源证据</b><small>Chunk 只作为证据，不作为变更对象</small></div>
              <div className="knowledge-update-evidence-grid">
                <section>
                  <div className="heading"><b>新资料原文</b><small>{newSource.sectionPath?.join?.(" / ") || "上传资料片段"}</small></div>
                  <p>{newSource.rawText || item.contentAfter || "暂无新资料原文"}</p>
                </section>
                <section>
                  <div className="heading"><b>旧来源原文</b><small>{oldSources.length ? `${oldSources.length} 个来源 Chunk` : "未命中旧来源"}</small></div>
                  {oldSources.length ? oldSources.map((source) => <details key={source.chunkId} open><summary>{source.documentName} · Chunk #{source.chunkIndex}</summary><p>{source.rawText}</p></details>) : <p>{item.contentBefore || "没有旧来源原文。"}</p>}
                </section>
              </div>
            </section>
            {hasOpenConflict && <section className="knowledge-conflict-panel">
              <div className="heading"><div><b>冲突处理</b><p>{conflict.description || "命中多个旧知识，需要先确认本条草案应该影响哪条正式知识。"}</p></div><span className="status bad">OPEN</span></div>
              <div className="knowledge-conflict-candidates">
                <span>选择目标旧知识</span>
                {candidateOldKnowledge.length ? candidateOldKnowledge.map((candidate) => <button type="button" key={candidate.id} disabled={isLocked} onClick={() => reviewItem(item, { knowledgeId:candidate.id }, "选择目标旧知识")}>
                  <b>{candidate.title}</b><small>{candidate.currentVersion ? `v${candidate.currentVersion}` : "当前版本"} · {candidate.score == null ? "无分数" : percentText(candidate.score)}</small>
                </button>) : <p>没有候选旧知识明细，请改为新增或拒绝。</p>}
              </div>
              <div className="knowledge-conflict-actions">
                <button type="button" disabled={isLocked} onClick={() => reviewItem(item, { changeType:"ADD", knowledgeId:"" }, "改为新增知识")}>改为新增</button>
                <button type="button" className="danger" disabled={isLocked} onClick={() => reviewItem(item, { status:"REJECTED" }, "拒绝变更项")}><X size={14}/>拒绝</button>
              </div>
            </section>}
            <div className="knowledge-update-card-actions">
              <label><span>动作</span><select disabled={isLocked} defaultValue={item.changeType} onChange={(event) => reviewItem(item, { changeType:event.target.value, ...(event.target.value === "ADD" ? { knowledgeId:"" } : {}) }, "调整变更动作")}>{["ADD","MODIFY","REPLACE","DEPRECATE"].map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
              <button className="danger" disabled={isLocked} onClick={() => reviewItem(item, { status:"REJECTED" }, "拒绝变更项")}><X size={14}/>拒绝</button>
              <button className="primary" disabled={isLocked || hasOpenConflict} onClick={() => reviewItem(item, { status:"APPROVED" }, "批准变更项")}><Check size={14}/>批准</button>
            </div>
            {isLocked && <p className="knowledge-lock-note">此变更项已进入终态或所属变更包已应用，不能再次修改。</p>}
            {hasOpenConflict && !isLocked && <p className="knowledge-lock-note">请先处理冲突，再批准该变更项。</p>}
          </article>;
        })}{!visibleItems.length && <Empty>没有符合筛选条件的变更项</Empty>}</section>
      </> : <Empty>上传资料后开始生成知识库更新记录</Empty>}
    </section>
    {uploading && <Modal title="上传资料并分析" onClose={() => setUploading(false)}><form className="form" onSubmit={submitUpload}><input name="file" type="file" required accept=".docx,.pdf,.md,.png,.jpg,.jpeg,.webp"/><div className="modal-actions"><button type="button" onClick={() => setUploading(false)}>取消</button><button className="primary" disabled={!!busy}>{busy === "分析知识库更新" ? <LoaderCircle className="spin" size={14}/> : <Upload size={14}/>}上传并分析</button></div></form></Modal>}
  </section>;
}

function Changes({ rows, projectId, run }: { rows:Row[]; projectId:string; run:Run }) {
  const [creating,setCreating] = useState(false);
  const [selectedId,setSelectedId] = useState("");
  const selected = rows.find((item) => item.id === selectedId) ?? rows[0];
  const snapshot = selected?.baseSnapshot ?? {};
  const snapshotItems: Row[] = Array.isArray(snapshot.items) ? snapshot.items : [];
  const approvedCount = selected?.items?.filter((item: Row) => item.status === "APPROVED").length ?? 0;
  const reviewItem = (item: Row, body: Row, name: string) => run(name, () => api(`/api/change-items/${item.id}`, { ...json(body), method:"PATCH" }));
  return <section className="review-layout change-review-layout">
    <aside className="surface review-list">
      <div className="review-list-head candidate-review-head">
        <div><h2>知识更新建议</h2><p>{rows.length} 个变更包，{rows.reduce((count, item) => count + (item.items?.length ?? 0), 0)} 个变更项</p></div>
        <button className="primary" onClick={() => setCreating(true)}><Plus size={14}/>记录建议</button>
      </div>
      <div className="review-items">{rows.map((item) => <button type="button" className={selected?.id === item.id ? "review-item active" : "review-item"} key={item.id} onClick={() => setSelectedId(item.id)}>
        <div className="heading"><b>{item.title}</b><Status value={item.status}/></div>
        <p>{item.summary || "暂无摘要"}</p>
        <small>{item.items?.length ?? 0} 个变更项 · {item.conflicts?.length ?? 0} 个需复核 · {dateText(item.createdAt)}</small>
      </button>)}{!rows.length && <Empty>还没有更新建议</Empty>}</div>
    </aside>
    <section className="surface review-detail change-review-detail">
      {selected ? <><div className="review-detail-head"><div><span className="tag">{snapshot.source === "prd_change_analysis" ? "PRD 变更分析" : "手工记录"}</span><h2>{selected.title}</h2><p>{selected.summary || "暂无摘要"}</p></div><Status value={selected.status}/></div>
        <div className="document-flow-grid change-principles">
          <div><span>1</span><b>定位</b><p>向量和关键词先召回相关旧知识。</p></div>
          <div><span>2</span><b>对比</b><p>新 PRD 原文与旧来源原文并排审核。</p></div>
          <div><span>3</span><b>沉淀</b><p>批准后才写入正式知识版本。</p></div>
        </div>
        <div className="review-actions">
          <button className="primary" disabled={!approvedCount || selected.status === "APPROVED"} onClick={() => run("应用已批准变更", () => api(`/api/changesets/${selected.id}/apply`, { method:"POST" }))}><Check size={14}/>应用已批准项 {approvedCount ? `(${approvedCount})` : ""}</button>
          <button onClick={() => setCreating(true)}><Plus size={14}/>补充建议</button>
        </div>
        <section className="change-item-stack">{(selected.items ?? []).map((item: Row, index: number) => {
          const evidence = snapshotItems[index]?.evidence ?? {};
          const newSource = evidence.newSource ?? {};
          const oldSources: Row[] = Array.isArray(evidence.oldSources) ? evidence.oldSources : [];
          return <article className="change-review-item" key={item.id}>
            <div className="heading"><div><h3>{item.title}</h3><p>{labels[item.changeType] ?? item.changeType} · {knowledgeTypes[item.knowledgeType] ?? item.knowledgeType} · 置信度 {item.confidence == null ? "-" : percentText(item.confidence)}</p></div><Status value={item.status}/></div>
            <div className="candidate-filter-bar change-review-controls">
              <label><span>动作</span><select defaultValue={item.changeType} onChange={(event) => reviewItem(item, { changeType:event.target.value }, "调整变更动作")}>{["ADD","MODIFY","REPLACE","DEPRECATE","RESTORE"].map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
              <label><span>审核</span><select defaultValue={item.status} onChange={(event) => reviewItem(item, { status:event.target.value }, "审核变更项")}><option value="PENDING">待处理</option><option value="APPROVED">批准</option><option value="REJECTED">拒绝</option></select></label>
            </div>
            <div className="change-compare-grid">
              <section><div className="heading"><b>新 PRD 原文</b><small>{newSource.headingPath?.join?.(" / ") || "PRD 片段"}</small></div><p>{newSource.text || item.contentAfter || "暂无新逻辑原文"}</p></section>
              <section><div className="heading"><b>旧来源原文</b><small>{oldSources.length ? `${oldSources.length} 个来源 Chunk` : "未命中旧来源"}</small></div>{oldSources.length ? oldSources.map((source) => <details key={source.chunkId} open><summary>{source.documentName} · Chunk #{source.chunkIndex}</summary><p>{source.rawText}</p></details>) : <p>{item.contentBefore || "没有旧原文，按新增或人工复核处理。"}</p>}</section>
            </div>
            <label className="content-editor">正式知识草案<textarea defaultValue={item.contentAfter ?? ""} onBlur={(event) => event.target.value !== item.contentAfter && reviewItem(item, { contentAfter:event.target.value }, "保存变更草案")}/></label>
            {snapshotItems[index]?.reason && <p className="form-caption">判断理由：{snapshotItems[index].reason}</p>}
            <div className="review-actions"><button className="primary" onClick={() => reviewItem(item, { status:"APPROVED" }, "批准变更项")}><Check size={14}/>批准</button><button onClick={() => reviewItem(item, { status:"REJECTED" }, "拒绝变更项")}><X size={14}/>拒绝</button></div>
          </article>;
        })}{!(selected.items ?? []).length && <Empty>这个变更包还没有变更项</Empty>}</section>
      </> : <Empty>选择一个变更包开始审核</Empty>}
    </section>
    {creating && <Modal title="记录更新建议" onClose={() => setCreating(false)}><form className="form" onSubmit={(event) => { event.preventDefault(); const form=new FormData(event.currentTarget); run("创建更新建议", async () => { await api(`/api/projects/${projectId}/changesets`, json({title:form.get("title"),summary:form.get("summary")})); setCreating(false); }); }}><input name="title" placeholder="更新建议标题" required/><textarea name="summary" placeholder="变更摘要"/><div className="modal-actions"><button type="button" onClick={() => setCreating(false)}>取消</button><button className="primary">创建建议</button></div></form></Modal>}
  </section>;
}

function Modal({ title, onClose, children, className = "" }: { title:string; onClose:()=>void; children:React.ReactNode; className?:string }) { return <div className="modal-backdrop" onMouseDown={onClose}><section className={`modal surface ${className}`} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><h2>{title}</h2><button onClick={onClose}><X size={15}/></button></div>{children}</section></div>; }
function Cards({ rows, empty, children }: { rows:Row[]; empty:string; children:(item:Row)=>React.ReactNode }) { return <div className="cards">{rows.length ? rows.map((item) => <article className="surface card" key={item.id}>{children(item)}</article>) : <Empty>{empty}</Empty>}</div>; }
