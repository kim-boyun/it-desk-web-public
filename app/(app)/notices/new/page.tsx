"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { EMPTY_DOC, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import PageHeader from "@/components/PageHeader";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { Card } from "@/components/ui/card";
import { RiMegaphoneLine, RiArrowLeftLine, RiSaveLine } from "@remixicon/react";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import DatePicker from "@/components/DatePicker";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

const UNSAVED_MESSAGE = "이 페이지를 나가시겠습니까?\n변경사항이 저장되지 않을 수 있습니다.";

type NoticeOut = {
  id: number;
};

type NoticePeriodPayload = {
  title: string;
  body: RichTextDoc;
  is_pinned: boolean;
  pin_start_date: string | null;
  pin_end_date: string | null;
  is_popup: boolean;
  popup_start_date: string | null;
  popup_end_date: string | null;
};

export default function NewNoticePage() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [body, setBody] = useState<RichTextDoc>(EMPTY_DOC);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [pinStartDate, setPinStartDate] = useState("");
  const [pinEndDate, setPinEndDate] = useState("");
  const [isPopup, setIsPopup] = useState(false);
  const [popupStartDate, setPopupStartDate] = useState("");
  const [popupEndDate, setPopupEndDate] = useState("");

  const goBackWithFallback = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.replace("/notices");
  };

  const canEdit = me.role === "admin";

  useUnsavedChangesWarning(isDirty);

  useEffect(() => {
    if (!canEdit) {
      router.replace("/notices");
    }
  }, [canEdit, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle || isEmptyDoc(body)) {
      setErr("제목과 내용을 입력하세요.");
      return;
    }
    if (isPinned) {
      if (!pinStartDate || !pinEndDate) {
        setErr("상단 고정 기간을 입력하세요.");
        return;
      }
      if (pinStartDate > pinEndDate) {
        setErr("상단 고정 기간의 시작일과 종료일을 확인하세요.");
        return;
      }
    }
    if (isPopup) {
      if (!popupStartDate || !popupEndDate) {
        setErr("팝업 기간을 입력하세요.");
        return;
      }
      if (popupStartDate > popupEndDate) {
        setErr("팝업 기간의 시작일과 종료일을 확인하세요.");
        return;
      }
    }
    if (!(await confirm("등록하시겠습니까?"))) return;

    setSaving(true);
    try {
      const payload: NoticePeriodPayload = {
        title: trimmedTitle,
        body,
        is_pinned: isPinned,
        pin_start_date: isPinned ? pinStartDate : null,
        pin_end_date: isPinned ? pinEndDate : null,
        is_popup: isPopup,
        popup_start_date: isPopup ? popupStartDate : null,
        popup_end_date: isPopup ? popupEndDate : null,
      };
      await api<NoticeOut>("/notices", {
        method: "POST",
        body: payload,
      });

      setIsDirty(false);
      router.replace("/notices");
    } catch (e: any) {
      setErr(e.message ?? "공지사항 등록에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) return null;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 animate-fadeIn">
      <PageHeader
        title="공지사항 등록"
        subtitle="새 공지사항을 등록합니다."
        icon={<RiMegaphoneLine className="h-7 w-7" strokeWidth={2} />}
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full min-w-0">
            <Button
              type="button"
              variant="outline"
              className="gap-2 rounded-lg text-sm font-medium normal-case"
              onClick={async () => {
                if (isDirty && !(await confirm(UNSAVED_MESSAGE))) return;
                goBackWithFallback();
              }}
              disabled={saving}
            >
              <RiArrowLeftLine data-icon="inline-start" />
              돌아가기
            </Button>
            <Button
              type="submit"
              variant="ghost"
              className="h-auto gap-2 rounded-lg px-4 py-2 text-sm font-semibold normal-case tracking-normal text-white hover:bg-transparent hover:text-white hover:opacity-80 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
              disabled={saving}
            >
              <RiSaveLine data-icon="inline-start" />
              등록
            </Button>
          </div>
        }
      />

      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <div className="text-sm font-semibold text-foreground">
            공지 내용
          </div>
        </div>
        <div className="px-6 py-5 space-y-5">
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel>제목</FieldLabel>
              <span className="text-xs text-muted-foreground">
                {title.length}/255
              </span>
            </div>
            <Input
              className="text-sm font-semibold"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsDirty(true);
              }}
              placeholder="제목을 입력하세요."
              maxLength={255}
            />
          </Field>

          <Field>
            <FieldLabel>내용</FieldLabel>
            <RichTextEditor
              value={body}
              onChange={(next) => {
                setBody(next);
                setIsDirty(true);
              }}
              placeholder="공지사항 내용을 입력하세요."
              minHeight="320px"
              onError={setErr}
            />
          </Field>
        </div>
      </Card>

      {err && (
        <div
          className="rounded-lg border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
        >
          {err}
        </div>
      )}

      <Card padding="lg" className="space-y-4">
        <div className="text-sm font-semibold text-foreground">
          노출 설정
        </div>
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Checkbox
              checked={isPinned}
              onCheckedChange={(checked) => {
                setIsPinned(checked === true);
                setIsDirty(true);
              }}
            />
            상단 고정
          </label>
          {isPinned && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field>
                <FieldLabel className="text-xs text-muted-foreground">시작일</FieldLabel>
                <DatePicker
                  value={pinStartDate}
                  onChange={(v) => {
                    setPinStartDate(v);
                    setIsDirty(true);
                  }}
                />
              </Field>
              <Field>
                <FieldLabel className="text-xs text-muted-foreground">종료일</FieldLabel>
                <DatePicker
                  value={pinEndDate}
                  onChange={(v) => {
                    setPinEndDate(v);
                    setIsDirty(true);
                  }}
                />
              </Field>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Checkbox
              checked={isPopup}
              onCheckedChange={(checked) => {
                setIsPopup(checked === true);
                setIsDirty(true);
              }}
            />
            홈 팝업
          </label>
          {isPopup && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field>
                <FieldLabel className="text-xs text-muted-foreground">시작일</FieldLabel>
                <DatePicker
                  value={popupStartDate}
                  onChange={(v) => {
                    setPopupStartDate(v);
                    setIsDirty(true);
                  }}
                />
              </Field>
              <Field>
                <FieldLabel className="text-xs text-muted-foreground">종료일</FieldLabel>
                <DatePicker
                  value={popupEndDate}
                  onChange={(v) => {
                    setPopupEndDate(v);
                    setIsDirty(true);
                  }}
                />
              </Field>
            </div>
          )}
        </div>
      </Card>
    </form>
  );
}
