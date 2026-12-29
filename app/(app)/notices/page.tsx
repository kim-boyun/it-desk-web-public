"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { extractText, RichTextDoc } from "@/lib/richtext";
import { usePageParam } from "@/lib/use-page-param";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RiAddLine, RiFileTextLine, RiMegaphoneLine, RiPushpinLine } from "@remixicon/react";

type Notice = {
  id: number;
  title: string;
  body: RichTextDoc;
  created_at: string;
  updated_at: string;
  is_pinned: boolean;
  pin_start_date: string | null;
  pin_end_date: string | null;
  is_popup: boolean;
  popup_start_date: string | null;
  popup_end_date: string | null;
};

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getKstDateString() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function isNoticePinnedActive(notice: Notice, kstDate: string) {
  return Boolean(
    notice.is_pinned &&
      notice.pin_start_date &&
      notice.pin_end_date &&
      notice.pin_start_date <= kstDate &&
      kstDate <= notice.pin_end_date
  );
}

const TITLE_MAX_LENGTH = 60;

function truncateTitle(title: string) {
  return title.length > TITLE_MAX_LENGTH ? `${title.slice(0, TITLE_MAX_LENGTH)}...` : title;
}

export default function NoticesPage() {
  const me = useMe();
  const router = useRouter();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = usePageParam("/notices");
  const [pageSize, setPageSize] = useState(10);
  const kstDate = useMemo(() => getKstDateString(), []);

  const canEdit = useMemo(() => me.role === "admin", [me.role]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api<Notice[]>("/notices")
      .then((data) => {
        if (!alive) return;
        setNotices(data);
        setError(null);
      })
      .catch((e: any) => {
        if (!alive) return;
        setError(e.message ?? "공지사항을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const excerpt = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}...` : text);

  const totalPages = Math.max(1, Math.ceil(notices.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => notices.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [notices, currentPage, pageSize]
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="공지사항"
        subtitle="주요 공지 및 운영 안내를 확인하세요."
        icon={<RiMegaphoneLine className="h-7 w-7" strokeWidth={2} />}
        actions={
          canEdit ? (
            <Button
              variant="ghost"
              className="h-auto gap-2 rounded-lg px-4 py-2 text-sm font-semibold normal-case tracking-normal text-white hover:bg-transparent hover:text-white hover:opacity-80 hover:scale-[1.02] active:scale-[0.98] bg-[linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))]"
              onClick={() => router.push("/notices/new")}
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

      {loading ? (
        <Card padding="lg">
          <div className="text-center text-sm text-muted-foreground">
            공지사항을 불러오는 중입니다...
          </div>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <CardBody padding="none">
            {/* 좁은 화면: 카드 */}
            <div className="block xl:hidden flex flex-col gap-2 p-4">
              {pageItems.length === 0 ? (
                <div className="py-14 flex flex-col items-center gap-3">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center bg-muted"
                  >
                    <RiFileTextLine className="w-7 h-7 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-muted-foreground">
                    등록된 공지사항이 없습니다.
                  </p>
                </div>
              ) : (
                pageItems.map((n) => {
                  const pinned = isNoticePinnedActive(n, kstDate);
                  return (
                    <Button
                      key={n.id}
                      type="button"
                      variant="ghost"
                      className={cn(
                        "h-auto w-full flex-col items-start rounded-none border-b p-4 text-left normal-case mobile-touch-target",
                        pinned
                          ? "border-[var(--color-primary-200)] bg-[var(--bg-selected)] hover:bg-[var(--bg-selected-2)]"
                          : "border-border bg-transparent hover:bg-[var(--bg-hover)]"
                      )}
                      onClick={() => router.push(`/notices/${n.id}`)}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        {pinned && (
                          <Badge variant="primary" size="sm">
                            <RiPushpinLine className="w-2.5 h-2.5" />
                            공지
                          </Badge>
                        )}
                        <div className="font-medium text-sm truncate min-w-0 text-foreground">
                          {truncateTitle(n.title)}
                        </div>
                      </div>
                      <p className="text-[15px] line-clamp-2 mb-2 text-muted-foreground">
                        {excerpt(extractText(n.body))}
                      </p>
                      <span className="text-[15px] text-muted-foreground">
                        {formatDate(n.updated_at || n.created_at)}
                      </span>
                    </Button>
                  );
                })
              )}
            </div>

            {/* 넓은 화면: 테이블 */}
            <div className="hidden xl:block w-full min-w-0 mobile-table-wrap">
              <Table className="w-full text-sm table-fixed border-collapse">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead
                      className="text-left px-3 xl:px-5 py-3 text-sm font-medium uppercase tracking-wide w-[70%] min-w-0 text-muted-foreground"
                    >
                      제목
                    </TableHead>
                    <TableHead
                      className="text-center px-2 xl:px-3 py-3 text-sm font-medium uppercase tracking-wide w-[30%] min-w-0 text-muted-foreground"
                    >
                      작성일
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((n) => {
                    const pinned = isNoticePinnedActive(n, kstDate);
                    return (
                      <TableRow
                        key={n.id}
                        className={cn(
                          "cursor-pointer border-border",
                          pinned ? "bg-[var(--bg-selected)] hover:bg-[var(--bg-selected-2)]" : "bg-transparent hover:bg-[var(--bg-hover)]"
                        )}
                        onClick={() => router.push(`/notices/${n.id}`)}
                      >
                        <TableCell className="px-3 xl:px-5 py-4 min-w-0 align-middle">
                          <div className="min-h-[40px] flex flex-col justify-center gap-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              {pinned && (
                                <Badge variant="primary" size="sm">
                                  <RiPushpinLine className="w-2.5 h-2.5" />
                                  공지
                                </Badge>
                              )}
                              <span className="font-medium truncate min-w-0 text-foreground">
                                {truncateTitle(n.title)}
                              </span>
                            </div>
                            <div className="text-[15px] line-clamp-1 text-muted-foreground">
                              {excerpt(extractText(n.body))}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell
                          className="px-2 xl:px-3 py-4 text-center align-middle break-words min-w-0 text-muted-foreground"
                        >
                          {formatDate(n.updated_at || n.created_at)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!pageItems.length && (
                    <TableRow>
                      <TableCell className="px-6 py-16 text-center" colSpan={2}>
                        <div className="flex flex-col items-center gap-3">
                          <div
                            className="w-16 h-16 rounded-2xl flex items-center justify-center bg-muted"
                          >
                            <RiFileTextLine className="w-8 h-8 text-muted-foreground" />
                          </div>
                          <p className="text-sm font-medium text-muted-foreground">
                            등록된 공지사항이 없습니다.
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="px-6 py-4 border-t border-border">
              <Pagination
                page={currentPage}
                total={notices.length}
                pageSize={pageSize}
                onChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
