"use client";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import PixelPet from "@/components/pet/PixelPet";
import type { PetLook } from "@/components/pet/pixelPets";
import { RiLoader4Line, RiSparklingLine } from "@remixicon/react";
import {
  WORK_TYPE_LABELS,
  WEEKDAY_LABELS,
  HOUR_TICKS,
  displayName,
  formatHours,
  type RequesterAnalyticsSummary,
} from "@/lib/requester-analytics";

/** 요청자 성향 다이얼로그의 공용 본문 — 관리자용(타인 조회)과 본인용("내 요청 성향") 둘 다 재사용.
 * 통계는 항상 캐시된 데이터로 즉시 렌더되고, AI 코멘트만 로딩 상태를 별도로 받는다. */
export default function PersonaDialogBody({
  summary,
  look,
  orgAvgResolutionHours,
  personaLoading,
  personaUnavailable,
  personaError,
  personaText,
}: {
  summary: RequesterAnalyticsSummary;
  look: PetLook;
  orgAvgResolutionHours: number | null;
  personaLoading: boolean;
  /** AI 기능 자체가 꺼져 있는 경우(관리자 토글 OFF 등) — 에러가 아니라 정상적인 상태로 안내한다. */
  personaUnavailable?: boolean;
  personaError: boolean;
  personaText?: string;
}) {
  const resolutionDiffPct =
    summary.avg_resolution_hours != null && orgAvgResolutionHours
      ? Math.round(((summary.avg_resolution_hours - orgAvgResolutionHours) / orgAvgResolutionHours) * 100)
      : null;
  const maxHour = Math.max(1, ...summary.hour_histogram);
  const maxWeekday = Math.max(1, ...summary.weekday_histogram);
  const workTypeEntries = Object.entries(summary.work_type_breakdown)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a);

  return (
    <>
      <div className="flex items-center gap-3">
        <div className="h-16 w-16 shrink-0">
          <PixelPet look={look} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-lg font-bold text-foreground">{displayName(summary)}</div>
          <div className="truncate text-sm text-muted-foreground">
            {[summary.title, summary.department].filter(Boolean).join(" · ") || "-"}
          </div>
          <div className="text-[15px] text-muted-foreground">
            첫 요청 이후 {summary.tenure_days}일 · 총 {summary.total_tickets}건
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="text-[15px] text-muted-foreground">재요청률</div>
          <div className="text-lg font-semibold text-foreground">{summary.reopen_rate_pct}%</div>
        </div>
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="text-[15px] text-muted-foreground">평균 처리시간</div>
          <div className="text-lg font-semibold text-foreground">
            {summary.avg_resolution_hours != null ? formatHours(summary.avg_resolution_hours) : "-"}
          </div>
          {resolutionDiffPct != null && (
            <div className="text-[15px] text-muted-foreground">
              전사 대비 {resolutionDiffPct > 0 ? "+" : ""}
              {resolutionDiffPct}%
            </div>
          )}
        </div>
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="text-[15px] text-muted-foreground">장기 미처리</div>
          <div className="text-lg font-semibold text-foreground">{summary.long_pending_count}건</div>
        </div>
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="text-[15px] text-muted-foreground">본인 수정 비율</div>
          <div className="text-lg font-semibold text-foreground">{summary.self_edit_rate_pct}%</div>
        </div>
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold text-foreground">요청 유형/카테고리 성향</div>
        <div className="space-y-2">
          {summary.top_categories.length === 0 ? (
            <div className="text-sm text-muted-foreground">데이터 없음</div>
          ) : (
            summary.top_categories.map((c) => (
              <div key={c.category_id} className="flex items-center gap-2">
                <span className="w-24 shrink-0 truncate text-[15px] text-muted-foreground">
                  {c.category_name}
                </span>
                <Progress value={c.share_pct} className="flex-1" />
                <span className="w-12 shrink-0 text-right text-[15px] text-muted-foreground">
                  {c.share_pct}%
                </span>
              </div>
            ))
          )}
        </div>
        {workTypeEntries.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {workTypeEntries.map(([wt, v]) => (
              <Badge key={wt} variant="neutral" size="sm">
                {WORK_TYPE_LABELS[wt] ?? wt} {v}건
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold text-foreground">시간대별 패턴 (KST)</div>
        <div className="flex h-12 items-end gap-[2px]">
          {summary.hour_histogram.map((v, h) => (
            <div
              key={h}
              className="flex-1 rounded-t bg-primary/60"
              style={{ height: `${(v / maxHour) * 100}%` }}
              title={`${h}시: ${v}건`}
            />
          ))}
        </div>
        <div className="flex gap-[2px]">
          {summary.hour_histogram.map((_, h) => (
            <span key={h} className="flex-1 text-center text-[11px] text-muted-foreground">
              {HOUR_TICKS.has(h) ? h : ""}
            </span>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold text-foreground">요일별 패턴</div>
        <div className="flex items-end gap-1">
          {summary.weekday_histogram.map((v, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t bg-primary/60"
                style={{ height: `${(v / maxWeekday) * 32}px` }}
                title={`${WEEKDAY_LABELS[i]}: ${v}건`}
              />
              <span className="text-[15px] text-muted-foreground">{WEEKDAY_LABELS[i]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 p-4">
        <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <RiSparklingLine className="h-4 w-4" />
          AI 성향 코멘트
        </div>
        {personaUnavailable ? (
          <div className="text-sm text-muted-foreground">AI 기능이 현재 꺼져 있어요. 통계만 참고해주세요.</div>
        ) : personaLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <RiLoader4Line className="h-4 w-4 animate-spin" />
            성향을 분석하는 중...
          </div>
        ) : personaError ? (
          <div className="text-sm text-destructive">코멘트를 불러오지 못했습니다.</div>
        ) : (
          <>
            <p className="whitespace-pre-line text-sm text-foreground">{personaText}</p>
            <p className="mt-2 text-[15px] text-muted-foreground">AI가 생성한 코멘트입니다.</p>
          </>
        )}
      </div>
    </>
  );
}
