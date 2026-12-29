"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export type AiStatus = { ai_available: boolean };

/** 관리자 토글 + 서버 인프라 설정을 합쳐 "지금 AI 기능을 실제로 쓸 수 있는지"를 알려준다.
 * 여러 컴포넌트가 동시에 써도 같은 쿼리 키로 캐시를 공유해 중복 요청하지 않는다. */
export function useAiStatus() {
  return useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api<AiStatus>("/settings/ai-status"),
    staleTime: 60_000,
  });
}
