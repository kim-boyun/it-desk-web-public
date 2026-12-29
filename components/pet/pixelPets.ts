/**
 * 픽셀 펫 그림 데이터와 조합 로직.
 *
 * - 캐릭터: 16×16 격자. 8칸짜리 행은 좌우 대칭으로 펼친다. 외곽선·위 하이라이트·아래 그림자는 자동.
 * - 부품(모자/얼굴/목): 캐릭터마다 정한 기준점(머리 꼭대기·눈·목)에 맞춰 붙는다.
 *   새 캐릭터는 ANCHORS 한 줄, 새 부품은 HATS 등에 한 항목만 추가하면 모든 조합에 적용된다.
 * - 아이템 id·등급은 서버(was/app/services/pet_catalog.py)와 맞춘다.
 */

export type PetLook = { char: string; color: string; hat: string; face: string; neck: string };
export const DEFAULT_LOOK: PetLook = { char: "desky", color: "base", hat: "none", face: "none", neck: "none" };

type Px = [number, number];
type Layer = Record<string, Px[]>;

const OUTLINE = "#2B2233";

interface CharSpec {
  pal: Record<string, string>;
  rows: string[];
  eyes: [Px, Px];
  eye?: string;
  eh?: number;
  narrow?: boolean;
  extra?: [number, number, string][];
  noOutline?: string;
}

