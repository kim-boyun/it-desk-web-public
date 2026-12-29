"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Project = {
  id: number;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
  created_by_emp_no: string;
  created_at: string;
};

type Props = {
  open: boolean;
  selectedId: number | null;
  onClose: () => void;
  onSelect: (project: Project) => void;
};

function formatPeriod(project: Project) {
  if (!project.start_date && !project.end_date) return "기간 미정";
  return `${project.start_date ?? "-"} ~ ${project.end_date ?? "-"}`;
}

function isProjectActive(project: Project) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (project.start_date) {
    const start = new Date(`${project.start_date}T00:00:00`);
    if (today < start) return false;
  }
  if (project.end_date) {
    const end = new Date(`${project.end_date}T23:59:59`);
    if (today > end) return false;
  }
  return true;
}

export default function ProjectPickerModal({ open, selectedId, onClose, onSelect }: Props) {
  const [search, setSearch] = useState("");

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects", search],
    queryFn: () =>
      api<Project[]>(
        `/projects?mine=false${search.trim() ? `&query=${encodeURIComponent(search.trim())}` : ""}`,
      ),
    enabled: open,
  });

  const visibleProjects = useMemo(() => projects.filter(isProjectActive), [projects]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>진행 중인 프로젝트 목록</DialogTitle>
          <DialogDescription>프로젝트 선택</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            placeholder="프로젝트 검색"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="rounded-2xl border border-border divide-y divide-border max-h-64 overflow-auto">
            {isLoading && (
              <div className="p-3 text-sm text-muted-foreground">프로젝트를 불러오는 중...</div>
            )}
            {!isLoading && visibleProjects.length === 0 && (
              <div className="p-3 text-sm text-muted-foreground">등록된 프로젝트가 없습니다.</div>
            )}
            {!isLoading &&
              visibleProjects.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  variant="ghost"
                  className={cn(
                    "h-auto w-full flex-col items-start gap-0.5 rounded-none px-3 py-2 text-left normal-case",
                    selectedId === p.id && "bg-accent border-l-4 border-l-primary"
                  )}
                  onClick={() => onSelect(p)}
                >
                  <span className="text-sm font-medium text-foreground">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{formatPeriod(p)}</span>
                </Button>
              ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
