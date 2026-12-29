"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAiStatus } from "@/lib/use-ai-status";
import PersonaDialogBody from "./PersonaDialogBody";
import type { PetLook } from "@/components/pet/pixelPets";
import type { RequesterAnalyticsSummary, PersonaResponse } from "@/lib/requester-analytics";

type MyRequestAnalyticsOut = RequesterAnalyticsSummary & { org_avg_resolution_hours: number | null };

/** 로그인한 본인의 요청 성향만 보여준다 — 서버 쪽에서도 인증 토큰의 emp_no로만 조회하므로
 * (경로/쿼리로 다른 사람의 emp_no를 넘길 방법 자체가 없음) 다른 사용자의 데이터가 노출될 수 없다. */
export default function MyPersonaDialog({
  open,
  onOpenChange,
  look,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  look: PetLook;
}) {
  const { data: aiStatus } = useAiStatus();

  const {
    data: summary,
    isLoading: summaryLoading,
    isError: summaryError,
  } = useQuery({
    queryKey: ["my-request-analytics"],
    queryFn: () => api<MyRequestAnalyticsOut>("/me/request-analytics", { suppressRedirect: true }),
    enabled: open,
    staleTime: 30_000,
    retry: false,
  });

  const {
    data: persona,
    isLoading: personaLoading,
    isError: personaError,
  } = useQuery({
    queryKey: ["my-request-persona"],
    queryFn: () => api<PersonaResponse>("/me/request-analytics/persona", { suppressRedirect: true }),
    enabled: open && !!summary && aiStatus?.ai_available === true,
    staleTime: Infinity,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>내 요청 성향</DialogTitle>
        </DialogHeader>
        {summaryLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">불러오는 중...</div>
        ) : summaryError || !summary ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            아직 작성한 요청이 없어요. 요청을 작성하면 성향을 보여드릴게요!
          </div>
        ) : (
          <PersonaDialogBody
            summary={summary}
            look={look}
            orgAvgResolutionHours={summary.org_avg_resolution_hours}
            personaLoading={personaLoading}
            personaUnavailable={aiStatus != null && !aiStatus.ai_available}
            personaError={personaError}
            personaText={persona?.persona}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