const CHARS: Record<string, CharSpec> = {
  desky: {
    pal: { B: "#155DFC" }, eye: "#FFFFFF", eyes: [[4, 4], [10, 4]], eh: 3,
    rows: [
      "................", "..BBBBBBBBBBBB..", ".BBBBBBBBBBBBBB.", ".BBBBBBBBBBBBBB.", ".BBBBBBBBBBBBBB.",
      ".BBBBBBBBBBBBBB.", ".BBBBBBBBBBBBBB.", ".BBBBBBBBBBBBBB.", ".BBBBBBBBBBBBBB.", ".BBBBBBBBBBBBBB.",
      "..BBBBBBBBBBBB..", "...BBB..........", "...BB...........", "...B............", "................", "................",
    ],
  },
  cat: {
    pal: { C: "#F4A259", P: "#F7A1B5", W: "#FFF4E6" }, eyes: [[4, 6], [10, 6]],
    extra: [[7, 9, "#E8768F"], [8, 9, "#E8768F"]],
    rows: ["........", "..C.....", "..CC....", "..CPC...", "..CCCCCC", ".CCCCCCC", ".CCCCCCC", ".CCCCCCC",
      ".CCCCCWW", ".CCCCWWW", "..CCCCWW", "...CCCCC", "..CCCCCC", "..CCC.CC", "........", "........"],
  },
  penguin: {
    pal: { K: "#34405E", W: "#FFFFFF", Y: "#F5A524" }, eyes: [[4, 6], [10, 6]],
    extra: [[7, 8, "#F5A524"], [8, 8, "#F5A524"]],
    rows: ["........", "........", "....KKKK", "...KKKKK", "..KKKKKK", "..KKWWWW", "..KWWWWW", "..KWWWWW",
      ".KKWWWWW", ".KKWWWWW", "KKKWWWWW", "KKKWWWWW", ".KKWWWWW", "..KKWWWW", "...YY...", "........"],
  },
  ghost: {
    pal: { G: "#ECEAFF" }, eyes: [[4, 7], [10, 7]],
    rows: ["........", "........", ".....GGG", "...GGGGG", "..GGGGGG", "..GGGGGG", ".GGGGGGG", ".GGGGGGG",
      ".GGGGGGG", ".GGGGGGG", ".GGGGGGG", ".GGGGGGG", ".GGGGGGG", ".GGGGGGG", ".G.GG.GG", "........"],
  },
  cactus: {
    pal: { V: "#5DBB63", T: "#D9734E", F: "#FF8FB1" }, eyes: [[5, 5], [9, 5]], narrow: true,
    rows: [".......F", "......FF", "......VV", ".....VVV", "....VVVV", ".V..VVVV", ".VV.VVVV", ".VVVVVVV",
      "..VVVVVV", "....VVVV", "....VVVV", "..TTTTTT", "..TTTTTT", "...TTTTT", "...TTTTT", "........"],
  },
  astro: {
    pal: { W: "#F4F6FA", D: "#24335A", O: "#FF8A3D" }, eye: "#7FE3FF", eyes: [[5, 5], [9, 5]], narrow: true,
    rows: ["........", ".....WWW", "...WWWWW", "..WWWWWW", "..WWDDDD", ".WWDDDDD", ".WWDDDDD", ".WWDDDDD",
      ".WWWDDDD", "..WWWWWW", "...WWWWW", "..WWWWWW", ".WWWWOWW", ".WWWWWWW", "..WW..WW", "........"],
  },
  mouse: {
    pal: { M: "#D5DBE5", N: "#9AA3B2", K: "#4A5163" }, eyes: [[4, 8], [10, 8]], noOutline: "K",
    rows: [".......K", ".......K", "....MMMM", "...MMMMK", "..MMMMMK", "..MMMMMN", "..MMMMMM", "..MMMMMM",
      "..MMMMMM", "..MMMMMM", "..MMMMMM", "..MMMMMM", "...MMMMM", "....MMMM", "........", "........"],
  },
  coffee: {
    pal: { U: "#F3EEE7", R: "#7A4A2A", S: "#B9C0CB" }, eyes: [[4, 7], [8, 7]], narrow: true, noOutline: "S",
    rows: [
      "....S...S.......", ".....S...S......", "....S...S.......", "................", "..UUUUUUUUUU....",
      "..URRRRRRRRU....", "..UUUUUUUUUUUU..", "..UUUUUUUUUU.U..", "..UUUUUUUUUU.U..", "..UUUUUUUUUUUU..",
      "..UUUUUUUUUU....", "...UUUUUUUU.....", "....UUUUUU......", "................", "................", "................",
    ],
  },
  duck: {
    pal: { Y: "#FFD43B" }, eyes: [[4, 5], [10, 5]],
    extra: [[6, 7, "#F5A524"], [7, 7, "#F5A524"], [8, 7, "#F5A524"], [9, 7, "#F5A524"], [7, 8, "#E8890C"], [8, 8, "#E8890C"]],
    rows: ["........", "........", ".....YYY", "...YYYYY", "..YYYYYY", "..YYYYYY", "..YYYYYY", "..YYYYYY",
      "...YYYYY", ".YYYYYYY", "YYYYYYYY", "YYYYYYYY", ".YYYYYYY", "..YYYYYY", "........", "........"],
  },
  printer: {
    pal: { G: "#C9CED8", P: "#FFFFFF", D: "#4A5163", L: "#3DDC84", Q: "#B9C0CB" }, eyes: [[4, 6], [10, 6]],
    rows: [
      "................", "................", "....PPPPPPPP....", "....PPPPPPPP....", "..GGGGGGGGGGGG..",
      ".GGGGGGGGGGGGGG.", ".GGGGGGGGGGGGGG.", ".GGGGGGGGGGGGGG.", ".GGGGGGGGGGGGLG.", ".GGGGGGGGGGGGGG.",
      ".DDDDDDDDDDDDDD.", ".GGPPPPPPPPPPGG.", "...PQQQQQQQQP...", "...PPPPPPPPPP...", "................", "................",
    ],
  },
  monitor: {
    pal: { B: "#3A4256", S: "#9ED8FF" }, eyes: [[4, 4], [10, 4]],
    rows: [
      "................", ".BBBBBBBBBBBBBB.", ".BSSSSSSSSSSSSB.", ".BSSSSSSSSSSSSB.", ".BSSSSSSSSSSSSB.",
      ".BSSSSSSSSSSSSB.", ".BSSSSSSSSSSSSB.", ".BSSSSSSSSSSSSB.", ".BSSSSSSSSSSSSB.", ".BBBBBBBBBBBBBB.",
      "......BBBB......", "......BBBB......", "...BBBBBBBBBB...", "................", "................", "................",
    ],
  },
  rabbit: {
    pal: { W: "#F7F4F0", P: "#F7A1B5" }, eyes: [[4, 7], [10, 7]],
    extra: [[7, 9, "#E8768F"], [8, 9, "#E8768F"]],
    rows: ["...W....", "..WPW...", "..WPW...", "..WPW...", "..WWWWWW", ".WWWWWWW", ".WWWWWWW", ".WWWWWWW",
      ".WWWWWWW", ".WWWWWWW", "..WWWWWW", "...WWWWW", "..WWWWWW", "..WWW.WW", "........", "........"],
  },
};

