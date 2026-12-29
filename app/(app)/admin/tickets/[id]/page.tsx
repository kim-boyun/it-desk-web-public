"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { api, apiForm } from "@/lib/api";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { useMarkNotificationsReadWhenViewingTicket } from "@/lib/use-notifications";
import { useSseInvalidate } from "@/lib/use-sse-invalidate";
import { useAiStatus } from "@/lib/use-ai-status";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { EMPTY_DOC, extractMedia, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import { downloadAttachment } from "@/lib/download-attachment";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { RiCustomerService2Fill, RiUserFill, RiFileTransferLine, RiFileCopyLine } from "@remixicon/react";

const RichTextViewer = dynamic(() => import("@/components/RichTextViewer"), { ssr: false });
const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

type Attachment = {
  id: number;
  key: string;
  filename: string;
  content_type: string;
  size: number;
  ticket_id: number | null;
  comment_id: number | null;
  reopen_id: number | null;
  uploaded_emp_no: string;
  created_at?: string | null;
};

type Comment = {
  id: number;
  ticket_id: number;
  reopen_id: number | null;
  author_emp_no: string;
  author?: UserSummary | null;
  title: string;
  body: RichTextDoc;
  created_at?: string;
};

type Event = {
  id: number;
  ticket_id: number;
  actor_emp_no: string;
  type: string;
  from_value: string | null;
  to_value: string | null;
  note: string | null;
  created_at?: string;
};

type Ticket = {
  id: number;
  title: string;
  description: RichTextDoc;
  status: string;
  category_id: number | null;
  category_ids?: number[] | null;
  work_type?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  requester?: UserSummary | null;
  requester_emp_no: string;
  assignee?: UserSummary | null;
  assignee_emp_no: string | null;
  assignee_emp_nos?: string[] | null;
  assignees?: UserSummary[];
  created_at: string;
  updated_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
  parent_ticket_id?: number | null;
};

type ParentTicketSummary = {
  id: number;
  title: string;
  description: RichTextDoc;
  status: string;
  created_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
};

type UserSummary = {
  emp_no: string;
  kor_name?: string | null;
  title?: string | null;
  department?: string | null;
  role?: string | null;
  email?: string | null;
  phoneno_room?: string | null;
};

type Reopen = {
  id: number;
  ticket_id: number;
  description: RichTextDoc;
  requester_emp_no: string;
  created_at: string;
};

type TicketDetail = {
  ticket: Ticket;
  comments: Comment[];
  events: Event[];
  attachments: Attachment[];
  reopens: Reopen[];
  parent_ticket_summary?: ParentTicketSummary | null;
  parent_ticket_events?: Event[] | null;
  parent_ticket_comments?: Comment[] | null;
};

type BodyTabId = "initial" | number | "parent";
type MainTabId = "content" | "attachments" | "history";

const WORK_TYPE_OPTIONS = [
  { value: "incident", label: "장애" },
  { value: "request", label: "요청" },
  { value: "change", label: "변경" },
  { value: "permission", label: "권한" },
  { value: "security", label: "보안" },
  { value: "inquiry", label: "문의" },
];

const STATUS_OPTIONS = [
  { value: "open", label: "대기" },
  { value: "in_progress", label: "진행" },
  { value: "resolved", label: "완료" },
  { value: "closed", label: "사업 검토" },
];

const UNSAVED_MESSAGE =
  "페이지를 나가면 변경사항이 저장되지 않습니다.\n그래도 이동하시겠습니까?";

type BadgeVariant = "default" | "primary" | "success" | "warning" | "danger" | "info" | "neutral";

function statusMeta(status: string): { label: string; variant: BadgeVariant } {
  const s = status.toLowerCase();
  if (["open", "new", "pending"].includes(s)) {
    return { label: "대기", variant: "info" };
  }
  if (["in_progress", "processing", "assigned"].includes(s)) {
    return { label: "진행", variant: "warning" };
  }
  if (s === "resolved") {
    return { label: "완료", variant: "success" };
  }
  if (s === "closed") {
    return { label: "사업 검토", variant: "neutral" };
  }
  return { label: status, variant: "default" };
}

function workTypeLabel(value?: string | null) {
  if (!value) return "-";
  const map: Record<string, string> = {
    incident: "장애",
    request: "요청",
    change: "변경",
    permission: "권한",
    security: "보안",
    inquiry: "문의",
    // Legacy values
    other: "문의",
    maintenance: "문의",
    project: "문의",
  };
  return map[value] ?? value;
}

function textToRichTextDoc(text: string): RichTextDoc {
  const paragraphs = text.split(/\n+/).filter(Boolean);
  if (paragraphs.length === 0) return EMPTY_DOC;
  return paragraphs.map((p) => ({
    type: "paragraph",
    content: [{ type: "text", text: p, styles: {} }],
  }));
}

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(value >= 10 || i === 0 ? 0 : 1)} ${sizes[i]}`;
}

function formatExtension(phoneno_room?: string | null): string {
  return phoneno_room || "-";
}

function formatUser(user?: UserSummary | null, fallbackEmpNo?: string | null, emptyLabel = "-") {
  if (!user) return fallbackEmpNo || emptyLabel;
  const parts = [user.kor_name, user.department].filter(Boolean);
  if (parts.length) return parts.join(" / ");
  return user.emp_no || fallbackEmpNo || emptyLabel;
}

function formatCategoryList(ids: number[] | null | undefined, map: Record<number, string>) {
  if (!ids || ids.length === 0) return "-";
  return ids.map((id) => map[id] ?? String(id)).join(", ");
}

function InfoBlock({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div>
      <div
        className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        {label}
      </div>
      <div
        className="text-sm mt-1.5 break-words text-foreground"
      >
        {value ?? "-"}
      </div>
    </div>
  );
}

function formatDate(v?: string | null) {
  if (!v) return "-";
  const hasTimezone = /([zZ]|[+\-]\d{2}:\d{2})$/.test(v);
  const d = new Date(hasTimezone ? v : `${v}Z`);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

// 채팅 메시지 이름 왼쪽의 원형 아이콘: 요청자/담당자를 색·아이콘으로 구분
function RoleAvatar({ isRequester }: { isRequester: boolean }) {
  const Icon = isRequester ? RiUserFill : RiCustomerService2Fill;
  return (
    <span
      className={`inline-flex items-center justify-center w-9 h-9 rounded-full flex-shrink-0 ${
        isRequester
          ? "bg-muted text-muted-foreground"
          : "bg-[var(--color-primary-100)] text-[var(--color-primary-700)]"
      }`}
    >
      <Icon className="w-5 h-5" />
    </span>
  );
}

function eventLabel(type: string) {
  const map: Record<string, string> = {
    ticket_created: "요청 접수",
    status_changed: "상태 변경",
    assignee_assigned: "담당자 지정",
    assignee_changed: "담당자 변경",
    admin_meta_updated: "분류 변경",
    requester_updated: "요청 수정",
    reopened: "재요청 접수",
  };
  return map[type] ?? type;
}

function parseEditNote(note?: string | null): { summary: string; before?: any } | null {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note);
    if (parsed && typeof parsed === "object") {
      return {
        summary: typeof parsed.summary === "string" ? parsed.summary : "-",
        before: parsed.before,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export default function AdminTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const confirm = useConfirm();
  const { categories, map: categoryMap } = useTicketCategories();
  const rawId = params?.id;
  const ticketId = typeof rawId === "string" ? Number(rawId) : NaN;
  const isTicketIdValid = Number.isSafeInteger(ticketId) && ticketId > 0;
  const isStaff = me.role === "admin";
  useMarkNotificationsReadWhenViewingTicket(isTicketIdValid ? ticketId : undefined);

  const [status, setStatus] = useState("open");
  const [openEventId, setOpenEventId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<MainTabId>("content");
  const [assigneeEmpNos, setAssigneeEmpNos] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [workType, setWorkType] = useState<string>("");
  const [commentBody, setCommentBody] = useState<RichTextDoc>(EMPTY_DOC);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [adminMetaError, setAdminMetaError] = useState<string | null>(null);
  const [isEditingAssignees, setIsEditingAssignees] = useState(false);
  const [isEditingCategories, setIsEditingCategories] = useState(false);
  const [isEditingWorkType, setIsEditingWorkType] = useState(false);
  const [bodyTab, setBodyTab] = useState<BodyTabId>("initial");
  const [maintenanceSummaryOpen, setMaintenanceSummaryOpen] = useState(false);
  const [maintenanceSummaryText, setMaintenanceSummaryText] = useState("");
  const commentsEndRef = useRef<HTMLDivElement | null>(null);
  const replyBlockRef = useRef<HTMLDivElement | null>(null);
  const { data: aiStatus } = useAiStatus();
  const aiUnavailable = aiStatus != null && !aiStatus.ai_available;

  const hasUnsavedComment = !isEmptyDoc(commentBody);
  useUnsavedChangesWarning(hasUnsavedComment);

  // 답변 에디터가 줄바꿈으로 커지면 대화 스크롤 영역이 그만큼 줄어들어 최근 메시지가 에디터 뒤로
  // 가려진다 — 답변창 높이가 실제로 바뀔 때마다 대화 영역을 최하단으로 다시 스크롤해 따라오게 한다.
  useEffect(() => {
    const el = replyBlockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let skipFirst = true;
    const observer = new ResizeObserver(() => {
      if (skipFirst) {
        skipFirst = false;
        return;
      }
      commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const goBackWithFallback = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.replace("/admin/tickets");
  };

  useEffect(() => {
    if (!isStaff) {
      router.replace("/home");
    }
  }, [isStaff, router]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-ticket-detail", ticketId],
    queryFn: () => api<TicketDetail>(`/tickets/${ticketId}/detail?scope=all`),
    enabled: isStaff && isTicketIdValid,
  });

  // 상대방 답변을 새로고침 없이 반영 — 답변 입력 중인 commentBody는 별도 state라 재조회로 지워지지 않음.
  // 폴링 대신 SSE로 실제 댓글 생성 시점에만 재조회한다.
  useSseInvalidate(`/events/tickets/${ticketId}`, ["admin-ticket-detail", ticketId], isStaff && isTicketIdValid);

  const { data: adminUsers = [] } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => api<UserSummary[]>("/admin/users"),
    staleTime: 30_000,
    enabled: isStaff,
  });

  const staffOptions = useMemo(() => adminUsers.filter((u) => u.role === "admin"), [adminUsers]);

  useEffect(() => {
    if (!data?.ticket) return;
    if (isEditingAssignees || isEditingCategories || isEditingWorkType) return;
    const t = data.ticket;
    setStatus(t.status);
    const nextAssignees =
      t.assignee_emp_nos && t.assignee_emp_nos.length > 0
        ? t.assignee_emp_nos
        : t.assignee_emp_no
          ? [t.assignee_emp_no]
          : [];
    const nextCategories =
      t.category_ids && t.category_ids.length > 0
        ? t.category_ids
        : t.category_id
          ? [t.category_id]
          : [];
    setAssigneeEmpNos(nextAssignees);
    setCategoryIds(nextCategories);
    setWorkType(t.work_type ?? "");
  }, [data?.ticket, isEditingAssignees, isEditingCategories, isEditingWorkType]);

  const downloadAttachmentM = useMutation({
    mutationFn: (attachmentId: number) => downloadAttachment(attachmentId),
  });

  const updateStatusM = useMutation({
    mutationFn: (newStatus?: string) =>
      api(`/tickets/${ticketId}/status`, {
        method: "PATCH",
        body: { status: newStatus ?? status },
      }),
    onError: () => {
      // 저장 실패 시 드롭다운을 서버 상태로 되돌린다(실패했는데 바뀐 상태로 보이지 않도록)
      if (data?.ticket) setStatus(data.ticket.status);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", ticketId] });
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
  });


  const updateAssigneesM = useMutation({
    mutationFn: (nextEmpNos: string[]) =>
      api(`/tickets/${ticketId}/assignees`, {
        method: "PATCH",
        body: { assignee_emp_nos: nextEmpNos },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", ticketId] });
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
  });

  const updateMetaM = useMutation({
    mutationFn: (payload: { category_ids?: number[] | null; work_type?: string | null }) =>
      api(`/tickets/${ticketId}/admin-meta`, {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: () => {
      setAdminMetaError(null);
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", ticketId] });
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
    onError: (err: unknown) => {
      setAdminMetaError((err as { message?: string })?.message ?? "저장에 실패했습니다.");
    },
  });

  const deleteM = useMutation({
    mutationFn: () =>
      api(`/tickets/${ticketId}/admin`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
      router.replace("/admin/tickets");
    },
  });

  const replyAndResolveM = useMutation({
    mutationFn: async () => {
      // Answer text and attachments are sent as one multipart request so the
      // backend commits the comment, status change, and files together —
      // either all of it lands or none of it does.
      const fd = new FormData();
      fd.append("title", "답변");
      fd.append("body", JSON.stringify(commentBody));
      if (currentReopenId) fd.append("reopen_id", String(currentReopenId));

      return apiForm<{ comment_id: number }>(`/tickets/${ticketId}/reply-and-resolve`, fd);
    },
    onSuccess: () => {
      setCommentBody(EMPTY_DOC);
      setCommentError(null);
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", ticketId] });
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    },
    onError: (err: any) => {
      setCommentError(err?.message ?? "답변 등록에 실패했습니다.");
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", ticketId] });
    },
  });

  const aiDraftM = useMutation({
    mutationFn: (vars?: { comment_id?: number }) =>
      api<{ draft: string; similar_count: number }>("/ai/draft-reply", {
        method: "POST",
        body: { ticket_id: ticketId, comment_id: vars?.comment_id ?? null },
      }),
    onSuccess: (result) => {
      setCommentBody(textToRichTextDoc(result.draft));
      setCommentError(null);
    },
    onError: (err: any) => {
      setCommentError(err?.message ?? "AI 초안 생성에 실패했습니다.");
    },
  });

  // 작성 중인 답변이 있으면 AI 초안으로 덮어쓰기 전에 확인한다
  const requestAiDraft = async (vars: { comment_id?: number }) => {
    if (!isEmptyDoc(commentBody) && !(await confirm("작성 중인 답변이 AI 초안으로 바뀝니다. 계속할까요?"))) return;
    aiDraftM.mutate(vars);
  };

  const maintenanceSummaryM = useMutation({
    mutationFn: () =>
      api<{ summary: string }>("/ai/maintenance-summary", {
        method: "POST",
        body: { ticket_id: ticketId },
      }),
    onSuccess: (result) => {
      setMaintenanceSummaryText(result.summary);
      setMaintenanceSummaryOpen(true);
    },
    onError: (err: any) => {
      setCommentError(err?.message ?? "작업내용 정리 생성에 실패했습니다.");
    },
  });

  const createCommentM = useMutation({
    mutationFn: async () => {
      // Same atomic multipart approach as replyAndResolveM — see comment there.
      const fd = new FormData();
      fd.append("title", "답변");
      fd.append("body", JSON.stringify(commentBody));
      fd.append("notify_email", "true");
      if (currentReopenId) fd.append("reopen_id", String(currentReopenId));

      return apiForm<{ id: number }>(`/tickets/${ticketId}/comments`, fd);
    },
    onSuccess: () => {
      setCommentBody(EMPTY_DOC);
      setCommentError(null);
      qc.invalidateQueries({ queryKey: ["admin-ticket-detail", ticketId] });
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    },
    onError: (err: any) => {
      setCommentError(err?.message ?? "답변 등록에 실패했습니다.");
    },
  });

  const parentSummary = data?.parent_ticket_summary ?? null;
  const reopens = data?.reopens ?? [];
  const currentReopenId =
    bodyTab === "initial" || bodyTab === "parent" ? null : reopens[bodyTab]?.id ?? null;
  const bodyContent =
    parentSummary && bodyTab === "parent"
      ? parentSummary.description
      : bodyTab === "initial"
        ? data?.ticket?.description
        : typeof bodyTab === "number"
          ? reopens[bodyTab]?.description
          : data?.ticket?.description;
  const currentReopenCreatedAt =
    bodyTab === "initial" || bodyTab === "parent" ? null : reopens[bodyTab]?.created_at ?? null;

  // 처리현황은 이전요청 선택과 무관하게 항상 현재 요청 기준으로 고정
  const filteredEvents = useMemo(() => {
    const source = data?.events ?? [];
    return source.filter((e) =>
      ["ticket_created", "requester_updated", "assignee_assigned", "assignee_changed", "status_changed", "admin_meta_updated", "reopened"].includes(e.type)
    );
  }, [data?.events]);

  const commentsFiltered = useMemo(() => {
    if (parentSummary && bodyTab === "parent") return data?.parent_ticket_comments ?? [];
    if (!data?.comments) return [];
    if (parentSummary) return data.comments;
    if (reopens.length === 0) return data.comments;
    if (bodyTab === "initial") return data.comments.filter((c) => !c.reopen_id);
    return data.comments.filter((c) => c.reopen_id === currentReopenId);
  }, [data?.comments, data?.parent_ticket_comments, bodyTab, currentReopenId, reopens.length, parentSummary]);

  // 첨부파일 탭: 이 티켓 자체(최초 요청 + 모든 재요청 라운드 + 모든 답변)에서 쓰인 이미지/파일을
  // 전부 모아서 보여준다 — 부모(이전 요청) 티켓은 별개의 티켓이라 제외. 라운드(bodyTab)와 무관하게
  // 항상 전체를 보여준다.
  const mediaItems = useMemo(() => {
    const docs: (RichTextDoc | null | undefined)[] = [
      data?.ticket?.description,
      ...(data?.reopens ?? []).map((r) => r.description),
      ...(data?.comments ?? []).map((c) => c.body),
    ];
    const images: { url: string; name?: string }[] = [];
    const files: { attachmentId: string; filename: string; size: number; contentType: string }[] = [];
    for (const doc of docs) {
      const extracted = extractMedia(doc);
      images.push(...extracted.images);
      files.push(...extracted.files);
    }
    return { images, files };
  }, [data?.ticket?.description, data?.reopens, data?.comments]);

  // 완료일: API의 resolved_at(완료) 또는 closed_at(사업검토)
  const completedAt = useMemo(() => {
    const t = data?.ticket;
    if (!t) return null;
    if (t.status === "resolved" && t.resolved_at) return t.resolved_at;
    if (t.status === "closed" && t.closed_at) return t.closed_at;
    return null;
  }, [data?.ticket?.status, data?.ticket?.resolved_at, data?.ticket?.closed_at]);

  // 제목 표시: 재요청건(부모 참조)이면 이전 요청 탭에서 부모 제목, 그 외는 기존 로직
  const displayTitle = useMemo(() => {
    if (parentSummary && bodyTab === "parent") return parentSummary.title;
    const title = data?.ticket?.title ?? "";
    const baseTitle = title.replace(/^\[재요청\]\s*/, "");
    if (bodyTab === "initial") return baseTitle;
    return `[재요청] ${baseTitle}`;
  }, [data?.ticket?.title, bodyTab, parentSummary]);

  if (!isTicketIdValid) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm text-muted-foreground">
          잘못된 요청 ID입니다.
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm text-muted-foreground">
          요청을 불러오는 중...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm text-[var(--color-danger-600)]">
          오류: {(error as any).message}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm text-muted-foreground">
          요청이 없습니다.
        </div>
      </div>
    );
  }

  const t = data.ticket;
  if (!t) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm text-muted-foreground">
          요청을 찾을 수 없습니다.
        </div>
      </div>
    );
  }
  const displayStatus = bodyTab === "parent" ? (parentSummary?.status ?? t.status) : status;
  const statusInfo = statusMeta(displayStatus);

  // 데스크톱(에디터 우측하단에 붙는 컴팩트 버튼)과 모바일(에디터 아래 별도 줄) 두 레이아웃에서
  // 공유하는 답변 액션 버튼들 — onClick 로직 중복을 피하려고 한 번만 정의해 재사용한다.
  const replyActionButtons = (
    <>
      {(status === "in_progress" || status === "open") && (
        <Button
          variant="ghost"
          size="sm"
          className="rounded-lg text-sm font-medium normal-case text-white hover:bg-orange-600 hover:text-white bg-orange-600 disabled:opacity-60"
          disabled={replyAndResolveM.isPending || createCommentM.isPending || isEmptyDoc(commentBody)}
          onClick={() => {
            setCommentError(null);
            if (isEmptyDoc(commentBody)) {
              setCommentError("답변 내용을 입력하세요.");
              return;
            }
            replyAndResolveM.mutate();
          }}
        >
          {replyAndResolveM.isPending ? "처리 중..." : "답변하고 완료"}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="rounded-lg text-sm font-medium normal-case text-white hover:bg-[var(--color-primary-600)] hover:text-white bg-[var(--color-primary-600)] disabled:opacity-60"
        disabled={createCommentM.isPending || replyAndResolveM.isPending || isEmptyDoc(commentBody)}
        onClick={() => {
          setCommentError(null);
          if (isEmptyDoc(commentBody)) {
            setCommentError("답변 내용을 입력하세요.");
            return;
          }
          createCommentM.mutate();
        }}
      >
        {createCommentM.isPending ? "등록 중..." : "등록"}
      </Button>
    </>
  );

  return (
    <>
      <div className="space-y-6 animate-fadeIn min-w-0 overflow-x-hidden lg:h-[calc(100vh-119px)] lg:overflow-hidden">
        <div className="flex flex-col lg:flex-row items-stretch lg:h-full lg:min-h-0">
          {/* 좌측: 요청자 프로필 + 담당자 등 정보를 표 없이 세로로 나열 (lg+: 화면에 고정, 자체 스크롤 없음) */}
          <div className="w-full lg:w-[300px] lg:shrink-0 lg:h-full lg:overflow-y-auto px-4 py-6 space-y-7">
            <div className="pb-5 border-b border-border">
              <div className="text-lg font-semibold break-words text-foreground">
                {t.requester?.kor_name || t.requester_emp_no}
              </div>
              <div className="text-sm mt-1 text-muted-foreground">
                {[t.requester?.department, t.requester?.title, t.requester?.phoneno_room ? formatExtension(t.requester.phoneno_room) : null].filter(Boolean).join(" / ")}
              </div>
              {t.requester?.email && (
                <div className="text-sm mt-0.5 break-words text-muted-foreground">
                  {t.requester.email}
                </div>
              )}
            </div>

            <InfoBlock
              label="담당자"
              value={
                <div className="space-y-2">
                  {!isEditingAssignees ? (
                    <div className="flex flex-col items-start gap-2">
                      {assigneeEmpNos.length === 0 ? (
                        <span
                          className="text-sm text-muted-foreground"
                        >
                          미배정
                        </span>
                      ) : (
                        <div className="space-y-1">
                          {staffOptions
                            .filter((u) => assigneeEmpNos.includes(u.emp_no))
                            .map((u) => (
                              <div key={u.emp_no} className="text-sm text-foreground">
                                {formatUser(u, u.emp_no)}
                              </div>
                            ))}
                        </div>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded text-xs normal-case text-[var(--color-primary-600)]"
                        onClick={() => setIsEditingAssignees(true)}
                      >
                        편집
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2">
                        {staffOptions.length === 0 && (
                          <span className="text-xs text-muted-foreground">
                            관리자 계정이 없습니다.
                          </span>
                        )}
                        {staffOptions.map((u) => {
                          const checked = assigneeEmpNos.includes(u.emp_no);
                          return (
                            <label key={u.emp_no} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => {
                                  const next = checked
                                    ? assigneeEmpNos.filter((empNo) => empNo !== u.emp_no)
                                    : [...assigneeEmpNos, u.emp_no];
                                  setAssigneeEmpNos(next);
                                }}
                              />
                              <span>{formatUser(u, u.emp_no)}</span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded text-xs normal-case text-white hover:bg-[var(--color-primary-700)] hover:text-white bg-[var(--color-primary-600)]"
                          onClick={() => {
                            updateAssigneesM.mutate(assigneeEmpNos, {
                              onSuccess: () => setIsEditingAssignees(false),
                            });
                          }}
                          disabled={updateAssigneesM.isPending}
                        >
                          {updateAssigneesM.isPending ? "저장 중..." : "완료"}
                        </Button>
                        {updateAssigneesM.isError && (
                          <div className="text-xs text-[var(--color-danger-600)]">
                            담당자 변경에 실패했습니다.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              }
            />
            <InfoBlock
              label="상태"
              value={
                bodyTab === "parent" ? (
                  <span className="text-sm text-foreground">
                    {statusInfo.label}
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={status}
                      onValueChange={(v) => {
                        if (!v) return;
                        setStatus(v);
                        updateStatusM.mutate(v);
                      }}
                    >
                      <SelectTrigger className="text-sm px-3 h-9 rounded-lg border bg-card min-w-[120px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {updateStatusM.isError && (
                      <span className="text-xs text-[var(--color-danger-600)]">
                        상태 변경에 실패했습니다.
                      </span>
                    )}
                  </div>
                )
              }
            />
            <InfoBlock label="프로젝트" value={t.project_name ?? "-"} />
            <InfoBlock
              label="카테고리"
              value={
                <div className="space-y-2">
                  {!isEditingCategories ? (
                    <div className="flex flex-col items-start gap-2">
                      {categoryIds.length === 0 ? (
                        <span
                          className="text-sm text-muted-foreground"
                        >
                          선택 안 함
                        </span>
                      ) : (
                        <div className="space-y-1">
                          {categories
                            .filter((c) => categoryIds.includes(c.id))
                            .map((c) => (
                              <div key={c.id} className="text-sm text-foreground">
                                {c.name}
                              </div>
                            ))}
                        </div>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded text-xs normal-case text-[var(--color-primary-600)]"
                        onClick={() => {
                          setAdminMetaError(null);
                          setIsEditingCategories(true);
                        }}
                      >
                        편집
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2">
                        {categories.length === 0 && (
                          <span className="text-xs text-muted-foreground">
                            카테고리가 없습니다.
                          </span>
                        )}
                        {categories.map((c) => {
                          const checked = categoryIds.includes(c.id);
                          return (
                            <label key={c.id} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => {
                                  setAdminMetaError(null);
                                  const next = checked
                                    ? categoryIds.filter((id) => id !== c.id)
                                    : [...categoryIds, c.id];
                                  setCategoryIds(next);
                                }}
                              />
                              <span>{c.name}</span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded text-xs normal-case text-white hover:bg-[var(--color-primary-700)] hover:text-white bg-[var(--color-primary-600)]"
                          onClick={() => {
                            if (categoryIds.length === 0) {
                              setAdminMetaError("카테고리를 하나 이상 선택해 주세요.");
                              return;
                            }
                            updateMetaM.mutate(
                              {
                                category_ids: categoryIds,
                                work_type: workType || null,
                              },
                              {
                                onSuccess: () => {
                                  setAdminMetaError(null);
                                  setIsEditingCategories(false);
                                },
                              },
                            );
                          }}
                          disabled={updateMetaM.isPending}
                        >
                          {updateMetaM.isPending ? "저장 중..." : "완료"}
                        </Button>
                      </div>
                      {adminMetaError && isEditingCategories && (
                        <div className="text-xs text-[var(--color-danger-600)]">
                          {adminMetaError}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              }
            />
            <InfoBlock
              label="작업 구분"
              value={
                <div className="space-y-2">
                  {!isEditingWorkType ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {!workType ? (
                        <span
                          className="text-sm text-muted-foreground"
                        >
                          선택 안 함
                        </span>
                      ) : (
                        <span className="text-sm text-foreground">
                          {workTypeLabel(workType)}
                        </span>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded text-xs normal-case text-[var(--color-primary-600)]"
                        onClick={() => {
                          setAdminMetaError(null);
                          setIsEditingWorkType(true);
                        }}
                      >
                        편집
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <RadioGroup
                        className="flex flex-col gap-2"
                        value={workType}
                        onValueChange={(v) => {
                          if (!v) return;
                          setAdminMetaError(null);
                          setWorkType(v);
                        }}
                      >
                        {WORK_TYPE_OPTIONS.map((o) => (
                          <label key={o.value} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                            <RadioGroupItem value={o.value} />
                            <span>{o.label}</span>
                          </label>
                        ))}
                      </RadioGroup>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded text-xs normal-case text-white hover:bg-[var(--color-primary-700)] hover:text-white bg-[var(--color-primary-600)]"
                          onClick={() => {
                            if (categoryIds.length === 0) {
                              setAdminMetaError("카테고리를 하나 이상 선택해 주세요.");
                              return;
                            }
                            updateMetaM.mutate(
                              {
                                category_ids: categoryIds,
                                work_type: workType || null,
                              },
                              {
                                onSuccess: () => {
                                  setAdminMetaError(null);
                                  setIsEditingWorkType(false);
                                },
                              },
                            );
                          }}
                          disabled={updateMetaM.isPending}
                        >
                          {updateMetaM.isPending ? "저장 중..." : "완료"}
                        </Button>
                      </div>
                      {adminMetaError && isEditingWorkType && (
                        <div className="text-xs text-[var(--color-danger-600)]">
                          {adminMetaError}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              }
            />
            <InfoBlock
              label={
                bodyTab === "initial"
                  ? "완료일시"
                  : bodyTab === "parent"
                    ? "이전요청 완료일시"
                    : "재요청 완료일시"
              }
              value={
                bodyTab === "parent"
                  ? formatDate(parentSummary?.resolved_at ?? parentSummary?.closed_at) || "-"
                  : completedAt
                    ? formatDate(completedAt)
                    : "-"
              }
            />
            {!aiUnavailable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full rounded-lg text-[15px] normal-case"
                disabled={maintenanceSummaryM.isPending}
                onClick={() => maintenanceSummaryM.mutate()}
              >
                <RiFileTransferLine data-icon="inline-start" />
                {maintenanceSummaryM.isPending ? "정리 중..." : "작업내용 정리"}
              </Button>
            )}
          </div>

          {/* 우측: 요청 제목 → 요청내용 → 답변 → 처리현황 (lg+: 제목/탭은 고정, 본문만 스크롤) */}
          <div
            className="w-full flex-1 min-w-0 border-t lg:border-t-0 lg:border-l border-border lg:flex lg:flex-col lg:h-full lg:min-h-0"
          >
            {/* 고정 영역: 제목 + 탭. 아래 스크롤 영역과는 선으로 구분 */}
            <div className="px-6 pt-4 pb-3 space-y-2 border-b border-border lg:shrink-0">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span
                      className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border"
                    >
                      #{t.id}
                    </span>
                  </div>
                  <h1
                    className="text-2xl font-semibold break-words text-foreground"
                  >
                    {displayTitle}
                  </h1>
                  <div className="text-sm mt-1 text-muted-foreground">
                    {bodyTab === "initial" ? "작성일시" : bodyTab === "parent" ? "이전요청 작성일시" : "재요청 작성일시"}
                    {" : "}
                    {formatDate(
                      bodyTab === "initial"
                        ? t.created_at
                        : bodyTab === "parent"
                          ? parentSummary?.created_at
                          : currentReopenCreatedAt
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button
                    variant="outline"
                    className="rounded-lg text-sm font-medium normal-case"
                    onClick={async () => {
                      if (hasUnsavedComment && !(await confirm(UNSAVED_MESSAGE))) return;
                      goBackWithFallback();
                    }}
                  >
                    돌아가기
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-lg text-sm font-medium normal-case bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)] hover:bg-[var(--color-danger-100)]"
                    onClick={async () => {
                      if (!(await confirm("요청을 삭제하시겠습니까?", { variant: "destructive", confirmLabel: "삭제" }))) return;
                      deleteM.mutate();
                    }}
                    disabled={deleteM.isPending}
                  >
                    {deleteM.isPending ? "삭제 중.." : "삭제"}
                  </Button>
                </div>
              </div>

              <div className="border-t border-border pt-2">
                <Tabs value={activeTab} onValueChange={(v) => v && setActiveTab(v as MainTabId)}>
                  <TabsList variant="line">
                    <TabsTrigger value="content">대화</TabsTrigger>
                    <TabsTrigger value="attachments">첨부파일</TabsTrigger>
                    <TabsTrigger value="history">처리현황</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              {/* 이전요청/재요청 라운드 전환은 본문 탭 아래에만 표시(다른 탭에서는 숨김) — 첨부파일·
                  처리현황은 항상 현재요청 기준으로 고정이라 이 selector와 무관하다. 이전 요청/재요청
                  라운드는 초록색으로 강조해 현재 보고 있는 내용이 과거 이력임을 구분한다 */}
              {activeTab === "content" && (parentSummary || reopens.length > 0) && (
                <Tabs
                  value={String(bodyTab)}
                  onValueChange={(v) => {
                    if (v == null) return;
                    setBodyTab(v === "initial" || v === "parent" ? v : Number(v));
                  }}
                >
                  <TabsList className="h-auto flex-wrap">
                    {parentSummary ? (
                      <>
                        <TabsTrigger value="initial">현재 요청</TabsTrigger>
                        <TabsTrigger
                          value="parent"
                          className="data-active:bg-[var(--color-success-100)] data-active:text-[var(--color-success-700)]"
                        >
                          이전 요청
                        </TabsTrigger>
                      </>
                    ) : (
                      <>
                        <TabsTrigger value="initial">최초 요청</TabsTrigger>
                        {reopens.map((_, idx) => (
                          <TabsTrigger
                            key={reopens[idx].id}
                            value={String(idx)}
                            className="data-active:bg-[var(--color-success-100)] data-active:text-[var(--color-success-700)]"
                          >
                            재요청 #{idx + 1}
                          </TabsTrigger>
                        ))}
                      </>
                    )}
                  </TabsList>
                </Tabs>
              )}
            </div>

            {/* 스크롤 영역: 활성 탭에 따라 본문/첨부파일/처리현황 중 하나만 표시 */}
            <div className="px-6 pt-3 pb-4 lg:flex-1 lg:overflow-y-auto lg:min-h-0">
            {activeTab === "content" && (
              <>
            <div className="divide-y divide-border">
              {/* 최초 메시지: 요청 내용 */}
              <div className="pb-5">
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <RoleAvatar isRequester />
                    <span className="text-sm font-semibold text-foreground">
                      {t.requester?.kor_name || t.requester_emp_no}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(
                        bodyTab === "initial"
                          ? t.created_at
                          : bodyTab === "parent"
                            ? parentSummary?.created_at
                            : currentReopenCreatedAt
                      )}
                    </span>
                  </div>
                  {bodyTab !== "parent" && !aiUnavailable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-lg text-[15px] normal-case bg-[var(--color-primary-50)] hover:bg-[var(--color-primary-100)] border-[var(--color-primary-200)] text-[var(--color-primary-700)]"
                      disabled={aiDraftM.isPending}
                      onClick={() => requestAiDraft({})}
                    >
                      {aiDraftM.isPending ? "생성 중..." : "✨ AI 초안"}
                    </Button>
                  )}
                </div>
                <div className="prose max-w-none text-sm overflow-hidden text-foreground">
                  <RichTextViewer value={bodyContent ?? EMPTY_DOC} />
                </div>
              </div>

              {/* 답변: 시간순(과거 → 최신)으로 이어지는 채팅 메시지 */}
              {commentsFiltered.length === 0 ? (
                <div className="py-5 text-sm text-center text-muted-foreground">
                  아직 답변이 없습니다. 첫 번째 답변을 작성해보세요.
                </div>
              ) : (
                commentsFiltered.map((c) => {
                  const isRequesterComment = c.author_emp_no === t.requester_emp_no;
                  return (
                    <div key={c.id} className="py-5">
                      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <RoleAvatar isRequester={isRequesterComment} />
                          <span className="text-sm font-semibold text-foreground">
                            {c.author?.kor_name || c.author_emp_no}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(c.created_at)}
                          </span>
                        </div>
                        {isRequesterComment && !aiUnavailable && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-lg text-[15px] normal-case bg-[var(--color-primary-50)] hover:bg-[var(--color-primary-100)] border-[var(--color-primary-200)] text-[var(--color-primary-700)]"
                            disabled={aiDraftM.isPending}
                            onClick={() => requestAiDraft({ comment_id: c.id })}
                          >
                            {aiDraftM.isPending ? "생성 중..." : "✨ AI 초안"}
                          </Button>
                        )}
                      </div>
                      <div className="prose max-w-none text-sm overflow-hidden text-foreground">
                        <RichTextViewer value={c.body} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div ref={commentsEndRef} />
              </>
            )}

            {activeTab === "attachments" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-sm font-semibold mb-3 text-muted-foreground">
                    사진 ({mediaItems.images.length})
                  </h2>
                  {mediaItems.images.length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                      첨부된 사진이 없습니다.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {mediaItems.images.map((img, idx) => (
                        <a
                          key={idx}
                          href={img.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block w-20 h-20 rounded-lg overflow-hidden border border-border bg-muted flex-shrink-0"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.url}
                            alt={img.name ?? ""}
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-semibold mb-3 text-muted-foreground">
                    파일 ({mediaItems.files.length})
                  </h2>
                  {mediaItems.files.length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                      첨부된 파일이 없습니다.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {mediaItems.files.map((f, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-3 rounded-lg text-sm bg-muted border border-border"
                        >
                          <span className="truncate text-foreground">
                            {f.filename} ({formatBytes(f.size)})
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="flex-shrink-0 rounded text-xs normal-case"
                            onClick={() => downloadAttachmentM.mutate(Number(f.attachmentId))}
                            disabled={downloadAttachmentM.isPending}
                          >
                            다운로드
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "history" && (
              <div>
                  <h2 className="text-sm font-semibold mb-3 text-muted-foreground">
                    처리현황
                  </h2>
                  {filteredEvents.length === 0 ? (
                    <div
                      className="text-sm text-center py-8 text-muted-foreground"
                    >
                      처리 이력이 없습니다.
                    </div>
                  ) : (
                    <>
                    <div className="md:hidden divide-y border-border">
                      {filteredEvents.map((e, idx) => {
                        const editNote = e.type === "requester_updated" ? parseEditNote(e.note) : null;
                        const summary =
                          e.type === "reopened"
                            ? "재요청이 접수되었습니다."
                            : editNote?.summary ?? e.note ?? "-";
                        const rowNo = filteredEvents.length - idx;
                        return (
                          <div key={e.id} className="px-4 py-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-muted-foreground">
                                No. {rowNo}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {formatDate(e.created_at)}
                              </span>
                            </div>
                            <div className="text-sm font-medium text-foreground">
                              {eventLabel(e.type)}
                            </div>
                            <div className="text-sm break-words text-muted-foreground">
                              {summary}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden md:block overflow-x-auto">
                      <Table className="w-full text-sm">
                        <TableHeader className="bg-muted">
                          <TableRow>
                            <TableHead
                              className="text-center p-3 w-16 font-semibold text-muted-foreground"
                            >
                              No
                            </TableHead>
                            <TableHead
                              className="text-center p-3 font-semibold text-muted-foreground min-w-[180px]"
                            >
                              시각
                            </TableHead>
                            <TableHead
                              className="text-center p-3 font-semibold text-muted-foreground min-w-[140px]"
                            >
                              유형
                            </TableHead>
                            <TableHead
                              className="text-center p-3 font-semibold text-muted-foreground"
                            >
                              내용
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredEvents.map((e, idx) => {
                            const editNote = e.type === "requester_updated" ? parseEditNote(e.note) : null;
                            const summary =
                              e.type === "reopened"
                                ? "재요청이 접수되었습니다."
                                : editNote?.summary ?? e.note ?? "-";
                            const isExpandable = Boolean(editNote?.before);
                            const isOpen = openEventId === e.id;
                            const before = editNote?.before ?? {};
                            const rowNo = filteredEvents.length - idx;
                            return (
                              <Fragment key={e.id}>
                                <TableRow
                                  className={cn(
                                    isExpandable ? "cursor-pointer transition-colors hover:bg-[var(--bg-hover)]" : ""
                                  )}
                                  onClick={() => {
                                    if (!isExpandable) return;
                                    setOpenEventId(isOpen ? null : e.id);
                                  }}
                                >
                                  <TableCell
                                    className="p-3 text-center text-foreground"
                                  >
                                    {rowNo}
                                  </TableCell>
                                  <TableCell
                                    className="p-3 text-center text-muted-foreground"
                                  >
                                    {formatDate(e.created_at)}
                                  </TableCell>
                                  <TableCell
                                    className="p-3 text-center text-foreground"
                                  >
                                    {eventLabel(e.type)}
                                  </TableCell>
                                  <TableCell
                                    className="p-3 text-center text-muted-foreground"
                                  >
                                    {summary}
                                  </TableCell>
                                </TableRow>
                                {isExpandable && isOpen && (
                                  <TableRow
                                    className="bg-muted"
                                  >
                                    <TableCell className="p-4" colSpan={4}>
                                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                        <div className="border-b border-border p-5">
                                          <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
                                            <h3 className="text-xs font-semibold text-foreground">
                                              수정 전 정보
                                            </h3>
                                          </div>
                                          <div>
                                            <div className="divide-y text-xs border-border">
                                              <div
                                                className="grid grid-cols-12 border-b"
                                              >
                                                <div
                                                  className="col-span-3 px-2 py-2 border-r text-muted-foreground bg-muted border-border"
                                                >
                                                  제목
                                                </div>
                                                <div
                                                  className="col-span-9 px-2 py-2 text-foreground"
                                                >
                                                  {before.title ?? "-"}
                                                </div>
                                              </div>
                                              <div
                                                className="grid grid-cols-12 border-b"
                                              >
                                                <div
                                                  className="col-span-3 px-2 py-2 border-r text-muted-foreground bg-muted border-border"
                                                >
                                                  카테고리
                                                </div>
                                                <div
                                                  className="col-span-9 px-2 py-2 text-foreground"
                                                >
                                                  {formatCategoryList(
                                                    before.category_ids ??
                                                      (before.category_id ? [before.category_id] : []),
                                                    categoryMap,
                                                  )}
                                                </div>
                                              </div>
                                              <div
                                                className="grid grid-cols-12 border-b"
                                              >
                                                <div
                                                  className="col-span-3 px-2 py-2 border-r text-muted-foreground bg-muted border-border"
                                                >
                                                  작업 구분
                                                </div>
                                                <div
                                                  className="col-span-9 px-2 py-2 text-foreground"
                                                >
                                                  {workTypeLabel(before.work_type)}
                                                </div>
                                              </div>
                                              <div
                                                className="grid grid-cols-12 border-b"
                                              >
                                                <div
                                                  className="col-span-3 px-2 py-2 border-r text-muted-foreground bg-muted border-border"
                                                >
                                                  프로젝트
                                                </div>
                                                <div
                                                  className="col-span-9 px-2 py-2 text-foreground"
                                                >
                                                  {before.project_name ?? "-"}
                                                </div>
                                              </div>
                                              <div
                                                className="grid grid-cols-12 border-b"
                                              >
                                                <div
                                                  className="col-span-3 px-2 py-2 border-r text-muted-foreground bg-muted border-border"
                                                >
                                                  작성일시
                                                </div>
                                                <div
                                                  className="col-span-9 px-2 py-2 text-foreground"
                                                >
                                                  {formatDate(before.created_at)}
                                                </div>
                                              </div>
                                              <div className="grid grid-cols-12">
                                                <div
                                                  className="col-span-3 px-2 py-2 border-r text-muted-foreground bg-muted border-border"
                                                >
                                                  최근 업데이트
                                                </div>
                                                <div
                                                  className="col-span-9 px-2 py-2 text-foreground"
                                                >
                                                  {formatDate(before.updated_at)}
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                        <div className="border-b border-border p-5">
                                          <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
                                            <h3 className="text-xs font-semibold text-foreground">
                                              이전 요청 상세
                                            </h3>
                                          </div>
                                          <div className="p-5">
                                            <div className="text-sm">
                                              <RichTextViewer value={before.description ?? EMPTY_DOC} />
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </Fragment>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 답변 작성 — 스크롤 영역 밖에 고정, 대화 내용만 스크롤되도록 분리 */}
            {activeTab === "content" && bodyTab !== "parent" && (
              <div ref={replyBlockRef} className="px-6 pt-3 pb-4 border-t border-border lg:shrink-0">
                <div className="relative sm:pb-11">
                  <RichTextEditor
                    value={commentBody}
                    onChange={(doc) => setCommentBody(doc)}
                    onError={setCommentError}
                    placeholder="답변을 입력하세요... (@로 관리자 언급, 이미지·파일은 끌어놓거나 붙여넣어 첨부 가능)"
                    minHeight="120px"
                    maxHeight="320px"
                    enableMention
                  />
                  {/* 데스크톱: 에디터 내부가 아니라 이 wrapper의 sm:pb-11로 확보한 에디터 박스
                      바깥(아래) 여백에 배치 — 에디터 자체 padding/스크롤에 손대지 않아 줄바꿈 시
                      캐럿 자동 스크롤과 충돌하지 않는다 */}
                  <div className="absolute inset-x-0 bottom-0 z-10 hidden items-center justify-end gap-2 sm:flex">
                    {replyActionButtons}
                  </div>
                </div>
                {/* 모바일: 겹침 방지를 위해 기존처럼 에디터 아래 별도 줄에 배치 */}
                <div className="flex flex-wrap items-center gap-2 mt-2 sm:hidden">
                  <div className="flex items-center gap-2 ml-auto">{replyActionButtons}</div>
                </div>
                {commentError && (
                  <div className="text-xs mt-2 text-[var(--color-danger-600)]">
                    {commentError}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog open={maintenanceSummaryOpen} onOpenChange={setMaintenanceSummaryOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>작업내용 정리</DialogTitle>
          </DialogHeader>
          <Textarea
            value={maintenanceSummaryText}
            onChange={(e) => setMaintenanceSummaryText(e.target.value)}
            className="min-h-[320px] text-sm"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(maintenanceSummaryText);
                toast.success("클립보드에 복사했습니다.");
              }}
            >
              <RiFileCopyLine data-icon="inline-start" />
              클립보드에 복사
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
