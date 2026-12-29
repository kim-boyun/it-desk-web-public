"use client";

import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import Pagination from "@/components/Pagination";
import ErrorDialog from "@/components/ErrorDialog";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { RiSearchLine } from "@remixicon/react";

type Role = "requester" | "admin";

type UserRow = {
  emp_no: string;
  kor_name?: string | null;
  eng_name?: string | null;
  title?: string | null;
  department?: string | null;
  email?: string | null;
  role: Role;
  is_active: boolean;
};

type RoleFilter = "all" | "admin";

const PAGE_SIZE = 15;

function displayName(u: { kor_name?: string | null; eng_name?: string | null }): string {
  const kor = u.kor_name?.trim() || "";
  const eng = u.eng_name?.trim() || "";
  if (kor && eng) return `${kor}(${eng})`;
  return kor || eng || "-";
}

/** 사용자 탭: 관리자 권한 지정/해제. 사용자별 요청 목록·건수는 보여 주지 않는다. */
export default function UsersSettings() {
  const me = useMe();
  const confirm = useConfirm();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<UserRow[]>("/admin/users?include_inactive=true")
      .then((data) => {
        if (alive) setUsers(data);
      })
      .catch((e: any) => {
        if (alive) setError(e.message ?? "사용자 목록을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const adminCount = useMemo(() => users.filter((u) => u.role === "admin").length, [users]);
  const activeCount = useMemo(() => users.filter((u) => u.is_active).length, [users]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (roleFilter === "admin" && u.role !== "admin") return false;
      if (!term) return true;
      return [u.kor_name, u.eng_name, u.department, u.title, u.emp_no].some((v) => (v ?? "").toLowerCase().includes(term));
    });
    // 관리자 먼저, 그다음 이름순. 퇴직자는 항상 맨 뒤.
    return list.sort((a, b) => {
      if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
      if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
      return displayName(a).localeCompare(displayName(b), "ko");
    });
  }, [users, search, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function changeRole(u: UserRow) {
    const next: Role = u.role === "admin" ? "requester" : "admin";
    const ok = await confirm(
      next === "admin"
        ? `${displayName(u)}님을 관리자로 지정하시겠습니까? 모든 요청을 보고 설정을 바꿀 수 있게 됩니다.`
        : `${displayName(u)}님의 관리자 권한을 해제하시겠습니까?`,
      next === "admin" ? { confirmLabel: "지정" } : { variant: "destructive", confirmLabel: "해제" }
    );
    if (!ok) return;
    setSavingId(u.emp_no);
    try {
      const updated = await api<UserRow>(`/admin/users/${u.emp_no}/role`, { method: "PATCH", body: { role: next } });
      setUsers((prev) => prev.map((x) => (x.emp_no === u.emp_no ? { ...x, ...updated } : x)));
    } catch (e: any) {
      setError(e.message ?? "권한 변경에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  }

  const chips: { key: RoleFilter; label: string; count: number }[] = [
    { key: "all", label: "전체", count: activeCount },
    { key: "admin", label: "관리자", count: adminCount },
  ];

  return (
    <div className="space-y-4">
      <ErrorDialog message={error} onClose={() => setError(null)} />

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div role="group" aria-label="권한 필터" className="flex flex-wrap gap-1.5">
            {chips.map((c) => {
              const on = roleFilter === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setRoleFilter(c.key);
                    setPage(1);
                  }}
                  className={cn(
                    "min-h-9 rounded-full border px-3.5 text-[13px] transition-colors",
                    on
                      ? "border-foreground bg-foreground font-semibold text-background"
                      : "border-border bg-card font-medium text-foreground hover:bg-muted"
                  )}
                >
                  {c.label} <span className="opacity-70">{c.count}</span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-72">
            <RiSearchLine className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              className="pl-10"
              placeholder="이름 · 부서 · 직책 · 사번 검색"
              aria-label="사용자 검색"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="min-w-[720px] text-sm">
            <TableHeader>
              <TableRow>
                <TableHead className="px-5">이름</TableHead>
                <TableHead>부서</TableHead>
                <TableHead>직책</TableHead>
                <TableHead>사번</TableHead>
                <TableHead>권한</TableHead>
                <TableHead className="px-5 text-right">관리</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    사용자 목록을 불러오는 중입니다...
                  </TableCell>
                </TableRow>
              ) : paged.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                    검색 결과가 없습니다.
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((u) => {
                  const isMe = u.emp_no === me.emp_no;
                  const isAdmin = u.role === "admin";
                  return (
                    <TableRow key={u.emp_no} className={cn(!u.is_active && "opacity-60")}>
                      <TableCell className="px-5 font-medium text-foreground">
                        {displayName(u)}
                        {isMe && <span className="ml-1 text-xs font-normal text-muted-foreground">(나)</span>}
                        {!u.is_active && (
                          <span className="ml-1.5 rounded-full bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground">퇴직</span>
                        )}
                      </TableCell>
                      <TableCell className="text-foreground">{u.department || "-"}</TableCell>
                      <TableCell className="text-foreground">{u.title || "-"}</TableCell>
                      <TableCell className="text-muted-foreground">{u.emp_no}</TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 text-xs",
                            isAdmin
                              ? "bg-primary/10 font-semibold text-[var(--color-primary-700)] dark:text-primary"
                              : "bg-muted font-medium text-foreground"
                          )}
                        >
                          {isAdmin ? "관리자" : "사용자"}
                        </span>
                      </TableCell>
                      <TableCell className="px-5 text-right">
                        {(isAdmin || u.is_active) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-9"
                            disabled={isMe || savingId === u.emp_no}
                            title={isMe ? "내 계정의 관리자 권한은 해제할 수 없습니다" : undefined}
                            onClick={() => changeRole(u)}
                          >
                            {isAdmin ? "관리자 해제" : "관리자로 지정"}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Pagination
        page={currentPage}
        total={rows.length}
        pageSize={PAGE_SIZE}
        onChange={setPage}
        leftContent={
          <div className="whitespace-nowrap text-sm text-muted-foreground">
            총 <span className="font-semibold text-foreground">{rows.length}</span>명
          </div>
        }
      />
    </div>
  );
}
