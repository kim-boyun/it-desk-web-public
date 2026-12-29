"use client";

import * as React from "react";
import {
  type ColumnDef,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiArrowUpSLine,
  RiExpandUpDownLine,
  RiLayoutColumnLine,
  RiSkipLeftLine,
  RiSkipRightLine,
} from "@remixicon/react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData, TValue> {
    /** table-fixed 레이아웃에서 <th>에 적용할 고정 폭(예: "8%", "120px") */
    width?: string;
    /** 컬럼 헤더(<th>) 텍스트 정렬. 기본값은 left */
    align?: "left" | "center" | "right";
  }
}

type DataTableProps<TData, TValue> = {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  onRowClick?: (row: TData) => void;
  rowClassName?: (row: TData) => string | undefined;
  rowStyle?: (row: TData) => React.CSSProperties | undefined;
  emptyMessage?: string;
  /** 정렬 상태를 상위에서 제어(예: 모바일 카드뷰 등 테이블 바깥에서도 같은 정렬 순서를 재사용할 때) */
  sorting: SortingState;
  onSortingChange: (updater: SortingState | ((old: SortingState) => SortingState)) => void;
  pageIndex: number;
  onPageIndexChange: (index: number) => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
  /** column.id -> "컬럼" 드롭다운에 표시할 한글 라벨 */
  columnLabels?: Record<string, string>;
  /** 컬럼 표시/숨김 "컬럼" 드롭다운 노출 여부 (기본 true) */
  showColumnToggle?: boolean;
};

// shadcn 대시보드 예제(https://ui.shadcn.com/examples/dashboard)의 DataTable 패턴을
// 이 프로젝트 규모에 맞게 재구성한 범용 컴포넌트 — @tanstack/react-table로 정렬·컬럼
// 표시/숨김·페이지네이션을 관리한다. 원본 예제의 드래그 정렬·행 선택 체크박스는 이 프로젝트의
// 목록 페이지들과 맞지 않아 제외했다(요청 시 별도 반영 가능).
export function DataTable<TData, TValue>({
  columns,
  data,
  onRowClick,
  rowClassName,
  rowStyle,
  emptyMessage = "결과가 없습니다.",
  sorting,
  onSortingChange,
  pageIndex,
  onPageIndexChange,
  pageSize,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 30, 50],
  columnLabels = {},
  showColumnToggle = true,
}: DataTableProps<TData, TValue>) {
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnVisibility,
      pagination: { pageIndex, pageSize },
    },
    onSortingChange,
    onColumnVisibilityChange: setColumnVisibility,
    // 페이지 번호는 바깥(URL ?page=)에서 관리한다. 데이터가 새로 들어올 때(60초 갱신·실시간 알림)
    // TanStack Table 기본값대로 0페이지로 되돌리면 보고 있던 페이지에서 1페이지로 튕긴다.
    autoResetPageIndex: false,
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function" ? updater({ pageIndex, pageSize }) : updater;
      if (next.pageIndex !== pageIndex) onPageIndexChange(next.pageIndex);
      if (next.pageSize !== pageSize) onPageSizeChange(next.pageSize);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const hideableColumns = table.getAllColumns().filter((column) => column.getCanHide());

  return (
    <div className="flex flex-col gap-3">
      {showColumnToggle && hideableColumns.length > 0 && (
        <div className="flex items-center justify-end px-1">
          <DropdownMenu>
            <DropdownMenuTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>
              <RiLayoutColumnLine data-icon="inline-start" />
              컬럼
              <RiArrowDownSLine data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {hideableColumns.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.getIsVisible()}
                  onCheckedChange={(value) => column.toggleVisibility(!!value)}
                >
                  {columnLabels[column.id] ?? column.id}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <div className="w-full min-w-0">
        <Table className="w-full table-fixed border-collapse">
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    style={header.column.columnDef.meta?.width ? { width: header.column.columnDef.meta.width } : undefined}
                    className={cn(
                      "px-2 xl:px-3 py-3 text-muted-foreground",
                      header.column.columnDef.meta?.align === "center" && "text-center",
                      header.column.columnDef.meta?.align === "right" && "text-right"
                    )}
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-sm font-medium uppercase tracking-wide transition-colors hover:text-foreground"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === "asc" ? (
                          <RiArrowUpSLine className="h-3 w-3" />
                        ) : header.column.getIsSorted() === "desc" ? (
                          <RiArrowDownSLine className="h-3 w-3" />
                        ) : (
                          <RiExpandUpDownLine className="h-3 w-3 opacity-50" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn(
                    "border-border hover:bg-[var(--bg-hover)]",
                    onRowClick && "cursor-pointer",
                    rowClassName?.(row.original)
                  )}
                  style={rowStyle?.(row.original)}
                  onClick={() => onRowClick?.(row.original)}
                >
                  {row.getVisibleCells().map((cell) => (
                    // table-fixed 레이아웃에서 shadcn TableCell 기본값(whitespace-nowrap)이
                    // 남아있으면 긴 텍스트가 셀 경계를 넘어 옆 컬럼 위로 겹쳐 보인다 — 줄바꿈을
                    // 허용해 셀 폭 안에서 감싸지게 한다.
                    <TableCell key={cell.id} className="whitespace-normal align-middle px-2 xl:px-3 py-4">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-border">
        <div className="flex items-center gap-2">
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
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-foreground">
            {table.getState().pagination.pageIndex + 1} / {Math.max(1, table.getPageCount())} 페이지
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
            >
              <RiSkipLeftLine />
              <span className="sr-only">첫 페이지</span>
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <RiArrowLeftSLine />
              <span className="sr-only">이전 페이지</span>
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <RiArrowRightSLine />
              <span className="sr-only">다음 페이지</span>
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
            >
              <RiSkipRightLine />
              <span className="sr-only">마지막 페이지</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
