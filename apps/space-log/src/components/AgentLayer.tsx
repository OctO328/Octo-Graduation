import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useRef } from "react";
import { fieldMeta, simplifyActivity, type FieldKind } from "../activity";
import { buildRoute, hashSeed, isResidentAgent, sampleRoute } from "../flow";
import { useStore } from "../store";
import type { Agent } from "../types";

type Placed = {
  agent: Agent;
  x: number;
  y: number;
  kind: FieldKind | null;
};

type FieldBlob = {
  id: string;
  kind: FieldKind;
  cx: number;
  cy: number;
  radius: number;
  opacity: number;
  wash: string;
};

const CLUSTER_DIST = 0.085;

function clusterFields(placed: Placed[]): FieldBlob[] {
  const eligible = placed.filter((p) => p.kind);
  const used = new Set<string>();
  const out: FieldBlob[] = [];

  for (const seed of eligible) {
    if (used.has(seed.agent.id)) continue;
    const kind = seed.kind as FieldKind;
    const group: Placed[] = [];
    const queue = [seed];
    used.add(seed.agent.id);
    while (queue.length) {
      const cur = queue.pop()!;
      group.push(cur);
      for (const other of eligible) {
        if (used.has(other.agent.id) || other.kind !== kind) continue;
        const sameStation = other.agent.stationId === cur.agent.stationId;
        const dist = Math.hypot(other.x - cur.x, other.y - cur.y);
        if (sameStation || dist <= CLUSTER_DIST) {
          used.add(other.agent.id);
          queue.push(other);
        }
      }
    }

    const meta = fieldMeta(kind);
    if (!meta) continue;

    // Solo make/machine: skip field. Solo talk/class: tiny soft wash.
    if (group.length === 1 && (kind === "make" || kind === "machine")) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sx = 0;
    let sy = 0;
    for (const g of group) {
      minX = Math.min(minX, g.x);
      maxX = Math.max(maxX, g.x);
      minY = Math.min(minY, g.y);
      maxY = Math.max(maxY, g.y);
      sx += g.x;
      sy += g.y;
    }
    const cx = sx / group.length;
    const cy = sy / group.length;
    const spread = Math.max(maxX - minX, maxY - minY);
    const pad = group.length === 1 ? 0.028 : 0.038;
    const radius = Math.max(0.032, spread * 0.55 + pad + (group.length > 2 ? 0.012 : 0));
    const opacity =
      group.length === 1 ? 0.55 * meta.strength : Math.min(1, (0.75 + group.length * 0.06) * meta.strength);

    out.push({
      id: `field:${kind}:${group
        .map((g) => g.agent.id)
        .sort()
        .join("+")}`,
      kind,
      cx,
      cy,
      radius,
      opacity,
      wash: meta.wash,
    });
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
    const key = `${a.id}|${a.start}|${a.end}|${stopKey}|${a.index}|${a.total}`;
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
        }),
      );
    }
  }
  for (const key of cache.current.keys()) {
    if (!live.has(key)) cache.current.delete(key);
  }

  const placed: Placed[] = useMemo(() => {
    return list.map((a) => {
      const stopKey = (a.stops || []).map((s) => `${s.stationId}:${s.start}:${s.end}`).join(",");
      const key = `${a.id}|${a.start}|${a.end}|${stopKey}|${a.index}|${a.total}`;
      const knots = cache.current.get(key) || [];
      const span = Math.max(a.end - a.start, 1);
      const u = Number.isFinite(a.start) ? (t - a.start) / span : 0;
      const phase = (hashSeed(a.id, a.start) % 1000) / 100;
      const pt = sampleRoute(knots, u, !reduce, phase);
      return {
        agent: a,
        x: pt.x,
        y: pt.y,
        kind: simplifyActivity(a.activity),
      };
    });
    // list identity + t + reduce drive placement
  }, [list, t, reduce]);

  const fields = useMemo(() => clusterFields(placed), [placed]);

  return (
    <div className="agent-layer">
      <div className="field-layer" aria-hidden>
        {fields.map((f) => {
          const size = f.radius * 2 * 100;
          return (
            <div
              key={f.id}
              className={`activity-field kind-${f.kind}`}
              style={{
                left: `${f.cx * 100}%`,
                top: `${f.cy * 100}%`,
                width: `${size}%`,
                height: `${size}%`,
                background: f.wash,
                opacity: f.opacity,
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
