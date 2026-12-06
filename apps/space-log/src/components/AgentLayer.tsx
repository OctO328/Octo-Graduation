import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRef } from "react";
import { buildRoute, hashSeed, isResidentAgent, personColor, sampleRoute } from "../flow";
import { useStore } from "../store";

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
    const key = `${a.id}|${a.start}|${a.end}|${a.stationId}|${a.index}|${a.total}`;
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
        }),
      );
    }
  }
  for (const key of cache.current.keys()) {
    if (!live.has(key)) cache.current.delete(key);
  }

  return (
    <div className="agent-layer">
      <AnimatePresence>
        {list.map((a) => {
          const key = `${a.id}|${a.start}|${a.end}|${a.stationId}|${a.index}|${a.total}`;
          const knots = cache.current.get(key) || [];
          const span = Math.max(a.end - a.start, 1);
          const u = Number.isFinite(a.start) ? (t - a.start) / span : 0;
          const phase = (hashSeed(a.id, a.start) % 1000) / 100;
          const pt = sampleRoute(knots, u, !reduce, phase);
          const color = personColor(a.id, {
            stationId: a.stationId,
            groupId: a.groupId,
            personId: a.personId,
          });
          const resident = isResidentAgent(a.personId, a.stationId);
          const cls = resident ? "agent resident" : "agent";
          const left = `${pt.x * 100}%`;
          const top = `${pt.y * 100}%`;

          if (reduce) {
            return (
              <div
                key={a.id}
                className={cls}
                title={a.label}
                style={{ left, top, background: color, opacity: 1 }}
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
              style={{ background: color }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}
