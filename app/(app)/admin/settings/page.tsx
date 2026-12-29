"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import PageHeader from "@/components/PageHeader";
import CategorySettings from "@/components/admin/settings/CategorySettings";
import TemplateSettings from "@/components/admin/settings/TemplateSettings";
import QuickPresetSettings from "@/components/admin/settings/QuickPresetSettings";
import ProjectSettings from "@/components/admin/settings/ProjectSettings";
import UsersSettings from "@/components/admin/settings/UsersSettings";
import MailSettings from "@/components/admin/settings/MailSettings";
import AiSettings from "@/components/admin/settings/AiSettings";
import { cn } from "@/lib/utils";

type TabKey = "categories" | "templates" | "presets" | "projects" | "users" | "mail" | "ai";

const TABS: { key: TabKey; label: string; sub: string; group: string; Component: React.ComponentType }[] = [
  { key: "categories", label: "카테고리", sub: "분류와 자동 배정 담당자", group: "요청 운영", Component: CategorySettings },
  { key: "templates", label: "템플릿", sub: "요청 입력 양식", group: "요청 운영", Component: TemplateSettings },
  { key: "presets", label: "빠른요청", sub: "홈 화면 바로가기", group: "요청 운영", Component: QuickPresetSettings },
  { key: "projects", label: "프로젝트", sub: "기간 · 공개 범위 · 구성원", group: "요청 운영", Component: ProjectSettings },
  { key: "users", label: "사용자", sub: "관리자 권한", group: "시스템", Component: UsersSettings },
  { key: "mail", label: "메일", sub: "알림 메일 서버 · 발송 내역", group: "시스템", Component: MailSettings },
  { key: "ai", label: "AI", sub: "AI 기능 사용", group: "시스템", Component: AiSettings },
];
const GROUPS = ["요청 운영", "시스템"];

export default function AdminSettingsPage() {
  const me = useMe();
  const router = useRouter();
  const searchParams = useSearchParams();
  // 탭은 주소(?tab=)에 남겨, 새로고침·링크 공유 후에도 같은 탭이 열리게 한다
  const current = TABS.find((t) => t.key === searchParams.get("tab")) ?? TABS[0];

  useEffect(() => {
    if (me.role !== "admin") router.replace("/home");
  }, [me.role, router]);

  // 넓은 화면에서는 탭은 제자리에 두고 오른쪽 내용만 스크롤한다.
  // 설정 영역이 화면 아래 끝까지 차도록, 영역의 위치를 재서 높이를 정한다.
  const areaRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const [areaHeight, setAreaHeight] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = areaRef.current;
      if (!el || window.innerWidth < 1024) {
        setAreaHeight(null);
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      setAreaHeight(Math.max(360, window.innerHeight - top - 24));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  // 탭을 바꾸면 내용 스크롤을 맨 위로
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [current.key]);

  if (me.role !== "admin") return null;

  const Current = current.Component;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="설정" subtitle="서비스 운영에 필요한 항목을 한곳에서 관리합니다." />

      <div ref={areaRef} className="flex flex-col gap-6 lg:flex-row lg:items-stretch" style={areaHeight ? { height: areaHeight } : undefined}>
        {/* 넓은 화면: 왼쪽 세로 탭(제자리 고정) / 좁은 화면: 위쪽 가로 스크롤 */}
        <nav aria-label="설정 항목" className="lg:w-52 lg:shrink-0">
          <div className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0">
            {GROUPS.map((group) => (
              <div key={group} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
                <span className="hidden px-3 pb-1.5 text-xs font-semibold text-muted-foreground lg:block">{group}</span>
                {TABS.filter((t) => t.group === group).map((t) => {
                  const on = t.key === current.key;
                  return (
                    <Link
                      key={t.key}
                      href={`/admin/settings?tab=${t.key}`}
                      replace
                      scroll={false}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "block shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors lg:min-h-11 lg:whitespace-normal",
                        on
                          ? "bg-card font-semibold text-[var(--color-primary-700)] shadow-sm ring-1 ring-border dark:text-primary"
                          : "font-medium text-foreground hover:bg-muted"
                      )}
                    >
                      {t.label}
                      <span className="hidden text-xs font-normal text-muted-foreground lg:mt-px lg:block">{t.sub}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        <section
          ref={contentRef}
          aria-labelledby="settings-tab-title"
          className="min-w-0 flex-1 space-y-4 lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pb-4"
        >
          <div>
            <h2 id="settings-tab-title" className="text-lg font-bold text-foreground">{current.label}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{current.sub}</p>
          </div>
          {/* key 로 탭마다 새로 마운트해 이전 탭의 편집 상태가 남지 않게 한다 */}
          <Current key={current.key} />
        </section>
      </div>
    </div>
  );
}
