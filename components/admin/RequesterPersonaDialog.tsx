"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pickDecorativePet } from "@/lib/decorative-pet";
import { useAiStatus } from "@/lib/use-ai-status";
import PersonaDialogBody from "@/components/persona/PersonaDialogBody";
import { displayName, type RequesterAnalyticsSummary, type PersonaResponse } from "@/lib/requester-analytics";

export default function RequesterPersonaDialog({
  summary,
  open,
  onOpenChange,
  orgAvgResolutionHours,
}: {
  summary: RequesterAnalyticsSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgAvgResolutionHours: number | null;
}) {
  const empNo = summary?.emp_no;
  const { data: aiStatus } = useAiStatus();

  const { data: persona, isLoading, isError } = useQuery({
    queryKey: ["requester-persona", empNo],
    queryFn: () => api<PersonaResponse>(`/admin/analytics/requesters/${empNo}/persona`, { suppressRedirect: true }),
    enabled: open && !!empNo && aiStatus?.ai_available === true,
    staleTime: Infinity,
  });

  if (!summary) return null;

  const look = pickDecorativePet(summary.emp_no);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="sr-only">{displayName(summary)}의 요청 성향</DialogTitle>
        </DialogHeader>
        <PersonaDialogBody
          summary={summary}
          look={look}
          orgAvgResolutionHours={orgAvgResolutionHours}
          personaLoading={isLoading}
          personaUnavailable={aiStatus != null && !aiStatus.ai_available}
          personaError={isError}
          personaText={persona?.persona}
        />
      </DialogContent>
    </Dialog>
  );
}
