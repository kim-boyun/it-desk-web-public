"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { EMPTY_DOC, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { useAiStatus } from "@/lib/use-ai-status";
import { HOME_RESET_EVENT } from "@/lib/home-reset-event";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  RiArrowRightLine,
  RiArrowLeftLine,
  RiCheckboxCircleLine,
  RiAlertLine,
  RiQuestionLine,
  RiSettings3Line,
  RiFileTextLine,
  RiArrowRightSLine,
  RiRestartLine,
  RiEyeLine,
  RiAccountCircleLine,
  RiRocketLine,
  RiMegaphoneLine,
  RiSparklingLine,
  RiCheckDoubleLine,
  RiCodeSSlashLine,
  RiQuillPenLine,
} from "@remixicon/react";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });
const RichTextViewer = dynamic(() => import("@/components/RichTextViewer"), { ssr: false });

type CategoryTemplate = {
  id: number;
  category_id: number;
  name: string;
  body_json: string;
  sort_order: number;
  is_active: boolean;
};

type TicketCreateIn = {
  title: string;
  description: RichTextDoc;
  category_ids: number[];
  work_type: string | null;
  project_id: number | null;
};

type TicketFormState = {
  title: string;
  description: RichTextDoc;
  category_ids: number[];
  work_type: string | null;
  project_id: number | null;
};

type TicketOut = {
  id: number;
  title: string;
  description?: RichTextDoc;
  status?: string;
  created_at?: string;
  updated_at?: string;
  project_name?: string | null;
  category_id?: number | null;
  category_ids?: number[];
};

type NoticePopup = {
  id: number;
  title: string;
  body: RichTextDoc;
  created_at: string;
  popup_start_date: string;
  popup_end_date: string;
};

type Project = {
  id: number;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
  is_default?: boolean;
};

type QuickPreset = {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  is_active: boolean;
  sort_order: number;
  work_type?: string | null;
  default_project_id?: number | null;
  default_template_id?: number | null;
  title_prefix?: string | null;
  visibility_roles: string[];
  category_ids: number[];
};

type AiSuggestion = {
  category_ids: number[];
  category_names: string[];
  work_type: string;
  title: string;
  confidence: number;
};

type StepId =
  | "welcome"
  | "description"
  | "review"
  | "reopen_list"
  | "reopen_description"
  | "reopen_review";

const MAX_TICKET_TITLE_LENGTH = 50;

function formatDate(v?: string | null) {
  if (!v) return "-";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleString("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

const workTypeOptions = [
  {
    value: "incident",
    label: "장애",
    description: "시스템이 정상적으로 동작하지 않는 경우",
    icon: RiAlertLine,
    color: "danger",
  },
  {
    value: "request",
    label: "요청",
    description: "새로운 작업이나 지원을 요청하는 경우",
    icon: RiQuestionLine,
    color: "info",
  },
  {
    value: "change",
    label: "변경",
    description: "기존 설정이나 기능을 수정하는 경우",
    icon: RiSettings3Line,
    color: "warning",
  },
  {
    value: "permission",
    label: "권한",
    description: "권한 부여/변경/회수 관련 요청",
    icon: RiAccountCircleLine,
    color: "primary",
  },
  {
    value: "security",
    label: "보안",
    description: "보안 정책, 접근 통제, 보안 이슈 관련 요청",
    icon: RiAlertLine,
    color: "danger",
  },
  {
    value: "inquiry",
    label: "문의",
    description: "일반 문의 및 기타 확인 요청",
    icon: RiFileTextLine,
    color: "default",
  },
];

function getKstDateKey() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function popupHiddenStorageKey(empNo: string, noticeId: number, kstDateKey: string) {
  return `notice-popup-hidden:${empNo}:${kstDateKey}:${noticeId}`;
}

// AI 본문 다듬기(맞춤법/기술 용어/구체화) 전용 — 문단/목록 유형, 들여쓰기(children 중첩),
// 줄바꿈 위치는 원본 블록 구조를 그대로 두고, 각 블록의 텍스트 내용만 AI 결과로 교체한다.
// (표 블록은 셀 구조가 복잡해 안전하게 매핑할 수 없어 대상에서 제외하고 원본 그대로 둔다.)
function isTableBlock(block: any): boolean {
  return block?.content?.type === "tableContent";
}

function ownBlockText(block: any): string {
  if (isTableBlock(block)) return "";
  const content = block?.content;
  if (!Array.isArray(content)) return "";
  return content
    .map((item: any) => (item?.type === "text" ? item.text ?? "" : ""))
    .join("");
}

/** extractPlainText와 동일한 순회 순서로, 실제 텍스트가 있는 블록만 한 줄씩 모은다. */
function collectTransformLines(blocks: any[], lines: string[]) {
  for (const block of blocks) {
    if (!block) continue;
    const text = ownBlockText(block);
    if (text.trim()) lines.push(text);
    if (Array.isArray(block.children) && block.children.length) {
      collectTransformLines(block.children, lines);
    }
  }
}

/** collectTransformLines와 같은 순서로 블록을 다시 순회하며, 텍스트가 있던 블록만
 * AI 결과의 다음 줄로 교체한다. 블록 타입/props/children(들여쓰기)은 그대로 유지된다. */
function applyTransformLines(blocks: any[], queue: string[]): any[] {
  return blocks.map((block) => {
    if (!block) return block;
    const originalText = ownBlockText(block);
    const children =
      Array.isArray(block.children) && block.children.length
        ? applyTransformLines(block.children, queue)
        : block.children;
    if (originalText.trim()) {
      const next = queue.length ? queue.shift()! : originalText;
      return { ...block, content: [{ type: "text", text: next, styles: {} }], children };
    }
    return children === block.children ? block : { ...block, children };
  });
}

function isProjectActive(project: Project) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (project.start_date) {
    const start = new Date(`${project.start_date}T00:00:00`);
    if (today < start) return false;
  }
  if (project.end_date) {
    const end = new Date(`${project.end_date}T23:59:59`);
    if (today > end) return false;
  }
  return true;
}

function StepIndicator({ items, currentStep }: { items: { id: StepId; label: string }[]; currentStep: StepId }) {
  const activeIndex = items.findIndex((item) => item.id === currentStep);
  return (
    <div className="flex items-center gap-2 mb-10">
      {items.map((item, i) => {
        const isActive = i === activeIndex;
        const isDone = i < activeIndex;
        return (
          <div key={item.id} className="flex items-center flex-shrink-0">
            <div className="flex items-center gap-2.5 flex-shrink-0">
              <div
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 transition-all",
                  isActive
                    ? "text-white bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] shadow-[0_2px_8px_color-mix(in_oklch,var(--color-primary-600)_35%,transparent)]"
                    : isDone
                      ? "bg-[var(--color-primary-100)] text-[var(--color-primary-700)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-tertiary)] border-2 border-dashed border-[var(--border-emphasis)]"
                )}
              >
                {i + 1}
              </div>
              <span
                className={`text-sm font-medium hidden sm:block ${isActive ? "text-foreground" : "text-muted-foreground"}`}
              >
                {item.label}
              </span>
            </div>
            {i < items.length - 1 && (
              <div className="w-10 sm:w-16 mx-1 flex-shrink-0 border-t-2 border-dashed border-t-muted-foreground" />
            )}
          </div>
        );
      })}
    </div>
  );
}

