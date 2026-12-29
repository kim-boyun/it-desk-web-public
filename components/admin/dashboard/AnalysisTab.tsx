"use client";

import { useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { WORK_TYPE_LABELS, formatHours } from "@/lib/requester-analytics";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import DatePicker from "@/components/DatePicker";
import RequesterAnalyticsWidget from "@/components/admin/RequesterAnalyticsWidget";
import { cn } from "@/lib/utils";
import { RiDownloadLine } from "@remixicon/react";
import { ChartCard, RankedBarChart, ReceivedResolvedChart, downloadCsv } from "./charts";

type Kpis = { received: number; resolved: number; avg_resolution_hours: number | null; reopen_rate: number | null };
type BreakdownItem = { name: string; count: number; headcount?: number; per_capita?: number | null; avg_hours?: number | null };
type AnalysisData = {
  range: { start: string; end: string; prev_start: string; prev_end: string; days: number };
  kpis: Kpis;
  prev_kpis: Kpis;
  trend: { unit: "day" | "week"; points: { start: string; label: string; received: number; resolved: number }[] };
  stage_dwell: { open_hours: number | null; in_progress_hours: number | null };
  breakdowns: { category: BreakdownItem[]; work_type: BreakdownItem[]; department: BreakdownItem[]; title: BreakdownItem[] };
};

type PeriodKey = "week" | "month" | "quarter" | "custom";

/** KST 기준 오늘 날짜(yyyy-MM-dd). */
function kstToday(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}
function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function presetRange(key: Exclude<PeriodKey, "custom">): { start: string; end: string } {
  const end = kstToday();
  const d = new Date(`${end}T00:00:00Z`);
  if (key === "week") {
    const dow = (d.getUTCDay() + 6) % 7; // 월요일 = 0
    return { start: shift(end, -dow), end };
  }
  if (key === "month") return { start: `${end.slice(0, 8)}01`, end };
  const qMonth = Math.floor(d.getUTCMonth() / 3) * 3 + 1;
  return { start: `${end.slice(0, 4)}-${String(qMonth).padStart(2, "0")}-01`, end };
}
function fmtRange(start: string, end: string) {
  const f = (s: string) => `${Number(s.slice(5, 7))}월 ${Number(s.slice(8, 10))}일`;
  return start.slice(0, 4) === end.slice(0, 4) ? `${f(start)} – ${f(end)}` : `${start} – ${end}`;
}

function pctChange(cur: number, prev: number): string | null {
  if (!prev) return null;
  const v = Math.round(((cur - prev) / prev) * 100);
  return `${v > 0 ? "+" : ""}${v}%`;
}

function KpiTile({ label, value, note, tone = "muted" }: { label: string; value: string; note?: string | null; tone?: "muted" | "good" | "bad" }) {
  return (
    <Card padding="lg" className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <span className="text-[28px] font-bold tracking-tight tabular-nums text-foreground">{value}</span>
      {note && (
        <span
          className={cn(
            "text-xs font-medium",
            tone === "good" ? "text-emerald-700 dark:text-emerald-400" : tone === "bad" ? "text-orange-700 dark:text-orange-400" : "text-muted-foreground"
          )}
        >
          {note}
        </span>
      )}
    </Card>
  );
}

function CsvButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} aria-label={`${label} CSV 내려받기`}>
      <RiDownloadLine className="h-4 w-4" aria-hidden="true" />
      CSV
    </Button>
  );
}

