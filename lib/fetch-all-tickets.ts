import { api } from "@/lib/api";

// 백엔드 /tickets 는 한 번에 최대 1000건만 준다(limit ≤ 1000).
// 관리자 목록·통계는 화면에서 거르고 세기 때문에, 1000건을 넘으면 오래된 요청이 조용히 빠졌다.
// offset 을 늘려 가며 마지막 페이지까지 모두 받아 온다.
const PAGE = 1000;
const MAX_PAGES = 50; // 안전장치: 5만 건

export async function fetchAllTickets<T>(query = "scope=all"): Promise<T[]> {
  const all: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const res = await api<T[] | { items?: T[]; data?: T[] }>(
      `/tickets?${query}&limit=${PAGE}&offset=${i * PAGE}`
    );
    const rows = Array.isArray(res) ? res : (res.items ?? res.data ?? []);
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}
