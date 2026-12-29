"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import ErrorDialog from "@/components/ErrorDialog";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RiDraggable, RiAddLine, RiPencilLine } from "@remixicon/react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useConfirm } from "@/components/ConfirmDialogProvider";

type UserSummary = {
  emp_no: string;
  kor_name?: string | null;
  title?: string | null;
  department?: string | null;
  role?: string | null;
};

type ContactPerson = {
  emp_no?: string | null;
  kor_name?: string | null;
  title?: string | null;
  department?: string | null;
  email?: string | null;
  phone?: string | null;
};

type ContactGroup = {
  category_id: number;
  people: ContactPerson[];
};

type TicketCategory = {
  id: number;
  code: string;
  name: string;
  description?: string | null;
};

type CategoryDraft = {
  name: string;
  description: string;
  empNos: string[];
};










function SortableCategoryWrapper({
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

export default function CategorySettings() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const qc = useQueryClient();
  const { categories, loading: categoriesLoading, error: categoriesError, refetch: refetchCategories } =
    useTicketCategories();

  const sensors = useSensors(useSensor(PointerSensor));
  const [orderedCategories, setOrderedCategories] = useState<typeof categories>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, CategoryDraft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  useEffect(() => {
    if (me.role !== "admin") {
      router.replace("/home");
    }
  }, [me.role, router]);

  useEffect(() => {
    setOrderedCategories(categories);
  }, [categories]);

  async function saveCategoryOrder(items: typeof categories) {
    try {
      await api("/ticket-categories/reorder", {
        method: "POST",
        body: items.map((item, idx) => ({ id: item.id, sort_order: idx })),
      });
      await qc.invalidateQueries({ queryKey: ["ticket-categories"] });
      await refetchCategories();
    } catch (e: any) {
      setError(e?.message ?? "순서 저장에 실패했습니다.");
      setOrderedCategories(categories);
    }
  }

  function handleCategoryDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setOrderedCategories((prev) => {
      const oldIndex = prev.findIndex((c) => c.id === active.id);
      const newIndex = prev.findIndex((c) => c.id === over.id);
      const next = arrayMove(prev, oldIndex, newIndex);
      saveCategoryOrder(next);
      return next;
    });
  }

  const { data: adminUsers = [] } = useQuery({
    queryKey: ["manager-admin-users"],
    queryFn: () => api<UserSummary[]>("/admin/users"),
    staleTime: 60_000,
  });

  const adminOnly = useMemo(() => adminUsers.filter((u) => u.role === "admin"), [adminUsers]);

  const { data: assignments = [] } = useQuery({
    queryKey: ["contact-assignments"],
    queryFn: () => api<ContactGroup[]>("/contact-assignments"),
    staleTime: 30_000,
  });

  function contactNames(categoryId: number): string[] {
    const group = assignments.find((a) => a.category_id === categoryId);
    return (group?.people ?? []).map((p) => p.kor_name || p.emp_no || "").filter(Boolean);
  }

  function buildDraft(category: (typeof categories)[number]): CategoryDraft {
    const group = assignments.find((a) => a.category_id === category.id);
    const empNos = (group?.people ?? []).map((p) => p.emp_no).filter(Boolean) as string[];
    return { name: category.name, description: category.description ?? "", empNos };
  }

  useEffect(() => {
    if (!categories.length) return;
    const next: Record<number, CategoryDraft> = {};
    for (const category of categories) next[category.id] = buildDraft(category);
    setDrafts(next);
    // buildDraft 는 categories·assignments 만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, assignments]);

  // 취소·닫기: 저장하지 않은 수정 내용을 서버 값으로 되돌린다(다음에 열었을 때 남아 있다가 저장되지 않도록)
  function isDirty(id: number | null) {
    if (id == null) return false;
    const category = categories.find((c) => c.id === id);
    const draft = drafts[id];
    if (!category || !draft) return false;
    const base = buildDraft(category);
    return (
      draft.name !== base.name ||
      draft.description !== base.description ||
      [...draft.empNos].sort().join() !== [...base.empNos].sort().join()
    );
  }

  async function selectCategory(id: number) {
    if (id === editingId) return;
    if (isDirty(editingId) && !(await confirm("저장하지 않은 변경 내용이 있습니다. 버리고 다른 카테고리를 여시겠습니까?"))) return;
    closeEditor();
    setEditingId(id);
  }

  function closeEditor() {
    const category = editingId != null ? categories.find((c) => c.id === editingId) : undefined;
    if (category) setDrafts((prev) => ({ ...prev, [category.id]: buildDraft(category) }));
    setEditingId(null);
  }

  function toggleEmpNo(categoryId: number, empNo: string) {
    setDrafts((prev) => {
      const current = prev[categoryId] ?? { name: "", description: "", empNos: [] };
      const next = new Set(current.empNos);
      if (next.has(empNo)) {
        next.delete(empNo);
      } else {
        next.add(empNo);
      }
      return { ...prev, [categoryId]: { ...current, empNos: Array.from(next) } };
    });
  }

  async function saveCategory(category: TicketCategory) {
    const draft = drafts[category.id];
    if (!draft?.name.trim()) {
      setError("카테고리 이름을 입력해 주세요.");
      return;
    }
    if (!(await confirm("변경을 저장하시겠습니까?"))) return;
    setSavingId(category.id);
    setError(null);
    try {
      await api(`/ticket-categories/${category.id}`, {
        method: "PATCH",
        body: {
          name: draft.name.trim(),
          description: draft.description?.trim() || null,
        },
      });
      await api<ContactGroup[]>("/contact-assignments", {
        method: "PUT",
        body: {
          assignments: [
            {
              category_id: category.id,
              emp_nos: draft.empNos,
            },
          ],
        },
      });
      await qc.invalidateQueries({ queryKey: ["contact-assignments"] });
      await qc.invalidateQueries({ queryKey: ["ticket-categories"] });
      await refetchCategories();
    } catch (e: any) {
      setError(e.message ?? "카테고리 저장에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteCategory(category: TicketCategory) {
    if (!(await confirm(`"${category.name}" 카테고리를 삭제하시겠습니까?`, { variant: "destructive", confirmLabel: "삭제" }))) return;
    setDeletingId(category.id);
    setError(null);
    try {
      await api(`/ticket-categories/${category.id}`, { method: "DELETE" });
      await qc.invalidateQueries({ queryKey: ["contact-assignments"] });
      await qc.invalidateQueries({ queryKey: ["ticket-categories"] });
      await refetchCategories();
      setEditingId(null);
    } catch (e: any) {
      setError(e.message ?? "카테고리 삭제에 실패했습니다.");
    } finally {
      setDeletingId(null);
    }
  }

  async function createCategory() {
    if (!newCode.trim() || !newName.trim()) {
      setError("코드와 이름을 모두 입력해 주세요.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await api("/ticket-categories", {
        method: "POST",
        body: {
          code: newCode.trim(),
          name: newName.trim(),
          description: newDesc.trim() || null,
        },
      });
      setNewCode("");
      setNewName("");
      setNewDesc("");
      setCreateModalOpen(false);
      await qc.invalidateQueries({ queryKey: ["ticket-categories"] });
      await refetchCategories();
    } catch (e: any) {
      setError(e.message ?? "카테고리 추가에 실패했습니다.");
    } finally {
      setCreating(false);
    }
  }

  const editingCategory = orderedCategories.find((c) => c.id === editingId) ?? null;
  const editingDraft = editingId != null ? drafts[editingId] : undefined;

  return (
    <div className="space-y-6">

      <ErrorDialog
        message={error ?? categoriesError}
        onClose={() => setError(null)}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div>
      {categoriesLoading ? (
        <div className="text-sm text-muted-foreground">
          카테고리를 불러오는 중입니다...
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCategoryDragEnd}>
          <SortableContext items={orderedCategories.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-2">
          {orderedCategories.map((category) => {
            const names = contactNames(category.id);
            return (
              <SortableCategoryWrapper key={category.id} id={category.id}>
                {({ handleRef, handleProps, isDragging, itemRef, itemStyle }) => (
              <div
                ref={itemRef}
                style={itemStyle}
                className={cn(
                  "rounded-xl border-2 p-3 cursor-pointer transition-shadow flex items-center gap-2",
                  editingId === category.id
                    ? "border-[var(--color-primary-500)] shadow-sm"
                    : "border-[var(--border-default)] hover:border-[var(--color-primary-300)]",
                  isDragging ? "bg-[var(--bg-hover)] shadow-lg opacity-80 z-10 relative" : "bg-[var(--bg-subtle)]"
                )}
                onClick={() => selectCategory(category.id)}
              >
                <Button
                  ref={handleRef}
                  {...(handleProps as React.ButtonHTMLAttributes<HTMLButtonElement>)}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-auto w-auto touch-none cursor-grab shrink-0 rounded p-1 hover:bg-transparent hover:opacity-70 text-muted-foreground"
                  title="드래그하여 순서 변경"
                  aria-label={`${category.name} 순서 변경`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <RiDraggable className="w-4 h-4" />
                </Button>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm truncate text-foreground">{category.name}</div>
                  <div className="text-[13px] mt-0.5 truncate text-muted-foreground">
                    {category.code}
                    {category.description ? ` · ${category.description}` : ""}
                  </div>
                </div>
                <div className="hidden sm:flex lg:hidden xl:flex flex-wrap justify-end gap-1 max-w-[45%]">
                  {names.length > 0 ? (
                    names.map((name, i) => (
                      <span
                        key={i}
                        className="text-[13px] px-1.5 py-0.5 rounded bg-[var(--color-primary-50)] text-[var(--color-primary-700)] border border-[var(--color-primary-200)]"
                      >
                        {name}
                      </span>
                    ))
                  ) : (
                    <span className="text-[13px] text-muted-foreground">담당자 미지정</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-auto w-auto shrink-0 rounded p-1 hover:bg-transparent hover:opacity-70 text-muted-foreground"
                  title="카테고리 수정"
                  aria-label={`${category.name} 수정`}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectCategory(category.id);
                  }}
                >
                  <RiPencilLine className="w-3.5 h-3.5" />
                </Button>
              </div>
                )}
              </SortableCategoryWrapper>
            );
          })}
          <Button
            type="button"
            variant="outline"
            className="min-h-[52px] gap-2 rounded-xl border-2 border-dashed px-3 py-3 text-sm font-medium normal-case border-border text-muted-foreground hover:text-[var(--color-primary-600)]"
            onClick={() => setCreateModalOpen(true)}
          >
            <RiAddLine data-icon="inline-start" />
            카테고리 추가
          </Button>
          </div>
          </SortableContext>
        </DndContext>
      )}
      </div>
      <Card padding="lg" className="lg:sticky lg:top-0">
        {editingCategory ? (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-semibold text-foreground">{editingCategory.name} 수정</h3>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{editingCategory.code}</p>
            </div>
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="edit-category-name">카테고리 이름</FieldLabel>
                    <Input
                      id="edit-category-name"
                      value={editingDraft?.name ?? ""}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [editingCategory.id]: {
                            ...(prev[editingCategory.id] ?? { name: "", description: "", empNos: [] }),
                            name: e.target.value,
                          },
                        }))
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="edit-category-desc">설명</FieldLabel>
                    <Input
                      id="edit-category-desc"
                      value={editingDraft?.description ?? ""}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [editingCategory.id]: {
                            ...(prev[editingCategory.id] ?? { name: "", description: "", empNos: [] }),
                            description: e.target.value,
                          },
                        }))
                      }
                    />
                  </Field>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-muted-foreground">
                    담당자 지정 <span className="font-normal">· 새 요청이 들어오면 자동 배정됩니다</span>
                  </div>
                  {adminOnly.length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                      관리자 계정이 없습니다.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                      {adminOnly.map((u) => {
                        const label = [u.kor_name, u.department].filter(Boolean).join(" / ") || u.emp_no;
                        const checked = (editingDraft?.empNos ?? []).includes(u.emp_no);
                        return (
                          <label
                            key={`${editingCategory.id}-${u.emp_no}`}
                            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm border-border bg-card text-foreground"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleEmpNo(editingCategory.id, u.emp_no)}
                            />
                            <span>{label}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
                <Button
                  variant="destructive"
                  onClick={() => deleteCategory(editingCategory)}
                  disabled={deletingId === editingCategory.id}
                >
                  {deletingId === editingCategory.id ? "삭제 중..." : "삭제"}
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={closeEditor}>
                    취소
                  </Button>
                  <Button
                    onClick={() => saveCategory(editingCategory)}
                    disabled={savingId === editingCategory.id}
                  >
                    {savingId === editingCategory.id ? "저장 중..." : "저장"}
                  </Button>
                </div>
              </div>
          </div>
        ) : (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-center">
            <RiPencilLine className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">왼쪽에서 카테고리를 고르면 여기에서 수정할 수 있습니다.</p>
          </div>
        )}
      </Card>
      </div>

      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>카테고리 추가</DialogTitle>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel htmlFor="category-code">카테고리 코드</FieldLabel>
              <Input
                id="category-code"
                placeholder="카테고리 코드"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                maxLength={50}
                autoFocus
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="category-name">카테고리 이름</FieldLabel>
              <Input
                id="category-name"
                placeholder="카테고리 이름"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={100}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="category-desc">설명 (선택)</FieldLabel>
              <Input
                id="category-desc"
                placeholder="설명 (선택)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateModalOpen(false)}>
              취소
            </Button>
            <Button onClick={createCategory} disabled={creating}>
              {creating ? "추가 중..." : "추가"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
