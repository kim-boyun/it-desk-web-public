"use client";

import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { EMPTY_DOC, isEmptyDoc, RichTextDoc } from "@/lib/richtext";
import ProjectPickerModal from "@/components/ProjectPickerModal";
import { useMe } from "@/lib/auth-context";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

type Ticket = {
  id: number;
  title: string;
  description: RichTextDoc;
  status: string;
  category_id: number | null;
  category_ids?: number[] | null;
  work_type?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  requester_emp_no: string;
  updated_at?: string | null;
};

type TicketForm = {
  title: string;
  description: RichTextDoc;
  category_ids: number[];
  work_type: string | null;
  project_id: number | null;
};

type Project = {
  id: number;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
};

const READ_KEY = "it_service_desk_ticket_reads";

const workTypeOptions = [
  { value: "incident", label: "장애", description: "시스템이 정상적으로 동작하지 않는 경우" },
  { value: "request", label: "요청", description: "새로운 작업이나 지원을 요청하는 경우" },
  { value: "change", label: "변경", description: "기존 설정이나 기능을 수정하는 경우" },
  { value: "permission", label: "권한", description: "권한 부여/변경/회수 관련 요청" },
  { value: "security", label: "보안", description: "보안 정책, 접근 통제, 보안 이슈 관련 요청" },
  { value: "inquiry", label: "문의", description: "일반 문의 및 기타 확인 요청" },
];

