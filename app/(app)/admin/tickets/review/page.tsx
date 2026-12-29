"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { fetchAllTickets } from "@/lib/fetch-all-tickets";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { usePageParam } from "@/lib/use-page-param";
import { useSseInvalidate } from "@/lib/use-sse-invalidate";
import Pagination from "@/components/Pagination";
import ErrorDialog from "@/components/ErrorDialog";
import PageHeader from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { RiSearchLine, RiEyeLine, RiArrowUpSLine, RiArrowDownSLine, RiExpandUpDownLine } from "@remixicon/react";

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

type SortDir = "asc" | "desc";
type SortKey = "id" | "title" | "assignee" | "work_type" | "category_id" | "created_at";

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

export default function AdminTicketsReviewPage() {
  const me = useMe();
  const router = useRouter();
  const { map: categoryMap } = useTicketCategories();
  const [search, setSearch] = useState("");
  const [page, setPage] = usePageParam("/admin/tickets/review");
  const [pageSize, setPageSize] = useState(10);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey | "default">("default");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  if (me.role !== "admin") {
    router.replace("/home");
    return null;
  }

  const limit = 1000;
  const offset = 0;

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-tickets-review", { limit, offset }],
    queryFn: () => fetchAllTickets<Ticket>("scope=all&status=closed"),
    staleTime: 5_000,
    refetchInterval: 60_000,
  });
  // 새 요청 접수/상태·담당자 변경 시 SSE로 즉시 목록 재조회 (60초 폴링은 안전망으로 유지)
  useSseInvalidate("/events/tickets", ["admin-tickets-review"]);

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
    const term = search.trim().toLowerCase();
    if (!term) return norm.items;
    return norm.items.filter(
      (t) =>
        t.title.toLowerCase().includes(term) ||
        String(t.id).includes(term) ||
        categoryLabel(t.category_id).toLowerCase().includes(term) ||
        (t.requester?.kor_name ?? "").toLowerCase().includes(term)
    );
  }, [norm.items, search, categoryMap]);

  const sorted = useMemo(() => {
    const compareText = (a?: string | null, b?: string | null) => {
      const aa = (a ?? "").toLowerCase();
      const bb = (b ?? "").toLowerCase();
      return aa.localeCompare(bb);
    };

    const base = [...filtered].sort((a, b) => {
      if (sortKey === "default") return toTime(b.created_at) - toTime(a.created_at);
      if (sortKey === "id") return a.id - b.id;
      if (sortKey === "title") return compareText(a.title, b.title);
      if (sortKey === "assignee") {
        const aa = formatUser(a.assignee, a.assignee_emp_no, "");
        const ab = formatUser(b.assignee, b.assignee_emp_no, "");
        return compareText(aa, ab);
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

    if (sortKey === "default") return base;
    return sortDir === "asc" ? base : base.reverse();
  }, [filtered, sortKey, sortDir, categoryMap]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const pageItems = useMemo(
    () => sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [sorted, currentPage, pageSize]
  );

  const toggleSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  };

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
        title="사업 검토"
        subtitle="사업 검토 상태로 전환된 전체 요청을 확인하세요."
        icon={<RiEyeLine className="w-7 h-7" />}
        actions={
          <div className="relative w-full min-w-0 sm:flex-1 sm:min-w-[200px] sm:max-w-[320px]">
            <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
            <Input
              className="min-h-[44px] pl-10 pr-3 py-2.5 w-full min-w-0 sm:py-2 sm:min-h-0"
              placeholder="제목/ID/카테고리/요청자 검색"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        }
      />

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
                  사업 검토 상태의 요청이 없습니다.
                </div>
              ) : (
                pageItems.map((t) => {
                  const assignees = t.assignees || [];
                  const empNos = t.assignee_emp_nos || (t.assignee_emp_no ? [t.assignee_emp_no] : []);
                  const displayAssignees = assignees.length > 0 ? assignees : staffOptions.filter((u) => empNos.includes(u.emp_no));
                  const assigneeLabel = displayAssignees.length === 0 ? "미배정" : displayAssignees.map((u) => u.kor_name || u.emp_no).join(", ");
                  return (
                    <Button
                      key={t.id}
                      type="button"
                      variant="ghost"
                      className="h-auto min-h-[44px] w-full flex-col items-start rounded-none border-b p-4 text-left normal-case border-border"
                      onClick={() => router.push(`/admin/tickets/${t.id}?from=review`)}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[15px] text-muted-foreground">#{t.id}</span>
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
              <Table className="w-full text-sm table-fixed border-collapse">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead className="text-center px-2 xl:px-3 py-3 w-[4%] text-muted-foreground">
                      {renderSortLabel("id", "ID")}
                    </TableHead>
                    <TableHead className="text-left px-3 py-3 w-[40%] min-w-0 text-muted-foreground">
                      {renderSortLabel("title", "제목")}
                    </TableHead>
                    <TableHead className="text-center px-2 py-3 w-[18%] min-w-0 text-muted-foreground">
                      {renderSortLabel("assignee", "담당자")}
                    </TableHead>
                    <TableHead className="text-center px-2 py-3 w-[7%] text-muted-foreground">
                      {renderSortLabel("work_type", "작업 구분")}
                    </TableHead>
                    <TableHead className="text-center px-2 py-3 w-[13%] min-w-0 text-muted-foreground">
                      {renderSortLabel("category_id", "카테고리")}
                    </TableHead>
                    <TableHead className="text-center px-2 py-3 w-[18%] min-w-0 text-muted-foreground">
                      {renderSortLabel("created_at", "작성일시")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((t) => (
                    <TableRow
                      key={t.id}
                      className="cursor-pointer border-border hover:bg-[var(--bg-hover)]"
                      onClick={() => router.push(`/admin/tickets/${t.id}?from=review`)}
                    >
                      <TableCell className="px-2 xl:px-3 py-4 text-center align-middle tabular-nums text-muted-foreground">
                        {t.id}
                      </TableCell>
                      <TableCell className="px-3 py-4 min-w-0 align-middle">
                        <div className="min-h-[40px] flex flex-col justify-center gap-0.5">
                          <span className="font-medium truncate min-w-0 text-foreground">
                            {truncateTitle(t.title)}
                          </span>
                          <div className="text-[15px] line-clamp-1 break-all text-muted-foreground">
                            {formatUser(t.requester, t.requester_emp_no)}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 py-4 text-center align-middle min-w-0" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center justify-center gap-1 max-w-full">
                          {(() => {
                            const assignees = t.assignees || [];
                            const empNos = t.assignee_emp_nos || (t.assignee_emp_no ? [t.assignee_emp_no] : []);
                            const displayAssignees =
                              assignees.length > 0 ? assignees : staffOptions.filter((u) => empNos.includes(u.emp_no));

                            if (displayAssignees.length === 0) {
                              return (
                                <span className="text-muted-foreground">
                                  미배정
                                </span>
                              );
                            }
                            return displayAssignees.map((u) => (
                              <Badge key={u.emp_no} variant="primary" size="sm" className="max-w-full break-words text-[17px]">
                                {u.kor_name || u.emp_no}
                              </Badge>
                            ));
                          })()}
                        </div>
                      </TableCell>
                      <TableCell
                        className="px-2 py-4 text-center align-middle break-words text-muted-foreground"
                      >
                        {workTypeLabel(t.work_type)}
                      </TableCell>
                      <TableCell
                        className="px-2 py-4 text-center align-middle break-words min-w-0 text-muted-foreground"
                      >
                        {categoryLabel(t.category_id)}
                      </TableCell>
                      <TableCell
                        className="px-2 py-4 text-center align-middle break-words min-w-0 text-muted-foreground"
                      >
                        {formatDate(t.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!pageItems.length && (
                    <TableRow>
                      <TableCell className="px-6 py-12 text-center text-muted-foreground" colSpan={6}>
                        사업 검토 상태의 요청이 없습니다.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t w-full min-w-0 border-border">
              <Pagination
                page={currentPage}
                total={sorted.length}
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
