"use client";

import { type MouseEvent, useState } from "react";
import { RiCloseLine, RiUserSmileLine, RiShirtLine, RiBookOpenLine, RiGiftLine } from "@remixicon/react";
import { Button } from "@/components/ui/button";
import { usePet } from "@/lib/pet-context";
import { pickChatterLine } from "./petChatter";

export default function PetBubble({
  onClose,
  onOpenPersona,
}: {
  onClose: () => void;
  onOpenPersona: () => void;
}) {
  const { server, openDialog } = usePet();
  const capsule = !!server?.capsule_available;
  const [chatter] = useState(() => (capsule ? "오늘의 캡슐을 가져왔어요! 열어 볼래요?" : pickChatterLine()));

  const go = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const stopPropagation = (e: MouseEvent) => e.stopPropagation();

  return (
    <div
      className="relative w-72 rounded-2xl border border-border bg-popover p-3.5 text-sm text-popover-foreground shadow-xl"
      onClick={stopPropagation}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-2 right-2 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="닫기"
      >
        <RiCloseLine className="h-3.5 w-3.5" />
      </button>

      <div className="pr-5 leading-relaxed">
        <p>{chatter}</p>
      </div>

      {capsule && (
        <Button className="mt-3 w-full" onClick={go(() => openDialog("capsule"))}>
          <RiGiftLine data-icon="inline-start" />
          오늘의 캡슐 열기
        </Button>
      )}

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Button size="sm" variant="ghost" onClick={go(() => openDialog("dressup"))}>
          <RiShirtLine data-icon="inline-start" />
          꾸미기
        </Button>
        <Button size="sm" variant="ghost" onClick={go(() => openDialog("dex"))}>
          <RiBookOpenLine data-icon="inline-start" />
          도감
        </Button>
        <Button size="sm" variant="ghost" onClick={go(onOpenPersona)}>
          <RiUserSmileLine data-icon="inline-start" />
          내 성향
        </Button>
      </div>

      <div
        className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-border bg-popover"
        aria-hidden="true"
      />
    </div>
  );
}
