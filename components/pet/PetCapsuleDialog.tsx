"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { usePet, RARITY_META, KIND_LABEL, type CapsuleResult } from "@/lib/pet-context";
import { PetItemIcon } from "./PixelPet";

type Phase = "closed" | "shaking" | "open" | "used";

// 캡슐 위·아래 반쪽 픽셀 (14×7)
const CAP_TOP = ["....CCCCCC....", "..CCCHHCCCCC..", ".CCHHCCCCCCCC.", ".CCHCCCCCCCCC.", "CCCCCCCCCCCCCC", "CCCCCCCCCCCCCC", "DDDDDDDDDDDDDD"];
const CAP_BOT = ["WWWWWWKKWWWWWW", "WWWWWKSSKWWWWW", "WWWWWWKKWWWWWW", ".WWWWWWWWWWWW.", ".GWWWWWWWWWWG.", "..GGWWWWWWGG..", "....GGGGGG...."];
const CAP_PAL: Record<string, string> = {
  C: "#8B7CF6", H: "#C9C0FF", D: "#6A5BD6", W: "#FFFFFF", G: "#DCD8E6", K: "#6A5BD6", S: "#FFD66B",
};

function CapsuleHalf({ rows }: { rows: string[] }) {
  // 외곽선 포함해서 그린다
  const filled = new Set<string>();
  rows.forEach((r, y) => [...r].forEach((c, x) => c !== "." && filled.add(`${x},${y}`)));
  const cells: { x: number; y: number; c: string }[] = [];
  for (let y = -1; y <= rows.length; y++) {
    for (let x = -1; x <= 14; x++) {
      const ch = rows[y]?.[x];
      if (ch && ch !== ".") cells.push({ x, y, c: CAP_PAL[ch] });
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => filled.has(`${x + dx},${y + dy}`)))
        cells.push({ x, y, c: "#2B2233" });
    }
  }
  return (
    <svg viewBox="-1 -1 16 9" width="168" height="96" shapeRendering="crispEdges" aria-hidden="true">
      {cells.map((p) => (
        <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width={1.02} height={1.02} fill={p.c} />
      ))}
    </svg>
  );
}

export default function PetCapsuleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { server, openCapsule, openDialog } = usePet();
  const [phase, setPhase] = useState<Phase>("closed");
  const [result, setResult] = useState<CapsuleResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (open) {
      setResult(null);
      setError(null);
      setPhase(server && !server.capsule_available ? "used" : "closed");
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // 창을 열 때만 초기화한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const start = () => {
    if (phase !== "closed") return;
    setPhase("shaking");
    const minShake = new Promise((r) => (timer.current = setTimeout(r, 900)));
    Promise.all([openCapsule(), minShake])
      .then(([res]) => {
        setResult(res);
        setPhase("open");
      })
      .catch((e: Error) => {
        setError(e.message.includes("409") ? "오늘의 캡슐은 이미 열었어요. 내일 다시 와 주세요!" : "캡슐을 열지 못했어요. 잠시 후 다시 시도해 주세요.");
        setPhase("used");
      });
  };

  const rar = result ? RARITY_META[result.item.rarity] : null;
  const shardNote = server ? `조각 ${server.shards} / ${server.shards_per_exchange}` : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="overflow-hidden bg-[#2B2233] p-0 text-white ring-0 sm:max-w-lg [&_[data-slot=dialog-close]]:text-white/70 [&_[data-slot=dialog-close]:hover]:bg-white/10"
      >
        <DialogTitle className="sr-only">오늘의 캡슐</DialogTitle>
        <DialogDescription className="sr-only">하루에 한 번 열 수 있는 펫 아이템 캡슐입니다.</DialogDescription>
        <div className="relative flex min-h-[440px] flex-col items-center justify-center overflow-hidden px-6 py-10">
          {phase === "open" && rar && (
            <div
              aria-hidden="true"
              className="pet-rays pointer-events-none absolute left-1/2 top-1/2 h-[760px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ background: `repeating-conic-gradient(from 0deg, ${rar.fg}55 0deg 10deg, transparent 10deg 20deg)` }}
            />
          )}

          {(phase === "closed" || phase === "shaking") && (
            <button
              type="button"
              onClick={start}
              disabled={phase === "shaking"}
              aria-label="캡슐 열기"
              className="relative flex cursor-pointer flex-col items-center gap-6 rounded-3xl p-2 outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <div className={phase === "shaking" ? "pet-shake" : "pet-wobble"}>
                <CapsuleHalf rows={CAP_TOP} />
                <CapsuleHalf rows={CAP_BOT} />
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <div className="text-xl font-bold">{phase === "shaking" ? "두근두근…" : "오늘의 캡슐이 도착했어요"}</div>
                <div className="text-sm text-white/70">눌러서 열기 · 흔함 70% · 희귀 25% · 전설 5%</div>
              </div>
            </button>
          )}

          {phase === "open" && result && rar && (
            <div className="pet-pop relative flex flex-col items-center gap-4 text-center">
              <div className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: rar.bg, color: rar.fg }}>
                {rar.label}
                {result.item.months.length > 0 && ` · ${result.item.months.join("·")}월 한정`}
              </div>
              <div className="pet-float h-32 w-32">
                <PetItemIcon id={result.item.id} />
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <div className="text-2xl font-bold">{result.item.name}</div>
                <div className="max-w-sm text-sm leading-relaxed text-white/80">
                  {result.is_new
                    ? `새 ${KIND_LABEL[result.item.kind]} 아이템을 얻었어요! 도감에 등록됐어요.`
                    : `이미 가지고 있는 아이템이라 조각 1개를 받았어요. (${shardNote}, 다 모으면 원하는 아이템으로 교환)`}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Button onClick={() => openDialog("dressup")} className="bg-white text-[#2B2233] hover:bg-white/90">
                  꾸미러 가기
                </Button>
                <Button variant="outline" onClick={() => openDialog("dex")} className="border-white/30 bg-transparent text-white hover:bg-white/10">
                  도감 보기
                </Button>
              </div>
            </div>
          )}

          {phase === "used" && (
            <div className="relative flex flex-col items-center gap-3 text-center">
              <div className="opacity-50">
                <CapsuleHalf rows={CAP_TOP} />
                <CapsuleHalf rows={CAP_BOT} />
              </div>
              <div className="text-lg font-bold">{error ?? "오늘의 캡슐은 이미 열었어요"}</div>
              <div className="text-sm text-white/70">내일 IT DESK에 들르면 새 캡슐이 와 있을 거예요.</div>
              <Button variant="outline" onClick={() => openDialog("dex")} className="mt-2 border-white/30 bg-transparent text-white hover:bg-white/10">
                도감 보기
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
