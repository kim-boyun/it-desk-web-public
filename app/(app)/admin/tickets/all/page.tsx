"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { api } from "@/lib/api";
import { fetchAllTickets } from "@/lib/fetch-all-tickets";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { usePageParam } from "@/lib/use-page-param";
import { useSseInvalidate } from "@/lib/use-sse-invalidate";
import ErrorDialog from "@/components/ErrorDialog";
import PageHeader from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { RiSearchLine, RiListCheck3, RiCloseLine } from "@remixicon/react";

type Ticket = {
  id: number;
  title: string;
  status: string;
  category_id?: number | null;
  work_type?: string | null;
  requester?: UserSummary | null;
  requester_emp_no: string;
  assignee?: UserSummary | null;
  assignee_emp_no?: string | null;
  assignee_emp_nos?: string[] | null;
  assignees?: UserSummary[] | null;
  created_at: string;
  updated_at: string;
};

type TicketListResponse =
  | { items: Ticket[]; total?: number }
  | { data: Ticket[]; total?: number }
  | Ticket[];

type StatusFilter = "all" | "pending" | "resolved" | "closed";
const VALID_STATUS_FILTERS: StatusFilter[] = ["all", "pending", "resolved", "closed"];

type AgeFilter = "long" | null;
type DateFilter = "created-today" | "updated-today" | null;

function passesStatusFilter(t: Ticket, filter: StatusFilter): boolean {
  const s = (t.status ?? "").toLowerCase();
  if (filter === "all") return true;
  if (filter === "pending") return s === "open" || s === "in_progress";
  if (filter === "resolved") return s === "resolved";
  if (filter === "closed") return s === "closed";
  return true;
}

// 관리자 대시보드의 KPI 카드에서 "?status=pending&age=long" 같은 조건으로 넘어올 때 쓰는 KST(한국) 기준
// 날짜 비교 — 백엔드 통계(today_new/today_done)도 Asia/Seoul 기준으로 집계하므로 맞춰준다.
function getKstDateString(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function isKstToday(iso?: string | null) {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return getKstDateString(d) === getKstDateString();
}

const STATUS_SORT: Record<string, number> = {
  open: 0,
  in_progress: 1,
  resolved: 2,
  closed: 3,
};

type BadgeVariant = "default" | "primary" | "success" | "warning" | "danger" | "info" | "neutral";

type UserSummary = {
  emp_no: string;
  kor_name?: string | null;
  title?: string | null;
  department?: string | null;
  role?: string | null;
};

const TITLE_MAX_LENGTH = 50;

function truncateTitle(title: string) {
  return title.length > TITLE_MAX_LENGTH ? `${title.slice(0, TITLE_MAX_LENGTH)}...` : title;
}

function ageMeta(createdAt: string, status: string): { days: number; level: "none" | "warning" | "danger" } {
  const s = status.toLowerCase();
  if (!["open", "in_progress"].includes(s)) return { days: 0, level: "none" };
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / 86400000);
  if (days >= 7) return { days, level: "danger" };
  if (days >= 3) return { days, level: "warning" };
  return { days, level: "none" };
}

function ageBg(level: "none" | "warning" | "danger"): string {
  if (level === "danger") return "rgba(239, 68, 68, 0.07)";
  if (level === "warning") return "rgba(251, 191, 36, 0.07)";
  return "transparent";
}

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

// 상태 컬럼은 뱃지(알약형 배경)가 아니라 일반 텍스트로 표시하되, 뱃지와 동일한 색상을 그대로 쓴다.
const STATUS_TEXT_CLASS: Record<BadgeVariant, string> = {
  default: "text-foreground",
  primary: "text-[var(--color-primary-700)] dark:text-primary",
  success: "text-emerald-700 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-destructive",
  info: "text-sky-700 dark:text-sky-400",
  neutral: "text-muted-foreground",
};

function formatUser(user?: UserSummary | null, fallbackEmpNo?: string | null, emptyLabel = "-") {
  if (!user) return fallbackEmpNo || emptyLabel;
  const parts = [user.kor_name, user.department].filter(Boolean);
  if (parts.length) return parts.join(" / ");
  return user.emp_no || fallbackEmpNo || emptyLabel;
}

function normalize(res: TicketListResponse): { items: Ticket[]; total?: number } {
  if (Array.isArray(res)) return { items: res };
  if ("items" in res) return { items: res.items, total: res.total };
  if ("data" in res) return { items: res.data, total: res.total };
  return { items: [] };
}