export default function AnalysisTab() {
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [custom, setCustom] = useState(() => ({ start: shift(kstToday(), -29), end: kstToday() }));
  const [perCapita, setPerCapita] = useState(false);

  const range = period === "custom" ? custom : presetRange(period);
  const customInvalid = period === "custom" && (!custom.start || !custom.end || custom.start > custom.end);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["admin-dashboard-analysis", range.start, range.end],
    queryFn: () => api<AnalysisData>(`/admin/dashboard/analysis?start=${range.start}&end=${range.end}`, { suppressRedirect: true }),
    enabled: !customInvalid,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const k = data?.kpis;
  const pk = data?.prev_kpis;
  const fileTag = `${range.start}_${range.end}`;

  const breakdownCards = useMemo(() => {
    if (!data) return [];
    const b = data.breakdowns;
    const plain = (items: BreakdownItem[], label: (n: string) => string = (n) => n) =>
      items.map((i) => ({ label: label(i.name), value: i.count }));
    const people = (items: BreakdownItem[]) =>
      items.map((i) => ({ label: i.name, value: perCapita ? i.per_capita ?? 0 : i.count }));
    return [
      { key: "category", title: "카테고리", items: plain(b.category), raw: b.category, perCapita: false },
      { key: "work_type", title: "작업 유형", items: plain(b.work_type, (n) => WORK_TYPE_LABELS[n] ?? n), raw: b.work_type, perCapita: false },
      { key: "department", title: "부서", items: people(b.department), raw: b.department, perCapita: true },
      { key: "title", title: "직급", items: people(b.title), raw: b.title, perCapita: true },
    ];
  }, [data, perCapita]);

  const stages = useMemo(() => {
    const s = data?.stage_dwell;
    const list = [
      { label: "배정 전 대기 (접수 → 진행)", hours: s?.open_hours ?? null, color: "bg-orange-600" },
      { label: "진행 (진행 → 완료)", hours: s?.in_progress_hours ?? null, color: "bg-primary" },
    ];
    const max = Math.max(1, ...list.map((x) => x.hours ?? 0));
    return list.map((x) => ({ ...x, pct: x.hours ? (x.hours / max) * 100 : 0 }));
  }, [data]);
  const slowest = stages.reduce((a, b) => ((b.hours ?? 0) > (a.hours ?? 0) ? b : a), stages[0]);

  const avgByCategory = useMemo(
    () =>
      (data?.breakdowns.category ?? [])
        .filter((c) => c.avg_hours != null)
        .map((c) => ({ label: c.name, value: Math.round((c.avg_hours as number) * 10) / 10 })),
    [data]
  );

  const exportAll = () => {
    if (!data) return;
    const rows: (string | number | null)[][] = [];
    rows.push(["지표", "기간 접수", k?.received ?? 0]);
    rows.push(["지표", "기간 완료", k?.resolved ?? 0]);
    rows.push(["지표", "평균 처리 시간(시간)", k?.avg_resolution_hours != null ? k.avg_resolution_hours.toFixed(1) : ""]);
    rows.push(["지표", "재요청률(%)", k?.reopen_rate != null ? k.reopen_rate.toFixed(1) : ""]);
    data.trend.points.forEach((p) => rows.push(["추이", p.start, `접수 ${p.received} / 완료 ${p.resolved}`]));
    breakdownCards.forEach((c) => c.raw.forEach((i) => rows.push([c.title, i.name, i.count])));
    downloadCsv(`대시보드_분석_${fileTag}.csv`, ["구분", "항목", "값"], rows);
  };

  const periodDefs: { key: PeriodKey; label: string }[] = [
    { key: "week", label: "이번 주" },
    { key: "month", label: "이번 달" },
    { key: "quarter", label: "분기" },
    { key: "custom", label: "직접 지정" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="기간" className="flex flex-wrap gap-1.5">
            {periodDefs.map((p) => {
              const on = period === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPeriod(p.key)}
                  className={cn(
                    "min-h-9 rounded-full border px-3.5 text-[13px] transition-colors",
                    on
                      ? "border-foreground bg-foreground font-semibold text-background"
                      : "border-border bg-card font-medium text-foreground hover:bg-muted"
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          {period === "custom" && (
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker value={custom.start} onChange={(v) => setCustom((c) => ({ ...c, start: v }))} placeholder="시작일" className="w-[150px]" />
              <span className="text-muted-foreground">–</span>
              <DatePicker value={custom.end} onChange={(v) => setCustom((c) => ({ ...c, end: v }))} placeholder="종료일" className="w-[150px]" />
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[13px] text-muted-foreground">
            {customInvalid ? "시작일과 종료일을 확인하세요" : fmtRange(range.start, range.end)}
            {isFetching && !isLoading && " · 불러오는 중"}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={exportAll} disabled={!data}>
            <RiDownloadLine className="h-4 w-4" aria-hidden="true" />
            전체 CSV
          </Button>
        </div>
      </Card>

      {isError ? (
        <Card padding="lg" className="flex flex-col items-start gap-3">
          <p className="text-sm text-foreground">분석 데이터를 불러오지 못했습니다.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            다시 시도
          </Button>
        </Card>
      ) : (
        <>
          <section aria-label="처리 성과 지표" className={cn("flex flex-wrap gap-4", isLoading && "animate-pulse")}>
            <KpiTile
              label="기간 접수"
              value={`${(k?.received ?? 0).toLocaleString()}건`}
              note={k && pk ? (pctChange(k.received, pk.received) ? `직전 같은 기간보다 ${pctChange(k.received, pk.received)}` : null) : null}
            />
            <KpiTile
              label="기간 완료"
              value={`${(k?.resolved ?? 0).toLocaleString()}건`}
              note={k && k.received ? `처리율 ${Math.round((k.resolved / k.received) * 100)}%` : null}
              tone={k && k.received && k.resolved >= k.received ? "good" : "muted"}
            />
            <KpiTile
              label="평균 처리 시간"
              value={k?.avg_resolution_hours != null ? formatHours(k.avg_resolution_hours) : "—"}
              note={
                k?.avg_resolution_hours != null && pk?.avg_resolution_hours != null
                  ? k.avg_resolution_hours <= pk.avg_resolution_hours
                    ? `직전 같은 기간보다 ${formatHours(pk.avg_resolution_hours - k.avg_resolution_hours)} 단축`
                    : `직전 같은 기간보다 ${formatHours(k.avg_resolution_hours - pk.avg_resolution_hours)} 증가`
                  : null
              }
              tone={
                k?.avg_resolution_hours != null && pk?.avg_resolution_hours != null
                  ? k.avg_resolution_hours <= pk.avg_resolution_hours ? "good" : "bad"
                  : "muted"
              }
            />
            <KpiTile
              label="재요청률"
              value={k?.reopen_rate != null ? `${k.reopen_rate.toFixed(1)}%` : "—"}
              note={
                k?.reopen_rate != null && pk?.reopen_rate != null
                  ? `직전 같은 기간보다 ${k.reopen_rate - pk.reopen_rate > 0 ? "+" : ""}${(k.reopen_rate - pk.reopen_rate).toFixed(1)}%p`
                  : "완료 건 중 다시 요청된 비율"
              }
              tone={k?.reopen_rate != null && pk?.reopen_rate != null ? (k.reopen_rate <= pk.reopen_rate ? "good" : "bad") : "muted"}
            />
          </section>

          <section className="flex flex-wrap gap-4">
            <ChartCard
              title="접수 vs 완료 추이"
              subtitle={`${data?.trend.unit === "week" ? "주별" : "일별"} · 완료가 접수보다 적으면 미처리가 쌓인 것입니다`}
              className="min-w-0 flex-[3_1_520px]"
              action={
                <CsvButton
                  label="접수 vs 완료 추이"
                  onClick={() =>
                    data && downloadCsv(`추이_${fileTag}.csv`, ["시작일", "접수", "완료"], data.trend.points.map((p) => [p.start, p.received, p.resolved]))
                  }
                />
              }
            >
              <ReceivedResolvedChart points={data?.trend.points ?? []} />
            </ChartCard>

            <ChartCard title="단계별 머문 시간" subtitle="기간 안에 접수된 요청의 단계별 평균" className="min-w-0 flex-[2_1_360px]">
              <div className="flex flex-col gap-4">
                {stages.map((s) => (
                  <div key={s.label} className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[13px]">
                      <span className="text-foreground">{s.label}</span>
                      <strong className="tabular-nums">{s.hours != null ? formatHours(s.hours) : "—"}</strong>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      <div className={cn("h-full rounded-full", s.color)} style={{ width: `${s.pct}%` }} />
                    </div>
                  </div>
                ))}
                {slowest?.hours != null && (
                  <p className="rounded-lg bg-muted/70 px-3 py-2.5 text-[13px] leading-6 text-foreground">
                    처리 시간이 가장 긴 단계는 <strong>{slowest.label.split(" (")[0]}</strong>입니다.
                    {slowest.label.startsWith("배정 전") && " 미배정 요청을 빨리 배정하면 전체 처리 시간을 가장 크게 줄일 수 있습니다."}
                  </p>
                )}
              </div>
            </ChartCard>
          </section>

          <section aria-labelledby="demand-title" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="demand-title" className="text-lg font-semibold text-foreground">수요 분석</h2>
              <div role="group" aria-label="부서·직급 집계 방식" className="flex gap-1 rounded-lg bg-muted p-1">
                {[
                  { on: !perCapita, label: "건수", set: () => setPerCapita(false) },
                  { on: perCapita, label: "1인당", set: () => setPerCapita(true) },
                ].map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    aria-pressed={b.on}
                    onClick={b.set}
                    className={cn(
                      "min-h-8 rounded-md px-3.5 text-[13px]",
                      b.on ? "bg-card font-semibold text-foreground shadow-sm" : "font-medium text-muted-foreground"
                    )}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {breakdownCards.map((c) => (
                <ChartCard
                  key={c.key}
                  title={c.title}
                  subtitle={c.perCapita && perCapita ? "현재 재직 인원 1인당 요청 건수" : "요청 건수 (상위 10개)"}
                  action={
                    <CsvButton
                      label={c.title}
                      onClick={() =>
                        downloadCsv(
                          `${c.title}_${fileTag}.csv`,
                          c.perCapita ? [c.title, "건수", "재직 인원", "1인당"] : [c.title, "건수"],
                          c.raw.map((i) => (c.perCapita ? [i.name, i.count, i.headcount ?? "", i.per_capita ?? ""] : [i.name, i.count]))
                        )
                      }
                    />
                  }
                >
                  <RankedBarChart
                    data={c.items}
                    valueFormatter={c.perCapita && perCapita ? (v) => `${v.toFixed(2)}건/인` : (v) => `${v}건`}
                  />
                </ChartCard>
              ))}
            </div>
          </section>

          <ChartCard title="카테고리별 평균 처리 시간" subtitle="기간 안에 접수되어 완료된 요청 기준 · 접수 → 완료">
            <RankedBarChart data={avgByCategory} color="var(--chart-2)" valueFormatter={(v) => formatHours(v)} emptyText="선택한 기간에 완료된 요청이 없습니다" />
          </ChartCard>
        </>
      )}

      <RequesterAnalyticsWidget />
    </div>
  );
}
