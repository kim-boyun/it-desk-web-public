"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import { useMe } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { EMPTY_DOC, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { Badge } from "@/components/ui/badge";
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

type Faq = {
  id: number;
  question: string;
  answer: RichTextDoc;
  category_id: number | null;
  category_name: string | null;
  category_code: string | null;
  created_at: string;
  updated_at: string;
};

export default function EditFaqPage() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const faqId = Number(params.id);
  const { categories, loading: categoryLoading } = useTicketCategories();

  const [faq, setFaq] = useState<Faq | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<RichTextDoc>(EMPTY_DOC);
  const [categoryId, setCategoryId] = useState<string>("none");
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const canEdit = useMemo(() => me.role === "admin", [me.role]);

  useEffect(() => {
    if (!canEdit) {
      router.replace("/faq");
      return;
    }
    let alive = true;
    setLoading(true);
    api<Faq>(`/faqs/${faqId}`)
      .then((faqData) => {
        if (!alive) return;
        setFaq(faqData);
        setQuestion(faqData.question);
        setAnswer(faqData.answer);
        setCategoryId(faqData.category_id ? String(faqData.category_id) : "none");
        setErr(null);
      })
      .catch((e: any) => {
        if (!alive) return;
        setErr(e.message ?? "FAQ를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [canEdit, faqId, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const trimmedQ = question.trim();
    if (!trimmedQ || isEmptyDoc(answer)) {
      setErr("질문과 답변을 입력하세요.");
      return;
    }
    if (!(await confirm("변경을 저장하시겠습니까?"))) return;
    setSaving(true);
    try {
      const resolvedCategoryId = categoryId !== "none" ? Number(categoryId) : null;
      const updated = await api<Faq>(`/faqs/${faqId}`,
        {
          method: "PATCH",
          body: {
            question: trimmedQ,
            answer,
            category_id: resolvedCategoryId,
          },
        }
      );
      setFaq(updated);
      router.replace("/faq");
    } catch (e: any) {
      setErr(e.message ?? "FAQ 수정에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) return null;

  if (loading) {
    return (
      <div className="space-y-6 animate-fadeIn">
        <Card padding="lg">
          <div className="text-center text-sm text-muted-foreground">
            FAQ를 불러오는 중입니다...
          </div>
        </Card>
      </div>
    );
  }

  if (!faq) {
    return (
      <div className="space-y-6 animate-fadeIn">
        <Card padding="lg">
          <div className="space-y-2">
            <div className="text-sm text-muted-foreground">
              FAQ를 찾을 수 없습니다.
            </div>
            <Button
              variant="ghost"
              className="h-auto gap-2 p-0 text-sm font-medium normal-case text-[var(--color-primary-700)] hover:bg-transparent"
              onClick={() => router.push("/faq")}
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
        title="FAQ 수정"
        subtitle="질문과 답변을 수정합니다."
        icon={<RiQuestionLine className="h-7 w-7" strokeWidth={2} />}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" size="sm">
              FAQ #{faq.id}
            </Badge>
          </div>
        }
        actions={
          <Button
            variant="outline"
            className="gap-2 rounded-lg text-sm font-medium normal-case"
            onClick={() => router.push("/faq")}
            disabled={saving}
          >
            <RiArrowLeftLine data-icon="inline-start" />
            목록
          </Button>
        }
      />

      <Card padding="none" className="overflow-hidden">
        <form onSubmit={handleSubmit}>
          <div className="px-6 py-4 border-b border-border">
            <div className="text-sm font-semibold text-foreground">
              내용 수정
            </div>
          </div>

          <div className="px-6 py-5 space-y-5">
            <Field>
              <FieldLabel>질문</FieldLabel>
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="질문을 입력하세요."
              />
            </Field>

            <Field>
              <FieldLabel>카테고리</FieldLabel>
              <Select value={categoryId} onValueChange={(v) => v && setCategoryId(v)} disabled={categoryLoading}>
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
              <RichTextEditor value={answer} onChange={setAnswer} onError={setErr} placeholder="답변을 입력하세요." />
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
              저장
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
