"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSseInvalidate } from "@/lib/use-sse-invalidate";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RiSparkling2Line, RiCheckboxCircleLine } from "@remixicon/react";
import { EmptyChartState } from "./charts";

type QueueItem = {
  id: number;
  title: string;
  status: string;
  created_at: string;
  category: string;
  requester: string;
  department: string;
  assignees: string;
  is_mine: boolean;
  is_overdue: boolean;
  is_awaiting: boolean;
};
type TodayData = {
  me: { pending: number; awaiting_reply: number; overdue: number };
  team: { pending: number; overdue: number };
  today: { new: number; done: number; hourly: { hour: number; count: number }[] };
  queue: QueueItem[];
  workload: { emp_no: string; name: string; in_progress: number; open: number }[];
  long_pending_days: number;
  refreshed_at: string;
};
type DailyReport = {
  date: string;
  status: "ready" | "pending";
  report?: string | null;
  generated_at?: string | null;
  new_count?: number | null;
  done_count?: number | null;
};

// 위 요약 칸 하나하나가 아래 목록의 보기 하나에 대응한다
type QueueView = "mine" | "mine_awaiting" | "mine_overdue" | "team" | "team_overdue";

const VIEW_DEFS: { key: QueueView; label: string; group: "내 할 일" | "팀 전체"; match: (q: QueueItem) => boolean }[] = [
  { key: "mine", label: "내 미처리", group: "내 할 일", match: (q) => q.is_mine },
  { key: "mine_awaiting", label: "내 답변 대기", group: "내 할 일", match: (q) => q.is_mine && q.is_awaiting },
  { key: "mine_overdue", label: "내 지연", group: "내 할 일", match: (q) => q.is_mine && q.is_overdue },
  { key: "team", label: "팀 미처리 전체", group: "팀 전체", match: () => true },
  { key: "team_overdue", label: "팀 지연", group: "팀 전체", match: (q) => q.is_overdue },
];

function statusBadge(status: string) {
  if (status === "in_progress") return <Badge variant="warning">진행</Badge>;
  return <Badge variant="info">대기</Badge>;
}

function elapsed(createdAt: string): { text: string; days: number } {
  const ms = Date.now() - new Date(createdAt).getTime();
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days >= 1) return { text: `${days}일`, days };
  if (hours >= 1) return { text: `${hours}시간`, days: 0 };
  return { text: `${Math.max(1, Math.floor(ms / 60_000))}분`, days: 0 };
}

function formatKstTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
}

/** 숫자 칸. 누르면 아래 "바로 처리할 요청" 목록이 이 조건으로 바뀐다. */
function StatTile({
  label,
  value,
  tone = "neutral",
  selected,
  onClick,
  loading,
}: {
  label: string;
  value: number;
  tone?: "neutral" | "primary" | "warn";
  selected: boolean;
  onClick: () => void;
  loading?: boolean;
}) {
  const toneClass = {
    neutral: "bg-muted/70 text-foreground",
    primary: "bg-primary/10 text-[var(--color-primary-700)] dark:text-primary",
    warn: "bg-orange-500/10 text-orange-800 dark:text-orange-300",
  }[tone];
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-controls="dashboard-queue"
      onClick={onClick}
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg px-3.5 py-3 text-left ring-inset transition-[filter,box-shadow] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring",
        toneClass,
        selected && "ring-2 ring-foreground/70"
      )}
    >
      <span className="text-xs font-medium opacity-80">{label}</span>
      {loading ? (
        <span className="mt-1 h-8 w-10 animate-pulse rounded bg-foreground/10" />
      ) : (
        <span className="text-[28px] font-bold leading-tight tabular-nums">{value.toLocaleString()}</span>
      )}
    </button>
  );
}

