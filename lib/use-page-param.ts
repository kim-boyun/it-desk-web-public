"use client";

import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * 목록 페이지 번호를 ?page= 쿼리에 동기화한다.
 * 상세 페이지로 이동 후 뒤로가기를 눌러도 브라우저 히스토리에 저장된
 * URL의 page 값으로 복원되도록 하기 위함 (컴포넌트가 다시 마운트되어도 유지됨).
 */
export function usePageParam(pathname: string) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [page, setPageState] = useState(() => {
    const fromUrl = Number(searchParams.get("page"));
    return Number.isFinite(fromUrl) && fromUrl > 0 ? fromUrl : 1;
  });

  const setPage = useCallback(
    (next: number) => {
      setPageState(next);
      const params = new URLSearchParams(searchParams.toString());
      if (next <= 1) params.delete("page");
      else params.set("page", String(next));
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, searchParams, pathname]
  );

  return [page, setPage] as const;
}