/** 캐릭터별 기준점: [머리 꼭대기 행, 가운데 x, 목 행] */
const ANCHORS: Record<string, [number, number, number]> = {
  desky: [1, 7.5, 10], cat: [4, 7.5, 11], penguin: [2, 7.5, 10], ghost: [2, 7.5, 10],
  cactus: [2, 7.5, 9], astro: [1, 7.5, 9], mouse: [2, 7.5, 11], coffee: [4, 6.5, 10],
  duck: [2, 7.5, 9], printer: [2, 7.5, 9], monitor: [1, 7.5, 10], rabbit: [4, 7.5, 11],
};

export const COLORWAYS: Record<string, string | null> = {
  base: null, mint: "#6FD6B8", pink: "#FF9EC4", gold: "#F2C94C", lavender: "#B9A6FF", mintchoco: "#8EE3C8", rainbow: null,
};

// 5×5 타일 안에서 초코칩이 박힐 자리 (줄무늬처럼 보이지 않게 흩뿌림)
const MINTCHOCO_CHIPS = new Set(["1,1", "4,2", "2,4"]);
const RAINBOW = ["#FF6B6B", "#FFA94D", "#FFD43B", "#69DB7C", "#4DABF7", "#9775FA"];

/** 몸통 주색을 칸마다 정하는 특수 색상. shade=false 면 하이라이트·그림자를 넣지 않는다. */
function specialColor(colorway: string, x: number, y: number): { c: string; shade: boolean } | null {
  if (colorway === "rainbow") return { c: RAINBOW[Math.min(5, Math.floor((y * 6) / 15))], shade: true };
  if (colorway === "mintchoco" && MINTCHOCO_CHIPS.has(`${x % 5},${y % 5}`)) return { c: "#5A3A22", shade: false };
  return null;
}

/** dx, dy: 기본 위치(머리 꼭대기 가운데)에서 옮길 칸 수 */
const HATS: Record<string, { pal: Record<string, string>; rows: string[]; dx?: number; dy?: number }> = {
  santa: { pal: { R: "#E5484D", W: "#FFFFFF" }, rows: ["........WW", "......RRWW", "....RRRR..", "..RRRRRRR.", "WWWWWWWWWW"] },
  beanie: { pal: { B: "#3E7BFA", N: "#8FB2FF", Y: "#FFD66B" }, rows: ["....YY....", "..BBBBBB..", ".BBBBBBBB.", ".BBBBBBBB.", "NNNNNNNNNN"] },
  crown: { pal: { Y: "#F7C844", R: "#E5484D" }, rows: ["Y..YY..Y", "YY.YY.YY", "YYYYYYYY", "YYRYYRYY"] },
  sprout: { pal: { G: "#5DBB63", T: "#3F8F46" }, rows: ["GG..GG", ".GGGG.", "..TT..", "..TT.."] },
  party: { pal: { P: "#9B6BFF", Y: "#FFD66B" }, rows: ["..YY..", "..PP..", ".PYYP.", ".PPPP.", "PYYYYP"] },
  gradcap: {
    pal: { K: "#2E3445", N: "#4A5266", Y: "#FFD66B" },
    rows: ["....NNNN....", "NNNNNNNNNNNN", "..KKKKKKKKY.", "...KKKKKK.Y.", "...KKKKKK.YY"],
  },
  straw: { pal: { S: "#E8C468", R: "#E5484D" }, rows: ["...SSSSSS...", "...RRRRRR...", "SSSSSSSSSSSS"] },
  pumpkin: { pal: { O: "#F28C28", D: "#D9731A", G: "#4FA957" }, rows: ["....GG....", "..OODDOO..", ".OOODDOOO.", "OOOODDOOOO"] },
  catband: { pal: { K: "#3A3346", P: "#F7A1B5" }, rows: [".K......K.", ".KK....KK.", ".KPK..KPK.", "KKKKKKKKKK"] },
  ribbon: { pal: { R: "#FF6FA5", D: "#D9467F" }, rows: ["RR.RR", "RRDRR", "RR.RR"], dx: 3, dy: -1 },
};

