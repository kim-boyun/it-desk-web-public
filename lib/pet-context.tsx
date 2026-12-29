"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { api } from "@/lib/api";
import { DEFAULT_LOOK, type PetLook } from "@/components/pet/pixelPets";

export const PET_SIZE_RANGE = { min: 32, max: 96, step: 4 } as const;
export const PET_SPEED_RANGE = { min: 0.5, max: 3, step: 0.25 } as const;

export type PetRarity = "starter" | "common" | "rare" | "legend";
export type PetKind = "char" | "hat" | "face" | "neck" | "color";

export interface PetCatalogItem {
  id: string;
  name: string;
  kind: PetKind;
  rarity: PetRarity;
  months: number[];
  in_season: boolean;
}

export interface PetServerState {
  look: PetLook;
  shards: number;
  shards_per_exchange: number;
  capsule_available: boolean;
  items: { id: string; count: number }[];
  catalog: PetCatalogItem[];
}

export interface CapsuleResult {
  item: { id: string; name: string; kind: PetKind; rarity: PetRarity; months: number[] };
  is_new: boolean;
  count: number;
  state: PetServerState;
}

/** 화면 표시 설정(보이기·크기·속도)은 기기별 취향이라 localStorage에 둔다.
 * 꾸미기·수집 상태는 계정(서버)에 저장한다. */
interface DisplaySettings {
  enabled: boolean;
  size: number;
  speed: number;
}

type DialogName = "dressup" | "dex" | "capsule" | null;

interface PetContextType extends DisplaySettings {
  setEnabled: (v: boolean) => void;
  setSize: (n: number) => void;
  setSpeed: (n: number) => void;

  look: PetLook;
  server: PetServerState | null;
  equip: (look: PetLook) => Promise<void>;
  openCapsule: () => Promise<CapsuleResult>;
  exchange: (itemId: string) => Promise<void>;

  dialog: DialogName;
  openDialog: (d: Exclude<DialogName, null>) => void;
  closeDialog: () => void;
  /** 꾸미기 창 열기 (상단 메뉴 '펫 꾸미기'). */
  openSettings: () => void;
}

const DEFAULTS: DisplaySettings = { enabled: true, size: 56, speed: 1 };
const STORAGE_KEY = "it-desk-pet-settings";

const PetContext = createContext<PetContextType | undefined>(undefined);

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function PetProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULTS);
  const [server, setServer] = useState<PetServerState | null>(null);
  const [dialog, setDialog] = useState<DialogName>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setSettings((prev) => ({
          enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : prev.enabled,
          size: typeof parsed.size === "number" ? clamp(parsed.size, PET_SIZE_RANGE.min, PET_SIZE_RANGE.max) : prev.size,
          speed: typeof parsed.speed === "number" ? clamp(parsed.speed, PET_SPEED_RANGE.min, PET_SPEED_RANGE.max) : prev.speed,
        }));
      }
    } catch {
      // ignore malformed storage
    }
  }, []);

  useEffect(() => {
    // 펫은 부가 기능이라 실패해도 화면 이동(전역 리다이렉트)을 일으키지 않는다.
    api<PetServerState>("/me/pet", { suppressRedirect: true })
      .then(setServer)
      .catch(() => {});
  }, []);

  const persist = (next: DisplaySettings) => {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const equip = useCallback(async (look: PetLook) => {
    setServer((s) => (s ? { ...s, look } : s)); // 바로 반영하고, 실패하면 서버 값으로 되돌린다
    try {
      setServer(await api<PetServerState>("/me/pet/equip", { method: "POST", body: look, suppressRedirect: true }));
    } catch (e) {
      api<PetServerState>("/me/pet", { suppressRedirect: true }).then(setServer).catch(() => {});
      throw e;
    }
  }, []);

  const openCapsule = useCallback(async () => {
    const res = await api<CapsuleResult>("/me/pet/capsule", { method: "POST", body: {}, suppressRedirect: true });
    setServer(res.state);
    return res;
  }, []);

  const exchange = useCallback(async (itemId: string) => {
    setServer(
      await api<PetServerState>("/me/pet/exchange", { method: "POST", body: { item_id: itemId }, suppressRedirect: true })
    );
  }, []);

  const value: PetContextType = {
    ...settings,
    setEnabled: (v) => persist({ ...settings, enabled: v }),
    setSize: (n) => persist({ ...settings, size: clamp(n, PET_SIZE_RANGE.min, PET_SIZE_RANGE.max) }),
    setSpeed: (n) => persist({ ...settings, speed: clamp(n, PET_SPEED_RANGE.min, PET_SPEED_RANGE.max) }),
    look: server?.look ?? DEFAULT_LOOK,
    server,
    equip,
    openCapsule,
    exchange,
    dialog,
    openDialog: (d) => setDialog(d),
    closeDialog: () => setDialog(null),
    openSettings: () => setDialog("dressup"),
  };

  return <PetContext.Provider value={value}>{children}</PetContext.Provider>;
}

export function usePet() {
  const ctx = useContext(PetContext);
  if (!ctx) throw new Error("usePet must be used within a PetProvider");
  return ctx;
}

export const RARITY_META: Record<PetRarity, { label: string; fg: string; bg: string }> = {
  starter: { label: "기본", fg: "#155DFC", bg: "#E8EFFF" },
  common: { label: "흔함", fg: "#5B6880", bg: "#EEF1F6" },
  rare: { label: "희귀", fg: "#7C4DDB", bg: "#F1EAFF" },
  legend: { label: "전설", fg: "#A0670F", bg: "#FFF3D6" },
};

export const KIND_LABEL: Record<PetKind, string> = {
  char: "캐릭터",
  hat: "모자",
  face: "얼굴",
  neck: "목",
  color: "색상",
};
