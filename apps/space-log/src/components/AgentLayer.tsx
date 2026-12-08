import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useRef } from "react";
import { fieldMeta, washKind } from "../activity";
import { buildRoute, hashSeed, isResidentAgent, routeIsMoving, sampleRoute } from "../flow";
import { useStore } from "../store";
import type { Agent } from "../types";

type Placed = {
  agent: Agent;
  x: number;
  y: number;
  kind: "talk" | "class" | null;
  roomId: string;
};

type FieldBlob = {
  id: string;
  kind: "talk" | "class";
  cx: number;
  cy: number;
  radius: number;
  wash: string;
};

/** Map plan aspect (width/height). Distances are in width-fractions so a circle stays circular on screen. */
const MAP_ASPECT = 3600 / 1720;

/** Link only immediately adjacent seats (~a bit over half a table). */
const CLUSTER_LINK = 0.038;

/** Course can bridge the two columns of the E-Lab practice cluster (~0.08–0.09 apart). */
const CLASS_CLUSTER_LINK = 0.095;

/** Discussion: at most ~3–4 adjacent seats across. */
const TALK_MAX_SPAN = 0.10;

/** Course: practice-r1..r6 span ~0.125; allow the workshop wash, not the whole E-Lab. */
const CLASS_MAX_SPAN = 0.16;

/** Padding beyond the circumradius: ~2.5 person-dot diameters (14px on a ~1200px-wide map). */
const FIELD_PAD = 0.028;

/** Hard minimum between any two dots (width-fraction, aspect-corrected via sep). */
const MIN_DOT_SEP = 0.022;

function sep(a: Placed, b: Placed) {
  const dx = a.x - b.x;
  const dy = (a.y - b.y) / MAP_ASPECT;
  return Math.hypot(dx, dy);
}

function circumcircle(group: Placed[]): { cx: number; cy: number; r: number } {
  if (group.length === 1) return { cx: group[0].x, cy: group[0].y, r: 0 };
  if (group.length === 2) {
    return {
      cx: (group[0].x + group[1].x) / 2,
      cy: (group[0].y + group[1].y) / 2,
      r: sep(group[0], group[1]) / 2,
    };
  }
  // n is tiny (2–4). Brute-force minimum enclosing circle in width-fraction metric.
  let best: { cx: number; cy: number; r: number } | null = null;
  const covers = (c: { cx: number; cy: number; r: number }) =>
    group.every((p) => {
      const dx = p.x - c.cx;
      const dy = (p.y - c.cy) / MAP_ASPECT;
      return Math.hypot(dx, dy) <= c.r + 1e-9;
    });
  const consider = (c: { cx: number; cy: number; r: number }) => {
    if (!covers(c)) return;
    if (!best || c.r < best.r) best = c;
  };
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) consider(circumcircle([group[i], group[j]]));
  }
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      for (let k = j + 1; k < group.length; k++) {
        const A = group[i];
        const B = group[j];
        const C = group[k];
        const ax = A.x;
        const ay = A.y / MAP_ASPECT;
        const bx = B.x;
        const by = B.y / MAP_ASPECT;
        const cx = C.x;
        const cy = C.y / MAP_ASPECT;
        const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
        if (Math.abs(d) < 1e-12) continue;
        const a2 = ax * ax + ay * ay;
        const b2 = bx * bx + by * by;
        const c2 = cx * cx + cy * cy;
        const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
        const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
        const r = Math.hypot(ax - ux, ay - uy);
        consider({ cx: ux, cy: uy * MAP_ASPECT, r });
      }
    }
  }
  return best || circumcircle(group.slice(0, 2));
}

function clusterFields(placed: Placed[]): FieldBlob[] {
  const eligible = placed.filter((p) => p.kind === "talk" || p.kind === "class");
  const used = new Set<string>();
  const out: FieldBlob[] = [];

  for (const seed of eligible) {
    if (used.has(seed.agent.id)) continue;
    const kind = seed.kind as "talk" | "class";
    const maxSpan = kind === "talk" ? TALK_MAX_SPAN : CLASS_MAX_SPAN;
    const group: Placed[] = [seed];
    used.add(seed.agent.id);
    let grew = true;
    while (grew) {
      grew = false;
      for (const other of eligible) {
        if (used.has(other.agent.id) || other.kind !== kind) continue;
        if (other.roomId !== seed.roomId) continue;
        const link = kind === "class" ? CLASS_CLUSTER_LINK : CLUSTER_LINK;
        const near = group.some((g) => sep(g, other) <= link);
        if (!near) continue;
        const trial = [...group, other];
        const span = Math.max(...trial.flatMap((a) => trial.map((b) => sep(a, b))));
        if (span > maxSpan) continue;
        group.push(other);
        used.add(other.agent.id);
        grew = true;
      }
    }

    // A field exists only while 2+ people are gathered. Lone walkers keep no halo.
    if (group.length < 2) continue;

    const meta = fieldMeta(kind);
    if (!meta) continue;

    const { cx, cy, r } = circumcircle(group);
    const radius = r + FIELD_PAD;

    out.push({
      id: `field:${kind}:${group
        .map((g) => g.agent.id)
        .sort()
        .join("+")}`,
      kind,
      cx,
      cy,
      radius,
      wash: meta.wash,
    });
  }
  return out;
}


