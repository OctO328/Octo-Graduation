import type { Station } from "./types";
import { doorsForRoom } from "./geo";
import navJson from "./data/nav.json";

export type Pt = { x: number; y: number };
export type Knot = { x: number; y: number; t: number };

type Cell = { c: number; r: number };
type RoomSide = "site" | "workshop";
type DoorRec = { inCell: number[]; outCell: number[] };
type HeapItem = { f: number; g: number; k: number };

const CELL = navJson.cell;
const COLS = navJson.cols;
const ROWS = navJson.rows;
const MAP_W = navJson.width;
const MAP_H = navJson.height;
const SPLIT = Math.floor(navJson.splitX / CELL);
const doors = navJson.doors as Record<string, DoorRec>;
const approaches = navJson.approaches as Record<string, number[]>;
const opens = navJson.opens as Record<string, number[][]>;

/** Fixed enter/exit walk duration on the timeline (not a % of the visit). */
export const DOOR_ENTER_MS = 2 * 60_000;
export const DOOR_EXIT_MS = 2.5 * 60_000;

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function decodeWalk(b64: string) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 255;
  const bits = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < bits.length; i++) {
    const b = bytes[i >> 3] ?? 0;
    bits[i] = (b >> (7 - (i & 7))) & 1;
  }
  return bits;
}

const WALK = decodeWalk(navJson.walk);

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

function dedupe(pts: Pt[], min = 0.001): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || hypot(last, p) > min) out.push({ x: p.x, y: p.y });
  }
  return out;
}

function inBounds(cell: Cell) {
  return cell.c >= 0 && cell.r >= 0 && cell.c < COLS && cell.r < ROWS;
}

function inside(cell: Cell, room: RoomSide) {
  if (!inBounds(cell)) return false;
  if (room === "site" ? cell.c > SPLIT : cell.c <= SPLIT) return false;
  return WALK[cell.r * COLS + cell.c] === 1;
}

/** South corridor wall gap between rooms — treat as walkable for indoor cross-room paths. */
function isBridge(cell: Cell) {
  return cell.c >= 219 && cell.c <= 224 && cell.r >= 157 && cell.r <= 181;
}

function insideGlobal(cell: Cell) {
  if (!inBounds(cell)) return false;
  if (WALK[cell.r * COLS + cell.c] === 1) return true;
  return isBridge(cell);
}

function cellPt(cell: Cell): Pt {
  return {
    x: ((cell.c + 0.5) * CELL) / MAP_W,
    y: ((cell.r + 0.5) * CELL) / MAP_H,
  };
}

function asCell(pair: number[] | undefined, fallback: Cell): Cell {
  if (!pair || pair.length < 2) return fallback;
  return { c: pair[0], r: pair[1] };
}

function heapPush(h: HeapItem[], item: HeapItem) {
  h.push(item);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p].f <= h[i].f) break;
    const tmp = h[p];
    h[p] = h[i];
    h[i] = tmp;
    i = p;
  }
}

function heapPop(h: HeapItem[]): HeapItem | undefined {
  const top = h[0];
  const last = h.pop();
  if (!top || !last || h.length === 0) return top;
  h[0] = last;
  let i = 0;
  for (;;) {
    const l = i * 2 + 1;
    const r = l + 1;
    let s = i;
    if (l < h.length && h[l].f < h[s].f) s = l;
    if (r < h.length && h[r].f < h[s].f) s = r;
    if (s === i) break;
    const tmp = h[s];
    h[s] = h[i];
    h[i] = tmp;
    i = s;
  }
  return top;
}

