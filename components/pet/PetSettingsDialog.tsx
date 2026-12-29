"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { RiLockLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldTitle } from "@/components/ui/field";
import { usePet, PET_SIZE_RANGE, PET_SPEED_RANGE, type PetKind } from "@/lib/pet-context";
import type { PetLook } from "./pixelPets";
import PixelPet from "./PixelPet";
import { cn } from "@/lib/utils";

const SLOTS: { kind: PetKind; field: keyof PetLook; label: string; empty?: { id: string; name: string } }[] = [
  { kind: "char", field: "char", label: "캐릭터" },
  { kind: "color", field: "color", label: "색상", empty: { id: "base", name: "기본" } },
  { kind: "hat", field: "hat", label: "모자", empty: { id: "none", name: "없음" } },
  { kind: "face", field: "face", label: "얼굴", empty: { id: "none", name: "없음" } },
  { kind: "neck", field: "neck", label: "목", empty: { id: "none", name: "없음" } },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** 펫 꾸미기: 가진 아이템만 장착할 수 있고, 없는 아이템은 잠금으로 보여 준다. */
export default function PetSettingsDialog({ open, onOpenChange }: Props) {
  const { enabled, setEnabled, size, setSize, speed, setSpeed, look, server, equip, openDialog } = usePet();
  const [happy, setHappy] = useState(false);
  const happyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (happyTimer.current) clearTimeout(happyTimer.current);
  }, []);

  const owned = new Set((server?.items ?? []).map((i) => i.id));
  const catalog = server?.catalog ?? [];

  const cheer = () => {
    if (happyTimer.current) clearTimeout(happyTimer.current);
    setHappy(true);
    happyTimer.current = setTimeout(() => setHappy(false), 1200);
  };

  const pick = (field: keyof PetLook, id: string) => {
    if (look[field] === id) return;
    cheer();
    equip({ ...look, [field]: id }).catch(() => toast.error("저장하지 못했어요. 잠시 후 다시 시도해 주세요."));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>펫 꾸미기</DialogTitle>
          <DialogDescription>오늘의 캡슐에서 모은 아이템으로 펫을 꾸며 보세요. 꾸민 모습은 계정에 저장돼요.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 sm:grid-cols-[200px_minmax(0,1fr)]">
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={cheer}
              aria-label="펫 쓰다듬기"
              className="flex h-[200px] w-full items-center justify-center rounded-2xl bg-muted"
            >
              <div className={cn("h-36 w-36", happy && "pet-hop")}>
                <PixelPet look={look} happy={happy} />
              </div>
            </button>
            <div className="flex w-full flex-col gap-2">
              {server?.capsule_available && (
                <Button onClick={() => openDialog("capsule")}>오늘의 캡슐 열기</Button>
              )}
              <Button variant="outline" onClick={() => openDialog("dex")}>
                도감 보기
              </Button>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {!server && <div className="text-sm text-muted-foreground">불러오는 중...</div>}
            {server &&
              SLOTS.map((slot) => {
                const items = [
                  ...(slot.empty ? [{ ...slot.empty, locked: false }] : []),
                  ...catalog.filter((c) => c.kind === slot.kind).map((c) => ({ id: c.id, name: c.name.replace(" 색상", ""), locked: !owned.has(c.id) })),
                ];
                return (
                  <div key={slot.kind} className="flex flex-col gap-2">
                    <div className="text-sm font-semibold text-foreground">{slot.label}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((it) => {
                        const selected = look[slot.field] === it.id;
                        return (
                          <Button
                            key={it.id}
                            size="sm"
                            variant={selected ? "default" : "outline"}
                            disabled={it.locked}
                            aria-pressed={selected}
                            title={it.locked ? "아직 없는 아이템이에요. 오늘의 캡슐에서 얻을 수 있어요." : undefined}
                            onClick={() => pick(slot.field, it.id)}
                          >
                            {it.locked && <RiLockLine data-icon="inline-start" />}
                            {it.locked ? "???" : it.name}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-border pt-4">
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>펫 표시</FieldTitle>
              <FieldDescription>화면 위에 펫을 띄웁니다. 이 PC에만 적용돼요.</FieldDescription>
            </FieldContent>
            <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="펫 표시 토글" />
          </Field>
          <div className={cn("grid gap-4 sm:grid-cols-2", !enabled && "pointer-events-none opacity-50")}>
            <Field>
              <FieldContent>
                <FieldTitle>크기</FieldTitle>
                <FieldDescription>{size}px</FieldDescription>
              </FieldContent>
              <Slider
                value={[size]}
                min={PET_SIZE_RANGE.min}
                max={PET_SIZE_RANGE.max}
                step={PET_SIZE_RANGE.step}
                onValueChange={(value) => setSize(Array.isArray(value) ? value[0] : value)}
                aria-label="펫 크기"
              />
            </Field>
            <Field>
              <FieldContent>
                <FieldTitle>이동 속도</FieldTitle>
                <FieldDescription>{speed.toFixed(2)}x</FieldDescription>
              </FieldContent>
              <Slider
                value={[speed]}
                min={PET_SPEED_RANGE.min}
                max={PET_SPEED_RANGE.max}
                step={PET_SPEED_RANGE.step}
                onValueChange={(value) => setSpeed(Array.isArray(value) ? value[0] : value)}
                aria-label="펫 이동 속도"
              />
            </Field>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