function formatDate(v?: string | null) {
  if (!v) return "-";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleString("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
}

function toTime(v?: string | null) {
  if (!v) return 0;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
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
  return map[value] ?? "문의";
}

export default function AdminAllTicketsPage() {
  const me = useMe();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { map: categoryMap } = useTicketCategories();
  const [search, setSearch] = useState("");
  // 관리자 대시보드 KPI 카드에서 "?status=pending&age=long" 같은 조건으로 넘어올 때 초기값으로 반영한다.
  // 이후 탭/뱃지 조작은 평소처럼 이 state로만 제어되고 URL과 다시 동기화하진 않는다.
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => {
    const s = searchParams.get("status");
    return VALID_STATUS_FILTERS.includes(s as StatusFilter) ? (s as StatusFilter) : "all";
  });
  const [ageFilter, setAgeFilter] = useState<AgeFilter>(() => (searchParams.get("age") === "long" ? "long" : null));
  const [dateFilter, setDateFilter] = useState<DateFilter>(() => {
    if (searchParams.get("created") === "today") return "created-today";
    if (searchParams.get("updated") === "today") return "updated-today";
    return null;
  });
  const [page, setPage] = usePageParam("/admin/tickets/all");
  const [pageSize, setPageSize] = useState(10);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  if (me.role !== "admin") {
    router.replace("/home");
    return null;
  }

  const limit = 1000;
  const offset = 0;

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-tickets-all", { limit, offset }],
    queryFn: () => fetchAllTickets<Ticket>("scope=all"),
    staleTime: 5_000,
    refetchInterval: 60_000,
  });
  // 새 요청 접수/상태·담당자 변경 시 SSE로 즉시 목록 재조회 (60초 폴링은 안전망으로 유지)
  useSseInvalidate("/events/tickets", ["admin-tickets-all"]);

  const { data: adminUsers = [] } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => api<UserSummary[]>("/admin/users"),
    staleTime: 30_000,
  });

  const staffOptions = useMemo(() => adminUsers.filter((u) => u.role === "admin"), [adminUsers]);

  useEffect(() => {
    if (!error) return;
    setErrorMessage((error as any)?.message ?? "요청 목록을 불러오지 못했습니다.");
  }, [error]);

  const norm = normalize(data ?? []);

  const categoryLabel = (c?: number | null) => {
    if (!c) return "-";
    return categoryMap[c] ?? String(c);
  };

  const filtered = useMemo(() => {
    let list = norm.items.filter((t) => passesStatusFilter(t, statusFilter));
    if (ageFilter === "long") {
      list = list.filter((t) => ageMeta(t.created_at, t.status).level === "danger");
    }
    if (dateFilter === "created-today") {
      list = list.filter((t) => isKstToday(t.created_at));
    } else if (dateFilter === "updated-today") {
      list = list.filter((t) => isKstToday(t.updated_at));
    }
    const term = search.trim().toLowerCase();
    if (term) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(term) ||
          String(t.id).includes(term) ||
          categoryLabel(t.category_id).toLowerCase().includes(term) ||
          (t.requester?.kor_name ?? "").toLowerCase().includes(term)
      );
    }
    return list;
  }, [norm.items, statusFilter, ageFilter, dateFilter, search, categoryMap]);

  // 정렬 헤더를 아무것도 선택하지 않았을 때(sorting=[])의 기본 순서 — 상태 우선순위 후 최신순.
  // DataTable(데스크톱)과 모바일 카드뷰가 같은 배열을 공유해 페이지를 맞춘다. 데스크톱에서
  // 컬럼 헤더를 클릭해 정렬을 바꿔도 모바일 카드뷰는 이 기본 순서를 유지한다(카드뷰엔 별도
  // 정렬 UI가 없음).
  const defaultSorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const sa = STATUS_SORT[a.status] ?? 9;
      const sb = STATUS_SORT[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      return toTime(b.created_at) - toTime(a.created_at);
    });
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(defaultSorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageIndex = currentPage - 1;

  const pageItems = useMemo(
    () => defaultSorted.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize),
    [defaultSorted, pageIndex, pageSize]
  );

  const columns = useMemo<ColumnDef<Ticket>[]>(
    () => [
      {
        accessorKey: "id",
        header: "ID",
        enableHiding: false,
        meta: { width: "4%", align: "center" },
        cell: ({ row }) => (
          <div className="text-center tabular-nums text-muted-foreground">{row.original.id}</div>
        ),
      },
      {
        accessorKey: "title",
        header: "제목",
        enableHiding: false,
        meta: { width: "36%" },
        cell: ({ row }) => {
          const t = row.original;
          const age = ageMeta(t.created_at, t.status);
          return (
            <div className="min-h-[40px] flex flex-col justify-center gap-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-medium truncate min-w-0 text-foreground">{truncateTitle(t.title)}</span>
                {age.level !== "none" && (
                  <Badge variant={age.level === "danger" ? "danger" : "warning"} size="sm" className="flex-shrink-0 text-[15px]">
                    {age.days}일 경과
                  </Badge>
                )}
              </div>
              <div className="text-[15px] line-clamp-1 break-all text-muted-foreground">
                {formatUser(t.requester, t.requester_emp_no)}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "상태",
        meta: { width: "7%", align: "center" },
        sortingFn: (a, b) => (STATUS_SORT[a.original.status] ?? 9) - (STATUS_SORT[b.original.status] ?? 9),
        cell: ({ row }) => {
          const statusInfo = statusMeta(row.original.status);
          return (
            <div className="flex justify-center">
              <span className={cn("text-[17px] font-medium", STATUS_TEXT_CLASS[statusInfo.variant])}>
                {statusInfo.label}
              </span>
            </div>
          );
        },
      },
      {
        id: "assignee",
        header: "담당자",
        meta: { width: "15%", align: "center" },
        accessorFn: (t) => {
          const assignees = t.assignees || [];
          const empNos = t.assignee_emp_nos || (t.assignee_emp_no ? [t.assignee_emp_no] : []);
          const displayAssignees = assignees.length > 0 ? assignees : staffOptions.filter((u) => empNos.includes(u.emp_no));
          return displayAssignees.map((u) => u.kor_name || u.emp_no).join(", ");
        },
        cell: ({ row }) => {
          const t = row.original;
          const assignees = t.assignees || [];
          const empNos = t.assignee_emp_nos || (t.assignee_emp_no ? [t.assignee_emp_no] : []);
          const displayAssignees = assignees.length > 0 ? assignees : staffOptions.filter((u) => empNos.includes(u.emp_no));
          if (displayAssignees.length === 0) {
            return (
              <div className="flex justify-center">
                <span className="text-muted-foreground">미배정</span>
              </div>
            );
          }
          return (
            <div className="flex flex-wrap items-center justify-center gap-1 max-w-full">
              {displayAssignees.map((u) => (
                <Badge key={u.emp_no} variant="primary" size="sm" className="max-w-full break-words text-[17px]">
                  {u.kor_name || u.emp_no}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        id: "work_type",
        header: "작업 구분",
        meta: { width: "7%", align: "center" },
        accessorFn: (t) => workTypeLabel(t.work_type),
        cell: ({ getValue }) => <div className="text-center text-muted-foreground">{getValue<string>()}</div>,
      },
      {
        id: "category_id",
        header: "카테고리",
        meta: { width: "13%", align: "center" },
        accessorFn: (t) => categoryLabel(t.category_id),
        cell: ({ getValue }) => <div className="text-center break-words text-muted-foreground">{getValue<string>()}</div>,
      },
      {
        accessorKey: "created_at",
        header: "작성일시",
        meta: { width: "18%", align: "center" },
        sortingFn: (a, b) => toTime(a.original.created_at) - toTime(b.original.created_at),
        cell: ({ row }) => (
          <div className="text-center break-words text-muted-foreground">{formatDate(row.original.created_at)}</div>
        ),
      },
    ],
    [staffOptions, categoryMap]
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <ErrorDialog message={errorMessage} onClose={() => setErrorMessage(null)} />
      <PageHeader
        title="모든 요청 관리"
        subtitle="전체 요청을 검색하고 관리하세요."
        icon={<RiListCheck3 className="w-7 h-7" />}
        actions={
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 w-full min-w-0">
            <Tabs
              value={statusFilter}
              onValueChange={(v) => {
                if (!v) return;
                setStatusFilter(v as typeof statusFilter);
                setPage(1);
              }}
              className="w-full sm:w-auto flex-shrink-0"
            >
              <TabsList className="w-full sm:w-auto">
                {(["all", "pending", "resolved", "closed"] as const).map((f) => (
                  <TabsTrigger key={f} value={f} className="flex-1 whitespace-nowrap sm:flex-initial">
                    {f === "all" ? "전체" : f === "pending" ? "대기,진행" : f === "resolved" ? "완료" : "사업검토"}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="relative w-full min-w-0 sm:flex-1 sm:min-w-[200px]">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
              <Input
                className="min-h-[44px] pl-10 pr-3 py-2.5 w-full min-w-0 sm:w-80 sm:py-2 sm:min-h-0"
                placeholder="제목/ID/카테고리/요청자 검색"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        }
      />

      {(ageFilter || dateFilter) && (
        <button
          type="button"
          onClick={() => {
            setAgeFilter(null);
            setDateFilter(null);
            setPage(1);
          }}
          className="inline-flex"
        >
          <Badge variant="info" size="sm" className="cursor-pointer gap-1">
            {ageFilter === "long" && "7일 이상 미처리만"}
            {dateFilter === "created-today" && "오늘 신규 접수만"}
            {dateFilter === "updated-today" && "오늘 처리 완료만"}
            <RiCloseLine className="h-3 w-3" />
          </Badge>
        </button>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="text-sm text-muted-foreground">
            목록을 불러오는 중...
          </div>
        </div>
      )}

      {!isLoading && (
        <Card padding="none" className="overflow-hidden">
          <CardBody padding="none">
            <div className="block xl:hidden flex flex-col gap-2 p-4">
              {pageItems.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  요청이 없습니다.
                </div>
              ) : (
                pageItems.map((t) => {
                  const statusInfo = statusMeta(t.status);
                  const age = ageMeta(t.created_at, t.status);
                  const rowBg = ageBg(age.level);
                  const assignees = t.assignees || [];
                  const empNos = t.assignee_emp_nos || (t.assignee_emp_no ? [t.assignee_emp_no] : []);
                  const displayAssignees = assignees.length > 0 ? assignees : staffOptions.filter((u) => empNos.includes(u.emp_no));
                  const assigneeLabel = displayAssignees.length === 0 ? "미배정" : displayAssignees.map((u) => u.kor_name || u.emp_no).join(", ");
                  return (
                    <Button
                      key={t.id}
                      type="button"
                      variant="ghost"
                      className="h-auto min-h-[44px] w-full flex-col items-start rounded-none border-b p-4 text-left normal-case border-border bg-[var(--row-bg)] hover:bg-[var(--bg-hover)]"
                      style={{ "--row-bg": rowBg || "transparent" } as React.CSSProperties}
                      onClick={() => router.push(`/admin/tickets/${t.id}?from=all`)}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[15px] text-muted-foreground">#{t.id}</span>
                        <Badge variant={statusInfo.variant} size="sm" className="text-[15px]">{statusInfo.label}</Badge>
                        {age.level !== "none" && (
                          <Badge variant={age.level === "danger" ? "danger" : "warning"} size="sm" className="text-[15px]">
                            {age.days}일 경과
                          </Badge>
                        )}
                      </div>
                      <div className="font-medium text-sm mb-2 text-foreground">{truncateTitle(t.title)}</div>
                      <div className="text-[15px] text-muted-foreground">{formatUser(t.requester, t.requester_emp_no)}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-2 text-[15px] text-muted-foreground">
                        <span>{assigneeLabel}</span>
                        <span>{workTypeLabel(t.work_type)}</span>
                        <span>{categoryLabel(t.category_id)}</span>
                        <span className="ml-auto text-muted-foreground">{formatDate(t.created_at)}</span>
                      </div>
                    </Button>
                  );
                })
              )}
            </div>
            <div className="hidden xl:block w-full min-w-0 mobile-table-wrap">
              <DataTable
                columns={columns}
                data={defaultSorted}
                onRowClick={(t) => router.push(`/admin/tickets/${t.id}?from=all`)}
                rowStyle={(t) => {
                  const age = ageMeta(t.created_at, t.status);
                  const bg = ageBg(age.level);
                  return bg && bg !== "transparent" ? { backgroundColor: bg } : undefined;
                }}
                emptyMessage="요청이 없습니다."
                sorting={sorting}
                onSortingChange={setSorting}
                pageIndex={pageIndex}
                onPageIndexChange={(idx) => setPage(idx + 1)}
                pageSize={pageSize}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                columnLabels={{
                  status: "상태",
                  assignee: "담당자",
                  work_type: "작업 구분",
                  category_id: "카테고리",
                  created_at: "작성일시",
                }}
                showColumnToggle={false}
              />
            </div>
          </CardBody>
        </Card>
      )}

    </div>
  );
}
