"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { EMPTY_DOC, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import PageHeader from "@/components/PageHeader";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RiQuestionLine, RiArrowLeftLine, RiSaveLine } from "@remixicon/react";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

const UNSAVED_MESSAGE = "이 페이지를 떠나시겠습니까?\n변경사항이 저장되지 않을 수 있습니다.";


export default function NewFaqPage() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const { categories, loading: categoryLoading } = useTicketCategories();

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<RichTextDoc>(EMPTY_DOC);
  const [categoryId, setCategoryId] = useState<string>("none");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const goBackWithFallback = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.replace("/faq");
  };

  const canEdit = useMemo(() => me.role === "admin", [me.role]);

  useUnsavedChangesWarning(isDirty);

  useEffect(() => {
    if (!canEdit) {
      router.replace("/faq");
    }
  }, [canEdit, router]);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const trimmedQ = question.trim();
    if (!trimmedQ || isEmptyDoc(answer)) {
      setErr("질문과 답변을 입력하세요.");
      return;
    }
    if (!(await confirm("등록하시겠습니까?"))) return;

    setSaving(true);
    try {
      const resolvedCategoryId = categoryId !== "none" ? Number(categoryId) : null;
      await api("/faqs", {
        method: "POST",
        body: {
          question: trimmedQ,
          answer,
          category_id: resolvedCategoryId,
        },
      });
      setIsDirty(false);
      router.replace("/faq");
    } catch (e: any) {
      setErr(e.message ?? "FAQ 등록에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) return null;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="FAQ 등록"
        subtitle="자주 묻는 질문을 추가합니다."
        icon={<RiQuestionLine className="h-7 w-7" strokeWidth={2} />}
        actions={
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
        }
      />

      <Card padding="none" className="overflow-hidden">
        <form onSubmit={handleSubmit}>
          <div className="px-6 py-4 border-b border-border">
            <div className="text-sm font-semibold text-foreground">
              기본 정보
            </div>
          </div>

          <div className="px-6 py-5 space-y-5">
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel>질문</FieldLabel>
                <span className="text-xs text-muted-foreground">
                  {question.length}/255
                </span>
              </div>
              <Input
                value={question}
                onChange={(e) => {
                  setQuestion(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="질문을 입력하세요."
                maxLength={255}
              />
            </Field>

            <Field>
              <FieldLabel>카테고리</FieldLabel>
              <Select
                value={categoryId}
                onValueChange={(v) => {
                  if (!v) return;
                  setCategoryId(v);
                  setIsDirty(true);
                }}
                disabled={categoryLoading}
              >
                <SelectTrigger className="w-full border px-3 h-10 rounded-lg bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">카테고리 선택 안 함</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={String(cat.id)}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {categoryLoading && (
                <div className="text-xs text-muted-foreground">
                  카테고리를 불러오는 중...
                </div>
              )}
            </Field>

            <Field>
              <FieldLabel>답변</FieldLabel>
              <RichTextEditor
                value={answer}
                onChange={(next) => {
                  setAnswer(next);
                  setIsDirty(true);
                }}
                onError={setErr}
                placeholder="답변을 입력하세요."
              />
            </Field>

            {err && (
              <div
                className="rounded-lg border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
              >
                {err}
              </div>
            )}
          </div>

          <div
            className="px-6 py-4 border-t flex items-center justify-end gap-2 border-border"
          >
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
        </form>
      </Card>
    </div>
  );
}
