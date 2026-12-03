import { useEffect, useRef } from "react";
import { useStore } from "../store";

function fmt(ts: number) {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function Timeline() {
  const t = useStore((s) => s.t);
  const setT = useStore((s) => s.setT);
  const range = useStore((s) => s.range);
  const playing = useStore((s) => s.playing);
  const setPlaying = useStore((s) => s.setPlaying);
  const { min, max } = range();
  const raf = useRef(0);

  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(raf.current);
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // Scrub is interruptible: playing flag cleared on range input
      let next = useStore.getState().t + dt * 20 * 60 * 1000;
      const r = useStore.getState().range();
      if (next > r.max) next = r.min;
      setT(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, setT]);

  return (
    <div className="timeline">
      <div className="timeline-meta">
        <span>{fmt(t)}</span>
        <button
          type="button"
          className={"btn" + (playing ? " is-live" : " primary")}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? "暂停" : "播放"}
        </button>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={Math.min(max, Math.max(min, t))}
        aria-label="时间轴"
        onChange={(e) => {
          setPlaying(false);
          setT(Number(e.target.value));
        }}
        onPointerDown={() => setPlaying(false)}
      />
      <div className="ticks">
        <span>{fmt(min)}</span>
        <span>{fmt(max)}</span>
      </div>
    </div>
  );
}
