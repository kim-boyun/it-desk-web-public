"use client";

import { useRouter } from "next/navigation";
import { useMe } from "@/lib/auth-context";
import { usePet } from "@/lib/pet-context";
import { clearToken } from "@/lib/auth";
import ThemeToggle from "./ThemeToggle";
import { RiLogoutBoxRLine, RiArrowDownSLine, RiShirtLine, RiEyeOffLine, RiEyeLine } from "@remixicon/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function TopBar() {
  const me = useMe();
  const router = useRouter();
  const { openSettings, enabled: petEnabled, setEnabled: setPetEnabled } = usePet();

  return (
    <div className="topbar-actions flex items-center justify-end gap-1.5 sm:gap-2 min-w-0">
      <div className="shrink-0">
        <ThemeToggle />
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex h-9 max-w-full min-w-0 items-center gap-1.5 sm:gap-2 rounded-lg border border-border bg-card px-2 sm:px-3 text-sm text-muted-foreground transition-colors hover:bg-muted">
          <span className="hidden min-w-0 max-w-[8rem] truncate font-medium text-foreground sm:block">
            {me.kor_name ?? me.eng_name ?? me.emp_no ?? "사용자"}
          </span>
          <RiArrowDownSLine className="h-3.5 w-3.5 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <div className="px-3 py-2.5">
            <div className="truncate text-sm font-semibold text-foreground">
              {me.kor_name ?? me.eng_name ?? me.emp_no}
            </div>
            {me.department && <div className="truncate text-xs text-muted-foreground">{me.department}</div>}
            <div className="text-xs text-muted-foreground">
              {[me.title, me.emp_no].filter(Boolean).join(" · ")}
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openSettings()}>
            <RiShirtLine className="h-4 w-4" />
            펫 꾸미기
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPetEnabled(!petEnabled)}>
            {petEnabled ? <RiEyeOffLine className="h-4 w-4" /> : <RiEyeLine className="h-4 w-4" />}
            {petEnabled ? "펫 숨기기" : "펫 보이기"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              clearToken();
              router.replace("/login");
            }}
          >
            <RiLogoutBoxRLine className="h-4 w-4" />
            로그아웃
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