function markLocalRead(ticketId: number, updatedAt?: string | null) {
  if (typeof window === "undefined") return;
  const value = updatedAt ?? new Date().toISOString();
  try {
    const raw = localStorage.getItem(READ_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    const next = { ...(prev ?? {}), [String(ticketId)]: value };
    localStorage.setItem(READ_KEY, JSON.stringify(next));
  } catch {
    localStorage.setItem(READ_KEY, JSON.stringify({ [String(ticketId)]: value }));
  }
}

export default function EditTicketPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const ticketId = Number(params.id);
  const me = useMe();
  const { categories, loading: categoryLoading, error: categoryError } = useTicketCategories();

  const [categoryTouched, setCategoryTouched] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const [form, setForm] = useState<TicketForm>({
    title: "",
    description: EMPTY_DOC,
    category_ids: [],
    work_type: "",
    project_id: null,
  });
  const [error, setError] = useState<string | null>(null);

  useUnsavedChangesWarning(isDirty);

  const { data, isLoading } = useQuery({
    queryKey: ["ticket-edit", ticketId],
    queryFn: () => api<Ticket>(`/tickets/${ticketId}`),
    enabled: Number.isFinite(ticketId),
  });

  useEffect(() => {
    if (!data) return;
    if (data.status !== "open") {
      router.replace(`/tickets/${ticketId}`);
      return;
    }
    const nextCategories =
      data.category_ids && data.category_ids.length > 0
        ? data.category_ids
        : data.category_id
          ? [data.category_id]
          : [];
    setForm({
      title: data.title ?? "",
      description: data.description ?? EMPTY_DOC,
      category_ids: nextCategories,
      work_type: data.work_type ?? "",
      project_id: data.project_id ?? null,
    });
    setCategoryTouched(nextCategories.length > 0);
    if (data.project_id && data.project_name) {
      setProject({ id: data.project_id, name: data.project_name });
    }
    setIsDirty(false);
  }, [data, router, ticketId]);

  useEffect(() => {
    if (!data) return;
    if (data.requester_emp_no !== me.emp_no) {
      router.replace("/tickets");
    }
  }, [data, me.emp_no, router]);

  useEffect(() => {
    if (categoryTouched) return;
    if (!categoryLoading && categories.length > 0 && form.category_ids.length === 0) {
      setForm((prev) => ({ ...prev, category_ids: [categories[0].id] }));
    }
  }, [categories, categoryLoading, categoryTouched, form.category_ids.length]);

  const updateTicket = useMutation({
    mutationFn: async () => {
      const payload = {
        title: form.title.trim() || null,
        description: isEmptyDoc(form.description) ? null : form.description,
        category_ids: form.category_ids,
        work_type: form.work_type?.trim() || null,
        project_id: form.project_id ?? null,
      };

      return await api<Ticket>(`/tickets/${ticketId}`, {
        method: "PATCH",
        body: payload,
      });
    },
    onSuccess: (updated) => {
      markLocalRead(updated.id, updated.updated_at ?? null);
      setIsDirty(false);
      router.replace(`/tickets/${updated.id}`);
    },
    onError: (err: any) => {
      setError(err?.message ?? "수정에 실패했습니다.");
    },
  });

  function handleChange<K extends keyof TicketForm>(key: K, value: TicketForm[K]) {
    setIsDirty(true);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleCategory(categoryId: number) {
    setIsDirty(true);
    setCategoryTouched(true);
    setForm((prev) => {
      const exists = prev.category_ids.includes(categoryId);
      const next = exists
        ? prev.category_ids.filter((id) => id !== categoryId)
        : [...prev.category_ids, categoryId];
      return { ...prev, category_ids: next };
    });
  }

  function handleProjectSelect(selected: Project) {
    setProject(selected);
    setIsDirty(true);
    setForm((prev) => ({ ...prev, project_id: selected.id }));
  }

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">요청을 불러오는 중입니다...</div>;
  if (!data) return <div className="p-6 text-sm text-muted-foreground">요청이 없습니다.</div>;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">요청 수정</h1>
          <p className="text-xs mt-1 text-muted-foreground">요청 정보를 수정하고 저장하세요.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded normal-case"
            onClick={() => router.replace(`/tickets/${ticketId}`)}
          >
            취소
          </Button>
          <Button
            size="sm"
            className="rounded normal-case"
            onClick={() => {
              setError(null);
              if (!form.title.trim()) {
                setError("제목을 입력하세요.");
                return;
              }
              if (form.category_ids.length === 0) {
                setError("카테고리를 선택하세요.");
                return;
              }
              if (isEmptyDoc(form.description)) {
                setError("요청 내용을 입력하세요.");
                return;
              }
              updateTicket.mutate();
            }}
            disabled={updateTicket.isPending}
          >
            {updateTicket.isPending ? "저장 중..." : "저장"}
          </Button>
        </div>
      </div>

      {error && <div className="text-sm text-[var(--color-danger-600)]">{error}</div>}

      <div className="border-t border-border">
        <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-border">
          <div className="col-span-1 sm:col-span-3 px-3 py-2 text-xs border-b sm:border-b-0 sm:border-r border-border bg-muted text-muted-foreground">제목</div>
          <div className="col-span-1 sm:col-span-9 px-3 py-2 min-w-0">
            <Input
              value={form.title}
              onChange={(e) => handleChange("title", e.target.value)}
              maxLength={200}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-border">
          <div className="col-span-1 sm:col-span-3 px-3 py-2 text-xs border-b sm:border-b-0 sm:border-r border-border bg-muted text-muted-foreground">프로젝트</div>
          <div className="col-span-1 sm:col-span-9 px-3 py-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded normal-case"
                onClick={() => setProjectModalOpen(true)}
              >
                프로젝트 선택
              </Button>
              <div className="text-xs text-muted-foreground">
                {project ? (
                  <>
                    <span>{project.name}</span>
                    {(project.start_date || project.end_date) && (
                      <span className="ml-2 text-[11px] text-muted-foreground">
                        {project.start_date ?? "-"} ~ {project.end_date ?? "-"}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">선택된 프로젝트가 없습니다.</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-border">
          <div className="col-span-1 sm:col-span-3 px-3 py-2 text-xs border-b sm:border-b-0 sm:border-r border-border bg-muted text-muted-foreground">카테고리</div>
          <div className="col-span-1 sm:col-span-9 px-3 py-2 min-w-0 space-y-2">
            <div className="flex flex-wrap gap-3">
              {categories.map((c) => {
                const checked = form.category_ids.includes(c.id);
                return (
                  <label key={c.id} className="inline-flex items-center gap-2 text-sm text-foreground">
                    <Checkbox checked={checked} onCheckedChange={() => toggleCategory(c.id)} />
                    <span>{c.name}</span>
                  </label>
                );
              })}
            </div>
            {categoryError && <div className="text-xs text-[var(--color-danger-600)]">{categoryError}</div>}
            {!categoryLoading && categories.length === 0 && (
              <div className="text-xs text-muted-foreground">
                카테고리가 비어 있습니다. 관리자에서 먼저 등록하세요.
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-border">
          <div className="col-span-1 sm:col-span-3 px-3 py-2 text-xs border-b sm:border-b-0 sm:border-r border-border bg-muted text-muted-foreground">작업 구분</div>
          <div className="col-span-1 sm:col-span-9 px-3 py-2 min-w-0">
            <RadioGroup
              className="flex flex-row flex-wrap gap-4"
              value={form.work_type ?? ""}
              onValueChange={(v) => handleChange("work_type", v)}
            >
              {workTypeOptions.map((w) => (
                <label key={w.value} className="inline-flex items-center gap-2 text-sm text-foreground">
                  <RadioGroupItem value={w.value} />
                  <span>{w.label}</span>
                </label>
              ))}
            </RadioGroup>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12">
          <div className="col-span-1 sm:col-span-3 px-3 py-2 text-xs border-b sm:border-b-0 sm:border-r border-border bg-muted text-muted-foreground">작업 구분 설명</div>
          <div className="col-span-1 sm:col-span-9 px-3 py-2 min-w-0">
            <ul className="space-y-1 text-xs text-muted-foreground">
              {workTypeOptions.map((w) => (
                <li key={`${w.value}-desc`}>
                  <span className="font-semibold text-foreground">{w.label}</span>: {w.description}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <RichTextEditor
          value={form.description}
          onChange={(doc) => handleChange("description", doc)}
          onError={setError}
          placeholder="요청 내용을 입력하세요. (이미지·파일은 끌어놓거나 붙여넣어 첨부할 수 있습니다)"
        />
      </div>

      <ProjectPickerModal
        open={projectModalOpen}
        selectedId={project?.id ?? null}
        onClose={() => setProjectModalOpen(false)}
        onSelect={(selected) => {
          handleProjectSelect(selected);
          setProjectModalOpen(false);
        }}
      />
    </div>
  );
}
