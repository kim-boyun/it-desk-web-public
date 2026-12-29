"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import ErrorDialog from "@/components/ErrorDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { cn } from "@/lib/utils";
import { RiRocketLine, RiAddLine, RiDeleteBinLine, RiDraggable } from "@remixicon/react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

type Project = {
  id: number;
  name: string;
};

type CategoryTemplate = {
  id: number;
  category_id: number;
  name: string;
  is_active: boolean;
};

type QuickPreset = {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  is_active: boolean;
  sort_order: number;
  work_type?: string | null;
  default_project_id?: number | null;
  default_template_id?: number | null;
  title_prefix?: string | null;
  visibility_roles: string[];
  category_ids: number[];
};

type PresetDraft = {
  key: string;
  name: string;
  description: string;
  is_active: boolean;
  work_type: string;
  default_project_id: number | "";
  default_template_id: number | "";
  title_prefix: string;
  visibility_roles: string[];
  category_ids: number[];
};

type FormMode = "create" | "edit" | null;

const workTypeOptions = [
  { value: "", label: "선택 안 함" },
  { value: "incident", label: "장애" },
  { value: "request", label: "요청" },
  { value: "change", label: "변경" },
  { value: "permission", label: "권한" },
  { value: "security", label: "보안" },
  { value: "inquiry", label: "문의" },
];

const emptyDraft: PresetDraft = {
  key: "",
  name: "",
  description: "",
  is_active: true,
  work_type: "",
  default_project_id: "",
  default_template_id: "",
  title_prefix: "",
  visibility_roles: ["requester", "admin"],
  category_ids: [],
};

function SortablePresetWrapper({
  id,
  children,
}: {
  id: number;
  children: (props: {
    handleRef: (el: HTMLElement | null) => void;
    handleProps: Record<string, unknown>;
    isDragging: boolean;
    itemRef: (el: HTMLElement | null) => void;
    itemStyle: React.CSSProperties;
  }) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <>
      {children({
        handleRef: setActivatorNodeRef,
        handleProps: { ...attributes, ...listeners },
        isDragging,
        itemRef: setNodeRef,
        itemStyle: { transform: CSS.Transform.toString(transform), transition },
      })}
    </>
  );
}

