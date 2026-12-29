"use client";

/** 요청자(개인) 단위 요청 분석 — 관리자 대시보드 위젯과 "내 요청 성향"(본인 전용) 양쪽에서
 * 공유하는 타입과 표시 포맷터. 백엔드 app/schemas/admin_analytics.py의 응답 스키마와 1:1 대응. */

export type CategoryShare = {
  category_id: number;
  category_name: string;
  count: number;
  share_pct: number;
};

export type RequesterAnalyticsSummary = {
  emp_no: string;
  kor_name: string | null;
  eng_name: string | null;
  title: string | null;
  department: string | null;
  is_active: boolean;
  total_tickets: number;
  pending_count: number;
  long_pending_count: number;
  reopen_rate_pct: number;
  avg_resolution_hours: number | null;
  avg_description_length: number;
  first_ticket_at: string;
  tenure_days: number;
  top_categories: CategoryShare[];
  category_concentration_pct: number;
  work_type_breakdown: Record<string, number>;
  self_edit_count: number;
  self_edit_rate_pct: number;
  hour_histogram: number[];
  weekday_histogram: number[];
};

export type PersonaResponse = {
  emp_no: string;
  persona: string;
  generated_date: string;
  cached: boolean;
};

export const WORK_TYPE_LABELS: Record<string, string> = {
  incident: "장애",
  request: "요청",
  change: "변경",
  permission: "권한",
  security: "보안",
  inquiry: "문의",
};
export const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
export const HOUR_TICKS = new Set([0, 3, 6, 9, 12, 15, 18, 21]);

export function displayName(u: { kor_name?: string | null; eng_name?: string | null; emp_no: string }) {
  return u.kor_name?.trim() || u.eng_name?.trim() || u.emp_no;
}

export function formatHours(h: number): string {
  if (h < 1) return `${Math.round(h * 60)}분`;
  if (h < 24) return `${h.toFixed(1)}시간`;
  const days = Math.floor(h / 24);
  const rem = h % 24;
  return rem < 1 ? `${days}일` : `${days}일 ${rem.toFixed(0)}시간`;
}
