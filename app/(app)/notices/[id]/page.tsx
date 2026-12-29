"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { EMPTY_DOC, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import { downloadAttachment as downloadFile } from "@/lib/download-attachment";
import PageHeader from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { RiMegaphoneLine, RiArrowLeftLine, RiEditLine, RiDeleteBinLine, RiSaveLine, RiCloseLine as XIcon } from "@remixicon/react";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import DatePicker from "@/components/DatePicker";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });
const RichTextViewer = dynamic(() => import("@/components/RichTextViewer"), { ssr: false });

type Attachment = {
  id: number;
  key: string;
  filename: string;
  content_type: string;
  size: number;
  notice_id: number | null;
  uploaded_emp_no: string;
  created_at?: string | null;
};

type Notice = {
  id: number;
  title: string;
  body: RichTextDoc;
  created_at: string;
  updated_at: string;
  is_pinned: boolean;
  pin_start_date: string | null;
  pin_end_date: string | null;
  is_popup: boolean;
  popup_start_date: string | null;
  popup_end_date: string | null;
  attachments: Attachment[];
};

type NoticeUpdatePayload = {
  title: string;
  body: RichTextDoc;
  is_pinned: boolean;
  pin_start_date: string | null;
  pin_end_date: string | null;
  is_popup: boolean;
  popup_start_date: string | null;
  popup_end_date: string | null;
};

