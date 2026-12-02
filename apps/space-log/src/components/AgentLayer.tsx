import { AnimatePresence, motion } from "framer-motion";
import { useMemo } from "react";
import { doorId, slotInStation, stationCenter } from "../geo";
import { useStore } from "../store";

export function AgentLayer() {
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
          const doorSt = byId.get(doorId(a.roomId));
          if (!st || !doorSt) return null;
          const target = slotInStation(st, a.index, a.total);
          const spawn = stationCenter(doorSt);
          return (
            <motion.div
              key={a.id}
              className="agent"
              title={a.label}
              initial={{
                left: `${spawn.x * 100}%`,
                top: `${spawn.y * 100}%`,
                opacity: 0,
                scale: 0.35,
              }}
              animate={{
                left: `${target.x * 100}%`,
                top: `${target.y * 100}%`,
                opacity: 1,
                scale: 1,
              }}
              exit={{
                left: `${spawn.x * 100}%`,
                top: `${spawn.y * 100}%`,
                opacity: 0,
                scale: 0.3,
              }}
              transition={{
                type: "spring",
                stiffness: 90,
                damping: 18,
                mass: 0.85,
              }}
              style={{ background: a.color }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}