// ---------- 유틸 ----------
const key = (x: number, y: number) => `${x},${y}`;
const N4: Px[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function mix(hex: string, other: string, t: number): string {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const b = [1, 3, 5].map((i) => parseInt(other.slice(i, i + 2), 16));
  return "#" + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
}

function grid(spec: CharSpec): string[] {
  return spec.rows.map((r) => (r.length === 8 ? r + r.split("").reverse().join("") : r));
}

function push(layer: Layer, color: string, p: Px) {
  (layer[color] ??= []).push(p);
}

function outlineAround(part: Set<string>, blocked: Set<string>): Px[] {
  const out = new Map<string, Px>();
  for (const k of part) {
    const [x, y] = k.split(",").map(Number);
    for (const [dx, dy] of N4) {
      const nk = key(x + dx, y + dy);
      if (!part.has(nk) && !blocked.has(nk)) out.set(nk, [x + dx, y + dy]);
    }
  }
  return [...out.values()];
}

function pointsOf(layer: Layer): Set<string> {
  const s = new Set<string>();
  for (const pts of Object.values(layer)) for (const [x, y] of pts) s.add(key(x, y));
  return s;
}

// ---------- 레이어 생성 ----------
function bodyLayer(id: string, colorway: string): { layer: Layer; filled: Set<string>; g: string[] } {
  const spec = CHARS[id];
  const g = grid(spec);
  const pal = { ...spec.pal };
  const mainKey = Object.keys(pal)[0];
  const over = COLORWAYS[colorway];
  if (over) pal[mainKey] = over;
  const noo = spec.noOutline ?? "";
  const filled = new Set<string>();
  const outlined = new Set<string>();
  g.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    filled.add(key(x, y));
    if (!noo.includes(ch)) outlined.add(key(x, y));
  }));
  const layer: Layer = {};
  for (let y = -1; y <= 16; y++) {
    for (let x = -1; x <= 16; x++) {
      if (filled.has(key(x, y))) continue;
      if (N4.some(([dx, dy]) => outlined.has(key(x + dx, y + dy)))) push(layer, OUTLINE, [x, y]);
    }
  }
  g.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    let c = pal[ch];
    const sp = ch === mainKey ? specialColor(colorway, x, y) : null;
    if (sp) c = sp.c;
    if (!noo.includes(ch) && (!sp || sp.shade)) {
      if (!filled.has(key(x, y - 1))) c = mix(c, "#FFFFFF", 0.35);
      else if (!filled.has(key(x, y + 1))) c = mix(c, "#000000", 0.18);
    }
    push(layer, c, [x, y]);
  }));
  for (const [x, y, c] of spec.extra ?? []) push(layer, c, [x, y]);
  return { layer, filled, g };
}

function faceLayers(id: string): { normal: Layer; happy: Layer } {
  const spec = CHARS[id];
  const eye = spec.eye ?? OUTLINE;
  const eh = spec.eh ?? 2;
  const normal: Layer = {};
  const happy: Layer = {};
  spec.eyes.forEach(([ex, ey], i) => {
    for (const dx of [0, 1]) for (let dy = 0; dy < eh; dy++) push(normal, eye, [ex + dx, ey + dy]);
    const base = ey + eh - 2;
    const arc: Px[] = spec.narrow
      ? (() => { const sx = i === 0 ? ex - 1 : ex; return [[sx, base + 1], [sx + 1, base], [sx + 2, base + 1]] as Px[]; })()
      : [[ex - 1, base + 1], [ex, base], [ex + 1, base], [ex + 2, base + 1]];
    for (const p of arc) push(happy, eye, p);
  });
  const [[lx, ly], [rx, ry]] = spec.eyes;
  push(happy, "#FF8FA3", [lx - 1, ly + eh]);
  push(happy, "#FF8FA3", [rx + 2, ry + eh]);
  return { normal, happy };
}

