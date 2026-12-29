"use client";

import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiSkipLeftLine,
  RiSkipRightLine,
} from "@remixicon/react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ReactNode } from "react";

type Props = {
  page: number;
  total: number;
  pageSize: number;
  onChange: (nextPage: number) => void;
  /** 지정하면 "페이지당" 개수 선택 드롭다운을 함께 표시한다(모든요청관리 페이지 페이지네이션과 동일) */
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
  /** 페이지당 드롭다운 대신(또는 앞에) 좌측에 표시할 커스텀 콘텐츠(예: "총 N명") — 페이지네이션 컨트롤과 같은 줄에서 상하 정렬을 맞추기 위함 */
  leftContent?: ReactNode;
};

export default function Pagination({
  page,
  total,
  pageSize,
  onChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 30, 50],
  leftContent,
}: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        {leftContent}
        {onPageSizeChange && (
          <>
            <span className="text-sm text-muted-foreground">페이지당</span>
            <Select value={`${pageSize}`} onValueChange={(v) => v && onPageSizeChange(Number(v))}>
              <SelectTrigger size="sm" className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent side="top">
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={`${size}`}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
      </div>
      <div className="flex items-center gap-4">
        <span className="text-sm font-medium text-foreground">
          {currentPage} / {totalPages} 페이지
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onChange(1)}
            disabled={currentPage <= 1}
          >
            <RiSkipLeftLine />
            <span className="sr-only">첫 페이지</span>
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onChange(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <RiArrowLeftSLine />
            <span className="sr-only">이전 페이지</span>
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            <RiArrowRightSLine />
            <span className="sr-only">다음 페이지</span>
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => onChange(totalPages)}
            disabled={currentPage >= totalPages}
          >
            <RiSkipRightLine />
            <span className="sr-only">마지막 페이지</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
