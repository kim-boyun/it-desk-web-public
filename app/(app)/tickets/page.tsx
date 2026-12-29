"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { usePageParam } from "@/lib/use-page-param";
import Pagination from "@/components/Pagination";
import ErrorDialog from "@/components/ErrorDialog";
import PageHeader from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardBody } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { RiSearchLine, RiClipboardLine, RiArrowUpSLine, RiArrowDownSLine, RiExpandUpDownLine } from "@remixicon/react";

type BadgeVariant = "default" | "primary" | "success" | "warning" | "danger" | "info" | "neutral";

type Ticket = {
  id: number;
  title: string;
  status: string;
  category_id?: number | null;
  work_type?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  requester?: UserSummary | null;
  requester_emp_no: string;
  assignee?: UserSummary | null;
  assignee_emp_no?: string | null;
  created_at: string;
  updated_at: string;
};

type TicketListResponse =
  | { items: Ticket[]; total?: number }
  | { data: Ticket[]; total?: number }
  | Ticket[];

type Project = {
  id: number;
  name: string;
};

type SortDir = "asc" | "desc";
type SortKey = "default" | "title" | "status" | "work_type" | "category_id" | "created_at";

const STATUS_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "open", label: "대기" },
  { value: "in_progress", label: "진행" },
  { value: "closed", label: "사업검토" },
  { value: "resolved", label: "완료" },
];

const STATUS_SORT: Record<string, number> = {
  open: 0,
  in_progress: 1,
  closed: 2,
  resolved: 3,
};


type UserSummary = {
  emp_no: string;
  kor_name?: string | null;
  title?: string | null;
  department?: string | null;
};

const TITLE_MAX_LENGTH = 50;