function glassesLayer(id: string): Layer {
  const spec = CHARS[id];
  const eh = spec.eh ?? 2;
  const frame = id === "astro" || id === "penguin" ? "#FFC94D" : "#E5484D";
  const layer: Layer = {};
  const boxes: [number, number][] = [];
  for (const [ex, ey] of spec.eyes) {
    const x0 = ex - 1, x1 = ex + 2, y0 = ey - 1, y1 = ey + eh;
    boxes.push([x0, x1]);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const edge = x === x0 || x === x1 || y === y0 || y === y1;
      const corner = (x === x0 || x === x1) && (y === y0 || y === y1);
      if (edge && !corner) push(layer, frame, [x, y]);
    }
  }
  for (let x = boxes[0][1] + 1; x < boxes[1][0]; x++) push(layer, frame, [x, spec.eyes[0][1]]);
  return layer;
}

function shadesLayer(id: string): Layer {
  const spec = CHARS[id];
  const eh = spec.eh ?? 2;
  const layer: Layer = {};
  const boxes: [number, number][] = [];
  for (const [ex, ey] of spec.eyes) {
    boxes.push([ex - 1, ex + 2]);
    for (let x = ex - 1; x <= ex + 2; x++) for (let y = ey; y < ey + eh; y++) push(layer, "#1E1E28", [x, y]);
    push(layer, "#8A93A6", [ex - 1, ey]);
  }
  for (let x = boxes[0][1] + 1; x < boxes[1][0]; x++) push(layer, "#1E1E28", [x, spec.eyes[0][1]]);
  return layer;
}

/** 몸통 위에 있는 칸만 남긴다(볼터치·반창고가 몸 밖으로 나가지 않게). */
function clip(layer: Layer, filled: Set<string>): Layer {
  const out: Layer = {};
  for (const [c, pts] of Object.entries(layer)) out[c] = pts.filter(([x, y]) => filled.has(key(x, y)));
  return out;
}

function monocleLayer(id: string): Layer {
  const spec = CHARS[id];
  const eh = spec.eh ?? 2;
  const [ex, ey] = spec.eyes[1];
  const layer: Layer = {};
  const x0 = ex - 1, x1 = ex + 2, y0 = ey - 1, y1 = ey + eh;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const edge = x === x0 || x === x1 || y === y0 || y === y1;
    const corner = (x === x0 || x === x1) && (y === y0 || y === y1);
    if (edge && !corner) push(layer, "#FFC94D", [x, y]);
  }
  push(layer, "#FFC94D", [x1, y1 + 1]);
  push(layer, "#FFC94D", [x1 + 1, y1 + 2]);
  return layer;
}

function bandageLayer(id: string, filled: Set<string>): Layer {
  const spec = CHARS[id];
  const eh = spec.eh ?? 2;
  const [ex, ey] = spec.eyes[1];
  const layer: Layer = {};
  const y = ey + eh + 1;
  for (const x of [ex, ex + 1, ex + 2]) push(layer, x === ex + 1 ? "#E0B27A" : "#F5D6A8", [x, y]);
  push(layer, "#F5D6A8", [ex + 1, y - 1]);
  push(layer, "#F5D6A8", [ex + 1, y + 1]);
  return clip(layer, filled);
}

function heartsLayer(id: string, filled: Set<string>): Layer {
  const spec = CHARS[id];
  const eh = spec.eh ?? 2;
  const [[lx, ly], [rx]] = spec.eyes;
  const layer: Layer = {};
  for (const hx of [lx - 2, rx + 1]) {
    const y = ly + eh;
    for (const [dx, dy] of [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]] as Px[]) push(layer, "#FF5C8A", [hx + dx, y + dy]);
  }
  return clip(layer, filled);
}

function lanyardLayer(id: string, filled: Set<string>): Layer {
  const [, cx, neck] = ANCHORS[id];
  const c = Math.floor(cx + 0.5);
  const layer: Layer = {};
  for (const p of [[c - 3, neck], [c - 2, neck + 1], [c + 2, neck], [c + 1, neck + 1]] as Px[]) push(layer, "#3E7BFA", p);
  for (let x = c - 2; x <= c + 1; x++) {
    push(layer, "#3E7BFA", [x, neck + 2]);
    push(layer, "#FFFFFF", [x, neck + 3]);
    push(layer, x === c - 2 ? "#FFFFFF" : "#B9C0CB", [x, neck + 4]);
  }
  const badge = new Set<string>();
  for (let x = c - 2; x <= c + 1; x++) for (let y = neck + 2; y <= neck + 4; y++) badge.add(key(x, y));
  layer[OUTLINE] = outlineAround(badge, new Set([...pointsOf(layer)]));
  return layer;
}

