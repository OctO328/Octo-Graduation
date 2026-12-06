import type { Station } from "./types";
import { doorId } from "./geo";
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

function inside(cell: Cell, room: RoomSide) {
  if (cell.c < 0 || cell.r < 0 || cell.c >= COLS || cell.r >= ROWS) return false;
  if (room === "site" ? cell.c > SPLIT : cell.c <= SPLIT) return false;
  return WALK[cell.r * COLS + cell.c] === 1;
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

function los(a: Cell, b: Cell, room: RoomSide) {
  const x0 = a.c;
  const y0 = a.r;
  const x1 = b.c;
  const y1 = b.r;
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  if (Math.max(dx, dy) > 40) return false;
  if (!inside(a, room) || !inside(b, room)) return false;
  let x = x0;
  let y = y0;
  let n = 1 + dx + dy;
  const sx = x1 > x0 ? 1 : -1;
  const sy = y1 > y0 ? 1 : -1;
  let err = dx - dy;
  dx *= 2;
  dy *= 2;
  while (n > 0) {
    if (!inside({ c: x, r: y }, room)) return false;
    if (x === x1 && y === y1) return true;
    if (err > 0) {
      x += sx;
      err -= dy;
    } else if (err < 0) {
      y += sy;
      err += dx;
    } else {
      if (!inside({ c: x + sx, r: y }, room) || !inside({ c: x, r: y + sy }, room)) return false;
      x += sx;
      y += sy;
      err = err - dy + dx;
      n -= 1;
    }
    n -= 1;
  }
  return inside({ c: x1, r: y1 }, room);
}

function pull(path: Cell[], room: RoomSide): Cell[] {
  if (path.length < 3) return path;
  const out: Cell[] = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    const limit = Math.min(path.length - 1, i + 40);
    let best = i + 1;
    for (let k = i + 1; k <= limit; k++) {
      if (los(path[i], path[k], room)) best = k;
    }
    out.push(path[best]);
    i = best;
  }
  return out;
}

function densify(cells: Cell[]): Pt[] {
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
  const want = Math.max(total, 1);
  const found: Cell[] = [];
  if (inside(cell, room)) found.push(cell);
  for (let rad = 1; found.length < want && rad <= 4; rad++) {
    for (let dc = -rad; dc <= rad; dc++) {
      for (let dr = -rad; dr <= rad; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
        const n = { c: cell.c + dc, r: cell.r + dr };
        if (inside(n, room)) found.push(n);
      }
    }
  }
  if (!found.length) return cell;
  return found[Math.abs(index) % found.length];
}

function pickSecondary(
  room: RoomSide,
  stationId: string,
  stations: Station[],
  rng: () => number,
  fallback: Cell,
): Cell {
  const pool = stations.filter(
    (s) => s.roomId === room && s.id !== stationId && s.kind !== "circulation" && approaches[s.id],
  );
  const openList = opens[room] ?? [];
  const roll = rng();
  if ((roll < 0.34 || pool.length === 0) && openList.length) {
    const pick = openList[Math.floor(rng() * openList.length)];
    return asCell(pick, fallback);
  }
  if (pool.length) {
    const pick = pool[Math.floor(rng() * pool.length)];
    return asCell(approaches[pick.id], fallback);
  }
  if (openList.length) {
    const pick = openList[Math.floor(rng() * openList.length)];
    return asCell(pick, fallback);
  }
  return fallback;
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

function toPts(path: Cell[], room: RoomSide): Pt[] {
  return densify(pull(path, room));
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

export function buildRoute(opts: {
  id: string;
  start: number;
  end: number;
  stationId: string;
  index: number;
  total: number;
  stations: Station[];
}): Knot[] {
  const crowd = Math.max(1, opts.total | 0);
  const st = opts.stations.find((s) => s.id === opts.stationId);
  const room: RoomSide = st?.roomId === "workshop" ? "workshop" : "site";
  const door = doors[doorId(room)];
  if (!door) {
    return [
      { x: 0.2, y: 0.95, t: 0 },
      { x: 0.2, y: 0.95, t: 1 },
    ];
  }
  const outside = asCell(door.outCell, { c: 87, r: 185 });
  const insideDoor = asCell(door.inCell, outside);
  const base = asCell(approaches[opts.stationId], insideDoor);
  const spread = fan(inside(base, room) ? base : insideDoor, opts.index, crowd, room);
  const inbound =
    reach(outside, spread, room) ??
    reach(outside, base, room) ??
    reach(outside, insideDoor, room) ??
    [outside];
  const homeCell = inbound[inbound.length - 1] ?? outside;
  const homePt = cellPt(homeCell);
  if (opts.end - opts.start < 1000) return hold(homePt, 0, 1);

  const rng = mulberry32(hashSeed(opts.id, opts.start));
  const secBase = pickSecondary(room, opts.stationId, opts.stations, rng, homeCell);
  const secSpread = fan(inside(secBase, room) ? secBase : homeCell, opts.index, crowd, room);
  const mid =
    reach(homeCell, secSpread, room) ?? reach(homeCell, secBase, room) ?? [homeCell];
  const secCell = mid[mid.length - 1] ?? homeCell;
  const outbound = reach(secCell, outside, room) ?? [secCell];

  const enterEnd = clamp(0.15 + (rng() - 0.5) * 0.05, 0.11, 0.2);
  const mid0 = clamp(0.36 + (rng() - 0.5) * 0.08, enterEnd + 0.1, 0.5);
  const arrive = mid0 + (0.68 - mid0) * (0.36 + rng() * 0.1);
  const mid1 = clamp(0.74 + (rng() - 0.5) * 0.06, arrive + 0.06, 0.86);

  return join([
    stamp(toPts(inbound, room), 0, enterEnd),
    hold(homePt, enterEnd, mid0),
    stamp(toPts(mid, room), mid0, arrive),
    hold(cellPt(secCell), arrive, mid1),
    stamp(toPts(outbound, room), mid1, 1),
  ]);
}