"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { usePet } from "@/lib/pet-context";
import PixelPet from "./PixelPet";
import PetBubble from "./PetBubble";
import MyPersonaDialog from "@/components/persona/MyPersonaDialog";

const BASE_SPEED = 42; // px/sec at speed = 1
const TURN_RATE = 1.8; // how fast heading eases toward its new target, per second
const CLICK_MOVE_THRESHOLD = 5; // px — beyond this, a pointer gesture counts as a drag, not a click

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export default function PetOverlay() {
  const { enabled, size, speed, look, server, openDialog } = usePet();
  const capsule = !!server?.capsule_available;
  const [happy, setHappy] = useState(false);
  const happyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
  }, []);

  const rootRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const bobRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);

  const posRef = useRef({ x: 0, y: 0 });
  const angleRef = useRef(0);
  const targetAngleRef = useRef(0);
  const idleRef = useRef(false);
  const facingLeftRef = useRef(false);
  const nextDecisionAtRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const initializedRef = useRef(false);
  const draggingRef = useRef(false);
  const dragOffsetRef = useRef({ dx: 0, dy: 0 });
  const dragMovedRef = useRef(false);
  const pointerDownAtRef = useRef({ x: 0, y: 0 });

  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);
  const bubbleOpenRef = useRef(bubbleOpen);
  useEffect(() => {
    bubbleOpenRef.current = bubbleOpen;
  }, [bubbleOpen]);

  const sizeRef = useRef(size);
  const speedRef = useRef(speed);
  useEffect(() => {
    sizeRef.current = size;
  }, [size]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    if (!enabled) return;

    const maxX = () => Math.max(0, window.innerWidth - sizeRef.current);
    const maxY = () => Math.max(0, window.innerHeight - sizeRef.current);

    if (!initializedRef.current) {
      posRef.current = { x: randomRange(0, maxX()), y: randomRange(0, maxY()) };
      angleRef.current = randomRange(0, Math.PI * 2);
      targetAngleRef.current = angleRef.current;
      initializedRef.current = true;
    }

    const decideNext = (now: number) => {
      if (Math.random() < 0.22) {
        idleRef.current = true;
        nextDecisionAtRef.current = now + randomRange(1500, 3200);
      } else {
        idleRef.current = false;
        targetAngleRef.current = randomRange(0, Math.PI * 2);
        nextDecisionAtRef.current = now + randomRange(2200, 5000);
      }
    };

    const applyFacing = (movingLeft: boolean, movingRight: boolean) => {
      if (movingLeft && !facingLeftRef.current) {
        facingLeftRef.current = true;
        if (flipRef.current) flipRef.current.style.transform = "scaleX(-1)";
      } else if (movingRight && facingLeftRef.current) {
        facingLeftRef.current = false;
        if (flipRef.current) flipRef.current.style.transform = "scaleX(1)";
      }
    };

    const tick = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      if (!draggingRef.current && !bubbleOpenRef.current) {
        if (ts >= nextDecisionAtRef.current) decideNext(ts);

        if (!idleRef.current) {
          let diff = targetAngleRef.current - angleRef.current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          angleRef.current += diff * Math.min(1, TURN_RATE * dt);

          const v = BASE_SPEED * speedRef.current;
          let nx = posRef.current.x + Math.cos(angleRef.current) * v * dt;
          let ny = posRef.current.y + Math.sin(angleRef.current) * v * dt;

          const bx = maxX();
          const by = maxY();
          if (nx < 0) {
            nx = 0;
            angleRef.current = Math.PI - angleRef.current;
            targetAngleRef.current = angleRef.current;
          } else if (nx > bx) {
            nx = bx;
            angleRef.current = Math.PI - angleRef.current;
            targetAngleRef.current = angleRef.current;
          }
          if (ny < 0) {
            ny = 0;
            angleRef.current = -angleRef.current;
            targetAngleRef.current = angleRef.current;
          } else if (ny > by) {
            ny = by;
            angleRef.current = -angleRef.current;
            targetAngleRef.current = angleRef.current;
          }

          posRef.current = { x: nx, y: ny };
          applyFacing(Math.cos(angleRef.current) < -0.05, Math.cos(angleRef.current) > 0.05);
        }
      }

      if (rootRef.current) {
        rootRef.current.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
      }
      if (bobRef.current) {
        const wantClass =
          draggingRef.current
            ? "pet-anim-drag"
            : idleRef.current || bubbleOpenRef.current
              ? "pet-anim-idle"
              : "pet-anim-walk";
        if (bobRef.current.className !== wantClass) bobRef.current.className = wantClass;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    decideNext(performance.now());
    rafRef.current = requestAnimationFrame(tick);

    const handleResize = () => {
      posRef.current = {
        x: Math.min(posRef.current.x, maxX()),
        y: Math.min(posRef.current.y, maxY()),
      };
    };
    window.addEventListener("resize", handleResize);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      window.removeEventListener("resize", handleResize);
    };
  }, [enabled]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    dragMovedRef.current = false;
    pointerDownAtRef.current = { x: e.clientX, y: e.clientY };
    dragOffsetRef.current = { dx: e.clientX - posRef.current.x, dy: e.clientY - posRef.current.y };
    if (bobRef.current) bobRef.current.style.cursor = "grabbing";
    e.currentTarget.setPointerCapture(e.pointerId);
    // 브라우저 기본 텍스트 선택/네이티브 드래그가 끼어들어 커스텀 드래그를 가로채는 것을 막는다.
    e.preventDefault();
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.preventDefault();
    if (!dragMovedRef.current) {
      const dist = Math.hypot(e.clientX - pointerDownAtRef.current.x, e.clientY - pointerDownAtRef.current.y);
      if (dist > CLICK_MOVE_THRESHOLD) dragMovedRef.current = true;
    }
    const maxX = Math.max(0, window.innerWidth - sizeRef.current);
    const maxY = Math.max(0, window.innerHeight - sizeRef.current);
    posRef.current = {
      x: Math.min(maxX, Math.max(0, e.clientX - dragOffsetRef.current.dx)),
      y: Math.min(maxY, Math.max(0, e.clientY - dragOffsetRef.current.dy)),
    };
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    nextDecisionAtRef.current = 0;
    if (bobRef.current) bobRef.current.style.cursor = "grab";
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // pointer capture already released
    }
  };

  const handleClick = () => {
    if (dragMovedRef.current) return;
    if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    setHappy(true);
    happyTimerRef.current = setTimeout(() => setHappy(false), 1200);
    setBubbleOpen((open) => !open);
  };

  useEffect(() => {
    if (!bubbleOpen) return;

    const handleOutside = (e: globalThis.PointerEvent) => {
      const target = e.target as Node;
      if (bubbleRef.current?.contains(target)) return;
      if (bobRef.current?.contains(target)) return;
      setBubbleOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBubbleOpen(false);
    };

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [bubbleOpen]);

  if (!enabled) return null;

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed top-0 left-0 z-40"
      style={{ width: size, height: size, willChange: "transform" }}
    >
      <div ref={flipRef} aria-hidden="true" style={{ width: "100%", height: "100%" }}>
        <div
          ref={bobRef}
          className="pet-anim-walk"
          style={{
            width: "100%",
            height: "100%",
            pointerEvents: "auto",
            cursor: "grab",
            touchAction: "none",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitUserDrag: "none",
          } as CSSProperties}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={handleClick}
        >
          <PixelPet look={look} happy={happy} className="drop-shadow-md" />
        </div>
      </div>

      {capsule && !bubbleOpen && (
        <button
          type="button"
          onClick={() => openDialog("capsule")}
          aria-label="오늘의 캡슐 열기"
          title="오늘의 캡슐이 도착했어요!"
          className="pet-wobble absolute bottom-full left-1/2 mb-1 -ml-3 h-6 w-6 cursor-pointer rounded-full bg-[#8B7CF6] shadow-md ring-2 ring-white"
          style={{ pointerEvents: "auto", background: "linear-gradient(#8B7CF6 0 50%, #FFFFFF 50% 100%)" }}
        />
      )}

      {bubbleOpen && (
        <div
          ref={bubbleRef}
          className="absolute bottom-full left-1/2 mb-2.5 -translate-x-1/2"
          style={{ pointerEvents: "auto" }}
        >
          <PetBubble onClose={() => setBubbleOpen(false)} onOpenPersona={() => setPersonaOpen(true)} />
        </div>
      )}

      <MyPersonaDialog open={personaOpen} onOpenChange={setPersonaOpen} look={look} />
    </div>
  );
}
