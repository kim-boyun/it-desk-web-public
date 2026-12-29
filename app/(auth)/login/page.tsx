"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { setToken } from "@/lib/auth";
import type { Me } from "@/lib/auth-context";
import ErrorDialog from "@/components/ErrorDialog";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import BrandLogo from "@/components/BrandLogo";

type LoginResponse = { access_token: string };

function resolvePostLoginTarget(me: Me, redirectParam: string | null): string {
  const userFallback = "/home";
  const trimmed = redirectParam?.trim();

  if (!trimmed) {
    return me.role === "admin" ? "/admin" : userFallback;
  }

  const pathOnly = trimmed.split("?")[0] ?? "";

  if (me.role !== "admin") {
    return trimmed.startsWith("/") ? trimmed : userFallback;
  }

  if (pathOnly === "/home" || pathOnly === "/") {
    return "/admin";
  }
  if (pathOnly.startsWith("/admin")) {
    return trimmed;
  }
  return "/admin";
}

const REMEMBER_KEY = "it_desk_remember_id";
const EMPNO_KEY = "it_desk_emp_no";

function LoginForm() {
  const params = useSearchParams();
  const redirectParam = params.get("redirect");
  const presetEmpNo = params.get("emp_no") || "";

  const [empNo, setEmpNo] = useState(presetEmpNo);
  const [password, setPassword] = useState("");
  const [rememberId, setRememberId] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const remember = localStorage.getItem(REMEMBER_KEY) === "1";
    const saved = localStorage.getItem(EMPNO_KEY) || "";
    if (remember && saved) {
      setEmpNo(saved);
      setRememberId(true);
    } else {
      setEmpNo(presetEmpNo);
      setRememberId(false);
    }
  }, [presetEmpNo]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const res = await api<LoginResponse>("/auth/login", {
        method: "POST",
        body: { emp_no: empNo, password },
      });
      setToken(res.access_token);

      if (typeof window !== "undefined") {
        if (rememberId) {
          localStorage.setItem(REMEMBER_KEY, "1");
          localStorage.setItem(EMPNO_KEY, empNo);
        } else {
          localStorage.removeItem(REMEMBER_KEY);
          localStorage.removeItem(EMPNO_KEY);
        }
      }

      const me = await api<Me>("/me");
      const target = resolvePostLoginTarget(me, redirectParam);
      if (typeof window !== "undefined") {
        window.location.assign(target);
      }
    } catch (e: any) {
      const message = e?.message ?? "";
      const invalid = message.includes("Invalid credentials") || message.includes("401");
      setErr(invalid ? "ID 또는 비밀번호가 올바르지 않습니다." : "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  const features = ["빠른 요청 등록", "실시간 처리 현황", "AI 자동 분류"];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-background">
      <ErrorDialog message={err} onClose={() => setErr(null)} />

      <div className="w-full max-w-[680px] overflow-hidden rounded-2xl bg-card shadow-xl ring-1 ring-foreground/5">
        <div className="flex min-h-[580px]">
          {/* Left panel — brand */}
          <div className="hidden sm:flex w-[220px] shrink-0 flex-col justify-between bg-sidebar p-7">
            <div>
              {/* Logo */}
              <div className="mb-8">
                <BrandLogo size={30} subtitle="Example University" />
              </div>

              {/* Tagline */}
              <div className="mb-2.5 text-lg font-bold leading-snug text-sidebar-foreground">
                IT 서비스 요청을
                <br />더 스마트하게
              </div>
              <div className="mb-6 text-[11px] leading-relaxed text-sidebar-foreground/60">
                요청 등록부터
                <br />처리 현황 확인까지
              </div>

              {/* Feature list */}
              <div className="flex flex-col gap-2.5">
                {features.map((f) => (
                  <div key={f} className="flex items-center gap-2">
                    <div className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-sidebar-foreground/15">
                      <svg width="8" height="8" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="3.5" strokeLinecap="round" className="text-sidebar-foreground">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    <span className="text-[11px] text-sidebar-foreground/70">{f}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-center text-[9px] leading-relaxed text-sidebar-foreground/40">
              Example University
              <br />and Management
            </div>
          </div>

          {/* Right panel — form */}
          <div className="flex flex-1 flex-col justify-center bg-card p-8 sm:p-10">
            <div className="mb-7">
              <div className="mb-1.5 text-2xl font-bold text-foreground">로그인</div>
              <div className="text-xs text-muted-foreground">사번과 비밀번호를 입력하세요</div>
            </div>

            <form
              onSubmit={onSubmit}
              onKeyDown={(e) => {
                if (err && e.key === "Enter") {
                  e.preventDefault();
                  setErr(null);
                }
              }}
              className="flex flex-col gap-4"
            >
              <FieldGroup className="gap-4">
                {/* 사번 */}
                <Field>
                  <FieldLabel htmlFor="emp_no" className="text-[11px] font-medium text-muted-foreground">
                    사번 (ID)
                  </FieldLabel>
                  <Input
                    id="emp_no"
                    className="h-[42px] rounded-lg border border-input px-3.5 text-sm"
                    value={empNo}
                    onChange={(e) => setEmpNo(e.target.value)}
                    placeholder="사번을 입력하세요"
                    autoComplete="username"
                  />
                </Field>

                {/* 비밀번호 */}
                <Field>
                  <FieldLabel htmlFor="password" className="text-[11px] font-medium text-muted-foreground">
                    비밀번호
                  </FieldLabel>
                  <Input
                    id="password"
                    className="h-[42px] rounded-lg border border-input px-3.5 text-sm"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="비밀번호를 입력하세요"
                    autoComplete="current-password"
                  />
                </Field>
              </FieldGroup>

              {/* ID 저장 */}
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={rememberId}
                  onCheckedChange={(checked) => setRememberId(checked === true)}
                  className="rounded"
                />
                <span className="text-[11px] text-muted-foreground">ID 저장</span>
              </label>

              {/* 로그인 버튼 */}
              <Button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-lg text-sm normal-case tracking-normal"
              >
                {loading ? "로그인 중..." : "로그인"}
              </Button>
            </form>

            <div className="mt-6 border-t border-border pt-5 text-center">
              <div className="text-[11px] leading-relaxed text-muted-foreground/70">
                로그인 문제가 있으신가요?
                <br />IT 담당자에게 문의하세요
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">로딩 중...</div>}>
      <LoginForm />
    </Suspense>
  );
}