function leiLayer(id: string, g: string[], filled: Set<string>): Layer {
  const [, cx, neck] = ANCHORS[id];
  const c = Math.floor(cx + 0.5);
  const cols = [...g[neck]].map((ch, x) => (ch !== "." ? x : -1)).filter((x) => x >= 0);
  const pal = ["#FF8FB1", "#FFD66B", "#FFFFFF"];
  const layer: Layer = {};
  for (const x of cols) push(layer, pal[x % 3], [x, neck]);
  for (let x = c - 2; x <= c + 1; x++) push(layer, pal[(x + 1) % 3], [x, neck + 1]);
  const all = pointsOf(layer);
  layer[OUTLINE] = outlineAround(all, new Set([...filled, ...all]));
  return layer;
}

function necktieLayer(id: string, filled: Set<string>): Layer {
  const [, cx, neck] = ANCHORS[id];
  const c = Math.floor(cx + 0.5);
  const layer: Layer = {};
  push(layer, "#2F4A8A", [c - 1, neck]);
  push(layer, "#2F4A8A", [c, neck]);
  for (let y = neck + 1; y <= neck + 3; y++) {
    push(layer, y === neck + 2 ? "#8FB2FF" : "#2F4A8A", [c - 1, y]);
    push(layer, "#2F4A8A", [c, y]);
  }
  layer[OUTLINE] = outlineAround(pointsOf(layer), filled);
  return layer;
}

function bowLayer(id: string, filled: Set<string>): Layer {
  const [, cx, neck] = ANCHORS[id];
  const x0 = Math.floor(cx + 0.5) - 3;
  const layer: Layer = {};
  ["RR..RR", "RRRRRR", "RR..RR"].forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === "R") push(layer, i === 2 || i === 3 ? "#B83238" : "#E5484D", [x0 + i, neck - 1 + j]);
  }));
  layer[OUTLINE] = outlineAround(pointsOf(layer), filled);
  return layer;
}

function scarfLayer(id: string, g: string[], filled: Set<string>): Layer {
  const [, , neck] = ANCHORS[id];
  const cols = [...g[neck]].map((ch, x) => (ch !== "." ? x : -1)).filter((x) => x >= 0);
  const layer: Layer = {};
  for (const x of cols) push(layer, x % 3 === 0 ? "#F4F6FA" : "#20A39E", [x, neck]);
  const tx = Math.max(...cols) - 2;
  for (const y of [neck + 1, neck + 2]) {
    push(layer, "#20A39E", [tx, y]);
    push(layer, "#20A39E", [tx + 1, y]);
  }
  const all = pointsOf(layer);
  layer[OUTLINE] = outlineAround(all, new Set([...filled, ...all]));
  return layer;
}

function headsetLayer(id: string, filled: Set<string>): Layer {
  const [top] = ANCHORS[id];
  const row = top + 2;
  const xs = [...filled].map((k) => k.split(",").map(Number)).filter(([, y]) => y === row).map(([x]) => x);
  const xl = Math.min(...xs), xr = Math.max(...xs);
  const layer: Layer = {};
  for (let x = xl + 1; x <= xr - 1; x++) push(layer, "#4A5163", [x, top - 1]);
  push(layer, "#4A5163", [xl, top]);
  push(layer, "#4A5163", [xr, top]);
  push(layer, "#4A5163", [xl, top + 1]);
  push(layer, "#4A5163", [xr, top + 1]);
  for (let y = row; y <= row + 2; y++) {
    for (const x of [xl - 1, xl, xr, xr + 1]) push(layer, "#3E7BFA", [x, y]);
  }
  push(layer, "#4A5163", [xl + 1, row + 3]);
  push(layer, "#4A5163", [xl + 2, row + 3]);
  push(layer, "#FFD66B", [xl + 3, row + 3]);
  layer[OUTLINE] = outlineAround(pointsOf(layer), filled);
  return layer;
}

