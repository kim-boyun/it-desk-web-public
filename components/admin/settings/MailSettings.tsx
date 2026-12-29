"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import ErrorDialog from "@/components/ErrorDialog";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RiRefreshLine } from "@remixicon/react";

type MailSettingOut = {
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_from: string | null;
  env_smtp_host: string;
  env_smtp_port: number;
  env_smtp_from: string;
  updated_at: string | null;
  updated_by_emp_no: string | null;
};

type MailLog = {
  id: number;
  created_at: string;
  last_attempt_at: string | null;
  status: "pending" | "sent" | "failed" | "skipped";
  event_type: string;
  ticket_id: number | null;
  recipient_emp_no: string | null;
  recipient_name: string | null;
  recipient_email: string;
  subject: string;
  attempts: number;
  error_message: string | null;
};

const STATUS_META: Record<MailLog["status"], { label: string; variant: "success" | "danger" | "warning" | "neutral" }> = {
  sent: { label: "성공", variant: "success" },
  failed: { label: "실패", variant: "danger" },
  pending: { label: "대기", variant: "warning" },
  skipped: { label: "건너뜀", variant: "neutral" },
};

// mail_events.py의 event_type
const EVENT_LABELS: Record<string, string> = {
  ticket_created: "접수 확인(요청자)",
  ticket_created_admin: "신규 요청(담당자)",
  status_changed: "상태 변경(요청자)",
  comment_requester: "담당자 답변(요청자)",
  comment_admin: "요청자 답변(담당자)",
  assignee_added: "담당자 지정",
  reply_and_resolved: "답변·완료(요청자)",
  mention: "멘션",
  reopen_received: "재요청(담당자)",
};

const STATUS_FILTER_ITEMS = [
  { value: "all", label: "전체 상태" },
  { value: "failed", label: "실패" },
  { value: "sent", label: "성공" },
  { value: "pending", label: "대기" },
  { value: "skipped", label: "건너뜀" },
];