function astar(start: Cell, goal: Cell, room: RoomSide): Cell[] {
  if (!inside(start, room) || !inside(goal, room)) return [start];
  if (start.c === goal.c && start.r === goal.r) return [start];
  const startK = start.r * COLS + start.c;
  const goalK = goal.r * COLS + goal.c;
  const gScore = new Map<number, number>();
  const prev = new Map<number, number>();
  gScore.set(startK, 0);
  const heap: HeapItem[] = [
    { f: Math.abs(start.c - goal.c) + Math.abs(start.r - goal.r), g: 0, k: startK },
  ];
  const closed = new Uint8Array(COLS * ROWS);
  while (heap.length) {
    const cur = heapPop(heap);
    if (!cur || closed[cur.k]) continue;
    closed[cur.k] = 1;
    if (cur.k === goalK) {
      const out: Cell[] = [];
      let k = goalK;
      while (true) {
        out.push({ c: k % COLS, r: Math.floor(k / COLS) });
        if (k === startK) break;
        const parent = prev.get(k);
        if (parent === undefined) return [start];
        k = parent;
      }
      out.reverse();
      return out;
    }
    const c = cur.k % COLS;
    const r = Math.floor(cur.k / COLS);
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (!inside({ c: nc, r: nr }, room)) continue;
      const nk = nr * COLS + nc;
      if (closed[nk]) continue;
      const ng = cur.g + 1;
      const old = gScore.get(nk);
      if (old !== undefined && ng >= old) continue;
      gScore.set(nk, ng);
      prev.set(nk, cur.k);
      heapPush(heap, {
        f: ng + Math.abs(nc - goal.c) + Math.abs(nr - goal.r),
        g: ng,
        k: nk,
      });
    }
  }
  return [start];
}




function astarWalk(
  start: Cell,
  goal: Cell,
  can: (cell: Cell) => boolean,
): Cell[] {
  if (!can(start) || !can(goal)) return [start];
  if (start.c === goal.c && start.r === goal.r) return [start];
  const startK = start.r * COLS + start.c;
  const goalK = goal.r * COLS + goal.c;
  const gScore = new Map<number, number>();
  const prev = new Map<number, number>();
  gScore.set(startK, 0);
  const heap: HeapItem[] = [
    { f: Math.abs(start.c - goal.c) + Math.abs(start.r - goal.r), g: 0, k: startK },
  ];
  const closed = new Uint8Array(COLS * ROWS);
  while (heap.length) {
    const cur = heapPop(heap);
    if (!cur || closed[cur.k]) continue;
    closed[cur.k] = 1;
    if (cur.k === goalK) {
      const out: Cell[] = [];
      let k = goalK;
      while (true) {
        out.push({ c: k % COLS, r: Math.floor(k / COLS) });
        if (k === startK) break;
        const parent = prev.get(k);
        if (parent === undefined) return [start];
        k = parent;
      }
      out.reverse();
      return out;
    }
    const c = cur.k % COLS;
    const r = Math.floor(cur.k / COLS);
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (!can({ c: nc, r: nr })) continue;
      const nk = nr * COLS + nc;
      if (closed[nk]) continue;
      const ng = cur.g + 1;
      const old = gScore.get(nk);
      if (old !== undefined && ng >= old) continue;
      gScore.set(nk, ng);
      prev.set(nk, cur.k);
      heapPush(heap, {
        f: ng + Math.abs(nc - goal.c) + Math.abs(nr - goal.r),
        g: ng,
        k: nk,
      });
    }
  }
  return [start];
}

