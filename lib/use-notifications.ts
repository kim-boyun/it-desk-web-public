"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** 티켓 상세에 들어오면 해당 티켓 관련 알림을 서버에서 읽음 처리한다. */
export function useMarkNotificationsReadWhenViewingTicket(ticketId: number | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (ticketId === undefined || !Number.isFinite(ticketId) || ticketId <= 0) return;
    let cancelled = false;
    void (async () => {
      try {
        await api<{ ok: boolean }>("/notifications/mark-read-by-ticket", {
          method: "POST",
          body: { ticket_id: ticketId },
        });
        if (!cancelled) await qc.invalidateQueries({ queryKey: ["notifications"] });
      } catch {
        // 알림 동기화 실패는 상세 화면 사용을 막지 않음
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ticketId, qc]);
}