function hatLayer(hat: string, id: string, filled: Set<string>): Layer {
  if (hat === "headset") return headsetLayer(id, filled);
  const { pal, rows, dx = 0, dy = 0 } = HATS[hat];
  const [top, cx] = ANCHORS[id];
  const w = rows[0].length;
  const x0 = Math.floor(cx + 0.5) - Math.floor(w / 2) + dx;
  const y0 = top - rows.length + 1 + dy;
  const layer: Layer = {};
  rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch !== ".") push(layer, pal[ch], [x0 + i, y0 + j]);
  }));
  layer[OUTLINE] = outlineAround(pointsOf(layer), filled);
  return layer;
}

/** 레이어 → 색별 SVG path d (행 단위로 이어진 칸을 하나의 사각형으로 합친다). */
function toPaths(layer: Layer): { fill: string; d: string }[] {
  return Object.entries(layer)
    .filter(([, pts]) => pts.length)
    .map(([fill, pts]) => {
      const rows = new Map<number, number[]>();
      for (const [x, y] of pts) (rows.get(y) ?? rows.set(y, []).get(y)!).push(x);
      let d = "";
      for (const [y, xs0] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
        const xs = [...new Set(xs0)].sort((a, b) => a - b);
        let start = xs[0], prev = xs[0];
        for (const x of [...xs.slice(1), NaN]) {
          if (x === prev + 1) { prev = x; continue; }
          d += `M${start} ${y}h${prev - start + 1}v1h-${prev - start + 1}z`;
          start = prev = x;
        }
      }
      return { fill, d };
    });
}

export type PetPaths = { fill: string; d: string }[];
export interface ComposedPet {
  base: PetPaths; // 몸통 + 목 장식 (얼굴 아래)
  normal: PetPaths;
  happy: PetPaths;
  top: PetPaths; // 얼굴 장식 + 모자 (얼굴 위)
}

const cache = new Map<string, ComposedPet>();

/** 장착 상태를 SVG path 묶음으로 만든다. 알 수 없는 id는 조용히 무시한다(구버전 데이터 대비). */
export function composePet(look: PetLook): ComposedPet {
  const char = CHARS[look.char] ? look.char : "desky";
  const k = [char, look.color, look.hat, look.face, look.neck].join("|");
  const hit = cache.get(k);
  if (hit) return hit;
  const { layer: body, filled, g } = bodyLayer(char, COLORWAYS[look.color] !== undefined ? look.color : "base");
  const { normal, happy } = faceLayers(char);
  const base: PetPaths = [...toPaths(body)];
  if (look.neck === "bow") base.push(...toPaths(bowLayer(char, filled)));
  if (look.neck === "scarf") base.push(...toPaths(scarfLayer(char, g, filled)));
  if (look.neck === "lei") base.push(...toPaths(leiLayer(char, g, filled)));
  const top: PetPaths = [];
  if (look.face === "hearts") base.push(...toPaths(heartsLayer(char, filled)));
  if (look.face === "bandage") base.push(...toPaths(bandageLayer(char, filled)));
  if (look.face === "glasses") top.push(...toPaths(glassesLayer(char)));
  if (look.face === "shades") top.push(...toPaths(shadesLayer(char)));
  if (look.face === "monocle") top.push(...toPaths(monocleLayer(char)));
  // 목걸이·넥타이는 몸 아래로 늘어지므로 얼굴 위에 그린다
  if (look.neck === "lanyard") top.push(...toPaths(lanyardLayer(char, filled)));
  if (look.neck === "necktie") top.push(...toPaths(necktieLayer(char, filled)));
  if (HATS[look.hat] || look.hat === "headset") top.push(...toPaths(hatLayer(look.hat, char, filled)));
  const out = { base, normal: toPaths(normal), happy: toPaths(happy), top };
  cache.set(k, out);
  return out;
}

// ---------- 도감 아이콘 ----------
function asciiLayer(rows: string[], pal: Record<string, string>, outline = true): Layer {
  const layer: Layer = {};
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== ".") push(layer, pal[ch], [x, y]);
  }));
  if (outline) layer[OUTLINE] = outlineAround(pointsOf(layer), new Set());
  return layer;
}

const drop = (c: string) =>
  asciiLayer(["...CC...", "..CCCC..", ".CCCCCC.", "CCCCCCCC", "CCCCCCCC", ".CCCCCC.", "..CCCC.."], { C: c });

