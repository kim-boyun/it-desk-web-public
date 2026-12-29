"use client";

import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { RiFileTextLine, RiToolsLine } from "@remixicon/react";
import { BarChart as RBarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className} padding="lg">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function EmptyChartState({ icon, title, description }: { icon?: React.ReactNode; title: string; description: string }) {
  return (
    <Empty className="min-h-[200px] border border-dashed border-border">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon ?? <RiFileTextLine />}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** 접수 vs 완료 묶음 막대 차트. */
export function ReceivedResolvedChart({
  points,
}: {
  points: { label: string; received: number; resolved: number }[];
}) {
  const chartConfig = {
    received: { label: "접수", color: "var(--chart-1)" },
    resolved: { label: "완료", color: "var(--chart-4)" },
  } satisfies ChartConfig;

  if (points.every((p) => p.received === 0 && p.resolved === 0)) {
    return <EmptyChartState title="데이터가 없습니다" description="선택한 기간에 접수·완료된 요청이 없습니다" />;
  }

  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
      <RBarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} strokeDasharray="4 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
        <YAxis tickLine={false} axisLine={false} tickMargin={8} allowDecimals={false} width={32} />
        <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent indicator="dot" />} />
        <Bar dataKey="received" fill="var(--color-received)" radius={[3, 3, 0, 0]} maxBarSize={18} />
        <Bar dataKey="resolved" fill="var(--color-resolved)" radius={[3, 3, 0, 0]} maxBarSize={18} />
      </RBarChart>
    </ChartContainer>
  );
}

/** 순위 비교용 가로 막대 차트. */
export function RankedBarChart({
  data,
  color = "var(--chart-3)",
  valueFormatter = (v: number) => `${v}건`,
  emptyText = "선택한 기간에 데이터가 없습니다",
}: {
  data: { label: string; value: number }[];
  color?: string;
  valueFormatter?: (v: number) => string;
  emptyText?: string;
}) {
  const sorted = useMemo(
    () => [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value),
    [data]
  );
  const chartConfig = { value: { label: "값", color } } satisfies ChartConfig;
  const height = Math.max(160, sorted.length * 34 + 16);

  if (sorted.length === 0) {
    return <EmptyChartState icon={<RiToolsLine />} title="데이터가 없습니다" description={emptyText} />;
  }

  return (
    <ChartContainer config={chartConfig} className="aspect-auto w-full" style={{ height }}>
      <RBarChart data={sorted} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }}>
        <CartesianGrid horizontal={false} strokeDasharray="4 4" />
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={110} tick={{ fontSize: 13 }} interval={0} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)" }}
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(value, _name, item) => (
                <div className="flex w-full items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: color }} />
                  <span className="flex-1 text-muted-foreground">{String(item.payload?.label ?? "")}</span>
                  <span className="font-mono font-medium text-foreground">{valueFormatter(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} />
      </RBarChart>
    </ChartContainer>
  );
}

/** rows 를 CSV 로 내려받는다(엑셀 한글 깨짐 방지용 BOM 포함). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
