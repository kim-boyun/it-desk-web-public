"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import { dispatchHomeReset } from "@/lib/home-reset-event";
import BrandLogo from "@/components/BrandLogo";
import {
  Sidebar as SidebarPrimitive,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  RiEditLine,
  RiMegaphoneLine,
  RiQuestionLine,
  RiTicketLine,
  RiBarChartLine,
  RiClipboardLine,
  RiEyeLine,
  RiListUnordered,
  RiUserSettingsLine,
  RiSettings3Line,
  RiArrowRightSLine,
} from "@remixicon/react";

interface NavItem {
  href: string;
  label: string;
  icon: any;
}

function handleHomeLogoClick(e: MouseEvent<HTMLAnchorElement>, pathname: string) {
  if (pathname === "/home") {
    e.preventDefault();
    dispatchHomeReset();
  }
}

export default function Sidebar() {
  const me = useMe();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const [adminExpanded, setAdminExpanded] = useState(false);

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  useEffect(() => {
    if (pathname.startsWith("/admin")) {
      setAdminExpanded(true);
    }
  }, [pathname]);

  const mainNav: NavItem[] = [
    { href: "/home", label: "작성", icon: RiEditLine },
    { href: "/notices", label: "공지사항", icon: RiMegaphoneLine },
    { href: "/faq", label: "FAQ", icon: RiQuestionLine },
    { href: "/tickets", label: "내 요청", icon: RiTicketLine },
  ];

  const adminSubNav: NavItem[] = [
    { href: "/admin", label: "대시보드", icon: RiBarChartLine },
    { href: "/admin/tickets", label: "내 담당 요청", icon: RiClipboardLine },
    { href: "/admin/tickets/all", label: "모든 요청", icon: RiListUnordered },
    { href: "/admin/tickets/review", label: "사업검토", icon: RiEyeLine },
  ];

  const isAdminActive = pathname.startsWith("/admin");
  const isAdminSettingsActive = pathname.startsWith("/admin/settings");
  // 관리자 티켓 상세(/admin/tickets/12)는 어느 목록에서 들어왔는지 pathname만으로 구분되지 않아,
  // 목록 페이지가 이동 시 붙이는 ?from= 쿼리로 활성 사이드바 항목을 되짚는다.
  const isAdminTicketDetail = /^\/admin\/tickets\/\d+$/.test(pathname);
  const adminTicketDetailFromHref = isAdminTicketDetail
    ? searchParams.get("from") === "all"
      ? "/admin/tickets/all"
      : searchParams.get("from") === "review"
        ? "/admin/tickets/review"
        : "/admin/tickets"
    : null;

  return (
    <SidebarPrimitive collapsible="icon">
      <SidebarHeader className="flex-row items-center gap-2 py-[13px]">
        {!collapsed ? (
          <Link
            href="/home"
            className="flex items-center justify-center gap-2.5 flex-1 min-w-0"
            onClick={(e) => {
              closeMobile();
              handleHomeLogoClick(e, pathname);
            }}
          >
            <BrandLogo size={38} />
          </Link>
        ) : (
          <div className="flex items-center justify-center w-full">
            <SidebarTrigger className="text-sidebar-foreground hover:bg-sidebar-accent/60" />
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {mainNav.map((item) => {
              const Icon = item.icon;
              const isTicketDetail = item.href === "/tickets" && /^\/tickets\/\d+(\/|$)/.test(pathname);
              const active =
                pathname === item.href ||
                (item.href !== "/tickets" && pathname.startsWith(item.href + "/")) ||
                isTicketDetail;
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={active}
                    tooltip={item.label}
                    render={
                      <Link
                        href={item.href}
                        onClick={(e) => {
                          closeMobile();
                          if (item.href === "/home") handleHomeLogoClick(e, pathname);
                        }}
                      />
                    }
                  >
                    <Icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}

            {me.role === "admin" && (
              <>
                <SidebarSeparator className="my-2" />
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={isAdminActive}
                    tooltip="관리자"
                    onClick={() => setAdminExpanded((prev) => !prev)}
                  >
                    <RiUserSettingsLine />
                    <span className="flex-1">관리자</span>
                    <RiArrowRightSLine
                      className={adminExpanded ? "rotate-90 transition-transform" : "transition-transform"}
                    />
                  </SidebarMenuButton>
                  {adminExpanded && !collapsed && (
                    <SidebarMenuSub>
                      {adminSubNav.map((sub) => {
                        const SubIcon = sub.icon;
                        const subActive = pathname === sub.href || sub.href === adminTicketDetailFromHref;
                        return (
                          <SidebarMenuSubItem key={sub.href}>
                            <SidebarMenuSubButton
                              isActive={subActive}
                              render={<Link href={sub.href} onClick={closeMobile} />}
                            >
                              <SubIcon />
                              <span>{sub.label}</span>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        );
                      })}
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton
                          isActive={isAdminSettingsActive}
                          render={<Link href="/admin/settings" onClick={closeMobile} />}
                        >
                          <RiSettings3Line />
                          <span>설정</span>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              </>
            )}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </SidebarPrimitive>
  );
}