export default function QuickPresetSettings() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const qc = useQueryClient();
  const { categories } = useTicketCategories();

  const sensors = useSensors(useSensor(PointerSensor));
  const [orderedPresets, setOrderedPresets] = useState<QuickPreset[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [formMode, setFormMode] = useState<FormMode>(null);
  const [newDraft, setNewDraft] = useState<PresetDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<PresetDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // 수정 폼을 연 시점의 값. 이것과 다르면 저장하지 않은 변경이 있는 것으로 본다.
  const [editBaseline, setEditBaseline] = useState<PresetDraft>(emptyDraft);

  const isFormDirty =
    (formMode === "edit" && JSON.stringify(editDraft) !== JSON.stringify(editBaseline)) ||
    (formMode === "create" && JSON.stringify(newDraft) !== JSON.stringify(emptyDraft));
  useUnsavedChangesWarning(isFormDirty);

  async function confirmDiscard(): Promise<boolean> {
    if (!isFormDirty) return true;
    return confirm("저장하지 않은 변경사항이 있습니다. 변경사항을 버릴까요?");
  }

  useEffect(() => {
    if (me.role !== "admin") {
      router.replace("/home");
    }
  }, [me.role, router]);

  const { data: presets = [], isLoading } = useQuery({
    queryKey: ["admin-quick-presets"],
    queryFn: () => api<QuickPreset[]>("/admin/quick-presets"),
    staleTime: 10_000,
  });

  useEffect(() => {
    setOrderedPresets(presets);
  }, [presets]);

  async function savePresetOrder(items: QuickPreset[]) {
    try {
      await api("/admin/quick-presets/reorder", {
        method: "POST",
        body: items.map((item, idx) => ({ id: item.id, sort_order: idx })),
      });
      await qc.invalidateQueries({ queryKey: ["admin-quick-presets"] });
    } catch (e: any) {
      setError(e?.message ?? "순서 저장에 실패했습니다.");
      setOrderedPresets(presets);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setOrderedPresets((prev) => {
      const oldIndex = prev.findIndex((p) => p.id === active.id);
      const newIndex = prev.findIndex((p) => p.id === over.id);
      const next = arrayMove(prev, oldIndex, newIndex);
      savePresetOrder(next);
      return next;
    });
  }

  const { data: projects = [] } = useQuery({
    queryKey: ["quick-presets-projects"],
    queryFn: () => api<Project[]>("/projects?mine=false"),
    staleTime: 30_000,
  });

  const selectedCategoryIds = useMemo(() => {
    if (formMode === "edit") return editDraft.category_ids;
    return newDraft.category_ids;
  }, [formMode, editDraft.category_ids, newDraft.category_ids]);

  const { data: templateOptions = [] } = useQuery({
    queryKey: ["quick-preset-template-options", selectedCategoryIds.join(",")],
    queryFn: async () => {
      if (selectedCategoryIds.length === 0) return [] as CategoryTemplate[];
      const results = await Promise.all(
        selectedCategoryIds.map((catId) =>
          api<CategoryTemplate[]>(`/ticket-categories/${catId}/templates/all`).catch(() => [] as CategoryTemplate[])
        )
      );
      const all = results.flat().filter((tpl) => tpl.is_active);
      const map = new Map<number, CategoryTemplate>();
      for (const t of all) map.set(t.id, t);
      return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "ko"));
    },
    staleTime: 10_000,
  });

  function toPayload(draft: PresetDraft) {
    return {
      key: draft.key.trim(),
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      is_active: draft.is_active,
      work_type: draft.work_type || null,
      default_project_id: draft.default_project_id === "" ? null : draft.default_project_id,
      default_template_id: draft.default_template_id === "" ? null : draft.default_template_id,
      title_prefix: draft.title_prefix.trim() || null,
      visibility_roles: ["requester", "admin"],
      category_ids: draft.category_ids,
    };
  }

  async function selectPresetForEdit(preset: QuickPreset) {
    if (formMode === "edit" && editingId === preset.id) return;
    if (!(await confirmDiscard())) return;
    const draft: PresetDraft = {
      key: preset.key,
      name: preset.name,
      description: preset.description ?? "",
      is_active: preset.is_active,
      work_type: preset.work_type ?? "",
      default_project_id: preset.default_project_id ?? "",
      default_template_id: preset.default_template_id ?? "",
      title_prefix: preset.title_prefix ?? "",
      visibility_roles: preset.visibility_roles,
      category_ids: preset.category_ids ?? [],
    };
    setFormMode("edit");
    setEditingId(preset.id);
    setEditDraft(draft);
    setEditBaseline(draft);
  }

  async function openCreateForm() {
    if (!(await confirmDiscard())) return;
    setFormMode("create");
    setEditingId(null);
    setNewDraft(emptyDraft);
  }

  async function requestCancelForm() {
    if (await confirmDiscard()) cancelForm();
  }

  function cancelForm() {
    setFormMode(null);
    setEditingId(null);
    setEditDraft(emptyDraft);
    setEditBaseline(emptyDraft);
  }

  async function createPreset() {
    if (!newDraft.key.trim() || !newDraft.name.trim()) {
      setError("키와 이름은 필수입니다.");
      return;
    }
    if (newDraft.category_ids.length === 0) {
      setError("카테고리를 1개 이상 선택해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api("/admin/quick-presets", { method: "POST", body: { ...toPayload(newDraft), sort_order: orderedPresets.length } });
      cancelForm();
      await qc.invalidateQueries({ queryKey: ["admin-quick-presets"] });
    } catch (e: any) {
      setError(e?.message ?? "프리셋 생성에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function savePreset() {
    if (!editingId) return;
    if (!editDraft.key.trim() || !editDraft.name.trim()) {
      setError("키와 이름은 필수입니다.");
      return;
    }
    if (editDraft.category_ids.length === 0) {
      setError("카테고리를 1개 이상 선택해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(`/admin/quick-presets/${editingId}`, { method: "PATCH", body: toPayload(editDraft) });
      cancelForm();
      await qc.invalidateQueries({ queryKey: ["admin-quick-presets"] });
    } catch (e: any) {
      setError(e?.message ?? "프리셋 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function deletePreset(id: number) {
    if (!(await confirm("이 프리셋을 삭제하시겠습니까?", { variant: "destructive", confirmLabel: "삭제" }))) return;
    setDeletingId(id);
    setError(null);
    try {
      await api(`/admin/quick-presets/${id}`, { method: "DELETE" });
      if (editingId === id) cancelForm();
      await qc.invalidateQueries({ queryKey: ["admin-quick-presets"] });
    } catch (e: any) {
      setError(e?.message ?? "프리셋 삭제에 실패했습니다.");
    } finally {
      setDeletingId(null);
    }
  }

  function toggleCategory(categoryId: number, mode: "new" | "edit") {
    const setter = mode === "new" ? setNewDraft : setEditDraft;
    setter((prev) => {
      const exists = prev.category_ids.includes(categoryId);
      return {
        ...prev,
        category_ids: exists ? prev.category_ids.filter((id) => id !== categoryId) : [...prev.category_ids, categoryId],
      };
    });
  }

  function renderForm(mode: "new" | "edit") {
    const draft = mode === "new" ? newDraft : editDraft;
    const setDraft = mode === "new" ? setNewDraft : setEditDraft;
    const submit = mode === "new" ? createPreset : savePreset;
    const submitLabel = mode === "new" ? "추가" : "저장";
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field>
            <FieldLabel>키 <span className="text-[var(--color-danger-600)]">*</span></FieldLabel>
            <Input placeholder="예: officekeeper_web_unblock" value={draft.key} onChange={(e) => setDraft({ ...draft, key: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel>이름 <span className="text-[var(--color-danger-600)]">*</span></FieldLabel>
            <Input placeholder="표시 이름" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field className="md:col-span-2">
            <FieldLabel>설명</FieldLabel>
            <Input placeholder="간단한 설명 (선택)" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
          <Field className="md:col-span-2">
            <FieldLabel>제목 Prefix</FieldLabel>
            <Input placeholder="예: [오피스키퍼] 웹사이트 해제 요청 - " value={draft.title_prefix} onChange={(e) => setDraft({ ...draft, title_prefix: e.target.value })} />
          </Field>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-muted-foreground">카테고리 <span className="text-[var(--color-danger-600)]">*</span></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {categories.map((cat) => (
              <label key={`${mode}-${cat.id}`} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm border-border bg-card text-foreground">
                <Checkbox checked={draft.category_ids.includes(cat.id)} onCheckedChange={() => toggleCategory(cat.id, mode)} />
                <span>{cat.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field>
            <FieldLabel>작업 구분</FieldLabel>
            <Select
              value={draft.work_type || "__none__"}
              onValueChange={(v) => setDraft({ ...draft, work_type: !v || v === "__none__" ? "" : v })}
            >
              <SelectTrigger className="w-full border px-3 h-10 rounded-lg bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {workTypeOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value || "__none__"}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>기본 프로젝트</FieldLabel>
            <Select
              value={draft.default_project_id === "" ? "__none__" : String(draft.default_project_id)}
              onValueChange={(v) => setDraft({ ...draft, default_project_id: !v || v === "__none__" ? "" : Number(v) })}
            >
              <SelectTrigger className="w-full border px-3 h-10 rounded-lg bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">없음</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>기본 템플릿</FieldLabel>
            <Select
              value={draft.default_template_id === "" ? "__none__" : String(draft.default_template_id)}
              onValueChange={(v) => setDraft({ ...draft, default_template_id: !v || v === "__none__" ? "" : Number(v) })}
            >
              <SelectTrigger className="w-full border px-3 h-10 rounded-lg bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">없음</SelectItem>
                {templateOptions.map((tpl) => (
                  <SelectItem key={tpl.id} value={String(tpl.id)}>{tpl.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="flex items-center">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox checked={draft.is_active} onCheckedChange={(checked) => setDraft({ ...draft, is_active: checked === true })} />
            활성화
          </label>
        </div>

        <div className="flex items-center justify-between gap-2">
          {mode === "edit" ? (
            <Button
              type="button"
              variant="outline"
              className="gap-1.5 rounded-lg text-sm normal-case border-[var(--color-danger-200)] text-[var(--color-danger-700)] hover:bg-[var(--color-danger-50)]"
              onClick={() => deletePreset(editingId!)}
              disabled={deletingId === editingId}
            >
              <RiDeleteBinLine data-icon="inline-start" />
              {deletingId === editingId ? "삭제 중..." : "삭제"}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" className="rounded-lg text-sm normal-case" onClick={requestCancelForm}>취소</Button>
            <Button type="button" variant="ghost" className="rounded-lg text-sm normal-case text-primary-foreground hover:bg-[var(--color-primary-600)] hover:text-primary-foreground bg-[var(--color-primary-600)] disabled:opacity-60" onClick={submit} disabled={saving}>
              {saving ? "저장 중..." : submitLabel}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ErrorDialog message={error} onClose={() => setError(null)} />

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* 좌측: 프리셋 세로 목록 (드래그 정렬) */}
        <div className="w-full lg:w-[360px] lg:shrink-0">
            {isLoading ? (
              <div className="px-2 py-6 text-sm text-muted-foreground">
                불러오는 중...
              </div>
            ) : (
              <div className="space-y-2">
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={orderedPresets.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                    {orderedPresets.map((preset) => {
                      const isSelected = formMode === "edit" && editingId === preset.id;
                      return (
                        <SortablePresetWrapper key={preset.id} id={preset.id}>
                          {({ handleRef, handleProps, isDragging, itemRef, itemStyle }) => (
                            <div
                              ref={itemRef}
                              style={itemStyle}
                              className={cn(
                                "rounded-xl border-2 p-3 cursor-pointer transition-shadow flex items-center gap-2",
                                isSelected ? "border-[var(--color-primary-500)] shadow-sm" : "border-[var(--border-default)]",
                                isDragging ? "bg-[var(--bg-hover)] shadow-lg opacity-80 z-10 relative" : "bg-[var(--bg-subtle)]"
                              )}
                              onClick={() => selectPresetForEdit(preset)}
                            >
                              <Button
                                ref={handleRef}
                                {...(handleProps as React.ButtonHTMLAttributes<HTMLButtonElement>)}
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-auto w-auto touch-none cursor-grab shrink-0 rounded p-1 hover:bg-transparent hover:opacity-70 text-muted-foreground"
                                title="드래그하여 순서 변경"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <RiDraggable className="w-4 h-4" />
                              </Button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-medium text-sm truncate text-foreground">
                                    {preset.name}
                                  </span>
                                  {!preset.is_active && (
                                    <span
                                      className="text-[10px] rounded-full px-1.5 py-px flex-shrink-0 bg-card text-muted-foreground"
                                    >
                                      비활성
                                    </span>
                                  )}
                                </div>
                                <div className="text-[15px] mt-0.5 truncate text-muted-foreground">
                                  {preset.key}
                                </div>
                              </div>
                            </div>
                          )}
                        </SortablePresetWrapper>
                      );
                    })}
                  </SortableContext>
                </DndContext>
                {!orderedPresets.length && (
                  <div className="px-2 py-3 text-[15px] text-muted-foreground">
                    등록된 프리셋이 없습니다.
                  </div>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="mt-1 w-full gap-2 rounded-xl border-2 border-dashed py-3 text-sm font-medium normal-case border-border text-muted-foreground hover:text-[var(--color-primary-600)]"
                  onClick={openCreateForm}
                >
                  <RiAddLine data-icon="inline-start" />
                  프리셋 추가
                </Button>
              </div>
            )}
        </div>

        {/* 우측: 선택된 프리셋 수정 / 새 프리셋 작성 */}
        <div
          className="w-full flex-1 min-w-0 border-t lg:border-t-0 lg:border-l border-border"
        >
          <div>
            {formMode === null && (
              <div className="py-16 flex flex-col items-center gap-3 text-center px-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center bg-muted"
                >
                  <RiRocketLine className="w-7 h-7 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">
                  좌측에서 프리셋을 선택하거나, 새 프리셋을 추가해 보세요.
                </p>
              </div>
            )}

            {formMode === "create" && (
              <div className="p-4 space-y-4">
                <div className="text-sm font-semibold text-foreground">
                  새 프리셋 추가
                </div>
                {renderForm("new")}
              </div>
            )}

            {formMode === "edit" && (
              <div className="p-4 space-y-4">
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    프리셋 수정
                  </div>
                  <p className="text-[15px] mt-0.5 text-muted-foreground">
                    {editDraft.key}
                  </p>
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
