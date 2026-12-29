import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";

/**
 * Downloads an attachment via the authenticated /attachments/{id}/download-url flow.
 * Object-storage presigned URLs are opened directly (must NOT carry our Bearer header).
 * Local-storage URLs go through an authenticated fetch -> blob -> anchor download,
 * since a plain navigation wouldn't carry the JWT (it lives in localStorage, not a cookie).
 */
export async function downloadAttachment(attachmentId: number): Promise<void> {
  const { url, filename: apiFilename } = await api<{ url: string; filename?: string }>(
    `/attachments/${attachmentId}/download-url`
  );
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
  const token = getToken();
  const isAbsolute = /^https?:\/\//i.test(url);
  const targetUrl = isAbsolute ? url : `${apiBase}${url}`;

  if (isAbsolute) {
    const a = document.createElement("a");
    a.href = targetUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  const res = await fetch(targetUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Download failed ${res.status}: ${text}`);
  }

  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") ?? "";
  const m = /filename="([^"]+)"/.exec(cd);
  const filename = apiFilename ?? m?.[1] ?? `attachment-${attachmentId}`;

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}
