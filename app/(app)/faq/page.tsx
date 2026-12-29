"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useMe } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { RichTextDoc } from "@/lib/richtext";
import PageHeader from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { RiAddLine, RiQuestionLine, RiEditLine, RiDeleteBinLine } from "@remixicon/react";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const RichTextViewer = dynamic(() => import("@/components/RichTextViewer"), { ssr: false });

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

type TicketCategory = {
  id: number;
  code: string;
  name: string;
  description?: string | null;
};

export default function FaqPage() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canEdit = useMemo(() => me.role === "admin", [me.role]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([api<Faq[]>("/faqs"), api<TicketCategory[]>("/ticket-categories")])
      .then(([faqData, categoryData]) => {
        if (!alive) return;
        setFaqs(faqData);
        setCategories(categoryData);
        setError(null);
      })
      .catch((e: any) => {
        if (!alive) return;
        setError(e.message ?? "FAQ를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleDelete = async (id: number) => {
    if (!(await confirm("삭제하시겠습니까?", { variant: "destructive", confirmLabel: "삭제" }))) return;
    try {
      await api(`/faqs/${id}`, { method: "DELETE" });
      setFaqs((prev) => prev.filter((f) => f.id !== id));
    } catch (e: any) {
      setError(e.message ?? "삭제에 실패했습니다.");
    }
  };

  const handleEdit = (id: number) => {
    router.push(`/faq/${id}/edit`);
  };

  const filteredFaqs = useMemo(() => {
    if (categoryFilter === "all") return faqs;
    const id = Number(categoryFilter);
    return faqs.filter((f) => f.category_id === id);
  }, [faqs, categoryFilter]);

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="자주 묻는 질문"
        subtitle="빠르게 해결되는 기본 안내를 확인하세요"
        icon={<RiQuestionLine className="h-7 w-7" strokeWidth={2} />}
        actions={
          canEdit ? (
            <Button
              variant="ghost"
              className="h-auto gap-2 rounded-lg px-4 py-2 text-sm font-semibold normal-case tracking-normal text-white hover:bg-transparent hover:text-white hover:opacity-80 hover:scale-[1.02] active:scale-[0.98] bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
              onClick={() => router.push("/faq/new")}
            >
              <RiAddLine data-icon="inline-start" />
              등록
            </Button>
          ) : null
        }
      />

      {error && (
        <div
          className="rounded-lg border px-4 py-3 text-sm bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]"
        >
          {error}
        </div>
      )}

      <Card padding="md">
        <div className="flex items-center gap-3">
          <label htmlFor="category-filter" className="text-sm font-medium text-muted-foreground">
            카테고리
          </label>
          <Select value={categoryFilter} onValueChange={(v) => v && setCategoryFilter(v)}>
            <SelectTrigger id="category-filter" className="min-w-40 border px-3 h-10 rounded-lg bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="min-w-64" alignItemWithTrigger={false}>
              <SelectItem value="all">전체</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {loading ? (
        <Card padding="lg">
          <div className="text-center text-sm text-muted-foreground">
            FAQ를 불러오는 중입니다...
          </div>
        </Card>
      ) : filteredFaqs.length === 0 ? (
        <Card padding="lg">
          <div className="text-center">
            <div className="mb-3 text-muted-foreground">
              <RiQuestionLine className="mx-auto h-12 w-12" strokeWidth={1.5} />
            </div>
            <p className="text-sm text-muted-foreground">
              등록된 FAQ가 없습니다
            </p>
          </div>
        </Card>
      ) : (
        <Accordion className="rounded-2xl">
          {filteredFaqs.map((f) => {
            const categoryLabel = f.category_name || "기타";
            return (
              <AccordionItem key={f.id} value={String(f.id)} className="relative">
                <AccordionTrigger
                  className={cn(
                    "hover:no-underline [&_[data-slot=accordion-trigger-icon]]:hidden",
                    canEdit ? "pr-40 sm:pr-44" : undefined
                  )}
                >
                  <div className="flex items-start gap-3">
                    <Badge variant="primary" size="sm">
                      {categoryLabel}
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">{f.question}</span>
                  </div>
                </AccordionTrigger>
                {canEdit && (
                  <div className="absolute right-11 top-3 z-10 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 rounded-lg text-xs normal-case"
                      onClick={() => handleEdit(f.id)}
                    >
                      <RiEditLine data-icon="inline-start" />
                      수정
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 rounded-lg text-xs normal-case border-[var(--color-danger-300)] bg-[var(--color-danger-50)] text-[var(--color-danger-700)] hover:bg-[var(--color-danger-100)]"
                      onClick={() => handleDelete(f.id)}
                    >
                      <RiDeleteBinLine data-icon="inline-start" />
                      삭제
                    </Button>
                  </div>
                )}
                <AccordionContent>
                  <div className="text-sm leading-relaxed text-foreground">
                    <RichTextViewer value={f.answer} />
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
    </div>
  );
}