const ICON_LAYERS: Record<string, () => Layer[]> = {
  glasses: () => [asciiLayer(["RRRR..RRRR", "RLLRRRRLLR", "RLLR..RLLR", "RRRR..RRRR"], { R: "#E5484D", L: "#DDEFFF" }, false)],
  shades: () => [asciiLayer(["DDDD..DDDD", "DHDDDDDHDD", "DDDD..DDDD", ".DD....DD."], { D: "#1E1E28", H: "#8A93A6" }, false)],
  bow: () => [asciiLayer(["RR..RR", "RRSSRR", "RR..RR"], { R: "#E5484D", S: "#B83238" })],
  scarf: () => [asciiLayer(["TWTTWTTWTT", "TWTTWTTWTT", "......TT..", "......TT.."], { T: "#20A39E", W: "#F4F6FA" })],
  mint: () => [drop("#6FD6B8")],
  pink: () => [drop("#FF9EC4")],
  gold: () => [drop("#F2C94C")],
  lavender: () => [drop("#B9A6FF")],
  mintchoco: () => [asciiLayer(["...CC...", "..CKCC..", ".CCCCKC.", "CKCCCCCC", "CCCCKCCC", ".CKCCCC.", "..CCCC.."], { C: "#8EE3C8", K: "#5A3A22" })],
  rainbow: () => [asciiLayer(["...AA...", "..BBBB..", ".CCCCCC.", "DDDDDDDD", "EEEEEEEE", ".FFFFFF.", "..FFFF.."],
    { A: RAINBOW[0], B: RAINBOW[1], C: RAINBOW[2], D: RAINBOW[3], E: RAINBOW[4], F: RAINBOW[5] })],
  headset: () => [asciiLayer(["..KKKKKK..", ".K......K.", "K........K", "BB......BB", "BB......BB", "BBKKY...BB"], { K: "#4A5163", B: "#3E7BFA", Y: "#FFD66B" })],
  monocle: () => [asciiLayer([".YY.", "Y..Y", "Y..Y", ".YY.", "...Y", "....Y"].map((r) => r.padEnd(5, ".")), { Y: "#FFC94D" }, false)],
  bandage: () => [asciiLayer([".S.", "SDS", ".S."], { S: "#F5D6A8", D: "#E0B27A" })],
  hearts: () => [asciiLayer(["H.H..H.H", "HHH..HHH", ".H....H."], { H: "#FF5C8A" }, false)],
  lanyard: () => [asciiLayer(["B......B", ".B....B.", "..BBBB..", "..WWWW..", "..WGGG.."], { B: "#3E7BFA", W: "#FFFFFF", G: "#B9C0CB" })],
  lei: () => [asciiLayer(["PYWPYWPYWP", "...YWPY..."], { P: "#FF8FB1", Y: "#FFD66B", W: "#FFFFFF" })],
  necktie: () => [asciiLayer(["NN", "NN", "LN", "NN"], { N: "#2F4A8A", L: "#8FB2FF" })],
};

export interface PetIcon {
  viewBox: string;
  paths: PetPaths;
}

const iconCache = new Map<string, PetIcon>();

/** 도감·캡슐 화면용 아이템 아이콘. silhouette=true 면 한 가지 회색으로 칠한다(미획득). */
export function itemIcon(id: string, silhouette = false): PetIcon {
  const k = `${id}|${silhouette}`;
  const hit = iconCache.get(k);
  if (hit) return hit;
  let layers: Layer[];
  if (CHARS[id]) {
    layers = [bodyLayer(id, "base").layer, faceLayers(id).normal];
  } else if (HATS[id]) {
    layers = [asciiLayer(HATS[id].rows, HATS[id].pal)];
  } else if (ICON_LAYERS[id]) {
    layers = ICON_LAYERS[id]();
  } else {
    layers = [];
  }
  const all = layers.flatMap((l) => Object.values(l).flat());
  if (silhouette) layers = [{ "#CFC9DC": all }];
  let viewBox = "0 0 16 16";
  if (all.length) {
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, s = Math.max(w, h) + 2;
    viewBox = `${x0 - (s - w) / 2} ${y0 - (s - h) / 2} ${s} ${s}`;
  }
  const icon = { viewBox, paths: layers.flatMap(toPaths) };
  iconCache.set(k, icon);
  return icon;
}

export const PET_CHAR_IDS = Object.keys(CHARS);
