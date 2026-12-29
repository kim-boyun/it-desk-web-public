"use client";

import { useEffect } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { getToken } from "./auth";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

/**
 * SSE 채널을 구독하다가 이벤트가 오면 해당 queryKey를 invalidate해서 재조회시킨다.
 * EventSource는 커스텀 헤더를 못 보내서 토큰을 쿼리스트링으로 넘긴다.
 */
export function useSseInvalidate(channelPath: string, queryKey: QueryKey, enabled = true) {
  const queryClient = useQueryClient();
  const queryKeyStr = JSON.stringify(queryKey);

  useEffect(() => {
    if (!enabled) return;
    const token = getToken();
    if (!token || !baseUrl) return;

    const es = new EventSource(`${baseUrl}${channelPath}?token=${encodeURIComponent(token)}`);
    es.onmessage = () => {
      queryClient.invalidateQueries({ queryKey });
    };
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelPath, queryKeyStr, enabled, queryClient]);
}
