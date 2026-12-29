"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Field, FieldLabel } from "@/components/ui/field";
import DatePicker from "@/components/DatePicker";
import { RiFolderLine, RiArrowDownSLine, RiArrowRightSLine, RiAddLine, RiDeleteBinLine, RiTeamLine, RiSearchLine, RiStarFill } from "@remixicon/react";

type UserSummary = {
  emp_no: string;
  kor_name?: string | null;
  department?: string | null;
  role?: string | null;
};

type Project = {
  id: number;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
  created_by_emp_no: string;
  created_at: string;
  sort_order: number;
  visibility: string;
  member_emp_nos: string[];
  is_default: boolean;
};

type FormMode = "create" | "edit" | null;

type EditForm = {
  name: string;
  start_date: string;
  end_date: string;
  visibility: string;
  member_emp_nos: string[];
  is_default: boolean;
};

const emptyEditForm: EditForm = {
  name: "",
  start_date: "",
  end_date: "",
  visibility: "personal",
  member_emp_nos: [],
  is_default: false,
};

/** 연도별 기본 프로젝트("[기본] 2026년" 형식)인지. 서버 services/default_project.py 의 NAME_RE 와 같은 규칙. */
function isYearlyDefaultProject(name: string): boolean {
  return /^\s*\[기본\]\s*\d{4}\s*년\s*$/.test(name ?? "");
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function isPastProject(p: Project): boolean {
  if (!p.end_date) return false;
  return new Date(p.end_date) < startOfToday();
}

export default function ProjectSettings() {
  const me = useMe();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [localProjects, setLocalProjects] = useState<Project[]>([]);
  const [draggingId, setDraggingId] = useState<number | null>(null);

  const [formMode, setFormMode] = useState<FormMode>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(emptyEditForm);
  // 폼을 연 시점의 값. 이것과 다르면 저장하지 않은 변경이 있는 것으로 본다.
  const [formBaseline, setFormBaseline] = useState<EditForm>(emptyEditForm);
  const [pastOpen, setPastOpen] = useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState("");

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects-admin"],
    queryFn: () => api<Project[]>("/projects?mine=false"),
  });
  const yearlyDefaultActive = useMemo(() => projects.some((p) => isYearlyDefaultProject(p.name)), [projects]);

  const { data: allUsers = [] } = useQuery({
    queryKey: ["all-users-for-project"],
    queryFn: () => api<UserSummary[]>("/admin/users"),
    staleTime: 60_000,
  });

  const activeProjects = useMemo(
    () => projects.filter((p) => !isPastProject(p)),
    [projects]
  );
  const pastProjects = useMemo(
    () => projects.filter((p) => isPastProject(p)),
    [projects]
  );

  useEffect(() => {
    setLocalProjects(activeProjects);
  }, [activeProjects]);

  const reorderProjectsM = useMutation({
    mutationFn: (orderedIds: number[]) =>
      api("/projects/reorder", {
        method: "POST",
        body: { project_ids: orderedIds },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-admin"] });
    },
    onError: (err: unknown) => {
      setLocalProjects(activeProjects);
      setError(err instanceof Error ? err.message : "순서 저장에 실패했습니다.");
    },
  });

  function handleDragStart(id: number) {
    setDraggingId(id);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>, overId: number) {
    e.preventDefault();
    if (draggingId === null || draggingId === overId) return;
    setLocalProjects((prev) => {
      const currentIndex = prev.findIndex((p) => p.id === draggingId);
      const overIndex = prev.findIndex((p) => p.id === overId);
      if (currentIndex === -1 || overIndex === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(currentIndex, 1);
      next.splice(overIndex, 0, moved);
      return next;
    });
  }

  function handleDrop() {
    if (draggingId === null) return;
    setDraggingId(null);
    if (localProjects.length === 0) return;
    reorderProjectsM.mutate(localProjects.map((p) => p.id));
  }

  const isFormDirty = formMode !== null && JSON.stringify(editForm) !== JSON.stringify(formBaseline);
  useUnsavedChangesWarning(isFormDirty);

  async function confirmDiscard(): Promise<boolean> {
    if (!isFormDirty) return true;
    return confirm("저장하지 않은 변경사항이 있습니다. 변경사항을 버릴까요?");
  }

  function cancelForm() {
    setFormMode(null);
    setEditingId(null);
    setEditForm(emptyEditForm);
    setFormBaseline(emptyEditForm);
    setMemberSearchQuery("");
    setError(null);
  }

  async function requestCancelForm() {
    if (await confirmDiscard()) cancelForm();
  }

  async function openCreateForm() {
    if (!(await confirmDiscard())) return;
    setFormMode("create");
    setEditingId(null);
    setEditForm(emptyEditForm);
    setFormBaseline(emptyEditForm);
    setMemberSearchQuery("");
    setError(null);
  }

  async function openEdit(p: Project) {
    if (formMode === "edit" && editingId === p.id) return;
    if (!(await confirmDiscard())) return;
    const form: EditForm = {
      name: p.name,
      start_date: p.start_date ?? "",
      end_date: p.end_date ?? "",
      visibility: p.visibility ?? "personal",
      member_emp_nos: [...(p.member_emp_nos ?? [])],
      is_default: p.is_default ?? false,
    };
    setFormMode("edit");
    setEditingId(p.id);
    setEditForm(form);
    setFormBaseline(form);
    setMemberSearchQuery("");
    setError(null);
  }

  const createProjectM = useMutation({
    mutationFn: () =>
      api<Project>("/projects", {
        method: "POST",
        body: {
          name: editForm.name.trim(),
          start_date: editForm.start_date || null,
          end_date: editForm.end_date || null,
          visibility: editForm.visibility,
          is_default: editForm.is_default,
          // 구성원 공유 프로젝트는 만들 때 바로 구성원을 지정한다(이전에는 0명으로 저장됨)
          member_emp_nos: editForm.visibility === "team" ? editForm.member_emp_nos : [],
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-admin"] });
      cancelForm();
    },
    onError: (err: any) => {
      setError(err?.message ?? "프로젝트 생성에 실패했습니다.");
    },
  });

  const updateProjectM = useMutation({
    mutationFn: ({
      id,
      name,
      start_date,
      end_date,
      visibility,
      member_emp_nos,
      is_default,
    }: {
      id: number;
      name: string;
      start_date: string;
      end_date: string;
      visibility: string;
      member_emp_nos: string[];
      is_default: boolean;
    }) =>
      api<Project>(`/projects/${id}`, {
        method: "PATCH",
        body: {
          name: name.trim() || undefined,
          start_date: start_date || null,
          end_date: end_date || null,
          visibility,
          member_emp_nos,
          is_default,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-admin"] });
      cancelForm();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "프로젝트 수정에 실패했습니다.");
    },
  });

  const deleteProjectM = useMutation({
    mutationFn: (projectId: number) =>
      api(`/projects/${projectId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects-admin"] });
      cancelForm();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "프로젝트 삭제에 실패했습니다.");
    },
  });

  function submitCreate() {
    setError(null);
    if (!editForm.name.trim()) {
      setError("프로젝트명을 입력하세요.");
      return;
    }
    createProjectM.mutate();
  }

  function submitEdit() {
    if (!editingId) return;
    if (!editForm.name.trim()) {
      setError("프로젝트명을 입력하세요.");
      return;
    }
    updateProjectM.mutate({
      id: editingId,
      name: editForm.name,
      start_date: editForm.start_date,
      end_date: editForm.end_date,
      visibility: editForm.visibility,
      member_emp_nos: editForm.member_emp_nos,
      is_default: editForm.is_default,
    });
  }

  function toggleMember(empNo: string) {
    setEditForm((f) => {
      const next = new Set(f.member_emp_nos);
      if (next.has(empNo)) {
        next.delete(empNo);
      } else {
        next.add(empNo);
      }
      return { ...f, member_emp_nos: Array.from(next) };
    });
  }

  function selectAllMembers() {
    setEditForm((f) => ({ ...f, member_emp_nos: allUsers.map((u) => u.emp_no) }));
  }

  function deselectAllMembers() {
    setEditForm((f) => ({ ...f, member_emp_nos: [] }));
  }

  const filteredUsers = useMemo(() => {
    if (!memberSearchQuery.trim()) return allUsers;
    const q = memberSearchQuery.trim().toLowerCase();
    return allUsers.filter(
      (u) =>
        u.emp_no.toLowerCase().includes(q) ||
        (u.kor_name ?? "").toLowerCase().includes(q) ||
        (u.department ?? "").toLowerCase().includes(q)
    );
  }, [allUsers, memberSearchQuery]);

  function formatUserLabel(u: UserSummary) {
    return [u.kor_name, u.department].filter(Boolean).join(" / ") || u.emp_no;
  }

  if (me.role !== "admin") {
    return (
      <div className="space-y-6">
        <div
          className="rounded-xl border p-6 text-sm shadow-sm border-border bg-card text-muted-foreground"
        >
          관리자만 접근할 수 있습니다.
        </div>
      </div>
    );
  }

  function renderProjectCard(p: Project, draggable: boolean) {
    const isSelected = formMode === "edit" && editingId === p.id;
    const visLabel = p.visibility === "team" ? "구성원 공유" : "개인용";
    const memberCount = p.member_emp_nos?.length ?? 0;

    return (
      <div
        key={p.id}
        className={cn(
          "rounded-xl border-2 p-3 cursor-pointer transition-shadow bg-[var(--bg-subtle)]",
          isSelected ? "border-[var(--color-primary-500)] shadow-sm" : "border-[var(--border-default)]",
          draggable ? "cursor-move" : ""
        )}
        draggable={draggable}
        onDragStart={draggable ? () => handleDragStart(p.id) : undefined}
        onDragOver={draggable ? (e) => handleDragOver(e, p.id) : undefined}
        onDrop={draggable ? handleDrop : undefined}
        onClick={() => openEdit(p)}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          {p.is_default && (
            <RiStarFill className="w-3.5 h-3.5 shrink-0 text-[var(--color-warning-500,#f59e0b)]" />
          )}
          <span className="font-medium text-sm truncate text-foreground">
            {p.name}
          </span>
          <span
            className={`text-[10px] rounded-full border px-1.5 py-px flex-shrink-0 ${p.visibility === "team" ? "border-[var(--color-primary-200)]" : "border-border"} ${p.visibility === "team" ? "bg-[var(--color-primary-50)]" : "bg-card"} ${p.visibility === "team" ? "text-[var(--color-primary-700)]" : "text-muted-foreground"}`}
          >
            {visLabel}
          </span>
          {p.visibility === "team" && memberCount > 0 && (
            <span className="text-[10px] text-muted-foreground">
              {memberCount}명
            </span>
          )}
        </div>
        <div className="text-[15px] mt-0.5 text-muted-foreground">
          {p.start_date ?? "-"} ~ {p.end_date ?? "-"}
        </div>
      </div>
    );
  }

  function renderForm(mode: "create" | "edit") {
    // "[기본] YYYY년" 은 연도별 기본 프로젝트 — 이름·기간·공개 범위·기본 지정이 고정된다(서버도 같은 규칙으로 막는다)
    const original = mode === "edit" ? projects.find((p) => p.id === editingId) : undefined;
    const locked = !!original && isYearlyDefaultProject(original.name);
    return (
      <div className="space-y-4">
        {locked && (
          <p className="rounded-lg bg-muted px-3 py-2.5 text-[13px] leading-6 text-foreground">
            연도별 기본 프로젝트입니다. 개인용으로 고정되고, 그해 내내 기본 프로젝트로 지정됩니다. 매년 12월에 다음 해
            프로젝트가 자동으로 만들어지고 1월 1일에 넘어갑니다.
          </p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <Field className="flex-1 min-w-[160px]">
            <FieldLabel>프로젝트명</FieldLabel>
            <Input
              placeholder="예: 2026 IT 서비스 개선"
              value={editForm.name}
              onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              disabled={locked}
              autoFocus
            />
          </Field>
          <Field className="flex-1 min-w-0">
            <FieldLabel>시작일</FieldLabel>
            <DatePicker
              value={editForm.start_date}
              onChange={(v) => setEditForm((f) => ({ ...f, start_date: v }))}
              disabled={locked}
            />
          </Field>
          <Field className="flex-1 min-w-0">
            <FieldLabel>종료일</FieldLabel>
            <DatePicker
              value={editForm.end_date}
              onChange={(v) => setEditForm((f) => ({ ...f, end_date: v }))}
              disabled={locked}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel>가시성 모드</FieldLabel>
          <RadioGroup
            className="flex flex-row flex-wrap gap-4 mt-1"
            value={editForm.visibility}
            disabled={locked}
            onValueChange={(v) => setEditForm((f) => ({ ...f, visibility: v as "personal" | "team" }))}
          >
            <label className="flex items-center gap-2 text-sm cursor-pointer text-foreground">
              <RadioGroupItem value="personal" />
              개인용 (모든 사용자가 선택 가능, 본인 요청만 보임)
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer text-foreground">
              <RadioGroupItem value="team" />
              구성원 공유 (구성원만 선택 가능, 구성원 요청 공유)
            </label>
          </RadioGroup>
        </Field>

        <label className="flex items-center gap-2 text-sm cursor-pointer text-foreground w-fit">
          <Checkbox
            checked={editForm.is_default}
            disabled={locked || yearlyDefaultActive}
            onCheckedChange={(v) => setEditForm((f) => ({ ...f, is_default: v === true }))}
          />
          기본 프로젝트로 지정 (요청 작성 시 자동 선택)
        </label>
        {yearlyDefaultActive && !locked && (
          <p className="-mt-2 text-[13px] text-muted-foreground">기본 프로젝트는 연도별 기본 프로젝트([기본] YYYY년)로 고정되어 있습니다.</p>
        )}

        {editForm.visibility === "team" && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[15px] text-muted-foreground">
                <RiTeamLine className="inline w-3.5 h-3.5 mr-1" />
                구성원 ({editForm.member_emp_nos.length}명)
              </label>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" className="text-[var(--color-primary-600)]" onClick={selectAllMembers}>
                  전체 선택
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={deselectAllMembers}>
                  전체 해제
                </Button>
              </div>
            </div>
            <div className="relative mb-2">
              <RiSearchLine className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="이름/부서/ID 검색"
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
              />
            </div>
            <div
              className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-[280px] overflow-y-auto rounded border p-2 border-border bg-muted"
            >
              {filteredUsers.map((u) => {
                const checked = editForm.member_emp_nos.includes(u.emp_no);
                return (
                  <label
                    key={u.emp_no}
                    className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm cursor-pointer transition-colors text-foreground ${checked ? "bg-[var(--bg-selected)]" : "bg-[transparent]"}`}
                  >
                    <Checkbox checked={checked} onCheckedChange={() => toggleMember(u.emp_no)} />
                    <span className="truncate">{formatUserLabel(u)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {error && <div className="text-sm text-[var(--color-danger-600)]">{error}</div>}

        <div className="flex items-center justify-between gap-2">
          {mode === "edit" && !locked ? (
            <Button
              type="button"
              variant="destructive"
              onClick={async () => {
                if (!editingId) return;
                if (!(await confirm("해당 프로젝트를 삭제하시겠습니까?", { variant: "destructive", confirmLabel: "삭제" }))) return;
                deleteProjectM.mutate(editingId);
              }}
              disabled={deleteProjectM.isPending}
            >
              <RiDeleteBinLine className="w-3.5 h-3.5" />
              삭제
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={requestCancelForm}>
              취소
            </Button>
            <Button
              type="button"
              onClick={mode === "create" ? submitCreate : submitEdit}
              disabled={mode === "create" ? createProjectM.isPending : updateProjectM.isPending}
            >
              {mode === "create"
                ? createProjectM.isPending
                  ? "생성 중..."
                  : "생성"
                : updateProjectM.isPending
                  ? "저장 중..."
                  : "저장"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* 좌측: 프로젝트 세로 목록 (드래그 정렬) */}
        <div className="w-full lg:w-[360px] lg:shrink-0 space-y-2">
          {isLoading ? (
            <div className="px-2 py-6 text-sm text-muted-foreground">
              불러오는 중...
            </div>
          ) : (
            <>
              {localProjects.length === 0 && pastProjects.length === 0 && (
                <div className="px-2 py-3 text-[15px] text-muted-foreground">
                  등록된 프로젝트가 없습니다.
                </div>
              )}
              <div className="space-y-2">
                {localProjects.map((p) => renderProjectCard(p, true))}
              </div>

              {pastProjects.length > 0 && (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-between gap-2 rounded-none px-2 py-2 text-left text-sm font-semibold normal-case text-muted-foreground"
                    onClick={() => setPastOpen((o) => !o)}
                  >
                    <span>지난 프로젝트 ({pastProjects.length})</span>
                    {pastOpen ? (
                      <RiArrowDownSLine className="w-4 h-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <RiArrowRightSLine className="w-4 h-4 shrink-0 text-muted-foreground" />
                    )}
                  </Button>
                  {pastOpen && (
                    <div className="space-y-2 mt-1">
                      {pastProjects.map((p) => renderProjectCard(p, false))}
                    </div>
                  )}
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                className="mt-1 w-full gap-2 rounded-xl border-2 border-dashed py-3 text-sm font-medium normal-case border-border text-muted-foreground hover:text-[var(--color-primary-600)]"
                onClick={openCreateForm}
              >
                <RiAddLine data-icon="inline-start" />
                프로젝트 추가
              </Button>
            </>
          )}
        </div>

        {/* 우측: 선택된 프로젝트 수정 / 새 프로젝트 생성 */}
        <div
          className="w-full flex-1 min-w-0 border-t lg:border-t-0 lg:border-l border-border"
        >
          <div>
            {formMode === null && (
              <div className="py-16 flex flex-col items-center gap-3 text-center px-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center bg-muted"
                >
                  <RiFolderLine className="w-7 h-7 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">
                  좌측에서 프로젝트를 선택하거나, 새 프로젝트를 추가해 보세요.
                </p>
              </div>
            )}

            {formMode === "create" && (
              <div className="p-4 space-y-4">
                <div className="text-sm font-semibold text-foreground">
                  새 프로젝트 생성
                </div>
                {renderForm("create")}
              </div>
            )}

            {formMode === "edit" && (
              <div className="p-4 space-y-4">
                <div className="text-sm font-semibold text-foreground">
                  프로젝트 수정
                </div>
                {renderForm("edit")}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
