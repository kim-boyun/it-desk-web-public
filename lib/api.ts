import { clearToken, getToken } from "./auth";

function handleRedirectForStatus(status: number) {
  if (typeof window === "undefined") return;
  if (![401, 403, 404].includes(status)) return;

  const path = window.location.pathname;
  // 로그인 화면에서의 401 등은 폼에서 메시지로 처리 — 전역 리다이렉트 시 팝업이 즉시 사라짐
  if (path === "/login" || path.startsWith("/login/")) {
    return;
  }

  const token = getToken();
  if (!token) {
    const redirect = encodeURIComponent(path);
    window.location.href = `/login?redirect=${redirect}`;
    return;
  }

  // 토큰은 있으나 API가 401 → 만료/무효로 보고 로그인으로 보냄 (기존: 무조건 /home 으로 보내던 동작 개선)
  if (status === 401) {
    clearToken();
    window.location.href = `/login?redirect=${encodeURIComponent(path)}`;
    return;
  }

  if (path !== "/home") {
    window.location.href = "/home";
  }
}

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

if (!baseUrl) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL is not set");
}

type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/**
 * 일부 WAF는 PATCH/PUT/DELETE를 차단한다. 백엔드에 POST 병행 라우트가 있으므로
 * 브라우저 요청만 POST로 보낸다 (기존 PATCH/PUT/DELETE API는 백엔드에서 유지).
 * 직접 `fetch`를 쓸 때는 이 함수로 method/path를 맞춘 뒤 호출할 것.
 */
export function rewriteMutationForWaf(method: HttpMethod | undefined, path: string): { method: HttpMethod; path: string } {
  const m = method ?? "GET";
  if (m === "PATCH" || m === "PUT") {
    return { method: "POST", path };
  }
  if (m === "DELETE") {
    const q = path.indexOf("?");
    if (q === -1) {
      return { method: "POST", path: `${path}/delete` };
    }
    return { method: "POST", path: `${path.slice(0, q)}/delete${path.slice(q)}` };
  }
  return { method: m, path };
}

export async function api<T>(
  path: string,
  opts: { method?: HttpMethod; body?: unknown; headers?: Record<string, string>; suppressRedirect?: boolean } = {}
): Promise<T> {
  const token = getToken();
  // body가 있는데 method 생략 시 브라우저는 GET+body를 허용하지 않음 → POST로 간주
  const rawMethod =
    opts.method ?? (opts.body !== undefined && opts.body !== null ? "POST" : "GET");
  const { method, path: reqPath } = rewriteMutationForWaf(rawMethod, path);

  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  if (!res.ok) {
    // 호출부에서 404 등을 정상적인 "빈 상태"로 직접 처리하는 경우(예: 아직 작성한 요청이 없는 사용자)
    // 전역 리다이렉트가 그 처리를 가로채고 페이지를 벗어나 버리므로 opt-out을 허용한다.
    if (!opts.suppressRedirect) handleRedirectForStatus(res.status);
    // 응답 바디가 json일 수도 있고 아닐 수도 있어 안전하게 처리
    const text = await res.text().catch(() => "");
    throw new Error(`API ${res.status} ${res.statusText}: ${text}`);
  }

  return (await res.json()) as T;
}

export async function apiForm<T>(
  path: string,
  form: FormData,
  opts: { method?: HttpMethod; headers?: Record<string, string> } = {}
): Promise<T> {
  const token = getToken();
  // multipart 업로드는 항상 POST 계열. method 미지정 시 GET이 되면 "GET/HEAD cannot have body" 발생
  const { method, path: reqPath } = rewriteMutationForWaf(opts.method ?? "POST", path);

  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
      // ⚠️ Content-Type 절대 직접 넣지 말기 (브라우저가 boundary 포함해서 자동 설정함)
    },
    body: form,
  });

  if (!res.ok) {
    handleRedirectForStatus(res.status);
    const text = await res.text().catch(() => "");
    throw new Error(`API ${res.status} ${res.statusText}: ${text}`);
  }

  return (await res.json()) as T;
}