function truncateTitle(title: string) {
  return title.length > TITLE_MAX_LENGTH ? `${title.slice(0, TITLE_MAX_LENGTH)}...` : title;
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

function toTime(value?: string | null) {
  if (!value) return 0;
  const d = new Date(value);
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
  return map[value] ?? value;
}

function formatUser(user?: UserSummary | null, fallbackEmpNo?: string | null) {
  if (!user) return fallbackEmpNo || "-";
  const parts = [user.kor_name, user.department].filter(Boolean);
  if (parts.length) return parts.join(" / ");
  return user.emp_no || fallbackEmpNo || "-";
}

const VALID_STATUS_FILTERS = ["all", "open", "in_progress", "closed", "resolved"];

export default function TicketsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { map: categoryMap } = useTicketCategories();

  const limit = 1000;
  const offset = 0;

  const statusFromUrl = searchParams.get("status");
  const initialStatus = statusFromUrl && VALID_STATUS_FILTERS.includes(statusFromUrl) ? statusFromUrl : "all";
  const [status, setStatus] = useState<string>(initialStatus);

  useEffect(() => {
    const q = searchParams.get("status");
    if (q && VALID_STATUS_FILTERS.includes(q) && status !== q) setStatus(q);
  }, [searchParams]);
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [page, setPage] = usePageParam("/tickets");
  const [pageSize, setPageSize] = useState(10);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const { data, isLoading, error } = useQuery({
    queryKey: ["my-tickets", { limit, offset, projectFilter }],
    queryFn: () => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (projectFilter !== "all") params.set("project_id", projectFilter);
      return api<TicketListResponse>(`/tickets?${params.toString()}`);
    },
    staleTime: 5_000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects-mine-false"],
    queryFn: () => api<Project[]>("/projects?mine=false"),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!error) return;
    setErrorMessage((error as any)?.message ?? "요청 목록을 불러오지 못했습니다.");
  }, [error]);

  const norm = normalize(data ?? []);

  const base = norm.items;

  const filteredAll = useMemo(() => {
    let list = [...base];
    if (status !== "all") {
      list = list.filter((t) => t.status.toLowerCase() === status);
    }
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      list = list.filter(
        (t) => t.title.toLowerCase().includes(term) || String(t.id).includes(term)
      );
    }

    const compareText = (a?: string | null, b?: string | null) => {
      const aa = (a ?? "").toLowerCase();
      const bb = (b ?? "").toLowerCase();
      return aa.localeCompare(bb);
    };

    const sorted = [...list].sort((a, b) => {
      if (sortKey === "default") {
        const sa = STATUS_SORT[a.status] ?? 9;
        const sb = STATUS_SORT[b.status] ?? 9;
        if (sa !== sb) return sa - sb;
        return toTime(b.created_at) - toTime(a.created_at);
      }
      if (sortKey === "title") return compareText(a.title, b.title);
      if (sortKey === "status") {
        const sa = STATUS_SORT[a.status] ?? 9;
        const sb = STATUS_SORT[b.status] ?? 9;
        return sa - sb;
      }
      if (sortKey === "work_type") return compareText(a.work_type, b.work_type);
      if (sortKey === "category_id") {
        const ca = categoryMap[a.category_id ?? 0] ?? "";
        const cb = categoryMap[b.category_id ?? 0] ?? "";
        return compareText(ca, cb);
      }
      if (sortKey === "created_at") return toTime(a.created_at) - toTime(b.created_at);
      return 0;
    });

    if (sortKey === "default") return sorted;
    return sortDir === "asc" ? sorted : sorted.reverse();
  }, [base, status, projectFilter, search, sortKey, sortDir, categoryMap]);

  const totalPages = Math.max(1, Math.ceil(filteredAll.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const pageItems = useMemo(
    () => filteredAll.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredAll, currentPage, pageSize]
  );

  const categoryLabel = (c?: number | null) => {
    if (!c) return "-";
    return categoryMap[c] ?? String(c);
  };

  const toggleSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  };

  const countByStatus = useMemo(() => ({
    all: base.length,
    open: base.filter(t => ["open", "new", "pending"].includes(t.status.toLowerCase())).length,
    in_progress: base.filter(t => ["in_progress", "processing", "assigned"].includes(t.status.toLowerCase())).length,
    closed: base.filter(t => t.status.toLowerCase() === "closed").length,
    resolved: base.filter(t => t.status.toLowerCase() === "resolved").length,
  }), [base]);

  const renderSortLabel = (key: SortKey, label: string) => {
    const active = sortKey === key;
    const Icon = active ? (sortDir === "asc" ? RiArrowUpSLine : RiArrowDownSLine) : RiExpandUpDownLine;
    return (
      <Button
        type="button"
        variant="ghost"
        className={cn(
          "h-auto gap-1 p-0 text-sm font-medium uppercase tracking-wide normal-case hover:bg-transparent",
          active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
        )}
        onClick={() => toggleSort(key)}
      >
        <span>{label}</span>
        <Icon className="w-3 h-3" />
      </Button>
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <ErrorDialog message={errorMessage} onClose={() => setErrorMessage(null)} />
      <PageHeader
        title="내 요청"
        subtitle="진행 중인 요청을 확인하고 관리하세요."
        icon={<RiClipboardLine className="w-7 h-7" />}
        actions={
          <div className="flex items-center gap-2 flex-wrap w-full min-w-0">
            <Tabs
              value={status}
              onValueChange={(v) => {
                if (!v) return;
                setStatus(v);
                setPage(1);
              }}
              className="hidden md:block flex-shrink-0"
            >
              <TabsList>
                {STATUS_OPTIONS.map((o) => {
                  const count = countByStatus[o.value as keyof typeof countByStatus] ?? 0;
                  const isActive = status === o.value;
                  return (
                    <TabsTrigger key={o.value} value={o.value} className="gap-1.5 whitespace-nowrap">
                      {o.label}
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-px text-[10px] font-semibold leading-none",
                          isActive ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                        )}
                      >
                        {count}
                      </span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>

            <Select
              value={projectFilter}
              onValueChange={(v) => {
                if (!v) return;
                setProjectFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="border px-3 h-10 rounded-lg flex-1 min-w-0 sm:flex-initial bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">전체 프로젝트</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative flex-1 min-w-0 sm:min-w-[140px]">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
              <Input
                className="rounded-lg pl-10 pr-3 w-full min-w-0 sm:w-56"
                placeholder="제목/ID 검색"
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

      {isLoading && (
        <Card padding="none" className="overflow-hidden">
          <CardBody padding="none">
            <div className="p-4 space-y-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <Skeleton className="h-4 w-12 flex-shrink-0" />
                  <Skeleton className="h-4 flex-1" style={{ maxWidth: `${55 + (i % 3) * 10}%` }} />
                  <Skeleton className="h-5 w-14 rounded-full flex-shrink-0" />
                  <Skeleton className="h-4 w-16 flex-shrink-0 hidden xl:block" />
                  <Skeleton className="h-4 w-20 flex-shrink-0 hidden xl:block" />
                  <Skeleton className="h-4 w-28 flex-shrink-0 hidden xl:block" />
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {!isLoading && (
        <Card padding="none" className="overflow-hidden">
          <CardBody padding="none">
            {/* 좁은 화면(태블릿·소형 노트북): 카드 — xl 미만에서 가로 스크롤 방지 */}
            <div className="block xl:hidden flex flex-col gap-2 p-4">
              {pageItems.length === 0 ? (
                <div className="py-14 flex flex-col items-center gap-3">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center bg-muted"
                  >
                    <RiClipboardLine className="w-7 h-7 text-muted-foreground" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-muted-foreground">
                      {search.trim() ? "검색 결과가 없습니다" : "아직 등록된 요청이 없습니다"}
                    </p>
                    <p className="text-xs mt-1 text-muted-foreground">
                      {search.trim() ? "다른 검색어로 시도해보세요" : "새 요청을 작성하면 여기에 표시됩니다"}
                    </p>
                  </div>
                </div>
              ) : (
                pageItems.map((t) => {
                  const statusInfo = statusMeta(t.status);
                  return (
                    <Button
                      key={t.id}
                      type="button"
                      variant="ghost"
                      className="h-auto w-full flex-col items-start rounded-none border-b p-4 text-left normal-case mobile-touch-target border-border hover:bg-[var(--bg-hover)]"
                      onClick={() => router.push(`/tickets/${t.id}`)}
                    >
                      <div className="font-medium text-sm mb-1 text-foreground">
                        {truncateTitle(t.title)}
                      </div>
                      <div className="text-[15px] mb-2 text-muted-foreground">
                        {formatUser(t.requester, t.requester_emp_no)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusInfo.variant} size="sm" className="text-[15px]">
                          {statusInfo.label}
                        </Badge>
                        <span className="text-[15px] text-muted-foreground">
                          {workTypeLabel(t.work_type)}
                        </span>
                        <span className="text-[15px] text-muted-foreground">
                          {categoryLabel(t.category_id)}
                        </span>
                        <span className="text-[15px] ml-auto text-muted-foreground">
                          {formatDate(t.created_at)}
                        </span>
                      </div>
                    </Button>
                  );
                })
              )}
            </div>
            <div className="hidden xl:block w-full min-w-0 mobile-table-wrap">
              <Table className="w-full text-sm table-fixed border-collapse">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead
                      className="text-left px-3 xl:px-5 py-3 w-[40%] min-w-0 text-muted-foreground"
                    >
                      {renderSortLabel("title", "제목")}
                    </TableHead>
                    <TableHead className="text-center px-2 xl:px-3 py-3 w-[10%] text-muted-foreground">
                      {renderSortLabel("status", "상태")}
                    </TableHead>
                    <TableHead className="text-center px-2 xl:px-3 py-3 w-[10%] text-muted-foreground">
                      {renderSortLabel("work_type", "작업 구분")}
                    </TableHead>
                    <TableHead className="text-center px-2 xl:px-3 py-3 w-[20%] min-w-0 text-muted-foreground">
                      {renderSortLabel("category_id", "카테고리")}
                    </TableHead>
                    <TableHead className="text-center px-2 xl:px-3 py-3 w-[20%] min-w-0 text-muted-foreground">
                      {renderSortLabel("created_at", "작성일시")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((t) => {
                    const statusInfo = statusMeta(t.status);
                    return (
                      <TableRow
                        key={t.id}
                        className="cursor-pointer border-border hover:bg-[var(--bg-hover)]"
                        onClick={() => router.push(`/tickets/${t.id}`)}
                      >
                        <TableCell className="px-3 xl:px-5 py-4 min-w-0 align-middle">
                          <div className="min-h-[40px] flex flex-col justify-center gap-0.5">
                            <div className="font-medium truncate min-w-0 text-foreground">
                              {truncateTitle(t.title)}
                            </div>
                            <div className="text-[15px] line-clamp-1 break-all text-muted-foreground">
                              {formatUser(t.requester, t.requester_emp_no)}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-2 xl:px-3 py-4 text-center align-middle">
                          <span className={cn("text-[17px] font-medium", STATUS_TEXT_CLASS[statusInfo.variant])}>
                            {statusInfo.label}
                          </span>
                        </TableCell>
                        <TableCell
                          className="px-2 xl:px-3 py-4 text-center align-middle break-words text-muted-foreground"
                        >
                          {workTypeLabel(t.work_type)}
                        </TableCell>
                        <TableCell
                          className="px-2 xl:px-3 py-4 text-center align-middle break-words min-w-0 text-muted-foreground"
                        >
                          {categoryLabel(t.category_id)}
                        </TableCell>
                        <TableCell
                          className="px-2 xl:px-3 py-4 text-center align-middle break-words min-w-0 text-muted-foreground"
                        >
                          {formatDate(t.created_at)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!pageItems.length && (
                    <TableRow>
                      <TableCell className="px-6 py-16 text-center" colSpan={5}>
                        <div className="flex flex-col items-center gap-3">
                          <div
                            className="w-16 h-16 rounded-2xl flex items-center justify-center bg-muted"
                          >
                            <RiClipboardLine className="w-8 h-8 text-muted-foreground" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-muted-foreground">
                              {search.trim()
                                ? "검색 결과가 없습니다"
                                : status !== "all"
                                  ? `${STATUS_OPTIONS.find(o => o.value === status)?.label} 상태의 요청이 없습니다`
                                  : "아직 등록된 요청이 없습니다"}
                            </p>
                            <p className="text-xs mt-1 text-muted-foreground">
                              {search.trim() ? "다른 검색어로 시도해보세요" : "새 요청을 작성하면 여기에 표시됩니다"}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="px-6 py-4 border-t border-border">
              <Pagination
                page={currentPage}
                total={filteredAll.length}
                pageSize={pageSize}
                onChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
