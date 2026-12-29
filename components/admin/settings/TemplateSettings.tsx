"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth-context";
import { useTicketCategories } from "@/lib/use-ticket-categories";
import { EMPTY_DOC, RichTextDoc, extractMedia, extractText, isEmptyDoc } from "@/lib/richtext";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import ErrorDialog from "@/components/ErrorDialog";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { RiFileTextLine, RiAddLine, RiDeleteBinLine, RiArrowDownSLine, RiArrowUpSLine, RiDraggable } from "@remixicon/react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

function SortableTemplateWrapper({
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

type Template = {
  id: number;
  category_id: number;
  name: string;
  body_json: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type EditDraft = {
  name: string;
  body: RichTextDoc;
  sort_order: number;
  is_active: boolean;
};

type FormMode = "create" | "edit" | null;

// 에디터가 문서 구조를 정규화해도 오탐하지 않도록, 보이는 내용(이름·사용 여부·본문 글자·이미지/파일)만 비교한다
function draftSignature(name: string, isActive: boolean, body: RichTextDoc): string {
  return JSON.stringify([name.trim(), isActive, extractText(body), extractMedia(body)]);
}

export default function TemplateSettings() {
  const me = useMe();
  const confirm = useConfirm();
  const router = useRouter();
  const qc = useQueryClient();
  const { categories, loading: categoriesLoading } = useTicketCategories();

  const [expandedCategoryId, setExpandedCategoryId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [formMode, setFormMode] = useState<FormMode>(null);
  const [formCategoryId, setFormCategoryId] = useState<number | null>(null);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newBody, setNewBody] = useState<RichTextDoc>(EMPTY_DOC);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [editBaseline, setEditBaseline] = useState<string | null>(null);

  const isFormDirty =
    (formMode === "edit" &&
      editDraft != null &&
      editBaseline != null &&
      draftSignature(editDraft.name, editDraft.is_active, editDraft.body) !== editBaseline) ||
    (formMode === "create" && (newName.trim() !== "" || !isEmptyDoc(newBody)));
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

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      const order = (a.sort_order ?? 9999) - (b.sort_order ?? 9999);
      if (order !== 0) return order;
      return a.name.localeCompare(b.name, "ko");
    });
  }, [categories]);

  const autoExpandedRef = useRef(false);
  useEffect(() => {
    if (!autoExpandedRef.current && sortedCategories.length > 0) {
      setExpandedCategoryId(sortedCategories[0].id);
      autoExpandedRef.current = true;
    }
  }, [sortedCategories]);

  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ["category-templates-all", expandedCategoryId],
    queryFn: () =>
      api<Template[]>(`/ticket-categories/${expandedCategoryId}/templates/all`),
    enabled: !!expandedCategoryId,
    staleTime: 10_000,
  });

  const templateSensors = useSensors(useSensor(PointerSensor));
  const [orderedTemplates, setOrderedTemplates] = useState<Template[]>([]);

  useEffect(() => {
    setOrderedTemplates(templates);
  }, [templates]);

  async function saveTemplateOrder(items: Template[]) {
    if (!expandedCategoryId) return;
    try {
      await api("/ticket-categories/templates/reorder", {
        method: "POST",
        body: items.map((item, idx) => ({ id: item.id, sort_order: idx })),
      });
      await qc.invalidateQueries({ queryKey: ["category-templates-all", expandedCategoryId] });
    } catch (e: any) {
      setError(e?.message ?? "순서 저장에 실패했습니다.");
      setOrderedTemplates(templates);
    }
  }

  function handleTemplateDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setOrderedTemplates((prev) => {
      const oldIndex = prev.findIndex((t) => t.id === active.id);
      const newIndex = prev.findIndex((t) => t.id === over.id);
      const next = arrayMove(prev, oldIndex, newIndex);
      saveTemplateOrder(next);
      return next;
    });
  }

  function parseBody(json: string): RichTextDoc {
    try {
      return JSON.parse(json);
    } catch {
      return EMPTY_DOC;
    }
  }

  function toggleCategoryAccordion(categoryId: number) {
    setExpandedCategoryId((prev) => (prev === categoryId ? null : categoryId));
  }

  async function selectTemplateForEdit(tpl: Template) {
    if (formMode === "edit" && editingId === tpl.id) return;
    if (!(await confirmDiscard())) return;
    const body = parseBody(tpl.body_json);
    setFormMode("edit");
    setFormCategoryId(tpl.category_id);
    setEditingId(tpl.id);
    setEditDraft({
      name: tpl.name,
      body,
      sort_order: tpl.sort_order,
      is_active: tpl.is_active,
    });
    setEditBaseline(draftSignature(tpl.name, tpl.is_active, body));
  }

  async function startCreateForCategory(categoryId: number) {
    if (!(await confirmDiscard())) return;
    setFormMode("create");
    setFormCategoryId(categoryId);
    setEditingId(null);
    setEditDraft(null);
    setNewName("");
    setNewBody(EMPTY_DOC);
  }

  function cancelForm() {
    setFormMode(null);
    setFormCategoryId(null);
    setEditingId(null);
    setEditDraft(null);
    setEditBaseline(null);
    setNewName("");
    setNewBody(EMPTY_DOC);
  }

  async function requestCancelForm() {
    if (await confirmDiscard()) cancelForm();
  }

  async function handleCreate() {
    if (!formCategoryId) return;
    if (!newName.trim()) {
      setError("템플릿 이름을 입력해 주세요.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await api(`/ticket-categories/${formCategoryId}/templates`, {
        method: "POST",
        body: {
          name: newName.trim(),
          body_json: JSON.stringify(newBody),
          sort_order: 0,
          is_active: true,
        },
      });
      cancelForm();
      await qc.invalidateQueries({ queryKey: ["category-templates-all", formCategoryId] });
    } catch (e: any) {
      setError(e.message ?? "템플릿 생성에 실패했습니다.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSave() {
    if (!editingId || !editDraft || !formCategoryId) return;
    if (!editDraft.name.trim()) {
      setError("템플릿 이름을 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(`/ticket-categories/templates/${editingId}`, {
        method: "PATCH",
        body: {
          name: editDraft.name.trim(),
          body_json: JSON.stringify(editDraft.body),
          sort_order: editDraft.sort_order,
          is_active: editDraft.is_active,
        },
      });
      const categoryId = formCategoryId;
      cancelForm();
      await qc.invalidateQueries({ queryKey: ["category-templates-all", categoryId] });
    } catch (e: any) {
      setError(e.message ?? "템플릿 수정에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!formCategoryId) return;
    if (!(await confirm("이 템플릿을 삭제하시겠습니까?", { variant: "destructive", confirmLabel: "삭제" }))) return;
    setDeleting(id);
    setError(null);
    try {
      await api(`/ticket-categories/templates/${id}`, { method: "DELETE" });
      const categoryId = formCategoryId;
      if (editingId === id) cancelForm();
      await qc.invalidateQueries({ queryKey: ["category-templates-all", categoryId] });
    } catch (e: any) {
      setError(e.message ?? "템플릿 삭제에 실패했습니다.");
    } finally {
      setDeleting(null);
    }
  }

  const formCategory = sortedCategories.find((c) => c.id === formCategoryId);

  return (
    <div className="space-y-6">

      <ErrorDialog message={error} onClose={() => setError(null)} />

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* 좌측: 카테고리 세로 목록 (아코디언 + 템플릿 이름) */}
        <div className="w-full lg:w-[320px] lg:shrink-0">
          <div className="border-t border-border">
            {categoriesLoading ? (
              <div className="px-4 py-6 text-sm text-muted-foreground">
                불러오는 중...
              </div>
            ) : (
              sortedCategories.map((cat) => {
                const isExpanded = expandedCategoryId === cat.id;
                return (
                  <div key={cat.id} className="border-b last:border-b-0 border-border">
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto w-full justify-between gap-2 rounded-none px-4 py-3 text-left normal-case text-foreground"
                      onClick={() => toggleCategoryAccordion(cat.id)}
                    >
                      <span className="text-sm font-semibold truncate">{cat.name}</span>
                      {isExpanded ? (
                        <RiArrowUpSLine className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                      ) : (
                        <RiArrowDownSLine className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                      )}
                    </Button>

                    {isExpanded && (
                      <div className="pb-2 px-2 space-y-0.5">
                        {templatesLoading ? (
                          <div className="px-2 py-3 text-[15px] text-muted-foreground">
                            불러오는 중...
                          </div>
                        ) : orderedTemplates.length === 0 ? (
                          <div className="px-2 py-3 text-[15px] text-muted-foreground">
                            등록된 템플릿이 없습니다.
                          </div>
                        ) : (
                          <DndContext
                            sensors={templateSensors}
                            collisionDetection={closestCenter}
                            onDragEnd={handleTemplateDragEnd}
                          >
                            <SortableContext
                              items={orderedTemplates.map((t) => t.id)}
                              strategy={verticalListSortingStrategy}
                            >
                              {orderedTemplates.map((tpl) => {
                                const isSelected = editingId === tpl.id;
                                return (
                                  <SortableTemplateWrapper key={tpl.id} id={tpl.id}>
                                    {({ handleRef, handleProps, isDragging, itemRef, itemStyle }) => (
                                      <div
                                        ref={itemRef}
                                        style={itemStyle}
                                        className={cn(
                                          "flex items-center gap-0.5 rounded-lg transition-shadow bg-transparent",
                                          isDragging ? "bg-[var(--bg-hover)] shadow-lg opacity-80 z-10 relative" : ""
                                        )}
                                      >
                                        <Button
                                          ref={handleRef}
                                          {...(handleProps as React.ButtonHTMLAttributes<HTMLButtonElement>)}
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          className="h-auto w-auto touch-none cursor-grab shrink-0 rounded p-1.5 hover:bg-transparent hover:opacity-70 text-muted-foreground"
                                          title="드래그하여 순서 변경"
                                        >
                                          <RiDraggable className="w-3.5 h-3.5" />
                                        </Button>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          className={cn(
                                            "h-auto flex-1 min-w-0 justify-start gap-2 rounded-lg px-2 py-2 text-left text-sm normal-case",
                                            isSelected
                                              ? "bg-accent text-[var(--color-primary-700)] font-semibold hover:bg-accent"
                                              : "bg-transparent text-muted-foreground font-medium"
                                          )}
                                          onClick={() => selectTemplateForEdit(tpl)}
                                        >
                                          <span className="truncate flex-1 min-w-0">{tpl.name}</span>
                                          {!tpl.is_active && (
                                            <span
                                              className="text-[10px] rounded-full px-1.5 py-px flex-shrink-0 bg-card text-muted-foreground"
                                            >
                                              비활성
                                            </span>
                                          )}
                                        </Button>
                                      </div>
                                    )}
                                  </SortableTemplateWrapper>
                                );
                              })}
                            </SortableContext>
                          </DndContext>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-auto w-full justify-start gap-1.5 rounded-lg px-3 py-2 text-left text-sm font-medium normal-case text-[var(--color-primary-600)]"
                          onClick={() => startCreateForCategory(cat.id)}
                        >
                          <RiAddLine data-icon="inline-start" />
                          새 템플릿
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 우측: 선택된 템플릿 수정 / 새 템플릿 작성 */}
        <div
          className="w-full flex-1 min-w-0 border-t lg:border-t-0 lg:border-l border-border"
        >
          <div>
            {formMode === null && (
              <div className="py-16 flex flex-col items-center gap-3 text-center px-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center bg-muted"
                >
                  <RiFileTextLine className="w-7 h-7 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">
                  좌측에서 템플릿을 선택하거나, 카테고리를 펼쳐 새 템플릿을 추가해 보세요.
                </p>
              </div>
            )}

            {formMode === "create" && (
              <div className="p-4 space-y-4">
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    새 템플릿 추가
                  </div>
                  <p className="text-[15px] mt-0.5 text-muted-foreground">
                    {formCategory?.name}
                  </p>
                </div>
                <Field>
                  <FieldLabel>템플릿 이름</FieldLabel>
                  <Input
                    placeholder="예: VPN 접속 신청서"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={100}
                    autoFocus
                  />
                </Field>
                <div>
                  <div className="text-xs font-semibold mb-1 text-muted-foreground">
                    템플릿 본문
                  </div>
                  <RichTextEditor
                    value={newBody}
                    onChange={setNewBody}
                    onError={setError}
                    placeholder="양식 내용을 작성해주세요..."
                    minHeight="260px"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={requestCancelForm}>
                    취소
                  </Button>
                  <Button onClick={handleCreate} disabled={creating}>
                    {creating ? "추가 중..." : "추가"}
                  </Button>
                </div>
              </div>
            )}

            {formMode === "edit" && editDraft && (
              <div className="p-4 space-y-4">
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    템플릿 수정
                  </div>
                  <p className="text-[15px] mt-0.5 text-muted-foreground">
                    {formCategory?.name}
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field>
                    <FieldLabel>이름</FieldLabel>
                    <Input
                      value={editDraft.name}
                      onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                      maxLength={100}
                    />
                  </Field>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 pb-2 text-sm cursor-pointer text-foreground">
                      <Checkbox
                        checked={editDraft.is_active}
                        onCheckedChange={(checked) => setEditDraft({ ...editDraft, is_active: checked === true })}
                      />
                      활성화
                    </label>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold mb-1 text-muted-foreground">
                    본문
                  </div>
                  <RichTextEditor
                    value={editDraft.body}
                    onChange={(doc) => setEditDraft({ ...editDraft, body: doc })}
                    onError={setError}
                    placeholder="양식 내용을 작성해주세요..."
                    minHeight="260px"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Button
                    variant="destructive"
                    onClick={() => handleDelete(editingId!)}
                    disabled={deleting === editingId}
                  >
                    <RiDeleteBinLine className="w-3.5 h-3.5" />
                    {deleting === editingId ? "삭제 중..." : "삭제"}
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={requestCancelForm}>
                      취소
                    </Button>
                    <Button onClick={handleSave} disabled={saving}>
                      {saving ? "저장 중..." : "저장"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
