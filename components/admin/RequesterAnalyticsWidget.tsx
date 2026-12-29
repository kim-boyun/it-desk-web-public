"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RiUserSearchLine, RiArrowDownSLine, RiArrowUpSLine } from "@remixicon/react";
import RequesterPersonaDialog from "./RequesterPersonaDialog";
import { displayName, type RequesterAnalyticsSummary } from "@/lib/requester-analytics";

type RequesterAnalyticsListOut = {
  generated_at: string;
  org_avg_resolution_hours: number | null;
  long_pending_threshold_days: number;
  items: RequesterAnalyticsSummary[];
};

const VISIBLE_COUNT = 8;

export default function RequesterAnalyticsWidget() {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<RequesterAnalyticsSummary | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-requester-analytics"],
    queryFn: () => api<RequesterAnalyticsListOut>("/admin/analytics/requesters"),
    staleTime: 30_000,
  });

  const items = data?.items ?? [];
  const orgAvg = data?.org_avg_resolution_hours ?? null;
  const visible = expanded ? items : items.slice(0, VISIBLE_COUNT);

  return (
    <Card padding="lg">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-foreground">
            <RiUserSearchLine className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground">사용자별 요청 분석</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              총 요청 건수가 많은 순 · 클릭하면 상세 성향을 볼 수 있어요
            </p>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-sm text-muted-foreground">불러오는 중...</div>
      ) : items.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">분석할 요청 데이터가 없습니다</div>
      ) : (
        <>
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                <TableHead>요청자</TableHead>
                <TableHead className="text-center w-20">총 요청</TableHead>
                <TableHead className="text-center w-32">주요 카테고리</TableHead>
                <TableHead className="text-center w-36">처리 이력</TableHead>
                <TableHead className="text-center w-24">장기 미처리</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((u) => {
                const top1 = u.top_categories[0];
                const resolutionDiffPct =
                  u.avg_resolution_hours != null && orgAvg
                    ? Math.round(((u.avg_resolution_hours - orgAvg) / orgAvg) * 100)
                    : null;
                return (
                  <TableRow key={u.emp_no} className="cursor-pointer" onClick={() => setSelected(u)}>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium text-foreground">{displayName(u)}</span>
                        {u.total_tickets < 3 && (
                          <Badge variant="neutral" size="sm">
                            표본 적음
                          </Badge>
                        )}
                      </div>
                      {u.department && (
                        <div className="truncate text-[15px] text-muted-foreground">{u.department}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-medium text-foreground">{u.total_tickets}건</TableCell>
                    <TableCell className="text-center">
                      {top1 ? (
                        <span className="text-[15px] text-muted-foreground">
                          {top1.category_name} {top1.share_pct}%
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="text-[15px] text-muted-foreground">재요청 {u.reopen_rate_pct}%</div>
                      <div className="text-[15px] text-muted-foreground">
                        {resolutionDiffPct == null ? "처리시간 -" : `처리 ${resolutionDiffPct > 0 ? "+" : ""}${resolutionDiffPct}%`}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={u.long_pending_count > 0 ? "warning" : "neutral"} size="sm">
                        {u.long_pending_count}건
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {items.length > VISIBLE_COUNT && (
            <div className="mt-3 text-center">
              <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
                {expanded ? "접기" : `${items.length - VISIBLE_COUNT}명 더 보기`}
                {expanded ? <RiArrowUpSLine data-icon="inline-end" /> : <RiArrowDownSLine data-icon="inline-end" />}
              </Button>
            </div>
          )}
        </>
      )}

      <RequesterPersonaDialog
        summary={selected}
        open={selected != null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        orgAvgResolutionHours={orgAvg}
      />
    </Card>
  );
}