function formatDate(v?: string | null) {
  if (!v) return "-";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleString("ko-KR", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
}

function MailServerCard() {
  const { data } = useQuery({
    queryKey: ["admin-mail-setting"],
    queryFn: () => api<MailSettingOut>("/admin/mail/settings"),
  });
  // 폼 초기값을 저장된 값으로 채우기 위해 데이터가 온 뒤에 마운트한다
  if (!data) return <div className="h-48 rounded-xl border border-border bg-card shadow-sm animate-pulse" />;
  return <MailServerForm data={data} />;
}

function MailServerForm({ data }: { data: MailSettingOut }) {
  const qc = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    smtp_host: data.smtp_host ?? "",
    smtp_port: data.smtp_port ? String(data.smtp_port) : "",
    smtp_from: data.smtp_from ?? "",
  });
  const [testTo, setTestTo] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string | null } | null>(null);

  const body = () => ({
    smtp_host: form.smtp_host.trim() || null,
    smtp_port: form.smtp_port.trim() ? Number(form.smtp_port) : null,
    smtp_from: form.smtp_from.trim() || null,
  });

  const saveM = useMutation({
    mutationFn: () => api<MailSettingOut>("/admin/mail/settings", { method: "PATCH", body: body() }),
    onSuccess: (result) => qc.setQueryData(["admin-mail-setting"], result),
    onError: (err: Error) => setErrorMessage(err.message || "저장에 실패했습니다."),
  });

  const testM = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; error: string | null }>("/admin/mail/settings/test", {
        method: "POST",
        body: { ...body(), to: testTo.trim() },
      }),
    onMutate: () => setTestResult(null),
    onSuccess: (result) => setTestResult(result),
    onError: (err: Error) => setTestResult({ ok: false, error: err.message || "테스트 발송에 실패했습니다." }),
  });

  const portInvalid = form.smtp_port.trim() !== "" && !/^\d{1,5}$/.test(form.smtp_port.trim());

  return (
    <Card padding="lg" className="rounded-xl border border-border bg-card shadow-sm">
      <ErrorDialog message={errorMessage} onClose={() => setErrorMessage(null)} />
      <h3 className="text-base font-semibold text-foreground">메일 서버</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        저장하면 다음 발송부터 바로 적용됩니다(재시작 불필요). 칸을 비워 두면 서버 환경변수(.env) 값을 사용합니다.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr_2fr]">
        <Field>
          <FieldLabel>SMTP 주소</FieldLabel>
          <Input
            value={form.smtp_host}
            placeholder={data.env_smtp_host ? `.env: ${data.env_smtp_host}` : "예: smtp.example.com"}
            onChange={(e) => setForm({ ...form, smtp_host: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel>포트</FieldLabel>
          <Input
            inputMode="numeric"
            value={form.smtp_port}
            placeholder={`.env: ${data.env_smtp_port}`}
            onChange={(e) => setForm({ ...form, smtp_port: e.target.value })}
            aria-invalid={portInvalid}
          />
        </Field>
        <Field>
          <FieldLabel>보내는 주소</FieldLabel>
          <Input
            type="email"
            value={form.smtp_from}
            placeholder={data.env_smtp_from ? `.env: ${data.env_smtp_from}` : "예: itdesk@example.com"}
            onChange={(e) => setForm({ ...form, smtp_from: e.target.value })}
          />
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-end gap-2">
          <Field className="w-72">
            <FieldLabel>테스트 받을 주소</FieldLabel>
            <Input type="email" value={testTo} placeholder="me@example.com" onChange={(e) => setTestTo(e.target.value)} />
          </Field>
          <Button variant="outline" disabled={!testTo.trim() || portInvalid || testM.isPending} onClick={() => testM.mutate()}>
            {testM.isPending ? "보내는 중…" : "테스트 발송"}
          </Button>
        </div>
        <Button disabled={portInvalid || saveM.isPending} onClick={() => saveM.mutate()}>
          {saveM.isPending ? "저장 중…" : "저장"}
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">테스트 발송은 저장하지 않은 입력값으로도 보내 볼 수 있습니다.</p>

      {testResult && (
        <p className={`mt-2 text-sm ${testResult.ok ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--color-danger-600)]"}`}>
          {testResult.ok ? "✓ 발송했습니다. 받은편지함을 확인하세요." : `✗ 실패: ${testResult.error}`}
        </p>
      )}

      {data.updated_at && (
        <div className="mt-4 border-t border-border pt-4 text-[15px] text-muted-foreground">
          마지막 변경: {formatDate(data.updated_at)}
          {data.updated_by_emp_no && ` · ${data.updated_by_emp_no}`}
        </div>
      )}
    </Card>
  );
}

function MailLogCard() {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState(""); // 엔터/검색 버튼 시점에만 반영
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (query) params.set("q", query);
  if (dateFrom) params.set("date_from", dateFrom);
  if (dateTo) params.set("date_to", dateTo);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin-mail-logs", params.toString()],
    queryFn: () => api<{ total: number; items: MailLog[] }>(`/admin/mail/logs?${params.toString()}`),
  });

  return (
    <Card padding="lg" className="rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">발송 내역</h3>
          <p className="mt-1 text-sm text-muted-foreground">최근 30일 보관 · 실패는 최대 3회 자동 재시도</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RiRefreshLine className={isFetching ? "animate-spin" : ""} /> 새로고침
        </Button>
      </div>

      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
      >
        <Select items={STATUS_FILTER_ITEMS} value={status} onValueChange={(v) => setStatus(v ?? "all")}>
          <SelectTrigger className="h-9 w-32 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTER_ITEMS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input type="date" className="w-40" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="시작일" />
        <span className="text-muted-foreground">~</span>
        <Input type="date" className="w-40" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="종료일" />
        <Input
          className="w-64"
          value={q}
          placeholder="받는 사람 · 이메일 · 제목 · 요청번호"
          onChange={(e) => setQ(e.target.value)}
        />
        <Button type="submit" variant="outline">
          검색
        </Button>
      </form>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium whitespace-nowrap">시각</th>
              <th className="px-3 py-2 font-medium">상태</th>
              <th className="px-3 py-2 font-medium">종류</th>
              <th className="px-3 py-2 font-medium">받는 사람</th>
              <th className="px-3 py-2 font-medium">요청</th>
              <th className="px-3 py-2 font-medium">제목</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  불러오는 중…
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  내역이 없습니다.
                </td>
              </tr>
            )}
            {data?.items.map((log) => {
              const meta = STATUS_META[log.status] ?? { label: log.status, variant: "neutral" as const };
              const hasDetail = !!log.error_message;
              const open = openId === log.id;
              return (
                <Fragment key={log.id}>
                  <tr
                    className={`border-t border-border ${hasDetail ? "cursor-pointer hover:bg-muted/40" : ""}`}
                    onClick={() => hasDetail && setOpenId(open ? null : log.id)}
                  >
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDate(log.created_at)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {log.attempts > 1 && <span className="ml-1 text-xs text-muted-foreground">{log.attempts}회</span>}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{EVENT_LABELS[log.event_type] ?? log.event_type}</td>
                    <td className="px-3 py-2">
                      <div className="whitespace-nowrap">{log.recipient_name ?? log.recipient_emp_no ?? "-"}</div>
                      <div className="text-xs text-muted-foreground">{log.recipient_email}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {log.ticket_id ? (
                        <Link
                          href={`/admin/tickets/${log.ticket_id}`}
                          className="text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          #{log.ticket_id}
                        </Link>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {log.subject}
                      {hasDetail && !open && <span className="ml-2 text-xs text-muted-foreground">▸ 사유 보기</span>}
                    </td>
                  </tr>
                  {open && (
                    <tr className="bg-muted/30">
                      <td colSpan={6} className="px-3 py-2 text-sm">
                        <span className="font-medium">사유:</span>{" "}
                        <span className="font-mono break-all">{log.error_message}</span>
                        {log.last_attempt_at && (
                          <span className="ml-2 text-muted-foreground">(마지막 시도 {formatDate(log.last_attempt_at)})</span>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {data && data.total > data.items.length && (
        <p className="mt-2 text-sm text-muted-foreground">
          전체 {data.total}건 중 최근 {data.items.length}건만 표시합니다. 조건을 좁혀 검색하세요.
        </p>
      )}
    </Card>
  );
}

export default function MailSettings() {
  const me = useMe();
  const router = useRouter();
  const isAdmin = me.role === "admin";

  useEffect(() => {
    if (!isAdmin) router.replace("/home");
  }, [isAdmin, router]);

  if (!isAdmin) return null;

  return (
    <div className="space-y-6">
      <MailServerCard />
      <MailLogCard />
    </div>
  );
}
