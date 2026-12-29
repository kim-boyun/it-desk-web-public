"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import ErrorDialog from "@/components/ErrorDialog";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

type AiSettingOut = {
  ai_enabled: boolean;
  infra_ai_configured: boolean;
  updated_at: string | null;
  updated_by_emp_no: string | null;
};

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

export default function AiSettings() {
  const me = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (me.role !== "admin") {
    router.replace("/home");
    return null;
  }

  const { data, isLoading } = useQuery({
    queryKey: ["admin-ai-setting"],
    queryFn: () => api<AiSettingOut>("/admin/settings/ai"),
    staleTime: 10_000,
  });

  const updateM = useMutation({
    mutationFn: (ai_enabled: boolean) =>
      api<AiSettingOut>("/admin/settings/ai", { method: "PATCH", body: { ai_enabled } }),
    onSuccess: (result) => {
      qc.setQueryData(["admin-ai-setting"], result);
      qc.invalidateQueries({ queryKey: ["ai-status"] });
    },
    onError: (err: any) => {
      setErrorMessage(err?.message ?? "설정 변경에 실패했습니다.");
    },
  });

  const infraConfigured = data?.infra_ai_configured ?? true;

  return (
    <div className="space-y-6">
      <ErrorDialog message={errorMessage} onClose={() => setErrorMessage(null)} />

      <Card padding="lg" className="rounded-xl border border-border bg-card shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-foreground">AI 기능 사용</h3>
              {!infraConfigured && (
                <Badge variant="neutral" size="sm">
                  서버 미구성
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              끄면 요청 분석·초안 생성·성향 코멘트 등 AI를 사용하는 모든 기능이 서비스 전체에서
              비활성화되고, 해당 화면들은 자동으로 수동 입력 방식으로 전환됩니다.
            </p>
            {!infraConfigured && (
              <p className="mt-2 text-sm text-[var(--color-danger-600)]">
                서버에 AI 연결이 구성되어 있지 않아 이 토글을 켜도 AI 기능은 계속 비활성 상태입니다.
                관리자에게 서버 설정 확인을 요청하세요.
              </p>
            )}
          </div>
          <Switch
            checked={data?.ai_enabled ?? false}
            onCheckedChange={(checked) => updateM.mutate(checked)}
            disabled={isLoading || updateM.isPending}
            aria-label="AI 기능 사용 토글"
          />
        </div>

        {data && (
          <div className="mt-4 border-t border-border pt-4 text-[15px] text-muted-foreground">
            마지막 변경: {formatDate(data.updated_at)}
            {data.updated_by_emp_no && ` · ${data.updated_by_emp_no}`}
          </div>
        )}
      </Card>
    </div>
  );
}