function densifyGlobal(cells: Cell[]): Pt[] {
  if (!cells.length) return [];
  const pts: Pt[] = [];
  const push = (p: Pt) => {
    const last = pts[pts.length - 1];
    if (!last || Math.abs(last.x - p.x) > 1e-9 || Math.abs(last.y - p.y) > 1e-9) pts.push(p);
  };
  push(cellPt(cells[0]));
  for (let i = 1; i < cells.length; i++) {
    const a = cellPt(cells[i - 1]);
    const b = cellPt(cells[i]);
    const dist = Math.hypot((b.x - a.x) * MAP_W, (b.y - a.y) * MAP_H);
    const n = Math.max(1, Math.round(dist / 32));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return pts;
}

function reach(from: Cell, to: Cell, room: RoomSide): Cell[] | null {
  if (!inside(from, room) || !inside(to, room)) return null;
  const path = astar(from, to, room);
  const end = path[path.length - 1];
  if (!end || end.c !== to.c || end.r !== to.r) return null;
  return path;
}

function fan(cell: Cell, index: number, total: number, room: RoomSide): Cell {
  // Gather a ring of walkable cells and assign distinct slots so index 0..n-1
  // do not wrap onto the same cell when the crowd is larger than a tiny ring.
  const want = Math.max(total, 1);
  const found: Cell[] = [];
  const seen = new Set<string>();
  const add = (n: Cell) => {
    const k = `${n.c},${n.r}`;
    if (seen.has(k) || !inside(n, room)) return;
    seen.add(k);
    found.push(n);
  };
  add(cell);
  for (let rad = 1; found.length < Math.max(want + 4, 12) && rad <= 12; rad++) {
    for (let dc = -rad; dc <= rad; dc++) {
      for (let dr = -rad; dr <= rad; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
        add({ c: cell.c + dc, r: cell.r + dr });
      }
    }
  }
  if (!found.length) return cell;
  const i = Math.abs(index);
  if (i < found.length) return found[i];
  return found[i % found.length];
}

function roomOf(stationId: string, stations: Station[]): RoomSide {
  const st = stations.find((s) => s.id === stationId);
  return st?.roomId === "workshop" ? "workshop" : "site";
}

function pickDoorId(homeRoom: RoomSide, rng: () => number): string {
  const own = doorsForRoom(homeRoom);
  const other = doorsForRoom(homeRoom === "site" ? "workshop" : "site");
  // Bias to own room (~68%), but often use the other south door (~32%).
  const pool = rng() < 0.68 ? own : other;
  return pool[Math.floor(rng() * pool.length)] || own[0];
}

function pickSecondary(
  room: RoomSide,
  stationId: string,
  stations: Station[],
  rng: () => number,
  fallback: Cell,
): { cell: Cell; stationId?: string; crossRoom: boolean } {
  const same = stations.filter(
    (s) => s.roomId === room && s.id !== stationId && s.kind !== "circulation" && approaches[s.id],
  );
  const otherRoom: RoomSide = room === "site" ? "workshop" : "site";
  const other = stations.filter(
    (s) => s.roomId === otherRoom && s.kind !== "circulation" && approaches[s.id],
  );
  const openList = opens[room] ?? [];
  const roll = rng();
  // ~22% chance of a cross-room errand when possible
  if (roll < 0.22 && other.length) {
    const pick = other[Math.floor(rng() * other.length)];
    return { cell: asCell(approaches[pick.id], fallback), stationId: pick.id, crossRoom: true };
  }
  if ((roll < 0.42 || same.length === 0) && openList.length) {
    const pick = openList[Math.floor(rng() * openList.length)];
    return { cell: asCell(pick, fallback), crossRoom: false };
  }
  if (same.length) {
    const pick = same[Math.floor(rng() * same.length)];
    return { cell: asCell(approaches[pick.id], fallback), stationId: pick.id, crossRoom: false };
  }
  if (other.length && rng() < 0.5) {
    const pick = other[Math.floor(rng() * other.length)];
    return { cell: asCell(approaches[pick.id], fallback), stationId: pick.id, crossRoom: true };
  }
  if (openList.length) {
    const pick = openList[Math.floor(rng() * openList.length)];
    return { cell: asCell(pick, fallback), crossRoom: false };
  }
  return { cell: fallback, crossRoom: false };
}

function stamp(pts: Pt[], t0: number, t1: number): Knot[] {
  const clean = dedupe(pts, 0.001);
  if (!clean.length) return [];
  if (clean.length === 1) {
    return [
      { x: clean[0].x, y: clean[0].y, t: t0 },
      { x: clean[0].x, y: clean[0].y, t: t1 },
    ];
  }
  let total = 0;
  const seg = [0];
  for (let i = 1; i < clean.length; i++) {
    total += hypot(clean[i - 1], clean[i]);
    seg.push(total);
  }
  const span = Math.max(t1 - t0, 0);
  return clean.map((p, i) => ({
    x: p.x,
    y: p.y,
    t: total <= 1e-8 ? t0 : t0 + span * (seg[i] / total),
  }));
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
      const last = out[out.length - 1];
      const t = last ? Math.max(last.t, k.t) : k.t;
      if (last && Math.abs(last.t - t) < 1e-6 && hypot(last, k) < 0.001) continue;
      out.push({ x: k.x, y: k.y, t });
    }
  }
  if (!out.length) {
    return [
      { x: 0.2, y: 0.95, t: 0 },
      { x: 0.2, y: 0.95, t: 1 },
    ];
  }
  out[0] = { x: out[0].x, y: out[0].y, t: 0 };
  const tail = out[out.length - 1];
  out[out.length - 1] = { x: tail.x, y: tail.y, t: 1 };
  return out;
}