function separateDots(placed: Placed[]): Placed[] {
  if (placed.length < 2) return placed;
  const out = placed.map((p) => ({ ...p }));
  for (let iter = 0; iter < 10; iter++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        let d = sep(out[i], out[j]);
        if (d >= MIN_DOT_SEP) continue;
        // Identical / nearly identical: pick a deterministic push axis from ids.
        let ux: number;
        let uy: number;
        if (d < 1e-8) {
          const h = (out[i].agent.id + out[j].agent.id).length * 17 + iter * 3;
          const ang = (h % 360) * (Math.PI / 180);
          ux = Math.cos(ang);
          uy = Math.sin(ang);
          d = 1e-8;
        } else {
          const dx = out[i].x - out[j].x;
          const dy = (out[i].y - out[j].y) / MAP_ASPECT;
          const len = Math.hypot(dx, dy) || 1;
          ux = dx / len;
          uy = dy / len;
        }
        const push = (MIN_DOT_SEP - d) / 2;
        out[i].x += ux * push;
        out[i].y += uy * push * MAP_ASPECT;
        out[j].x -= ux * push;
        out[j].y -= uy * push * MAP_ASPECT;
      }
    }
  }
  for (const p of out) {
    p.x = Math.max(0.02, Math.min(0.98, p.x));
    p.y = Math.max(0.02, Math.min(0.98, p.y));
  }
  return out;
}

export function AgentLayer() {
  const reduce = useReducedMotion();
  const stations = useStore((s) => s.meta.stations);
  const t = useStore((s) => s.t);
  const playing = useStore((s) => s.playing);
  const agents = useStore((s) => s.agents);
  const list = agents();
  const cache = useRef(new Map<string, ReturnType<typeof buildRoute>>());

  const live = new Set<string>();
  for (const a of list) {
    const stopKey = (a.stops || []).map((s) => `${s.stationId}:${s.start}:${s.end}`).join(",");
    const key = `${a.id}|${a.start}|${a.end}|${stopKey}|${a.index}|${a.total}|${a.activity || ""}`;
    live.add(key);
    if (!cache.current.has(key)) {
      cache.current.set(
        key,
        buildRoute({
          id: a.id,
          start: a.start,
          end: a.end,
          stationId: a.stationId,
          index: a.index,
          total: a.total,
          stations,
          stops: a.stops?.map((s) => ({ stationId: s.stationId, start: s.start, end: s.end })),
          activity: a.activity,
        }),
      );
    }
  }
  for (const key of cache.current.keys()) {
    if (!live.has(key)) cache.current.delete(key);
  }

  const placed: Placed[] = useMemo(() => {
    const raw = list.map((a) => {
      const stopKey = (a.stops || []).map((s) => `${s.stationId}:${s.start}:${s.end}`).join(",");
      const key = `${a.id}|${a.start}|${a.end}|${stopKey}|${a.index}|${a.total}|${a.activity || ""}`;
      const knots = cache.current.get(key) || [];
      const span = Math.max(a.end - a.start, 1);
      const u = Number.isFinite(a.start) ? (t - a.start) / span : 0;
      const phase = (hashSeed(a.id, a.start) % 1000) / 100;
      const pt = sampleRoute(knots, u, !reduce, phase);
      const st = stations.find((s) => s.id === a.stationId);
      const transit =
        a.activity === "idle" ||
        routeIsMoving(knots, u);
      return {
        agent: a,
        x: pt.x,
        y: pt.y,
        kind: transit ? null : washKind(a.activity),
        roomId: a.roomId || st?.roomId || "",
      };
    });
    return separateDots(raw);
  }, [list, t, reduce, stations]);

  const fields = useMemo(() => clusterFields(placed), [placed]);

  return (
    <div className="agent-layer">
      <div className="field-layer" aria-hidden>
        {fields.map((f) => {
          const widthPct = f.radius * 2 * 100;
          const heightPct = f.radius * 2 * MAP_ASPECT * 100;
          return (
            <div
              key={f.id}
              className={`activity-field kind-${f.kind}`}
              style={{
                left: `${f.cx * 100}%`,
                top: `${f.cy * 100}%`,
                width: `${widthPct}%`,
                height: `${heightPct}%`,
                background: f.wash,
              }}
            />
          );
        })}
      </div>
      <AnimatePresence>
        {placed.map(({ agent: a, x, y }) => {
          const resident = isResidentAgent(a.personId, a.stationId);
          const cls = resident ? "agent resident" : "agent";
          const left = `${x * 100}%`;
          const top = `${y * 100}%`;
          const style = { background: a.color } as const;

          if (reduce) {
            return (
              <div
                key={a.id}
                className={cls}
                title={a.label}
                style={{ left, top, opacity: 1, ...style }}
              />
            );
          }

          return (
            <motion.div
              key={a.id}
              className={cls}
              title={a.label}
              initial={false}
              animate={{ left, top, opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.22 } }}
              transition={
                playing
                  ? {
                      left: { type: "tween", duration: 0.12, ease: "linear" },
                      top: { type: "tween", duration: 0.12, ease: "linear" },
                      opacity: { duration: 0.16 },
                    }
                  : { duration: 0 }
              }
              style={style}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}
