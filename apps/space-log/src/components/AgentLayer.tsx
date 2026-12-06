import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRef } from "react";
import { buildRoute, hashSeed, isResidentAgent, sampleRoute } from "../flow";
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

  return (
    <div className="agent-layer">
      <AnimatePresence>
        {list.map((a) => {
          const stopKey = (a.stops || []).map((s) => `${s.stationId}:${s.start}:${s.end}`).join(",");
          const key = `${a.id}|${a.start}|${a.end}|${stopKey}|${a.index}|${a.total}`;
          const knots = cache.current.get(key) || [];
          const span = Math.max(a.end - a.start, 1);
          const u = Number.isFinite(a.start) ? (t - a.start) / span : 0;
          const phase = (hashSeed(a.id, a.start) % 1000) / 100;
          const pt = sampleRoute(knots, u, !reduce, phase);
          const resident = isResidentAgent(a.personId, a.stationId);
          const cls = resident ? "agent resident" : "agent";
          const left = `${pt.x * 100}%`;
          const top = `${pt.y * 100}%`;
          const style = {
            background: a.color,
            borderColor: a.activityColor || "#fff",
            boxShadow: `0 0 0 2px ${a.activityColor || "transparent"}`,
          } as const;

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