/** True when the current route segment is a walk, not a station hold (incl. door transit). */
export function routeIsMoving(knots: Knot[], u: number): boolean {
  const t = clamp(u, 0, 1);
  if (!knots.length || t <= knots[0].t) return false;
  let i = 1;
  while (i < knots.length - 1 && knots[i].t < t) i++;
  const a = knots[i - 1];
  const b = knots[Math.min(i, knots.length - 1)];
  if (b.t - a.t <= 1e-6) return false;
  return hypot(a, b) >= 0.008;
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

/** Strong, clearly distinct person hues. Stable for a given id via hashSeed. */
const PERSON_PALETTE = [
  "#E53935", // red
  "#1E88E5", // blue
  "#43A047", // green
  "#FB8C00", // orange
  "#8E24AA", // purple
  "#00ACC1", // cyan
  "#F9A825", // amber
  "#D81B60", // magenta
  "#3949AB", // indigo
  "#00897B", // teal
  "#7CB342", // lime
  "#5E35B1", // deep purple
  "#039BE5", // light blue
  "#C0CA33", // lime yellow
  "#EC407A", // pink
  "#00838F", // dark cyan
] as const;

const RESIDENT_PERSON_COLORS: Record<string, string> = {
  octo: "#C83C2F",
  vecto: "#1565C0",
  saverio: "#2E7D32",
};

const RESIDENT_STATION_PERSON: Record<string, string> = {
  "octo-desk": "octo",
  "vecto-desk": "vecto",
  "sav-desk": "saverio",
};

export function resolveResidentId(personId?: string, stationId?: string) {
  if (personId && RESIDENT_PERSON_COLORS[personId]) return personId;
  if (stationId && RESIDENT_STATION_PERSON[stationId]) return RESIDENT_STATION_PERSON[stationId];
  return null;
}

export function isResidentStation(stationId: string) {
  return Boolean(RESIDENT_STATION_PERSON[stationId]);
}

export function isResidentAgent(personId?: string, stationId?: string) {
  return Boolean(resolveResidentId(personId, stationId));
}

export type PersonColorOpts = {
  stationId?: string;
  groupId?: string;
  personId?: string;
};

/** Residents keep fixed colors. Grouped classmates share one hue by groupId. Else per-person via id. */
export function personColor(id: string, stationIdOrOpts?: string | PersonColorOpts) {
  const opts: PersonColorOpts =
    typeof stationIdOrOpts === "string" || stationIdOrOpts === undefined
      ? { stationId: stationIdOrOpts }
      : stationIdOrOpts;
  const resident = resolveResidentId(opts.personId, opts.stationId);
  if (resident) return RESIDENT_PERSON_COLORS[resident];
  const key = opts.groupId || id;
  const i = hashSeed(key, 0) % PERSON_PALETTE.length;
  return PERSON_PALETTE[i];
}

export function pathCells(from: Cell, to: Cell, preferRoom?: RoomSide): Cell[] {
  if (preferRoom) {
    const local = reach(from, to, preferRoom);
    if (local) return local;
  }
  const global = astarWalk(from, to, insideGlobal);
  const end = global[global.length - 1];
  if (end && end.c === to.c && end.r === to.r) return global;
  return [from];
}

function toPtsGlobal(path: Cell[]): Pt[] {
  return densifyGlobal(path);
}

function approachCell(stationId: string, fallback: Cell): Cell {
  return asCell(approaches[stationId], fallback);
}

export function buildRoute(opts: {
  id: string;
  start: number;
  end: number;
  stationId: string;
  index: number;
  total: number;
  stations: Station[];
  /** Optional multi-stop itinerary in absolute ms; used for personId merges. */
  stops?: { stationId: string; start: number; end: number }[];
  /** class / meeting stay seated — skip mid-stay wander errands */
  activity?: string;
}): Knot[] {
  const crowd = Math.max(1, opts.total | 0);
  const rng = mulberry32(hashSeed(opts.id, opts.start));
  const stops = opts.stops && opts.stops.length
    ? opts.stops
    : [{ stationId: opts.stationId, start: opts.start, end: opts.end }];

  const homeId = stops[0].stationId;
  const homeRoom = roomOf(homeId, opts.stations);
  const enterDoorId = pickDoorId(homeRoom, rng);
  const exitDoorId = pickDoorId(roomOf(stops[stops.length - 1].stationId, opts.stations), rng);
  const enterDoor = doors[enterDoorId];
  const exitDoor = doors[exitDoorId];
  if (!enterDoor || !exitDoor) {
    return [
      { x: 0.2, y: 0.95, t: 0 },
      { x: 0.2, y: 0.95, t: 1 },
    ];
  }

  const outsideIn = asCell(enterDoor.outCell, { c: 87, r: 185 });
  const insideIn = asCell(enterDoor.inCell, outsideIn);
  const outsideOut = asCell(exitDoor.outCell, outsideIn);

  const firstBase = approachCell(homeId, insideIn);
  const firstRoom = roomOf(homeId, opts.stations);
  const firstSpread = fan(
    inside(firstBase, firstRoom) ? firstBase : insideIn,
    opts.index,
    crowd,
    firstRoom,
  );

  // Enter: outside → door → (optional indoor cross) → first station
  const inbound = pathCells(outsideIn, firstSpread);
  const homeCell = inbound[inbound.length - 1] ?? firstSpread;
  const spanMs = Math.max(opts.end - opts.start, 1);
  if (spanMs < 1000) return hold(cellPt(homeCell), 0, 1);

  const parts: Knot[][] = [];
  // Enter/exit take a short fixed clock time (~2–2.5 min), not ~12%/18% of a long stay.
  // opts.start/end are expected to be padded by DOOR_ENTER_MS / DOOR_EXIT_MS in the store,
  // so the person stays at the station until the recorded leave time, then walks out quickly.
  const enterEnd = clamp(DOOR_ENTER_MS / spanMs, 0.002, 0.2);
  const exitDur = clamp(DOOR_EXIT_MS / spanMs, 0.002, 0.2);
  let exitStart = 1 - exitDur;
  if (exitStart - enterEnd < 0.35) {
    // Very short visits: keep a usable middle, still bias door walks short.
    const mid = Math.max(0.35, 1 - enterEnd - exitDur);
    exitStart = enterEnd + mid;
  }
  parts.push(stamp(toPtsGlobal(inbound), 0, enterEnd));

  // Build stop windows inside (enterEnd .. exitStart)
  const usable = Math.max(exitStart - enterEnd, 0.2);

  // For overlapping multi-home (same start/end, different stations): oscillate
  const overlapping =
    stops.length >= 2 &&
    stops.every((s) => Math.abs(s.start - stops[0].start) < 60_000 && Math.abs(s.end - stops[0].end) < 60_000);

  type Seg = { stationId: string; t0: number; t1: number };
  const segs: Seg[] = [];
  if (overlapping) {
    const ids = [...new Set(stops.map((s) => s.stationId))];
    const trips = 3 + Math.floor(rng() * 3); // 3..5 hops
    const slice = usable / trips;
    let cur = enterEnd;
    let toggle = 0;
    for (let i = 0; i < trips; i++) {
      const id = ids[toggle % ids.length];
      const t1 = i === trips - 1 ? exitStart : cur + slice;
      segs.push({ stationId: id, t0: cur, t1 });
      cur = t1;
      toggle++;
    }
  } else if (stops.length === 1) {
    segs.push({ stationId: stops[0].stationId, t0: enterEnd, t1: exitStart });
  } else {
    const sorted = [...stops].sort((a, b) => a.start - b.start);
    // Absolute clock mapping: with padded opts.start/end, a stop at the recorded
    // visit start lands at enterEnd and a stop at the recorded leave lands at exitStart.
    for (const s of sorted) {
      let t0 = clamp((s.start - opts.start) / spanMs, enterEnd, exitStart);
      let t1 = clamp((s.end - opts.start) / spanMs, enterEnd, exitStart);
      if (t1 - t0 < 0.02) t1 = Math.min(exitStart, t0 + 0.02);
      segs.push({ stationId: s.stationId, t0, t1 });
    }
  }

  let prevCell = homeCell;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const room = roomOf(seg.stationId, opts.stations);
    const base = approachCell(seg.stationId, prevCell);
    const spread = fan(inside(base, room) ? base : prevCell, opts.index, crowd, room);
    if (i === 0) {
      // already entered near first station; hold
      parts.push(hold(cellPt(spread), seg.t0, seg.t1));
      prevCell = spread;
      continue;
    }
    const walk = pathCells(prevCell, spread);
    const walkEnd = clamp(seg.t0 + (seg.t1 - seg.t0) * 0.28, seg.t0 + 0.01, seg.t1 - 0.02);
    parts.push(stamp(toPtsGlobal(walk), seg.t0, walkEnd));
    parts.push(hold(cellPt(spread), walkEnd, seg.t1));
    prevCell = spread;
  }

  // Optional same/cross-room errand inside last long hold for single-stop agents.
  // Class and meeting stay on their seats — no mid-stay wander.
  const stayPut = opts.activity === "class" || opts.activity === "meeting";
  if (!overlapping && stops.length === 1 && !stayPut) {
    const last = segs[0];
    const mid0 = clamp(last.t0 + (last.t1 - last.t0) * (0.35 + rng() * 0.1), last.t0 + 0.05, last.t1 - 0.15);
    const mid1 = clamp(last.t1 - (last.t1 - last.t0) * (0.18 + rng() * 0.08), mid0 + 0.06, last.t1 - 0.04);
    const sec = pickSecondary(roomOf(last.stationId, opts.stations), last.stationId, opts.stations, rng, prevCell);
    const secRoom = sec.stationId ? roomOf(sec.stationId, opts.stations) : roomOf(last.stationId, opts.stations);
    const secSpread = fan(
      inside(sec.cell, secRoom) ? sec.cell : prevCell,
      opts.index,
      crowd,
      secRoom,
    );
    // rebuild last hold split with errand
    parts.pop(); // remove last hold
    parts.push(hold(cellPt(prevCell), last.t0, mid0));
    const toSec = pathCells(prevCell, secSpread);
    parts.push(stamp(toPtsGlobal(toSec), mid0, mid0 + (mid1 - mid0) * 0.45));
    parts.push(hold(cellPt(secSpread), mid0 + (mid1 - mid0) * 0.45, mid1));
    const back = pathCells(secSpread, prevCell);
    parts.push(stamp(toPtsGlobal(back), mid1, last.t1));
    prevCell = prevCell;
  }

  const outbound = pathCells(prevCell, outsideOut);
  parts.push(stamp(toPtsGlobal(outbound), exitStart, 1));
  return join(parts);
}

