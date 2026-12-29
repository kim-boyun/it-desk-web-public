"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/**
 * IT DESK 마크: 말풍선(헬프데스크) 안의 터미널 프롬프트 ">_"(IT).
 * - 대기: 커서가 깜빡인다.
 * - 호버: 프롬프트가 두 눈으로 바뀌어 마우스를 따라보고, 가끔 눈을 깜빡인다.
 * - 클릭: 잠깐 눈웃음.
 * 파비콘(app/icon.svg, favicon.ico, apple-icon.png)도 같은 도형이다.
 */
const BUBBLE =
  "M18 5H46A14 14 0 0 1 60 19V37A14 14 0 0 1 46 51H27L15 60Q13.5 61 14 59L16 50.5A14 14 0 0 1 4 37V19A14 14 0 0 1 18 5Z";

type Mode = "idle" | "look" | "happy";

export function BrandMark({
  size = 32,
  mode = "idle",
  eye = { x: 0, y: 0 },
  tilt = 0,
  className,
}: {
  size?: number;
  mode?: Mode;
  eye?: { x: number; y: number };
  tilt?: number;
  className?: string;
}) {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (mode !== "look") return;
    let t: ReturnType<typeof setTimeout>;
    const iv = setInterval(() => {
      setBlinking(true);
      t = setTimeout(() => setBlinking(false), 140);
    }, 3200);
    return () => {
      clearInterval(iv);
      clearTimeout(t);
    };
  }, [mode]);

  // 작은 크기에서는 글리프를 조금 굵게 해서 뭉개지지 않게 한다.
  const sw = size <= 20 ? 7 : size <= 36 ? 6 : 5;
  const fade = { transition: "opacity 160ms ease" };

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
      style={{ overflow: "visible", flexShrink: 0 }}
    >
      <g
        style={{ transform: `rotate(${tilt}deg)`, transformOrigin: "32px 34px", transition: "transform 120ms ease-out" }}
      >
        <path d={BUBBLE} fill="#155DFC" />
        <g opacity={mode === "idle" ? 1 : 0} style={fade}>
          <polyline
            points="19,21.5 27,28.5 19,35.5"
            fill="none"
            stroke="#fff"
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            className="motion-safe:animate-[brand-cursor-blink_1.1s_steps(1)_infinite]"
            x="32"
            y={34.5 - sw / 2}
            width="13"
            height={sw}
            rx={sw / 2}
            fill="#fff"
          />
        </g>
        <g
          opacity={mode === "look" ? 1 : 0}
          fill="#fff"
          style={{ ...fade, transform: `translate(${eye.x}px, ${eye.y}px)` }}
        >
          <rect x="20" y={blinking ? 27.5 : 21} width="7" height={blinking ? 2 : 14} rx="3.5" />
          <rect x="37" y={blinking ? 27.5 : 21} width="7" height={blinking ? 2 : 14} rx="3.5" />
        </g>
        <g
          opacity={mode === "happy" ? 1 : 0}
          style={fade}
          fill="none"
          stroke="#fff"
          strokeWidth="4.5"
          strokeLinecap="round"
        >
          <path d="M19 31Q23.5 23.5 28 31" />
          <path d="M36 31Q40.5 23.5 45 31" />
        </g>
      </g>
    </svg>
  );
}

/** 마크 + "IT DESK" 워드마크. 영역 위에 마우스를 올리면 마크가 반응한다. */
export default function BrandLogo({
  size = 30,
  subtitle,
  className,
}: {
  size?: number;
  subtitle?: string;
  className?: string;
}) {
  const [mode, setMode] = useState<Mode>("idle");
  const [eye, setEye] = useState({ x: 0, y: 0 });
  const [tilt, setTilt] = useState(0);
  const markRef = useRef<HTMLSpanElement>(null);
  const happyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (happyTimer.current) clearTimeout(happyTimer.current);
  }, []);

  const onMove = (e: MouseEvent) => {
    const r = markRef.current?.getBoundingClientRect();
    if (!r) return;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const dx = clamp((e.clientX - (r.left + r.width / 2)) / 80);
    const dy = clamp((e.clientY - (r.top + r.height / 2)) / 40);
    setEye({ x: dx * 4.5, y: dy * 4 });
    setTilt(dx * 6);
  };

  return (
    <span
      className={"inline-flex items-center gap-2.5 select-none " + (className ?? "")}
      onMouseEnter={() => setMode((m) => (m === "happy" ? m : "look"))}
      onMouseMove={onMove}
      onMouseLeave={() => {
        if (happyTimer.current) clearTimeout(happyTimer.current);
        setMode("idle");
        setEye({ x: 0, y: 0 });
        setTilt(0);
      }}
      onClick={() => {
        if (happyTimer.current) clearTimeout(happyTimer.current);
        setMode("happy");
        happyTimer.current = setTimeout(() => setMode("look"), 1400);
      }}
    >
      <span ref={markRef} className="inline-flex">
        <BrandMark size={size} mode={mode} eye={eye} tilt={tilt} />
      </span>
      <span className="flex flex-col">
        <span
          className="whitespace-nowrap font-bold leading-none tracking-[-0.02em] text-sidebar-foreground"
          style={{ fontSize: Math.round(size * 0.7) }}
        >
          IT <span className="font-medium text-sidebar-foreground/60">DESK</span>
        </span>
        {subtitle ? (
          <span className="mt-[3px] text-[9px] leading-none text-sidebar-foreground/50">{subtitle}</span>
        ) : null}
      </span>
    </span>
  );
}