const NEW_REQUEST_STEP_ITEMS: { id: StepId; label: string }[] = [
  { id: "description", label: "요청 내용 작성" },
  { id: "review", label: "검토 및 제출" },
];

const REOPEN_STEP_ITEMS: { id: StepId; label: string }[] = [
  { id: "reopen_list", label: "요청 선택" },
  { id: "reopen_description", label: "사유 작성" },
  { id: "reopen_review", label: "검토 및 제출" },
];

export default function HomePage() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const { categories } = useTicketCategories();
  const [currentStep, setCurrentStep] = useState<StepId>("welcome");
  const [project, setProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectLoading, setProjectLoading] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [form, setForm] = useState<TicketFormState>({
    title: "",
    description: EMPTY_DOC,
    category_ids: [],
    work_type: null,
    project_id: null,
  });
  const [error, setError] = useState<string | null>(null);

  const [categoryTemplates, setCategoryTemplates] = useState<CategoryTemplate[]>([]);
  const [pendingQuickTemplateId, setPendingQuickTemplateId] = useState<number | null>(null);

  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [reopenDescription, setReopenDescription] = useState<RichTextDoc>(EMPTY_DOC);
  const [reopenSearchQuery, setReopenSearchQuery] = useState("");
  const [reopenCategoryFilter, setReopenCategoryFilter] = useState<number | "">("");
  const [reopenViewBodyTicketId, setReopenViewBodyTicketId] = useState<number | null>(null);
  const [reopenTitle, setReopenTitle] = useState("");
  const [reopenWorkType, setReopenWorkType] = useState<string | null>(null);
  const [reopenCategoryIds, setReopenCategoryIds] = useState<number[]>([]);
  const [selectedReopenTemplateId, setSelectedReopenTemplateId] = useState<number | "">("");
  const [reopenCategoryTemplates, setReopenCategoryTemplates] = useState<CategoryTemplate[]>([]);
  const [reopenTemplatesLoading, setReopenTemplatesLoading] = useState(false);
  const [popupNotices, setPopupNotices] = useState<NoticePopup[]>([]);
  const [popupIndex, setPopupIndex] = useState(0);
  const [hideTodayChecked, setHideTodayChecked] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiSuggestion | null>(null);
  const [transformLoading, setTransformLoading] = useState<"concretize" | "it_terms" | "spellcheck" | null>(null);
  const [reopenAiLoading, setReopenAiLoading] = useState(false);
  const [reopenAiSuggestion, setReopenAiSuggestion] = useState<AiSuggestion | null>(null);
  const [activePreset, setActivePreset] = useState<QuickPreset | null>(null);
  const { data: aiStatus } = useAiStatus();
  const aiUnavailable = aiStatus != null && !aiStatus.ai_available;

  const { data: completedTickets = [], isLoading: completedLoading } = useQuery({
    queryKey: ["tickets", "my-completed"],
    queryFn: () => api<TicketOut[]>("/tickets/my-completed"),
    enabled: currentStep === "reopen_list",
  });

  const { data: quickPresets = [] } = useQuery({
    queryKey: ["quick-presets"],
    queryFn: () => api<QuickPreset[]>("/quick-presets"),
    staleTime: 30_000,
  });

  useUnsavedChangesWarning(isDirty || (currentStep.startsWith("reopen") && (selectedTicketId != null || reopenTitle.trim().length > 0 || !isEmptyDoc(reopenDescription))));

  const resetDraftToWelcome = useCallback(async () => {
    const hasNewContent =
      !!form.work_type ||
      form.title.trim().length > 0 ||
      form.project_id != null ||
      form.category_ids.length > 0 ||
      !isEmptyDoc(form.description);
    const hasReopenContent =
      currentStep.startsWith("reopen") &&
      (selectedTicketId != null ||
        reopenTitle.trim().length > 0 ||
        !isEmptyDoc(reopenDescription));

    const shouldConfirm =
      isDirty ||
      hasReopenContent ||
      (!currentStep.startsWith("reopen") && currentStep !== "welcome" && hasNewContent);

    if (shouldConfirm && typeof window !== "undefined") {
      if (!(await confirm("작성 중인 내용이 사라집니다. 처음 화면으로 돌아갈까요?"))) {
        return;
      }
    }

    setCurrentStep("welcome");
    setProject(null);
    setForm({
      title: "",
      description: EMPTY_DOC,
      category_ids: [],
      work_type: null,
      project_id: null,
    });
    setIsDirty(false);
    setError(null);
    setCategoryTemplates([]);
    setPendingQuickTemplateId(null);
    setActivePreset(null);
    setSelectedTicketId(null);
    setReopenDescription(EMPTY_DOC);
    setReopenSearchQuery("");
    setReopenCategoryFilter("");
    setReopenViewBodyTicketId(null);
    setReopenTitle("");
    setReopenWorkType(null);
    setReopenCategoryIds([]);
    setReopenAiSuggestion(null);
    setSelectedReopenTemplateId("");
    setReopenCategoryTemplates([]);
  }, [
    currentStep,
    isDirty,
    form.work_type,
    form.title,
    form.project_id,
    form.category_ids,
    form.description,
    selectedTicketId,
    reopenTitle,
    reopenDescription,
    confirm,
  ]);

  useEffect(() => {
    const handler = () => resetDraftToWelcome();
    window.addEventListener(HOME_RESET_EVENT, handler);
    return () => window.removeEventListener(HOME_RESET_EVENT, handler);
  }, [resetDraftToWelcome]);

  useEffect(() => {
    if (form.category_ids.length === 0) {
      setCategoryTemplates([]);
      return;
    }
    let active = true;
    Promise.all(
      form.category_ids.map((catId) =>
        api<CategoryTemplate[]>(`/ticket-categories/${catId}/templates`).catch(() => [] as CategoryTemplate[])
      )
    ).then((results) => {
      if (!active) return;
      const all = results.flat();
      all.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      setCategoryTemplates(all);
    });
    return () => { active = false; };
  }, [form.category_ids.join(",")]);

  async function applyReopenTemplate(templateId: number | "") {
    setSelectedReopenTemplateId(templateId);
    if (!templateId) return;
    const tpl = reopenCategoryTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    if (!isEmptyDoc(reopenDescription)) {
      if (!(await confirm("현재 작성 중인 내용이 있습니다. 템플릿으로 덮어쓰시겠습니까?"))) {
        setSelectedReopenTemplateId("");
        return;
      }
    }
    try {
      const doc = JSON.parse(tpl.body_json) as RichTextDoc;
      setReopenDescription(doc);
    } catch {
      setError("템플릿 본문을 불러올 수 없습니다.");
    }
  }

  const completedTicketsKey = completedTickets.map((t) => t.id).join(",");

  useEffect(() => {
    if (selectedTicketId == null) {
      setReopenCategoryTemplates((prev) => (prev.length === 0 ? prev : []));
      setSelectedReopenTemplateId((prev) => (prev === "" ? prev : ""));
      return;
    }
    const ticket = completedTickets.find((t) => t.id === selectedTicketId);
    if (!ticket) return;
    const catIds = ticket.category_ids?.length
      ? ticket.category_ids
      : ticket.category_id
        ? [ticket.category_id]
        : [];
    if (catIds.length === 0) {
      setReopenCategoryTemplates((prev) => (prev.length === 0 ? prev : []));
      setSelectedReopenTemplateId((prev) => (prev === "" ? prev : ""));
      return;
    }
    let active = true;
    setReopenTemplatesLoading(true);
    Promise.all(
      catIds.map((catId) =>
        api<CategoryTemplate[]>(`/ticket-categories/${catId}/templates`).catch(() => [] as CategoryTemplate[])
      )
    ).then((results) => {
      if (!active) return;
      const all = results.flat();
      all.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      setReopenCategoryTemplates(all);
      setSelectedReopenTemplateId("");
      setReopenTemplatesLoading(false);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTicketId, completedTicketsKey]);

  useEffect(() => {
    let active = true;
    setProjectLoading(true);
    api<Project[]>("/projects?mine=false")
      .then((data) => {
        if (!active) return;
        setProjects(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        // 목록을 못 불러오면 프로젝트 선택지가 비어 있는 상태로 둔다.
      })
      .finally(() => {
        if (!active) return;
        setProjectLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // API(sort_order) 순서 유지. "없음"만 맨 앞으로, 나머지는 admin/project에서 정한 순서 그대로 사용
  const activeProjects = useMemo(() => {
    const filtered = projects.filter(isProjectActive);
    const orderMap = new Map(projects.map((p, i) => [p.id, i]));
    return [...filtered].sort((a, b) => {
      if (a.name === "없음") return -1;
      if (b.name === "없음") return 1;
      return (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999);
    });
  }, [projects]);

  const didApplyDefaultProjectRef = useRef(false);
  useEffect(() => {
    if (didApplyDefaultProjectRef.current) return;
    if (activePreset || project != null || form.project_id != null) return;
    const defaultProject = activeProjects.find((p) => p.is_default);
    if (!defaultProject) return;
    didApplyDefaultProjectRef.current = true;
    setProject(defaultProject);
    setForm((prev) => ({ ...prev, project_id: defaultProject.id }));
  }, [activeProjects, activePreset, project, form.project_id]);

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      const order = (a.sort_order ?? 9999) - (b.sort_order ?? 9999);
      if (order !== 0) return order;
      return a.name.localeCompare(b.name, "ko");
    });
  }, [categories]);

  const newRequestSteps: StepId[] = [
    "welcome",
    "description",
    "review",
  ];
  const reopenSteps: StepId[] = ["reopen_list", "reopen_description", "reopen_review"];
  const steps = reopenSteps.includes(currentStep) ? reopenSteps : newRequestSteps;
  const currentStepIndex = steps.indexOf(currentStep);
  // 상단 진행바는 실제 번호가 매겨지는 단계(NEW_REQUEST_STEP_ITEMS/REOPEN_STEP_ITEMS)만 기준으로
  // 계산한다 — "welcome"처럼 번호 없는 시작 화면에서는 0%여야 한다(steps/currentStepIndex는
  // goNext/goBack 네비게이션 전용이라 그대로 둔다).
  const progressItems = reopenSteps.includes(currentStep) ? REOPEN_STEP_ITEMS : NEW_REQUEST_STEP_ITEMS;
  const progressIndex = progressItems.findIndex((item) => item.id === currentStep);
  const progress = progressIndex >= 0 ? ((progressIndex + 1) / progressItems.length) * 100 : 0;

  const createTicket = useMutation({
    mutationFn: async ({ form: payload }: { form: TicketCreateIn }) => {
      return await api<TicketOut>("/tickets", {
        method: "POST",
        body: payload,
      });
    },
    onSuccess: (res) => {
      setIsDirty(false);
      router.replace(`/tickets/${res.id}`);
    },
    onError: (err: any) => {
      const message = err?.message ?? "요청 생성에 실패했습니다.";
      if (message.includes("413")) {
        setError("첨부파일 용량이 서버 제한을 초과했습니다. 25MB 이하로 줄이거나 서버 업로드 제한을 늘려주세요.");
        return;
      }
      setError(message);
    },
  });

  const reopenTicket = useMutation({
    mutationFn: async ({
      ticketId,
      title,
      description,
      workType,
      categoryIds,
    }: {
      ticketId: number;
      title: string;
      description: RichTextDoc;
      workType: string | null;
      categoryIds: number[];
    }) => {
      return await api<{ ticket: TicketOut }>("/tickets/reopen-as-new", {
        method: "POST",
        body: {
          parent_ticket_id: ticketId,
          title: title.trim(),
          description,
          work_type: workType,
          category_ids: categoryIds,
        },
      });
    },
    onSuccess: (res) => {
      setSelectedTicketId(null);
      setReopenTitle("");
      setReopenDescription(EMPTY_DOC);
      router.replace(`/tickets/${res.ticket.id}`);
    },
    onError: (err: any) => {
      setError(err?.message ?? "재요청 제출에 실패했습니다.");
    },
  });

  function extractPlainText(doc: RichTextDoc): string {
    function extractInline(content: any): string {
      if (!content) return "";
      if (Array.isArray(content)) {
        return content
          .map((item) => {
            if (item.type === "text") return item.text ?? "";
            if (item.type === "link") return extractInline(item.content);
            return "";
          })
          .join("");
      }
      if (content.type === "tableContent" && Array.isArray(content.rows)) {
        return content.rows
          .map((row: any) => (row.cells ?? []).map(extractInline).join(" "))
          .join("\n");
      }
      return "";
    }
    function extractBlock(block: any): string {
      const text = extractInline(block?.content);
      const childText = Array.isArray(block?.children)
        ? block.children.map(extractBlock).filter(Boolean).join("\n")
        : "";
      return [text, childText].filter(Boolean).join("\n");
    }
    if (!Array.isArray(doc)) return "";
    return doc.map(extractBlock).filter(Boolean).join("\n").trim();
  }

  async function handleTransform(mode: "concretize" | "it_terms" | "spellcheck") {
    const originalDoc = form.description;
    const lines: string[] = [];
    collectTransformLines(originalDoc, lines);
    const text = lines.join("\n");
    if (!text.trim()) {
      setError("본문을 먼저 작성해주세요.");
      return;
    }
    setTransformLoading(mode);
    setError(null);
    try {
      const { result } = await api<{ result: string }>("/ai/transform", {
        method: "POST",
        body: { content: text, mode },
      });
      const queue = result.split("\n").map((l) => l.trim());
      handleChange("description", applyTransformLines(originalDoc, queue));
    } catch {
      setError("AI 변환에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setTransformLoading(null);
    }
  }

  async function handleAiClassify() {
    const text = extractPlainText(form.description);
    if (!text.trim()) {
      setError("본문을 먼저 작성해주세요.");
      return;
    }

    // 프리셋이 적용된 경우, 또는 AI 기능 자체가 꺼져 있는 경우 — 실패가 뻔한 API 호출은 아예
    // 시도하지 않고 바로 검토 단계로 보내 직접 입력하게 한다. nextStep()이 내부적으로 error를
    // 지우므로, 안내 메시지는 반드시 nextStep() 이후에 설정해야 한다.
    if (activePreset || aiUnavailable) {
      nextStep();
      if (aiUnavailable) {
        setError("AI 기능이 꺼져 있어요. 아래에서 제목·유형·카테고리를 직접 입력해주세요.");
      }
      return;
    }

    setAiLoading(true);
    setAiSuggestion(null);
    setError(null);
    try {
      const result = await api<AiSuggestion>("/ai/classify", {
        method: "POST",
        body: { content: text },
      });
      setAiSuggestion(result);
      handleChange("title", result.title);
      handleChange("category_ids", result.category_ids);
      handleChange("work_type", result.work_type);
      nextStep();
    } catch {
      // AI 분류 실패 시에도 다음 단계로 보내 제목/유형/카테고리를 직접 입력할 수 있게 한다
      // (여기서 멈추면 사용자가 더 이상 진행할 방법이 없어짐). nextStep()이 내부적으로 error를
      // 지우므로, 안내 메시지는 반드시 nextStep() 이후에 설정해야 살아남는다.
      nextStep();
      setError("AI 분류에 실패했습니다. 아래에서 제목·유형·카테고리를 직접 입력해주세요.");
    } finally {
      setAiLoading(false);
    }
  }

  async function handleReopenAiClassify() {
    if (selectedTicketId == null) return;
    const text = extractPlainText(reopenDescription);
    if (!text.trim()) {
      setError("재요청 사유를 먼저 작성해주세요.");
      return;
    }

    if (aiUnavailable) {
      nextStep();
      setError("AI 기능이 꺼져 있어요. 아래에서 제목·유형·카테고리를 직접 입력해주세요.");
      return;
    }

    setReopenAiLoading(true);
    setReopenAiSuggestion(null);
    setError(null);
    try {
      // 원본 요청(parent_ticket_id)을 함께 전달해, AI가 이전 요청 맥락을 참고해 분류하도록 함
      const result = await api<AiSuggestion>("/ai/classify-reopen", {
        method: "POST",
        body: { parent_ticket_id: selectedTicketId, content: text },
      });
      setReopenAiSuggestion(result);
      setReopenTitle(result.title);
      setReopenCategoryIds(result.category_ids);
      setReopenWorkType(result.work_type);
      nextStep();
    } catch {
      // AI 분류 실패 시에도 다음 단계로 보내 직접 입력할 수 있게 한다.
      nextStep();
      setError("AI 분류에 실패했습니다. 아래에서 제목·유형·카테고리를 직접 입력해주세요.");
    } finally {
      setReopenAiLoading(false);
    }
  }

  function handleChange<K extends keyof TicketFormState>(key: K, value: TicketFormState[K]) {
    setIsDirty(true);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleCategory(categoryId: number) {
    setIsDirty(true);
    setForm((prev) => {
      const exists = prev.category_ids.includes(categoryId);
      const next = exists
        ? prev.category_ids.filter((id) => id !== categoryId)
        : [...prev.category_ids, categoryId];
      return { ...prev, category_ids: next };
    });
  }

  function toggleReopenCategory(categoryId: number) {
    setReopenCategoryIds((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId]
    );
  }

  function handleProjectSelect(selected: Project) {
    // Toggle: if already selected, deselect it
    if (project?.id === selected.id) {
      setProject(null);
      setIsDirty(true);
      setForm((prev) => ({
        ...prev,
        project_id: null,
        category_ids: [],
      }));
    } else {
      setProject(selected);
      setIsDirty(true);
      setForm((prev) => ({
        ...prev,
        project_id: selected.id,
        category_ids: prev.project_id === selected.id ? prev.category_ids : [],
      }));
    }
  }

  function clearProject() {
    setProject(null);
    setIsDirty(true);
    setForm((prev) => ({ ...prev, project_id: null, category_ids: [] }));
  }

  async function applyQuickPreset(preset: QuickPreset) {
    const hasDraft =
      !!form.work_type ||
      form.title.trim().length > 0 ||
      form.project_id != null ||
      form.category_ids.length > 0 ||
      !isEmptyDoc(form.description);
    if (hasDraft && !(await confirm("작성 중인 새 요청 내용이 초기화됩니다. 빠른요청을 적용할까요?"))) {
      return;
    }
    setError(null);
    setProject(null);
    const nextProject = preset.default_project_id ?? null;
    setProject(nextProject != null ? activeProjects.find((p) => p.id === nextProject) ?? null : null);
    const nextTitle = preset.title_prefix ?? "";
    setForm({
      title: nextTitle,
      description: EMPTY_DOC,
      category_ids: preset.category_ids ?? [],
      work_type: preset.work_type ?? null,
      project_id: nextProject,
    });
    setIsDirty(nextTitle.length > 0);
    setActivePreset(preset);
    setCurrentStep("description");
    setPendingQuickTemplateId(preset.default_template_id ?? null);
  }

  function nextStep() {
    setError(null);
    const nextIndex = currentStepIndex + 1;
    if (nextIndex < steps.length) {
      setCurrentStep(steps[nextIndex]);
    }
  }

  function prevStep() {
    setError(null);
    if (currentStep === "reopen_list") {
      setCurrentStep("welcome");
      return;
    }
    const prevIndex = currentStepIndex - 1;
    if (prevIndex >= 0) {
      setCurrentStep(steps[prevIndex]);
    }
  }

  function canProceed(): boolean {
    switch (currentStep) {
      case "welcome":
        return true;
      case "description":
        return !isEmptyDoc(form.description) && !!form.project_id;
      case "review":
        return !!form.work_type && form.title.trim().length >= 3 && form.category_ids.length > 0;
      case "reopen_list":
        return selectedTicketId != null;
      case "reopen_description":
        return !isEmptyDoc(reopenDescription);
      case "reopen_review":
        return (
          !!reopenWorkType &&
          reopenTitle.trim().length >= 3 &&
          reopenTitle.trim().length <= MAX_TICKET_TITLE_LENGTH &&
          reopenCategoryIds.length > 0
        );
      default:
        return false;
    }
  }

  function handleSubmit() {
    setError(null);

    if (!form.work_type) {
      setError("작업 구분을 선택하세요.");
      return;
    }
    if (!form.title.trim()) {
      setError("제목을 입력하세요.");
      return;
    }
    if (form.title.trim().length > MAX_TICKET_TITLE_LENGTH) {
      setError(`제목은 ${MAX_TICKET_TITLE_LENGTH}자 이내로 입력하세요.`);
      return;
    }
    if (!form.project_id) {
      setError("프로젝트를 선택하세요.");
      return;
    }
    if (form.category_ids.length === 0) {
      setError("카테고리를 선택하세요.");
      return;
    }
    if (isEmptyDoc(form.description)) {
      setError("내용을 입력하세요.");
      return;
    }

    createTicket.mutate({
      form: {
        title: form.title.trim(),
        description: form.description,
        category_ids: form.category_ids,
        work_type: form.work_type?.trim() || null,
        project_id: form.project_id ?? null,
      },
    });
  }

  function handleReopenSubmit() {
    const trimmedTitle = reopenTitle.trim();
    if (selectedTicketId == null) {
      setError("재요청할 원본 요청을 먼저 선택하세요.");
      return;
    }
    if (!trimmedTitle) {
      setError("제목을 입력하세요.");
      return;
    }
    if (trimmedTitle.length > MAX_TICKET_TITLE_LENGTH) {
      setError(`제목은 ${MAX_TICKET_TITLE_LENGTH}자 이내로 입력하세요.`);
      return;
    }
    if (!reopenWorkType) {
      setError("요청 유형을 선택하세요.");
      return;
    }
    if (reopenCategoryIds.length === 0) {
      setError("카테고리를 선택하세요.");
      return;
    }
    reopenTicket.mutate({
      ticketId: selectedTicketId,
      title: trimmedTitle,
      description: reopenDescription,
      workType: reopenWorkType,
      categoryIds: reopenCategoryIds,
    });
  }

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && e.metaKey && currentStep === "review") {
        handleSubmit();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentStep, form]);

  useEffect(() => {
    if (!pendingQuickTemplateId) return;
    const tpl = categoryTemplates.find((t) => t.id === pendingQuickTemplateId);
    if (!tpl) return;
    try {
      const doc = JSON.parse(tpl.body_json) as RichTextDoc;
      handleChange("description", doc);
    } catch {
      setError("템플릿 본문을 불러올 수 없습니다.");
    } finally {
      setPendingQuickTemplateId(null);
    }
  }, [pendingQuickTemplateId, categoryTemplates]);

  useEffect(() => {
    let active = true;
    api<NoticePopup[]>("/notices/popup/active")
      .then((items) => {
        if (!active) return;
        if (typeof window === "undefined") {
          setPopupNotices(items);
          setPopupIndex(0);
          return;
        }
        const kstDateKey = getKstDateKey();
        const visible = items.filter(
          (item) => !window.localStorage.getItem(popupHiddenStorageKey(me.emp_no, item.id, kstDateKey))
        );
        setPopupNotices(visible);
        setPopupIndex(0);
      })
      .catch(() => {
        if (!active) return;
        setPopupNotices([]);
      });
    return () => {
      active = false;
    };
  }, [me.emp_no]);

  const activePopup = popupNotices[popupIndex] ?? null;

  useEffect(() => {
    setHideTodayChecked(false);
  }, [popupIndex, activePopup?.id]);

  const closeActivePopup = () => {
    if (!activePopup) return;
    if (hideTodayChecked && typeof window !== "undefined") {
      const kstDateKey = getKstDateKey();
      window.localStorage.setItem(popupHiddenStorageKey(me.emp_no, activePopup.id, kstDateKey), "1");
    }
    if (popupIndex >= popupNotices.length - 1) {
      setPopupNotices([]);
      setPopupIndex(0);
      return;
    }
    setPopupIndex((prev) => prev + 1);
  };

  return (
    // min-h-screen here double-counts the sticky header + <main> padding that already sit above
    // this div, so it always overflowed the viewport by that amount. Subtract them instead.
    <div
      className="flex flex-col min-h-[calc(100vh-105px)] sm:min-h-[calc(100vh-121px)] bg-background"
    >
      {/* Progress Bar */}
      <div
        className="fixed top-0 left-0 right-0 h-1 z-50 transition-all duration-300 bg-[linear-gradient(to_right,var(--color-primary-500),var(--color-primary-700))]"
        style={{ width: `${progress}%` }}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-5xl">
          {/* Step indicator for new request flow */}
          {(currentStep === "description" || currentStep === "review") && (
            <StepIndicator items={NEW_REQUEST_STEP_ITEMS} currentStep={currentStep} />
          )}

          {/* Step indicator for reopen flow */}
          {reopenSteps.includes(currentStep) && (
            <StepIndicator items={REOPEN_STEP_ITEMS} currentStep={currentStep} />
          )}

          {/* Step Content */}
          <div className="min-h-[400px] animate-fadeIn">
            {currentStep === "welcome" && (
              <div className="flex flex-col xl:flex-row xl:items-center xl:gap-16 xl:py-6">
                {/* Hero: left side */}
                <div className="flex-1 flex flex-col items-start space-y-6">
                  <div className="space-y-3">
                    <h1
                      className="font-bold tracking-tight text-foreground text-[clamp(2.2rem,5vw,3rem)] leading-[1.1] [letter-spacing:-1.5px]"
                    >
                      IT 서비스 요청
                    </h1>
                    <p className="text-sm leading-relaxed text-muted-foreground max-w-[360px]">
                      IT 서비스 요청을 간편하게 작성하고<br className="hidden sm:block" />
                      진행 상황을 실시간으로 확인하세요.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-start gap-3">
                    <Button
                      variant="ghost"
                      onClick={nextStep}
                      className="h-auto gap-2.5 rounded-xl px-7 py-3.5 text-[15px] font-semibold normal-case tracking-normal text-white hover:scale-[1.02] hover:bg-transparent hover:text-white hover:opacity-90 active:scale-[0.98] bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))] shadow-[0_4px_16px_color-mix(in_oklch,var(--color-primary-600)_40%,transparent)]"
                    >
                      새 요청 작성
                      <RiArrowRightLine data-icon="inline-end" />
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setCurrentStep("reopen_list")}
                      className="h-auto gap-2.5 rounded-xl border-[1.5px] px-7 py-3.5 text-[15px] font-semibold normal-case tracking-normal text-[var(--color-primary-600)] border-[var(--color-primary-200)] bg-[var(--bg-card)] hover:scale-[1.02] hover:bg-[var(--bg-card)] active:scale-[0.98]"
                    >
                      이전 요청 재요청
                      <RiRestartLine data-icon="inline-end" />
                    </Button>
                  </div>
                </div>

                {/* Quick presets: right side */}
                {quickPresets.length > 0 && (
                  <div className="mt-8 xl:mt-0 w-full xl:w-[420px] xl:shrink-0">
                    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                      <p className="mb-4 text-lg font-semibold text-foreground">빠른 요청</p>
                      <div className="space-y-2">
                        {quickPresets.map((preset) => (
                          <Button
                            key={preset.id}
                            type="button"
                            variant="ghost"
                            onClick={() => applyQuickPreset(preset)}
                            className="h-auto w-full justify-start gap-3 rounded-xl p-3 text-left normal-case bg-muted/50 hover:bg-[var(--bg-hover)]"
                          >
                            <div className="min-w-0 flex-1">
                              <div
                                className="font-semibold text-sm truncate text-foreground"
                              >
                                {preset.name}
                              </div>
                              {preset.description && (
                                <div
                                  className="text-xs truncate text-muted-foreground"
                                >
                                  {preset.description}
                                </div>
                              )}
                            </div>
                            <RiArrowRightSLine className="w-4 h-4 shrink-0 text-muted-foreground" />
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {currentStep === "description" && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <h2 className="text-4xl font-bold text-foreground">
                    {activePreset ? activePreset.name : "어떤 문제나 요청이 있으신가요?"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {activePreset
                      ? `카테고리·유형·제목이 프리셋으로 설정되었습니다. 요청 내용을 작성해주세요.`
                      : "내용을 작성하면 AI가 유형·제목·카테고리를 자동으로 분류해드립니다."}
                  </p>
                </div>

                {/* 프로젝트 선택 */}
                <div className="space-y-2">
                  <div className="text-sm font-medium text-muted-foreground">
                    프로젝트 <span className="text-[var(--color-danger-500)]">*</span>
                  </div>
                  {projectLoading ? (
                    <div className="text-sm text-muted-foreground">불러오는 중...</div>
                  ) : (
                    <Select
                      value={form.project_id ? String(form.project_id) : "__none__"}
                      onValueChange={(val) => {
                        if (!val || val === "__none__") {
                          clearProject();
                        } else {
                          const p = activeProjects.find((p) => p.id === Number(val));
                          if (p) handleProjectSelect(p);
                        }
                      }}
                    >
                      <SelectTrigger className="w-full border px-4 h-12 rounded-xl bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">프로젝트 선택 (프로젝트와 무관하면 현재년도 선택)</SelectItem>
                        {activeProjects.map((p) => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* 본문 작성 */}
                <div className="space-y-2">
                  <div className="text-sm font-medium text-muted-foreground">
                    요청 내용 <span className="text-[var(--color-danger-500)]">*</span>
                  </div>
                  <RichTextEditor
                    value={form.description}
                    onChange={(doc) => handleChange("description", doc)}
                    onError={setError}
                    placeholder="문제 상황이나 요청 사항을 자세히 작성해주세요. 사진도 본문에 바로 붙여넣기 가능합니다."
                    minHeight="320px"
                  />
                </div>

                {/* AI 본문 다듬기 — 맞춤법/기술 용어/구체화는 본문을 그 결과로 바로 덮어쓴다.
                    AI가 꺼져 있으면 실패가 뻔하므로 버튼 자체를 숨긴다. */}
                {!aiUnavailable && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleTransform("spellcheck")}
                      disabled={transformLoading !== null || isEmptyDoc(form.description)}
                    >
                      <RiCheckDoubleLine data-icon="inline-start" />
                      {transformLoading === "spellcheck" ? "검사 중..." : "맞춤법 검사"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleTransform("it_terms")}
                      disabled={transformLoading !== null || isEmptyDoc(form.description)}
                    >
                      <RiCodeSSlashLine data-icon="inline-start" />
                      {transformLoading === "it_terms" ? "변환 중..." : "기술 용어로 변환"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleTransform("concretize")}
                      disabled={transformLoading !== null || isEmptyDoc(form.description)}
                    >
                      <RiQuillPenLine data-icon="inline-start" />
                      {transformLoading === "concretize" ? "구체화 중..." : "내용 구체화"}
                    </Button>
                  </div>
                )}

                {/* AI 분석 버튼 */}
                {error && (
                  <div
                    className="rounded-xl border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
                  >
                    {error}
                  </div>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleAiClassify}
                  disabled={aiLoading || isEmptyDoc(form.description) || !form.project_id}
                  className="h-auto w-full gap-3 rounded-xl py-4 text-lg font-semibold normal-case tracking-normal text-white hover:scale-[1.02] hover:bg-transparent hover:text-white hover:opacity-80 active:scale-[0.98] disabled:opacity-40 bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
                >
                  {activePreset || aiUnavailable ? null : <RiSparklingLine className="w-5 h-5" />}
                  {activePreset
                    ? "검토하기"
                    : aiUnavailable
                      ? "직접 입력하기"
                      : aiLoading
                        ? "AI 분석 중..."
                        : "AI 분석 후 검토하기"}
                  <RiArrowRightLine className="w-5 h-5" />
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  {activePreset
                    ? "프리셋에서 설정된 카테고리·유형·제목이 그대로 적용됩니다. 다음 단계에서 수정 가능합니다."
                    : aiUnavailable
                      ? "AI 기능이 꺼져 있어요. 다음 단계에서 제목·유형·카테고리를 직접 입력해주세요."
                      : "AI가 요청 유형·제목·카테고리를 자동으로 분류합니다. 다음 단계에서 수정 가능합니다."}
                </p>
              </div>
            )}

            {currentStep === "reopen_list" && (
              <div className="space-y-8">
                <div className="space-y-2">
                  <h2 className="text-4xl font-bold text-foreground">
                    이전 요청 재요청
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    완료 또는 사업검토된 요청 중 재요청할 항목을 선택하세요
                  </p>
                </div>
                {!completedLoading && completedTickets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 justify-end">
                    <Select
                      value={reopenCategoryFilter === "" ? "__all__" : String(reopenCategoryFilter)}
                      onValueChange={(v) => setReopenCategoryFilter(!v || v === "__all__" ? "" : Number(v))}
                    >
                      <SelectTrigger className="px-4 h-10 rounded-lg border text-sm bg-card min-w-[140px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all__">카테고리 전체</SelectItem>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.name ?? String(c.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="text"
                      placeholder="제목 검색..."
                      value={reopenSearchQuery}
                      onChange={(e) => setReopenSearchQuery(e.target.value)}
                      className="w-[240px]"
                    />
                  </div>
                )}
                {completedLoading && (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    목록을 불러오는 중...
                  </div>
                )}
                {!completedLoading && completedTickets.length === 0 && (
                  <div
                    className="rounded-2xl border border-dashed py-12 text-center border-border text-muted-foreground"
                  >
                    재요청할 수 있는 완료/사업검토 요청이 없습니다.
                  </div>
                )}
                {!completedLoading && completedTickets.length > 0 && (
                  <>
                    <div className="grid grid-cols-1 gap-3 max-h-[360px] overflow-y-auto pr-1">
                      {completedTickets
                        .filter((t) => {
                          if (reopenCategoryFilter !== "" && t.category_ids?.indexOf(reopenCategoryFilter) === -1 && t.category_id !== reopenCategoryFilter) return false;
                          if (reopenSearchQuery && !t.title.toLowerCase().includes(reopenSearchQuery.toLowerCase())) return false;
                          return true;
                        })
                        .map((t) => {
                          const isSelected = selectedTicketId === t.id;
                          return (
                            <div
                              key={t.id}
                              className={`group p-4 rounded-xl border-2 transition-all text-left flex items-center justify-between ${isSelected ? "border-[var(--color-primary-500)]" : "border-border"} ${isSelected ? "bg-[var(--bg-selected)]" : "bg-[transparent]"}`}
                            >
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setSelectedTicketId((prev) => (prev === t.id ? null : t.id))}
                                className="h-auto flex-1 justify-start gap-3 rounded-lg text-left normal-case min-w-0 hover:bg-transparent"
                              >
                                {isSelected && (
                                  <RiCheckboxCircleLine className="w-5 h-5 shrink-0 text-[var(--color-primary-600)]" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium truncate text-foreground">
                                    {t.title}
                                  </div>
                                  <div className="text-xs mt-1 text-muted-foreground">
                                    작성일시: {formatDate(t.created_at)}
                                  </div>
                                </div>
                              </Button>
                              <div className="flex items-center gap-2 shrink-0">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setReopenViewBodyTicketId(t.id);
                                  }}
                                  className="gap-1.5 rounded-lg normal-case"
                                >
                                  <RiEyeLine data-icon="inline-start" />
                                  요청보기
                                </Button>
                                <RiArrowRightSLine className="w-5 h-5 shrink-0 text-muted-foreground" />
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </>
                )}

                {/* 요청보기 팝업 */}
                {(() => {
                  const t = completedTickets.find((x) => x.id === reopenViewBodyTicketId);
                  return (
                    <Dialog
                      open={reopenViewBodyTicketId != null}
                      onOpenChange={(open) => !open && setReopenViewBodyTicketId(null)}
                    >
                      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col overflow-hidden p-0 gap-0">
                        <DialogHeader className="p-4 border-b border-border">
                          <DialogTitle>이전 요청 본문</DialogTitle>
                        </DialogHeader>
                        <div className="p-4 overflow-y-auto flex-1">
                          {t && (
                            <>
                              <p className="text-sm font-medium mb-2 text-muted-foreground">
                                {t.title}
                              </p>
                              <div className="prose max-w-none text-sm overflow-hidden text-foreground">
                                {t.description ? <RichTextViewer value={t.description} /> : <p>-</p>}
                              </div>
                            </>
                          )}
                        </div>
                      </DialogContent>
                    </Dialog>
                  );
                })()}
              </div>
            )}

            {currentStep === "reopen_description" && selectedTicketId != null && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <h2 className="text-4xl font-bold text-foreground">
                    재요청 사유
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    재요청하는 이유와 상황을 작성해주세요. 내용을 작성하면 AI가 이전 요청을 참고하여 제목·유형·카테고리를 자동으로 분류해드립니다.
                  </p>
                </div>
                <div className="space-y-3">
                  {reopenCategoryTemplates.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold mb-1 text-muted-foreground">
                        양식 선택 (선택사항)
                      </div>
                      <Select
                        value={selectedReopenTemplateId === "" ? "__none__" : String(selectedReopenTemplateId)}
                        onValueChange={(v) => applyReopenTemplate(!v || v === "__none__" ? "" : Number(v))}
                        disabled={reopenTemplatesLoading}
                      >
                        <SelectTrigger className="w-full md:w-auto min-w-[240px] border px-3 h-10 rounded-lg bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">직접 작성</SelectItem>
                          {reopenCategoryTemplates.map((tpl) => (
                            <SelectItem key={tpl.id} value={String(tpl.id)}>
                              {tpl.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <RichTextEditor
                    value={reopenDescription}
                    onChange={setReopenDescription}
                    onError={setError}
                    placeholder="예: 동일한 문제가 다시 발생했습니다. 이번에는..."
                    minHeight="280px"
                  />
                </div>

                {error && (
                  <div
                    className="rounded-xl border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
                  >
                    {error}
                  </div>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleReopenAiClassify}
                  disabled={reopenAiLoading || isEmptyDoc(reopenDescription)}
                  className="h-auto w-full gap-3 rounded-xl py-4 text-lg font-semibold normal-case tracking-normal text-white hover:scale-[1.02] hover:bg-transparent hover:text-white hover:opacity-80 active:scale-[0.98] disabled:opacity-40 bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
                >
                  {aiUnavailable ? null : <RiSparklingLine className="w-5 h-5" />}
                  {aiUnavailable ? "직접 입력하기" : reopenAiLoading ? "AI 분석 중..." : "AI 분석 후 검토하기"}
                  <RiArrowRightLine className="w-5 h-5" />
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  {aiUnavailable
                    ? "AI 기능이 꺼져 있어요. 다음 단계에서 제목·유형·카테고리를 직접 입력해주세요."
                    : "AI가 선택한 이전 요청을 참고하여 제목·요청 유형·카테고리를 자동으로 분류합니다. 다음 단계에서 수정 가능합니다."}
                </p>
              </div>
            )}

            {currentStep === "reopen_review" && selectedTicketId != null && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <div
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium bg-[var(--bg-selected)] text-[var(--text-on-selected)]"
                  >
                    {reopenAiSuggestion && <RiSparklingLine className="w-4 h-4" />}
                    {reopenAiSuggestion
                      ? "AI 분류 완료 — 내용을 확인하고 수정하세요"
                      : "제목·유형·카테고리를 직접 입력해주세요"}
                  </div>
                  <h2 className="text-4xl font-bold text-foreground">
                    재요청 내용 확인
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {reopenAiSuggestion
                      ? "AI가 이전 요청을 참고하여 분류한 결과입니다. 필요시 수정 후 제출하세요."
                      : "아래 항목을 직접 입력한 뒤 제출하세요."}
                  </p>
                </div>

                <div
                  className="border-t border-b py-6 space-y-5 border-border"
                >
                  {/* 제목 */}
                  <Field className="gap-1.5">
                    <FieldLabel>제목</FieldLabel>
                    <Input
                      className="rounded-xl px-4 py-3 text-sm font-medium bg-transparent"
                      value={reopenTitle}
                      onChange={(e) => setReopenTitle(e.target.value)}
                      maxLength={MAX_TICKET_TITLE_LENGTH}
                    />
                    <div className="text-right text-xs text-muted-foreground">
                      {reopenTitle.length}/{MAX_TICKET_TITLE_LENGTH}
                    </div>
                  </Field>

                  <div className="h-px bg-[var(--border-subtle)]" />

                  {/* 요청 유형 */}
                  <div className="space-y-2">
                    <FieldLabel>요청 유형</FieldLabel>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {workTypeOptions.map((opt) => {
                        const Icon = opt.icon;
                        const isSelected = reopenWorkType === opt.value;
                        return (
                          <Button
                            key={opt.value}
                            type="button"
                            variant="ghost"
                            onClick={() => setReopenWorkType(opt.value)}
                            className={cn(
                              "h-auto justify-start gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-medium normal-case",
                              isSelected
                                ? "border-[var(--color-primary-500)] bg-[var(--bg-selected)] text-[var(--text-on-selected)] hover:bg-[var(--bg-selected)]"
                                : "border-border bg-muted text-muted-foreground hover:bg-muted"
                            )}
                          >
                            {isSelected && <RiCheckboxCircleLine className="w-4 h-4 shrink-0" />}
                            <Icon className="w-4 h-4 shrink-0" />
                            {opt.label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px bg-[var(--border-subtle)]" />

                  {/* 카테고리 */}
                  <div className="space-y-2">
                    <FieldLabel>카테고리</FieldLabel>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {sortedCategories.map((cat) => {
                        const isSelected = reopenCategoryIds.includes(cat.id);
                        return (
                          <Button
                            key={cat.id}
                            type="button"
                            variant="ghost"
                            onClick={() => toggleReopenCategory(cat.id)}
                            className={cn(
                              "h-auto justify-start gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-medium normal-case",
                              isSelected
                                ? "border-[var(--color-primary-500)] bg-[var(--bg-selected)] text-[var(--text-on-selected)] hover:bg-[var(--bg-selected)]"
                                : "border-border bg-muted text-muted-foreground hover:bg-muted"
                            )}
                          >
                            {isSelected && <RiCheckboxCircleLine className="w-4 h-4 shrink-0" />}
                            {cat.name}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px bg-[var(--border-subtle)]" />

                  {/* 재요청 사유 */}
                  <div>
                    <p className="text-sm font-medium mb-2 text-muted-foreground">
                      재요청 사유
                    </p>
                    <div className="text-sm prose max-w-none overflow-hidden text-foreground">
                      {isEmptyDoc(reopenDescription) ? (
                        <p>-</p>
                      ) : (
                        <RichTextViewer value={reopenDescription} />
                      )}
                    </div>
                  </div>
                </div>
                {error && (
                  <div
                    className="rounded-xl border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
                  >
                    {error}
                  </div>
                )}
                <Button
                  variant="ghost"
                  onClick={handleReopenSubmit}
                  disabled={reopenTicket.isPending || !canProceed()}
                  className="h-auto w-full rounded-xl py-4 text-lg font-semibold normal-case tracking-normal text-white hover:scale-[1.02] hover:bg-transparent hover:text-white hover:opacity-80 active:scale-[0.98] disabled:opacity-50 bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
                >
                  {reopenTicket.isPending ? "제출 중..." : "재요청 제출하기"}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  제출 후에는 수정이 불가능합니다.
                </p>
              </div>
            )}

            {currentStep === "review" && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium bg-[var(--bg-selected)] text-[var(--text-on-selected)]">
                    {activePreset ? (
                      <RiRocketLine className="w-4 h-4" />
                    ) : aiSuggestion ? (
                      <RiSparklingLine className="w-4 h-4" />
                    ) : null}
                    {activePreset
                      ? `프리셋 적용 — ${activePreset.name}`
                      : aiSuggestion
                        ? "AI 분류 완료 — 내용을 확인하고 수정하세요"
                        : "제목·유형·카테고리를 직접 입력해주세요"}
                  </div>
                  <h2 className="text-4xl font-bold text-foreground">
                    요청 내용 확인
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {activePreset
                      ? "프리셋 설정 값을 확인하고 필요시 수정 후 제출하세요."
                      : aiSuggestion
                        ? "AI가 분류한 결과를 확인하고 필요시 수정 후 제출하세요."
                        : "아래 항목을 직접 입력한 뒤 제출하세요."}
                  </p>
                </div>

                <div
                  className="border-t border-b py-6 space-y-5 border-border"
                >
                  {/* 제목 */}
                  <Field className="gap-1.5">
                    <FieldLabel>제목</FieldLabel>
                    <Input
                      className="rounded-xl px-4 py-3 text-sm font-medium bg-transparent"
                      value={form.title}
                      onChange={(e) => handleChange("title", e.target.value)}
                      maxLength={MAX_TICKET_TITLE_LENGTH}
                    />
                    <div className="text-right text-xs text-muted-foreground">
                      {form.title.length}/{MAX_TICKET_TITLE_LENGTH}
                    </div>
                  </Field>

                  <div className="h-px bg-[var(--border-subtle)]" />

                  {/* 요청 유형 */}
                  <div className="space-y-2">
                    <FieldLabel>요청 유형</FieldLabel>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {workTypeOptions.map((opt) => {
                        const Icon = opt.icon;
                        const isSelected = form.work_type === opt.value;
                        return (
                          <Button
                            key={opt.value}
                            type="button"
                            variant="ghost"
                            onClick={() => handleChange("work_type", opt.value)}
                            className={cn(
                              "h-auto justify-start gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-medium normal-case",
                              isSelected
                                ? "border-[var(--color-primary-500)] bg-[var(--bg-selected)] text-[var(--text-on-selected)] hover:bg-[var(--bg-selected)]"
                                : "border-border bg-muted text-muted-foreground hover:bg-muted"
                            )}
                          >
                            {isSelected && <RiCheckboxCircleLine className="w-4 h-4 shrink-0" />}
                            <Icon className="w-4 h-4 shrink-0" />
                            {opt.label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px bg-[var(--border-subtle)]" />

                  {/* 카테고리 */}
                  <div className="space-y-2">
                    <FieldLabel>카테고리</FieldLabel>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {sortedCategories.map((cat) => {
                        const isSelected = form.category_ids.includes(cat.id);
                        return (
                          <Button
                            key={cat.id}
                            type="button"
                            variant="ghost"
                            onClick={() => toggleCategory(cat.id)}
                            className={cn(
                              "h-auto justify-start gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-medium normal-case",
                              isSelected
                                ? "border-[var(--color-primary-500)] bg-[var(--bg-selected)] text-[var(--text-on-selected)] hover:bg-[var(--bg-selected)]"
                                : "border-border bg-muted text-muted-foreground hover:bg-muted"
                            )}
                          >
                            {isSelected && <RiCheckboxCircleLine className="w-4 h-4 shrink-0" />}
                            {cat.name}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  {project && (
                    <>
                      <div className="h-px bg-[var(--border-subtle)]" />
                      <div className="space-y-1">
                        <FieldLabel>프로젝트</FieldLabel>
                        <p className="text-sm font-semibold text-foreground">{project.name}</p>
                      </div>
                    </>
                  )}

                </div>

                {error && (
                  <div
                    className="rounded-xl border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
                  >
                    {error}
                  </div>
                )}

                <Button
                  variant="ghost"
                  onClick={handleSubmit}
                  disabled={createTicket.isPending || !canProceed()}
                  className="h-auto w-full rounded-xl py-4 text-lg font-semibold normal-case tracking-normal text-white hover:scale-[1.02] hover:bg-transparent hover:text-white hover:opacity-80 active:scale-[0.98] disabled:opacity-50 bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
                >
                  {createTicket.isPending ? "제출 중..." : "요청 제출하기"}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  제출 후에는 수정이 불가능합니다.
                </p>
              </div>
            )}
          </div>

          {/* Navigation Buttons */}
          {(currentStep !== "welcome" || currentStep.startsWith("reopen")) && (
            <div className="flex items-center justify-between mt-12 gap-4">
              <Button
                variant="outline"
                onClick={prevStep}
                className="h-auto gap-2 rounded-xl px-6 py-3 font-medium normal-case tracking-normal bg-card text-muted-foreground"
              >
                <RiArrowLeftLine data-icon="inline-start" />
                이전
              </Button>

              {currentStep !== "review" &&
                currentStep !== "reopen_review" &&
                currentStep !== "description" &&
                currentStep !== "reopen_description" && (
                <Button
                  variant="ghost"
                  onClick={nextStep}
                  disabled={!canProceed()}
                  className="h-auto gap-2 rounded-xl px-6 py-3 font-medium normal-case tracking-normal text-white hover:bg-transparent hover:text-white hover:opacity-80 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
                >
                  다음
                  <RiArrowRightLine data-icon="inline-end" />
                </Button>
              )}
            </div>
          )}

        </div>
      </div>

      <Dialog open={!!activePopup} onOpenChange={(open) => !open && closeActivePopup()}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-3xl md:max-w-5xl lg:max-w-6xl max-h-[85vh] flex flex-col overflow-hidden p-0 gap-0">
          {activePopup && (
            <>
              <DialogHeader className="px-6 py-5 border-b border-border bg-muted/40">
                <div className="flex items-start gap-3 pr-8">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-100)] text-[var(--color-primary-600)]">
                    <RiMegaphoneLine className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">공지</Badge>
                      {popupNotices.length > 1 && (
                        <span className="text-xs text-muted-foreground">
                          {popupIndex + 1} / {popupNotices.length}
                        </span>
                      )}
                    </div>
                    <DialogTitle className="text-lg font-bold leading-snug text-foreground">
                      {activePopup.title}
                    </DialogTitle>
                  </div>
                </div>
              </DialogHeader>
              <div className="px-6 py-5 max-h-[52vh] overflow-y-auto prose max-w-none">
                <RichTextViewer value={activePopup.body} />
              </div>
              <DialogFooter className="px-6 py-4 border-t border-border bg-muted/20 sm:justify-between">
                <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                  <Checkbox
                    checked={hideTodayChecked}
                    onCheckedChange={(checked) => setHideTodayChecked(checked === true)}
                  />
                  오늘 하루 보지 않기
                </label>
                <Button onClick={closeActivePopup}>
                  {popupIndex < popupNotices.length - 1 ? "다음 공지 보기" : "닫기"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
