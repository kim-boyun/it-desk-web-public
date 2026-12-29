"use client";

import type { ReactNode } from "react";

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  /** 제목 텍스트 바로 옆에 인라인으로 붙는 요소(예: 설정 아이콘 버튼). actions와 달리 페이지 우측 끝이 아니라 제목 바로 옆에 붙는다. */
  titleAdornment?: ReactNode;
};

export default function PageHeader({ eyebrow, title, subtitle, meta, actions, titleAdornment }: PageHeaderProps) {
  return (
    <div className="border-b border-border mb-4 sm:mb-6 pb-4 sm:pb-6">
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-start justify-between gap-4">
        <div className="min-w-[280px] flex-1 overflow-hidden">
          {eyebrow && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1">
              <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-700)] dark:text-primary">
                {eyebrow}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight break-words text-foreground">
              {title}
            </h1>
            {titleAdornment}
          </div>
          {subtitle && (
            <p className="mt-2 text-sm break-words text-muted-foreground">
              {subtitle}
            </p>
          )}
          {meta && (
            <div className="mt-3 text-sm text-muted-foreground">
              {meta}
            </div>
          )}
        </div>
        {actions && (
          <div className="w-full min-w-0 sm:w-auto sm:flex-shrink-0 flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