function SummaryCard({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card padding="lg" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}

export default function TodayTab({ meName }: { meName: string }) {
  const [view, setView] = useState<QueueView>("mine");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-dashboard-today"],
    queryFn: () => api<TodayData>("/admin/dashboard/today"),
    staleTime: 10_000,
    refetchInterval: 60_000,
  });
  // 요청 접수·상태·담당자 변경을 SSE 로 받아 즉시 갱신 (60초 갱신은 안전망)
  useSseInvalidate("/events/tickets", ["admin-dashboard-today"]);

  const report = useQuery({
    queryKey: ["admin-dashboard-daily-report"],
    queryFn: () => api<DailyReport>("/admin/dashboard/daily-report", { suppressRedirect: true }),
    staleTime: 10 * 60_000,
    retry: false,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 15_000 : false),
  });

  const queue = useMemo(() => data?.queue ?? [], [data]);
  const counts = useMemo(
    () => Object.fromEntries(VIEW_DEFS.map((v) => [v.key, queue.filter(v.match).length])) as Record<QueueView, number>,
    [queue]
  );
  const currentView = VIEW_DEFS.find((v) => v.key === view) ?? VIEW_DEFS[0];
  const rows = useMemo(() => queue.filter(currentView.match), [queue, currentView]);

  const hourly = useMemo(() => {
    const list = data?.today.hourly ?? [];
    // 업무 시간(8~19시)은 항상, 그 밖은 접수가 있을 때만 보여 준다
    const shown = list.filter((h) => (h.hour >= 8 && h.hour <= 19) || h.count > 0);
    const max = Math.max(1, ...shown.map((h) => h.count));
    const nowHour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Seoul" }));
    return shown.map((h) => ({
      ...h,
      pct: Math.max(4, (h.count / max) * 100),
      state: h.hour > nowHour ? "future" : h.hour === nowHour ? "now" : "past",
    }));
  }, [data]);

  const workloadMax = useMemo(
    () => Math.max(1, ...(data?.workload ?? []).map((w) => w.in_progress + w.open)),
    [data]
  );

  const pickView = (v: QueueView) => {
    setView(v);
    document.getElementById("dashboard-queue")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  if (isError) {
    return (
      <Card padding="lg" className="flex flex-col items-start gap-3">
        <p className="text-sm text-foreground">대시보드를 불러오지 못했습니다.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          다시 시도
        </Button>
      </Card>
    );
  }

  const longDays = data?.long_pending_days ?? 7;
  return (
    <div className="flex flex-col gap-5">
      <section aria-label="요약" className="flex flex-wrap gap-4">
        <SummaryCard title="내 할 일" aside={<span className="text-xs text-muted-foreground">{meName} 기준</span>}>
          <div className="flex gap-2">
            <StatTile label="내 미처리" value={data?.me.pending ?? 0} tone="primary" selected={view === "mine"} onClick={() => pickView("mine")} loading={isLoading} />
            <StatTile label="답변 대기" value={data?.me.awaiting_reply ?? 0} selected={view === "mine_awaiting"} onClick={() => pickView("mine_awaiting")} loading={isLoading} />
            <StatTile label={`${longDays}일+ 지연`} value={data?.me.overdue ?? 0} tone="warn" selected={view === "mine_overdue"} onClick={() => pickView("mine_overdue")} loading={isLoading} />
          </div>
        </SummaryCard>

        <SummaryCard
          title="팀 전체"
          aside={
            <Link href="/admin/tickets/all" className="text-xs font-medium text-primary hover:underline">
              모든 요청 보기
            </Link>
          }
        >
          <div className="flex gap-2">
            <StatTile label="미처리 전체" value={data?.team.pending ?? 0} selected={view === "team"} onClick={() => pickView("team")} loading={isLoading} />
            <StatTile label={`${longDays}일+ 지연`} value={data?.team.overdue ?? 0} tone="warn" selected={view === "team_overdue"} onClick={() => pickView("team_overdue")} loading={isLoading} />
          </div>
        </SummaryCard>

        <SummaryCard title="오늘" aside={<span className="text-xs text-muted-foreground">시간대별 접수</span>}>
          <div className="flex items-baseline gap-5 text-sm text-muted-foreground">
            <Link href="/admin/tickets/all?status=all&created=today" className="hover:underline">
              신규 <strong className="text-2xl text-foreground tabular-nums">{data?.today.new ?? 0}</strong>
            </Link>
            <Link href="/admin/tickets/all?status=resolved&updated=today" className="hover:underline">
              완료 <strong className="text-2xl text-emerald-700 tabular-nums dark:text-emerald-400">{data?.today.done ?? 0}</strong>
            </Link>
          </div>
          <div
            role="img"
            aria-label={`오늘 시간대별 접수: ${hourly.filter((h) => h.count > 0).map((h) => `${h.hour}시 ${h.count}건`).join(", ") || "없음"}`}
            className="flex h-16 items-end gap-1.5"
          >
            {hourly.map((h) => (
              <div key={h.hour} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div
                  className={cn(
                    "w-full rounded-[3px]",
                    h.state === "future" ? "bg-muted" : h.state === "now" ? "bg-primary" : "bg-primary/40"
                  )}
                  style={{ height: h.count > 0 ? `${h.pct}%` : "3px" }}
                />
                <span className="text-[10px] text-muted-foreground">{h.hour}</span>
              </div>
            ))}
          </div>
        </SummaryCard>
      </section>

      <section id="dashboard-queue" aria-labelledby="queue-title" className="scroll-mt-4 overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 id="queue-title" className="text-[17px] font-semibold text-foreground">
              바로 처리할 요청 <span className="text-muted-foreground">· {currentView.group} › {currentView.label} {counts[view]}건</span>
            </h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">위 칸을 누르거나 오른쪽에서 골라 바꿀 수 있습니다 · 오래된 요청부터</p>
          </div>
          <div role="group" aria-label="목록 보기" className="flex flex-wrap items-center gap-1.5">
            {VIEW_DEFS.map((v, i) => {
              const on = view === v.key;
              return (
                <span key={v.key} className="flex items-center gap-1.5">
                  {i > 0 && VIEW_DEFS[i - 1].group !== v.group && <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />}
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setView(v.key)}
                    className={cn(
                      "min-h-9 rounded-full border px-3.5 text-[13px] transition-colors",
                      on
                        ? "border-foreground bg-foreground font-semibold text-background"
                        : "border-border bg-card font-medium text-foreground hover:bg-muted"
                    )}
                  >
                    {v.label} <span className="opacity-70">{counts[v.key]}</span>
                  </button>
                </span>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-5">
            <EmptyChartState
              icon={<RiCheckboxCircleLine />}
              title="해당하는 요청이 없습니다"
              description={`${currentView.label} 요청이 모두 처리되었습니다`}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-5 py-2.5 font-medium">요청</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">요청자</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">담당자</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">상태</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">경과</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">처리</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const age = elapsed(r.created_at);
                  const href = `/admin/tickets/${r.id}?from=all`;
                  return (
                    <tr key={r.id} className="border-t border-border/70 hover:bg-muted/40">
                      <td className="max-w-[440px] px-5 py-3">
                        <Link href={href} className="block truncate font-medium text-foreground hover:underline">
                          #{r.id} {r.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>{r.category}</span>
                          {r.is_overdue && (
                            <span className="rounded bg-orange-500/10 px-1.5 py-px font-semibold text-orange-800 dark:text-orange-300">지연</span>
                          )}
                          {r.is_awaiting && <span className="rounded bg-muted px-1.5 py-px font-semibold text-foreground">답변 대기</span>}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-foreground">
                        {r.requester}
                        {r.department && <div className="mt-0.5 text-xs text-muted-foreground">{r.department}</div>}
                      </td>
                      <td className={cn("max-w-[160px] truncate px-3 py-3", r.is_mine ? "font-semibold text-[var(--color-primary-700)] dark:text-primary" : "text-foreground")}>
                        {r.assignees || "—"}
                      </td>
                      <td className="px-3 py-3">{statusBadge(r.status)}</td>
                      <td className={cn("px-3 py-3 font-medium tabular-nums", r.is_overdue ? "text-orange-700 dark:text-orange-400" : "text-foreground")}>
                        {age.text}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link href={href} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-9")}>
                          열기
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end border-t border-border px-5 py-3">
          <Link href="/admin/tickets/all" className="text-[13px] font-medium text-primary hover:underline">
            모든 요청에서 전체 보기 →
          </Link>
        </div>
      </section>

      <section aria-label="참고" className="flex flex-wrap gap-4">
        <Card padding="lg" className="flex min-w-0 flex-[3_1_440px] flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <RiSparkling2Line className="h-[18px] w-[18px] text-primary" aria-hidden="true" />
              AI 어제 요약
            </h2>
            {report.data?.status === "ready" && report.data.generated_at && (
              <span className="text-xs text-muted-foreground">
                {report.data.date} · {formatKstTime(report.data.generated_at)} 생성
              </span>
            )}
          </div>
          {report.isLoading ? (
            <div className="space-y-2">
              <div className="h-4 animate-pulse rounded bg-muted" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
            </div>
          ) : report.isError ? (
            <p className="text-sm text-muted-foreground">
              {String(report.error?.message ?? "").startsWith("API 503")
                ? "AI 기능이 꺼져 있어 요약을 만들 수 없습니다. 설정 › AI에서 켤 수 있습니다."
                : "요약을 불러오지 못했습니다."}
            </p>
          ) : report.data?.status === "pending" ? (
            <p className="text-sm text-muted-foreground">요약을 만드는 중입니다. 잠시 후 자동으로 표시됩니다.</p>
          ) : (
            <>
              <p className="whitespace-pre-line text-sm leading-7 text-foreground">{report.data?.report || "어제 접수·완료된 요청이 없습니다."}</p>
              <div className="flex flex-wrap gap-2">
                {report.data?.new_count != null && (
                  <span className="rounded-md bg-muted px-2.5 py-1 text-xs text-foreground">신규 {report.data.new_count}</span>
                )}
                {report.data?.done_count != null && (
                  <span className="rounded-md bg-muted px-2.5 py-1 text-xs text-foreground">완료 {report.data.done_count}</span>
                )}
              </div>
            </>
          )}
        </Card>

        <Card padding="lg" className="flex min-w-0 flex-[2_1_340px] flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-foreground">담당자 업무량</h2>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-primary" />진행</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-primary/35" />대기</span>
            </div>
          </div>
          {isLoading ? (
            <div className="h-24 animate-pulse rounded bg-muted" />
          ) : (data?.workload ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">관리자가 없습니다.</p>
          ) : (
            (data?.workload ?? []).map((w) => (
              <div key={w.emp_no} className="flex items-center gap-2.5">
                <span className="w-16 truncate text-[13px] text-foreground">{w.name}</span>
                <div
                  className="flex h-3.5 flex-1 overflow-hidden rounded bg-muted"
                  role="img"
                  aria-label={`${w.name}: 진행 ${w.in_progress}건, 대기 ${w.open}건`}
                >
                  <div className="bg-primary" style={{ width: `${(w.in_progress / workloadMax) * 100}%` }} />
                  <div className="bg-primary/35" style={{ width: `${(w.open / workloadMax) * 100}%` }} />
                </div>
                <span className="w-7 text-right text-[13px] font-semibold tabular-nums">{w.in_progress + w.open}</span>
              </div>
            ))
          )}
        </Card>
      </section>
    </div>
  );
}