export default function NoticeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const confirm = useConfirm();
  const noticeId = Number(params.id);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<NoticeUpdatePayload>({
    title: "",
    body: EMPTY_DOC,
    is_pinned: false,
    pin_start_date: null,
    pin_end_date: null,
    is_popup: false,
    popup_start_date: null,
    popup_end_date: null,
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<number | null>(null);

  const canEdit = useMemo(() => me.role === "admin", [me.role]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api<Notice>(`/notices/${noticeId}`)
      .then((data) => {
        if (!alive) return;
        setNotice(data);
        setDraft({
          title: data.title,
          body: data.body,
          is_pinned: data.is_pinned,
          pin_start_date: data.pin_start_date,
          pin_end_date: data.pin_end_date,
          is_popup: data.is_popup,
          popup_start_date: data.popup_start_date,
          popup_end_date: data.popup_end_date,
        });
        setError(null);
      })
      .catch((e: any) => {
        if (!alive) return;
        setError(e.message ?? "공지사항을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [noticeId]);

  const handleDelete = async () => {
    if (!notice) return;
    if (!(await confirm("삭제하시겠습니까?", { variant: "destructive", confirmLabel: "삭제" }))) return;
    setDeleting(true);
    try {
      await api(`/notices/${notice.id}`, { method: "DELETE" });
      router.push("/notices");
    } catch (e: any) {
      setError(e.message ?? "삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  const deleteExistingAttachment = async (attachmentId: number) => {
    setDeletingAttachmentId(attachmentId);
    try {
      await api(`/attachments/${attachmentId}`, { method: "DELETE" });
      setNotice((prev) =>
        prev ? { ...prev, attachments: prev.attachments.filter((a) => a.id !== attachmentId) } : prev
      );
    } catch (e: any) {
      setError(e.message ?? "첨부파일 삭제에 실패했습니다.");
    } finally {
      setDeletingAttachmentId(null);
    }
  };

  const handleSave = async () => {
    if (!notice) return;
    if (!draft.title.trim() || isEmptyDoc(draft.body)) {
      setError("제목과 내용을 입력하세요.");
      return;
    }
    if (draft.is_pinned) {
      if (!draft.pin_start_date || !draft.pin_end_date) {
        setError("상단 고정 기간을 입력하세요.");
        return;
      }
      if (draft.pin_start_date > draft.pin_end_date) {
        setError("상단 고정 기간의 시작일과 종료일을 확인하세요.");
        return;
      }
    }
    if (draft.is_popup) {
      if (!draft.popup_start_date || !draft.popup_end_date) {
        setError("팝업 기간을 입력하세요.");
        return;
      }
      if (draft.popup_start_date > draft.popup_end_date) {
        setError("팝업 기간의 시작일과 종료일을 확인하세요.");
        return;
      }
    }
    if (!(await confirm("변경을 저장하시겠습니까?"))) return;
    setSaving(true);
    try {
      await api<Notice>(`/notices/${notice.id}`,
        {
          method: "PATCH",
          body: {
            title: draft.title.trim(),
            body: draft.body,
            is_pinned: draft.is_pinned,
            pin_start_date: draft.is_pinned ? draft.pin_start_date : null,
            pin_end_date: draft.is_pinned ? draft.pin_end_date : null,
            is_popup: draft.is_popup,
            popup_start_date: draft.is_popup ? draft.popup_start_date : null,
            popup_end_date: draft.is_popup ? draft.popup_end_date : null,
          },
        }
      );
      const refreshed = await api<Notice>(`/notices/${notice.id}`);
      setNotice(refreshed);
      setDraft({
        title: refreshed.title,
        body: refreshed.body,
        is_pinned: refreshed.is_pinned,
        pin_start_date: refreshed.pin_start_date,
        pin_end_date: refreshed.pin_end_date,
        is_popup: refreshed.is_popup,
        popup_start_date: refreshed.popup_start_date,
        popup_end_date: refreshed.popup_end_date,
      });
      setEditing(false);
    } catch (e: any) {
      setError(e.message ?? "수정에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const downloadAttachment = async (attachmentId: number) => {
    setDownloadingId(attachmentId);
    try {
      await downloadFile(attachmentId);
    } catch (e: any) {
      setError(e.message ?? "첨부파일 다운로드에 실패했습니다.");
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fadeIn">
        <Card padding="lg">
          <div className="text-center text-sm text-muted-foreground">
            공지사항을 불러오는 중입니다...
          </div>
        </Card>
      </div>
    );
  }

  if (!notice) {
    return (
      <div className="space-y-6 animate-fadeIn">
        <Card padding="lg">
          <div className="space-y-2">
            <div className="text-sm text-muted-foreground">
              공지사항을 찾을 수 없습니다.
            </div>
            <Button
              variant="ghost"
              className="h-auto gap-2 p-0 text-sm font-medium normal-case text-[var(--color-primary-700)] hover:bg-transparent"
              onClick={() => router.push("/notices")}
            >
              <RiArrowLeftLine data-icon="inline-start" />
              목록으로
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title={editing ? "공지사항 수정" : notice.title}
        subtitle={editing ? "내용과 첨부파일을 수정할 수 있습니다." : undefined}
        icon={<RiMegaphoneLine className="h-7 w-7" strokeWidth={2} />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="gap-2 rounded-lg text-sm font-medium normal-case"
              onClick={() => router.push("/notices")}
              disabled={saving || deleting}
            >
              <RiArrowLeftLine data-icon="inline-start" />
              목록
            </Button>

            {canEdit && (
              <>
                {editing ? (
                  <>
                    <Button
                      variant="outline"
                      className="gap-2 rounded-lg text-sm font-medium normal-case"
                      onClick={() => {
                        setDraft({
                          title: notice.title,
                          body: notice.body,
                          is_pinned: notice.is_pinned,
                          pin_start_date: notice.pin_start_date,
                          pin_end_date: notice.pin_end_date,
                          is_popup: notice.is_popup,
                          popup_start_date: notice.popup_start_date,
                          popup_end_date: notice.popup_end_date,
                        });
                        setEditing(false);
                      }}
                      disabled={saving}
                    >
                      <XIcon data-icon="inline-start" />
                      취소
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-auto gap-2 rounded-lg px-3 py-2 text-sm font-semibold normal-case tracking-normal text-white hover:bg-transparent hover:text-white hover:opacity-80 hover:scale-[1.02] active:scale-[0.98] bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
                      onClick={handleSave}
                      disabled={saving}
                    >
                      <RiSaveLine data-icon="inline-start" />
                      저장
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      className="gap-2 rounded-lg text-sm font-medium normal-case"
                      onClick={() => setEditing(true)}
                    >
                      <RiEditLine data-icon="inline-start" />
                      수정
                    </Button>
                    <Button
                      variant="outline"
                      className="gap-2 rounded-lg text-sm font-semibold normal-case border-[var(--color-danger-300)] bg-[var(--color-danger-50)] text-[var(--color-danger-700)] hover:bg-[var(--color-danger-100)]"
                      onClick={handleDelete}
                      disabled={deleting}
                    >
                      <RiDeleteBinLine data-icon="inline-start" />
                      삭제
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        }
      />

      {error && (
        <div
          className="rounded-lg border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
        >
          {error}
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <div className="text-sm font-semibold text-foreground">
            공지 내용
          </div>
        </div>
        <div className="px-6 py-5">
          {editing ? (
            <>
              <Field className="mb-3">
                <FieldLabel>제목</FieldLabel>
                <Input
                  className="text-sm font-semibold"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                />
              </Field>
              <RichTextEditor
                value={draft.body}
                onChange={(doc) => setDraft((d) => ({ ...d, body: doc }))}
                minHeight="320px"
                onError={setError}
              />

              <div className="mt-5 border-t pt-4 space-y-4 border-border">
                <div className="text-sm font-semibold text-foreground">
                  노출 설정
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Checkbox
                    checked={draft.is_pinned}
                    onCheckedChange={(checked) => setDraft((d) => ({ ...d, is_pinned: checked === true }))}
                  />
                  상단 고정
                </label>
                {draft.is_pinned && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <DatePicker
                      value={draft.pin_start_date ?? ""}
                      onChange={(v) => setDraft((d) => ({ ...d, pin_start_date: v || null }))}
                    />
                    <DatePicker
                      value={draft.pin_end_date ?? ""}
                      onChange={(v) => setDraft((d) => ({ ...d, pin_end_date: v || null }))}
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Checkbox
                    checked={draft.is_popup}
                    onCheckedChange={(checked) => setDraft((d) => ({ ...d, is_popup: checked === true }))}
                  />
                  홈 팝업
                </label>
                {draft.is_popup && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <DatePicker
                      value={draft.popup_start_date ?? ""}
                      onChange={(v) => setDraft((d) => ({ ...d, popup_start_date: v || null }))}
                    />
                    <DatePicker
                      value={draft.popup_end_date ?? ""}
                      onChange={(v) => setDraft((d) => ({ ...d, popup_end_date: v || null }))}
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="prose max-w-none overflow-hidden text-foreground">
              <RichTextViewer value={notice.body} />
            </div>
          )}
        </div>
      </Card>

      {editing && notice.attachments.length > 0 ? (
        <Card padding="lg" className="space-y-2">
          <div className="text-sm font-semibold text-foreground">
            첨부파일
          </div>
          <p className="text-xs text-muted-foreground">
            새 첨부파일은 본문 편집기에 직접 드래그하거나 붙여넣어 추가하세요. 아래는 예전 방식으로
            등록된 파일입니다.
          </p>
          <div className="border rounded-lg overflow-hidden border-border">
            {notice.attachments.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between px-3 py-2 border-t"
              >
                <div className="text-sm text-foreground">
                  {a.filename}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded text-sm normal-case"
                    onClick={() => downloadAttachment(a.id)}
                    disabled={downloadingId === a.id}
                  >
                    {downloadingId === a.id ? "다운로드 중.." : "다운로드"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded text-sm normal-case border-[var(--color-danger-300)] bg-[var(--color-danger-50)] text-[var(--color-danger-700)]"
                    onClick={() => deleteExistingAttachment(a.id)}
                    disabled={deletingAttachmentId === a.id || saving}
                  >
                    {deletingAttachmentId === a.id ? "삭제 중.." : "삭제"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : !editing && notice.attachments.length > 0 ? (
        <Card padding="lg">
          <div className="text-sm font-semibold mb-3 text-foreground">
            첨부파일
          </div>
          <div className="border rounded-lg overflow-hidden border-border">
            {notice.attachments.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between px-3 py-2 border-t"
              >
                <div className="text-sm text-foreground">
                  {a.filename}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded text-sm normal-case"
                  onClick={() => downloadAttachment(a.id)}
                  disabled={downloadingId === a.id}
                >
                  {downloadingId === a.id ? "다운로드 중.." : "다운로드"}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
