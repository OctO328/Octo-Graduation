import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";
import { doorId, slotInStation, stationCenter } from "../geo";
import { useStore } from "../store";

export function AgentLayer() {
  const reduce = useReducedMotion();
  const meta = useStore((s) => s.meta);
  const agents = useStore((s) => s.agents);
  const list = agents();

  const byId = useMemo(() => {
    const m = new Map(meta.stations.map((s) => [s.id, s]));
    return m;
  }, [meta.stations]);

  return (
    <div className="agent-layer">
      <AnimatePresence>
        {list.map((a) => {
          const st = byId.get(a.stationId);
          const doorSt = byId.get(doorId(a.roomId)) || byId.get("ap-door");
          if (!st || !doorSt) return null;
          const target = slotInStation(st, a.index, a.total);
          const spawn = stationCenter(doorSt);
          const leftT = `${target.x * 100}%`;
          const topT = `${target.y * 100}%`;
          const leftS = `${spawn.x * 100}%`;
          const topS = `${spawn.y * 100}%`;

          if (reduce) {
            return (
              <div
                key={a.id}
                className="agent"
                title={a.label}
                style={{ left: leftT, top: topT, background: a.color, opacity: 1 }}
              />
            );
          }

          return (
            <motion.div
              key={a.id}
              className="agent"
              title={a.label}
              initial={{ left: leftS, top: topS, opacity: 0.15 }}
              animate={{ left: leftT, top: topT, opacity: 1 }}
              exit={{ left: leftS, top: topS, opacity: 0 }}
              transition={{
                type: "tween",
                ease: [0.22, 1, 0.36, 1],
                duration: 0.85,
              }}
              style={{ background: a.color }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}
