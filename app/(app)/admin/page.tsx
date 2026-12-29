"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import PageHeader from "@/components/PageHeader";
import TodayTab from "@/components/admin/dashboard/TodayTab";
import AnalysisTab from "@/components/admin/dashboard/AnalysisTab";
import { cn } from "@/lib/utils";

type TabKey = "today" | "analysis";

export default function AdminDashboard() {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // 탭은 주소(?tab=analysis)에 남겨, 새로고침·뒤로 가기 후에도 같은 탭이 열리게 한다
  const tab: TabKey = searchParams.get("tab") === "analysis" ? "analysis" : "today";

  useEffect(() => {
    if (me.role !== "admin") router.replace("/home");
  }, [me.role, router]);

  if (me.role !== "admin") return null;

  const tabs: { key: TabKey; label: string; href: string }[] = [
    { key: "today", label: "오늘", href: pathname },
    { key: "analysis", label: "분석", href: `${pathname}?tab=analysis` },
  ];
  const meName = me.kor_name?.trim() || me.emp_no;
  const todayLabel = new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
    timeZone: "Asia/Seoul",
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="관리자 대시보드"
        subtitle={tab === "today" ? `${todayLabel} · 실시간 반영` : "기간을 고르면 아래 모든 지표와 차트에 함께 적용됩니다"}
        actions={
          <nav aria-label="대시보드 보기" className="flex gap-1 rounded-lg bg-muted p-1">
            {tabs.map((t) => {
              const on = tab === t.key;
              return (
                <Link
                  key={t.key}
                  href={t.href}
                  replace
                  scroll={false}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "rounded-md px-4 py-1.5 text-sm transition-colors",
                    on ? "bg-card font-semibold text-foreground shadow-sm" : "font-medium text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t.label}
                </Link>
              );
            })}
          </nav>
        }
      />
      {tab === "today" ? <TodayTab meName={meName} /> : <AnalysisTab />}
    </div>
  );
}
