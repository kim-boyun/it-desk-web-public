"use client";

import { Fragment, useMemo, useEffect } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { QueryClientProvider } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/queryClient";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { SidebarProvider, SidebarInset, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ConfirmDialogProvider } from "@/components/ConfirmDialogProvider";
import { PetProvider, usePet } from "@/lib/pet-context";
import PetOverlay from "@/components/pet/PetOverlay";
import PetSettingsDialog from "@/components/pet/PetSettingsDialog";
import PetDexDialog from "@/components/pet/PetDexDialog";
import PetCapsuleDialog from "@/components/pet/PetCapsuleDialog";

type Crumb = { label: string; href?: string };

/** 현재 경로를 사이드바 메뉴 구조를 따라가는 breadcrumb 경로로 변환한다.
 * 예: /admin/tickets/12 -> 관리자 > 내 담당 요청 > #12
 * 관리자 티켓 상세는 어느 목록(내 담당/모든 요청/사업 검토)에서 들어왔는지 URL만으로는 구분되지
 * 않아, 각 목록 페이지가 이동 시 붙이는 ?from= 쿼리로 진입 경로를 구분한다. */
function resolveBreadcrumb(pathname: string, from: string | null): Crumb[] {
  if (pathname === "/home") return [{ label: "홈" }];

  if (pathname === "/tickets") return [{ label: "내 요청" }];
  const ticketEdit = pathname.match(/^\/tickets\/(\d+)\/edit$/);
  if (ticketEdit) {
    return [
      { label: "내 요청", href: "/tickets" },
      { label: `#${ticketEdit[1]}`, href: `/tickets/${ticketEdit[1]}` },
      { label: "수정" },
    ];
  }
  const ticketDetail = pathname.match(/^\/tickets\/(\d+)$/);
  if (ticketDetail) return [{ label: "내 요청", href: "/tickets" }, { label: `#${ticketDetail[1]}` }];

  if (pathname === "/notices") return [{ label: "공지사항" }];
  if (pathname === "/notices/new") return [{ label: "공지사항", href: "/notices" }, { label: "작성" }];
  const noticeDetail = pathname.match(/^\/notices\/(\d+)$/);
  if (noticeDetail) return [{ label: "공지사항", href: "/notices" }, { label: `#${noticeDetail[1]}` }];

  if (pathname === "/faq") return [{ label: "FAQ" }];
  if (pathname === "/faq/new") return [{ label: "FAQ", href: "/faq" }, { label: "등록" }];
  if (/^\/faq\/\d+\/edit$/.test(pathname)) return [{ label: "FAQ", href: "/faq" }, { label: "수정" }];

  if (pathname === "/admin") return [{ label: "관리자", href: "/admin" }, { label: "대시보드" }];
  if (pathname.startsWith("/admin/")) {
    const admin: Crumb = { label: "관리자", href: "/admin" };
    if (pathname === "/admin/settings") return [admin, { label: "설정" }];
    if (pathname === "/admin/tickets/all") return [admin, { label: "모든 요청 관리" }];
    if (pathname === "/admin/tickets/review") return [admin, { label: "사업 검토" }];
    if (pathname === "/admin/tickets") return [admin, { label: "내 담당 요청" }];
    const adminTicketDetail = pathname.match(/^\/admin\/tickets\/(\d+)$/);
    if (adminTicketDetail) {
      if (from === "all") {
        return [admin, { label: "모든 요청 관리", href: "/admin/tickets/all" }, { label: `#${adminTicketDetail[1]}` }];
      }
      if (from === "review") {
        return [admin, { label: "사업 검토", href: "/admin/tickets/review" }, { label: `#${adminTicketDetail[1]}` }];
      }
      return [admin, { label: "내 담당 요청", href: "/admin/tickets" }, { label: `#${adminTicketDetail[1]}` }];
    }
    return [admin];
  }

  return [{ label: "IT DESK" }];
}

function TopbarSidebarToggle() {
  const { state, isMobile } = useSidebar();
  // 사이드바가 축소(아이콘) 모드일 때는 사이드바 자체 상단의 펼치기 버튼만 남기고,
  // 탑바 쪽 토글은 숨긴다. 모바일은 시트(Sheet) 방식이라 축소 모드가 없어 항상 노출한다.
  if (!isMobile && state === "collapsed") return null;
  return (
    <SidebarTrigger className="mobile-touch-target flex items-center justify-center w-11 h-11 md:w-9 md:h-9 shrink-0" />
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { dialog, openDialog, closeDialog } = usePet();
  const dialogProps = (name: "dressup" | "dex" | "capsule") => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => (open ? openDialog(name) : closeDialog()),
  });
  const isHomePage = pathname === "/home";
  const breadcrumb = resolveBreadcrumb(pathname, searchParams.get("from"));
  const pageTitle = breadcrumb[breadcrumb.length - 1]?.label ?? "IT DESK";

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    document.title = pageTitle === "IT DESK" ? "IT DESK" : `IT DESK - ${pageTitle}`;
  }, [pageTitle]);

  return (
    <SidebarProvider className="min-h-screen bg-background transition-colors duration-200">
      <Sidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-background px-4 sm:px-6 py-3.5 min-w-0 shrink-0">
          <TopbarSidebarToggle />
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap">
              {breadcrumb.map((crumb, i) => (
                <Fragment key={`${crumb.label}-${i}`}>
                  {i > 0 && <BreadcrumbSeparator />}
                  <BreadcrumbItem className={i === breadcrumb.length - 1 ? "min-w-0" : "shrink-0"}>
                    {crumb.href ? (
                      <BreadcrumbLink render={<Link href={crumb.href} />} className="truncate">
                        {crumb.label}
                      </BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage className="truncate text-base font-semibold">{crumb.label}</BreadcrumbPage>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
          <div className="shrink-0">
            <TopBar />
          </div>
        </header>
        <main className="flex-1 px-8 sm:px-12 py-4 sm:py-6 app-content min-w-0">
          <div className={`mx-auto w-full min-w-0 ${isHomePage ? "max-w-[1400px]" : ""}`}>
            {children}
          </div>
        </main>
      </SidebarInset>
      <PetOverlay />
      <PetSettingsDialog {...dialogProps("dressup")} />
      <PetDexDialog {...dialogProps("dex")} />
      <PetCapsuleDialog {...dialogProps("capsule")} />
    </SidebarProvider>
  );
}

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ConfirmDialogProvider>
      <PetProvider>
        <AppShellInner>{children}</AppShellInner>
      </PetProvider>
    </ConfirmDialogProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const qc = useMemo(() => makeQueryClient(), []);
  return (
    <QueryClientProvider client={qc}>
      <AuthGuard>
        <AppShell>{children}</AppShell>
      </AuthGuard>
    </QueryClientProvider>
  );
}
