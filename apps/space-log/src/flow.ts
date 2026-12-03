import type { Station } from "./types";
import { slotInStation, stationCenter } from "./geo";

export type Pt = { x: number; y: number };
export type Knot = { x: number; y: number; t: number };

type Zone = "workshop" | "site" | "door";
type Gate = "south" | "north";

const V_AISLES = [0.585, 0.678, 0.753, 0.845];
const H_AISLES = [0.33, 0.541, 0.745];

const WORKSHOP_IDS = [
  "ap-bench-a",
  "ap-bench-b",
  "el-bench-a",
  "el-bench-b",
  "bench-m2",
  "bench-m3",
  "bench-s1",
  "bench-s2",
  "bench-s3",
  "ap-machine",
  "ap-collab",
  "el-storage",
];

const SITE_IDS = ["site-cab", "el-collab", "site-foot"];

const OPEN: Pt[] = [
  { x: 0.2, y: 0.38 },
  { x: 0.23, y: 0.3 },
  { x: 0.18, y: 0.48 },
  { x: 0.26, y: 0.42 },
];

export function hashSeed(id: string, moment: number) {
  const s = `${id}|${Math.round(moment)}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(n: number, a: number, b: number) {
  if (!Number.isFinite(n)) return a;
  return Math.max(a, Math.min(b, n));
}

function hypot(a: Pt, b: Pt) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dedupe(pts: Pt[], min = 0.01): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || hypot(last, p) > min) out.push({ x: p.x, y: p.y });
  }
  return out;
}

function nearest(values: number[], v: number) {
  let best = values[0];
  for (const x of values) if (Math.abs(x - v) < Math.abs(best - v)) best = x;
  return best;
}

function alongAisles(from: Pt, target: Pt): Pt[] {
  const ax = nearest(V_AISLES, target.x);
  const fromY = nearest(H_AISLES, from.y);
  const toY = nearest(H_AISLES, target.y);
  return dedupe([
    from,
    { x: from.x, y: fromY },
    { x: ax, y: fromY },
    { x: ax, y: toY },
    { x: target.x, y: toY },
    target,
  ]);
}

function zoneOf(st: Station): Zone {
  if (st.id === "el-door" || st.id === "ap-door" || st.kind === "circulation") return "door";
  if (st.roomId === "workshop") return "workshop";
  return "site";
}

function neighbors(id: string) {
  const rows = [
    ["ap-bench-a", "ap-bench-b", "el-bench-a"],
    ["el-bench-b", "bench-m2", "bench-m3"],
    ["bench-s1", "bench-s2", "bench-s3"],
  ];
  for (let r = 0; r < rows.length; r++) {
    const c = rows[r].indexOf(id);
    if (c < 0) continue;
    const out = [...rows[r]];
    if (r > 0) out.push(rows[r - 1][c]);
    if (r < rows.length - 1) out.push(rows[r + 1][c]);
    out.push("ap-machine", "ap-collab");
    return out;
  }
  if (WORKSHOP_IDS.includes(id)) return ["bench-s2", "el-bench-b", "ap-collab", "el-storage", "bench-m3"];
  if (SITE_IDS.includes(id)) return [...SITE_IDS, "ap-bench-b", "ap-collab"];
  return ["el-collab", "ap-bench-b", "site-cab"];
}

function enterSpine(doorX: number, doorY: number, lane: number, gate: Gate, gy: number, viaBottom: boolean): Pt[] {
  const outside = { x: doorX, y: Math.min(0.962, doorY + 0.06) };
  const atDoor = { x: doorX, y: doorY };
  const cx = clamp(0.422 + (doorX - 0.15) * 0.28, 0.418, 0.455);
  const cy = clamp(0.43 + (lane - 0.18) * 0.35, 0.4, 0.54);
  const inside = gate === "south" ? { x: 0.585, y: 0.745 } : { x: 0.585, y: 0.33 };
  const pts: Pt[] = [outside, atDoor];
  if (viaBottom && gate === "south") {
    pts.push({ x: doorX, y: 0.908 }, { x: 0.44, y: 0.908 }, { x: 0.44, y: gy });
  } else {
    pts.push({ x: lane, y: 0.78 }, { x: lane, y: 0.52 }, { x: cx, y: cy });
    pts.push(gate === "south" ? { x: cx, y: 0.66 } : { x: cx, y: 0.28 }, { x: 0.445, y: gy });
  }
  if (gate === "north") {
    pts.push({ x: 0.518, y: gy }, { x: 0.56, y: gy }, { x: 0.585, y: 0.145 }, inside);
  } else {
    pts.push({ x: 0.518, y: gy }, { x: 0.56, y: gy }, inside);
  }
  return dedupe(pts);
}

function workshopOut(from: Pt, gate: Gate, gy: number): Pt[] {
  const inside = gate === "south" ? { x: 0.585, y: 0.745 } : { x: 0.585, y: 0.33 };
  const across =
    gate === "south"
      ? [{ x: 0.56, y: gy }, { x: 0.445, y: gy }, { x: 0.438, y: 0.5 }]
      : [
          { x: 0.585, y: 0.145 },
          { x: 0.56, y: gy },
          { x: 0.445, y: gy },
          { x: 0.438, y: 0.32 },
          { x: 0.438, y: 0.48 },
        ];
  return dedupe([...alongAisles(from, inside), ...across]);
}

function workshopIn(to: Pt, gate: Gate, gy: number): Pt[] {
  const start = { x: 0.438, y: 0.48 };
  const inside = gate === "south" ? { x: 0.585, y: 0.745 } : { x: 0.585, y: 0.33 };
  const across =
    gate === "south"
      ? [start, { x: 0.445, y: gy }, { x: 0.56, y: gy }, inside]
      : [start, { x: 0.438, y: 0.28 }, { x: 0.445, y: gy }, { x: 0.56, y: gy }, { x: 0.585, y: 0.145 }, inside];
  return dedupe([...across, ...alongAisles(inside, to)]);
}

function leaveWorkshop(from: Pt, doorX: number, doorY: number, lane: number, gate: Gate, gy: number): Pt[] {
  const out = workshopOut(from, gate, gy);
  const mouth = out[out.length - 1] || { x: 0.438, y: 0.48 };
  return dedupe([
    ...out,
    mouth,
    { x: lane, y: 0.52 },
    { x: lane, y: 0.78 },
    { x: doorX, y: doorY },
    { x: doorX, y: Math.min(0.962, doorY + 0.06) },
  ]);
}

function leaveSite(from: Pt, doorX: number, doorY: number): Pt[] {
  const outside = { x: doorX, y: Math.min(0.962, doorY + 0.06) };
  if (from.x > 0.29 && from.y > 0.58) {
    return dedupe([
      from,
      { x: Math.max(from.x, 0.43), y: from.y },
      { x: 0.44, y: 0.9 },
      { x: doorX, y: doorY },
      outside,
    ]);
  }
  return dedupe([
    from,
    { x: Math.min(from.x, 0.25), y: from.y },
    { x: doorX, y: 0.78 },
    { x: doorX, y: doorY },
    outside,
  ]);
}

function approachSite(doorX: number, doorY: number, lane: number, target: Pt, id: string): Pt[] {
  const outside = { x: doorX, y: Math.min(0.962, doorY + 0.06) };
  const atDoor = { x: doorX, y: doorY };
  if (id === "site-cab" || target.x < 0.16) {
    return dedupe([outside, atDoor, { x: 0.15, y: 0.55 }, { x: 0.15, y: Math.max(0.32, target.y) }, target]);
  }
  if (id === "site-foot" || (target.y > 0.78 && target.x > 0.3)) {
    return dedupe([outside, atDoor, { x: 0.44, y: 0.9 }, { x: 0.44, y: Math.min(target.y, 0.8) }, target]);
  }
  if (id === "el-collab" || target.y > 0.6) {
    return dedupe([outside, atDoor, { x: lane, y: 0.7 }, { x: 0.26, y: Math.min(target.y, 0.7) }, target]);
  }
  return dedupe([outside, atDoor, { x: lane, y: 0.62 }, { x: lane, y: target.y }, target]);
}

function approachCorridor(doorX: number, doorY: number, lane: number, home: Pt): Pt[] {
  return dedupe([
    { x: doorX, y: Math.min(0.962, doorY + 0.06) },
    { x: doorX, y: doorY },
    { x: lane, y: 0.78 },
    { x: lane, y: 0.52 },
    { x: 0.36, y: 0.5 },
    home,
  ]);
}

function travel(from: Pt, fromZone: Zone, to: Pt, toZone: Zone, gate: Gate, gy: number): Pt[] {
  if (fromZone === "workshop" && toZone === "workshop") return alongAisles(from, to);
  if (fromZone === "workshop") return dedupe([...workshopOut(from, gate, gy), { x: 0.24, y: 0.46 }, to]);
  if (toZone === "workshop") return dedupe([from, { x: 0.24, y: 0.5 }, ...workshopIn(to, gate, gy)]);
  return dedupe([
    from,
    { x: Math.min(from.x, 0.25), y: Math.min(from.y, 0.5) },
    { x: Math.min(to.x, 0.26), y: Math.min(to.y, 0.52) },
    to,
  ]);
}

function stamp(pts: Pt[], t0: number, t1: number): Knot[] {
  const clean = dedupe(pts, 0.008);
  if (!clean.length) return [];
  if (clean.length === 1 || t1 <= t0) {
    return [
      { ...clean[0], t: t0 },
      { ...clean[clean.length - 1], t: Math.max(t1, t0) },
    ];
  }
  const dist = [0];
  for (let i = 1; i < clean.length; i++) dist.push(dist[i - 1] + hypot(clean[i - 1], clean[i]));
  const total = dist[dist.length - 1] || 1;
  return clean.map((p, i) => ({ x: p.x, y: p.y, t: t0 + (t1 - t0) * (dist[i] / total) }));
}

function hold(p: Pt, t0: number, t1: number): Knot[] {
  return [
    { x: p.x, y: p.y, t: t0 },
    { x: p.x, y: p.y, t: t1 },
  ];
}

function join(parts: Knot[][]): Knot[] {
  const out: Knot[] = [];
  for (const part of parts) {
    for (const k of part) {
      const prev = out[out.length - 1];
      if (!prev) {
        out.push(k);
        continue;
      }
      if (k.t < prev.t - 1e-6) continue;
      if (Math.abs(k.t - prev.t) < 1e-4 && hypot(prev, k) < 1e-3) continue;
      out.push(k.t < prev.t ? { ...k, t: prev.t } : k);
    }
  }
  if (!out.length) return [
    { x: 0.2, y: 0.95, t: 0 },
    { x: 0.2, y: 0.95, t: 1 },
  ];
  out[0] = { ...out[0], t: 0 };
  out[out.length - 1] = { ...out[out.length - 1], t: 1 };
  return out;
}

export function sampleRoute(knots: Knot[], u: number, drift: boolean, phase: number): Pt {
  const t = clamp(u, 0, 1);
  if (!knots.length) return { x: 0.2, y: 0.95 };
  if (t <= knots[0].t) return { x: knots[0].x, y: knots[0].y };
  let i = 1;
  while (i < knots.length - 1 && knots[i].t < t) i++;
  const a = knots[i - 1];
  const b = knots[Math.min(i, knots.length - 1)];
  const span = b.t - a.t;
  if (span <= 1e-6) return { x: a.x, y: a.y };
  const dist = hypot(a, b);
  if (dist < 0.008) {
    if (!drift) return { x: a.x, y: a.y };
    const ang = phase + t * Math.PI * 4;
    return { x: a.x + Math.cos(ang) * 0.005, y: a.y + Math.sin(ang) * 0.0035 };
  }
  let local = (t - a.t) / span;
  local = local * local * (3 - 2 * local);
  return { x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local };
}

export function varyColor(hex: string, index: number) {
  const shifts = [0, -22, 28, -36, 18, -12];
  const n = Number.parseInt(hex.replace("#", ""), 16);
  if (!Number.isFinite(n)) return hex;
  const shift = shifts[index % shifts.length];
  const ch = (c: number) => Math.max(28, Math.min(232, c + shift));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export function buildRoute(opts: {
  id: string;
  start: number;
  end: number;
  stationId: string;
  index: number;
  total: number;
  stations: Station[];
}): Knot[] {
  const st =
    opts.stations.find((s) => s.id === opts.stationId) ||
    opts.stations.find((s) => s.id === "ap-bench-b") ||
    opts.stations[0];
  const doorSt = opts.stations.find((s) => s.id === "el-door");
  const doorC = doorSt ? stationCenter(doorSt) : { x: 0.203, y: 0.895 };
  if (!st) {
    return [
      { x: doorC.x, y: Math.min(0.962, doorC.y + 0.06), t: 0 },
      { x: doorC.x, y: Math.min(0.962, doorC.y + 0.06), t: 1 },
    ];
  }
  const total = Math.max(opts.total, 1);
  const home = slotInStation(st, opts.index, total);
  if (opts.end - opts.start < 1000) return hold(home, 0, 1);

  const rng = mulberry32(hashSeed(opts.id, opts.start));
  const doorX = clamp(doorC.x - 0.055 + rng() * 0.11 + (opts.index - (total - 1) / 2) * 0.012, 0.14, 0.268);
  const lane = clamp(0.16 + rng() * 0.075, 0.155, 0.248);
  // South door only. The north edge is a solid wall; ap-door is an internal aisle.
  const gate: Gate = "south";
  const gy = 0.746 + rng() * 0.034;
  const viaBottom = rng() < 0.52;
  const leaveGy = 0.75 + rng() * 0.036;
  const leaveGate: Gate = "south";

  const homeZone = zoneOf(st);
  let inbound: Pt[];
  if (homeZone === "workshop") {
    const inside = gate === "south" ? { x: 0.585, y: 0.745 } : { x: 0.585, y: 0.33 };
    inbound = dedupe([...enterSpine(doorX, doorC.y, lane, gate, gy, viaBottom), ...alongAisles(inside, home)]);
  } else if (st.id === "ap-door") {
    inbound = approachCorridor(doorX, doorC.y, lane, home);
  } else if (st.id === "el-door") {
    const wander = OPEN[Math.floor(rng() * OPEN.length)];
    inbound = dedupe([
      { x: doorX, y: Math.min(0.962, doorC.y + 0.06) },
      { x: doorX, y: doorC.y },
      { x: lane, y: 0.72 },
      wander,
      { x: wander.x + 0.04, y: wander.y - 0.06 },
      home,
    ]);
  } else {
    inbound = approachSite(doorX, doorC.y, lane, home, st.id);
  }

  const far = rng() < 0.66;
  const toOpen = rng() < (far ? 0.34 : 0.18);
  let secPt: Pt;
  let secZone: Zone;
  if (toOpen) {
    const base = OPEN[Math.floor(rng() * OPEN.length)];
    secPt = {
      x: clamp(base.x + (rng() - 0.5) * 0.03, 0.16, 0.28),
      y: clamp(base.y + (rng() - 0.5) * 0.03, 0.28, 0.52),
    };
    secZone = "site";
  } else {
    const pool = (far ? [...WORKSHOP_IDS, ...SITE_IDS] : neighbors(st.id)).filter((id) => id !== st.id);
    const sid = pool[Math.floor(rng() * pool.length)] || "el-collab";
    const target = opts.stations.find((s) => s.id === sid);
    if (!target) {
      secPt = OPEN[0];
      secZone = "site";
    } else {
      secPt = slotInStation(target, opts.index % total, total);
      secZone = zoneOf(target);
    }
  }

  const midPath = travel(home, homeZone, secPt, secZone, gate, gy);
  const outPath =
    secZone === "workshop"
      ? leaveWorkshop(secPt, doorX, doorC.y, lane, leaveGate, leaveGy)
      : leaveSite(secPt, doorX, doorC.y);

  const enterEnd = clamp(0.15 + (rng() - 0.5) * 0.05, 0.11, 0.2);
  const mid0 = clamp(0.36 + (rng() - 0.5) * 0.08, enterEnd + 0.1, 0.5);
  const arrive = mid0 + (0.68 - mid0) * (0.36 + rng() * 0.1);
  const mid1 = clamp(0.74 + (rng() - 0.5) * 0.06, arrive + 0.06, 0.86);

  return join([
    stamp(inbound, 0, enterEnd),
    hold(home, enterEnd, mid0),
    stamp(midPath, mid0, arrive),
    hold(secPt, arrive, mid1),
    stamp(outPath, mid1, 1),
  ]);
}