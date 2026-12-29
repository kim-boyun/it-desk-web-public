"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { usePet, RARITY_META, KIND_LABEL, type PetKind } from "@/lib/pet-context";
import { PetItemIcon } from "./PixelPet";
import { cn } from "@/lib/utils";

const TABS: (PetKind | "all")[] = ["all", "char", "hat", "face", "neck", "color"];

export default function PetDexDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { server, exchange, openDialog } = usePet();
  const [tab, setTab] = useState<PetKind | "all">("all");
  const [busy, setBusy] = useState<string | null>(null);

  const owned = new Map((server?.items ?? []).map((i) => [i.id, i.count]));
  const catalog = server?.catalog ?? [];
  const got = catalog.filter((i) => owned.has(i.id)).length;
  const canExchange = !!server && server.shards >= server.shards_per_exchange;

  const doExchange = async (id: string, name: string) => {
    setBusy(id);
    try {
      await exchange(id);
      toast.success(`조각으로 '${name}'을(를) 얻었어요!`);
    } catch {
      toast.error("교환하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>펫 도감</DialogTitle>
          <DialogDescription>오늘의 캡슐에서 아이템을 모아 보세요. 못 얻은 칸은 실루엣과 등급만 보여요.</DialogDescription>
        </DialogHeader>

        {!server ? (
          <div className="py-10 text-center text-muted-foreground">불러오는 중...</div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-sm">
                <b className="text-foreground">
                  {got} / {catalog.length} 수집
                </b>
                <span className="text-muted-foreground">
                  조각 {server.shards} / {server.shards_per_exchange}
                  {canExchange && " · 원하는 아이템과 교환할 수 있어요"}
                </span>
              </div>
              <Progress value={catalog.length ? (got / catalog.length) * 100 : 0} />
            </div>

            <div className="flex flex-wrap gap-2">
              {TABS.map((t) => {
                const list = catalog.filter((i) => t === "all" || i.kind === t);
                const n = list.filter((i) => owned.has(i.id)).length;
                return (
                  <Button
                    key={t}
                    size="sm"
                    variant={tab === t ? "default" : "outline"}
                    onClick={() => setTab(t)}
                    aria-pressed={tab === t}
                  >
                    {t === "all" ? "전체" : KIND_LABEL[t]} {n}/{list.length}
                  </Button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {catalog
                .filter((i) => tab === "all" || i.kind === tab)
                .map((i) => {
                  const cnt = owned.get(i.id) ?? 0;
                  const rar = RARITY_META[i.rarity];
                  const seasonal = i.months.length > 0;
                  return (
                    <div
                      key={i.id}
                      className={cn(
                        "relative flex flex-col items-center gap-1.5 rounded-2xl px-2 pb-3 pt-4",
                        cnt ? "bg-card" : "bg-muted"
                      )}
                      style={cnt ? { boxShadow: `inset 0 0 0 2px ${rar.bg}` } : undefined}
                    >
                      {cnt > 1 && <span className="absolute left-2.5 top-2 text-xs font-bold text-muted-foreground">x{cnt}</span>}
                      {seasonal && (
                        <span className="absolute right-2 top-2 rounded-full bg-[#E5484D] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {i.months.join("·")}월
                        </span>
                      )}
                      <div className="h-14 w-14">
                        <PetItemIcon id={i.id} locked={!cnt} />
                      </div>
                      <div className={cn("text-sm font-bold", cnt ? "text-foreground" : "text-muted-foreground")}>
                        {cnt ? i.name : "???"}
                      </div>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: cnt ? rar.bg : "var(--card)", color: rar.fg }}>
                        {rar.label}
                      </span>
                      {!cnt && canExchange && i.rarity !== "starter" && i.in_season && (
                        <Button
                          size="xs"
                          variant="secondary"
                          className="mt-1"
                          disabled={busy !== null}
                          onClick={() => doExchange(i.id, i.name)}
                        >
                          조각 {server.shards_per_exchange}개로 교환
                        </Button>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="flex justify-end gap-2">
              {server.capsule_available && <Button onClick={() => openDialog("capsule")}>오늘의 캡슐 열기</Button>}
              <Button variant="outline" onClick={() => openDialog("dressup")}>
                꾸미러 가기
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
