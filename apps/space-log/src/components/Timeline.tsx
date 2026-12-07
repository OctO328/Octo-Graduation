import { useEffect, useMemo, useRef } from "react";
import { useStore } from "../store";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"] as const;

function shanghaiTime(ts: number) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ts));
  const hour = parts.find((p) => p.type === "hour")?.value || "00";
  const minute = parts.find((p) => p.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

/** Label 24:00 at the logical end-of-day midnight (before the short exit pad). */
function endOfDayLabel(dateStr: string) {
  const midnight = new Date(`${dateStr}T00:00:00+08:00`).getTime() + 24 * 60 * 60 * 1000;
  return { midnight, text: "24:00" };
}

function chipLabel(dateStr: string) {
  const noon = new Date(`${dateStr}T12:00:00+08:00`);
  const wd = WEEKDAYS[noon.getUTCDay()];
  const [, m, d] = dateStr.split("-");
  return {
    main: `${Number(m)}月${Number(d)}日`,
    sub: `周${wd}`,
  };
}

export function Timeline() {
  const t = useStore((s) => s.t);
  const setT = useStore((s) => s.setT);
  const range = useStore((s) => s.range);
  const playing = useStore((s) => s.playing);
  const setPlaying = useStore((s) => s.setPlaying);
  const selectedDate = useStore((s) => s.selectedDate);
  const setSelectedDate = useStore((s) => s.setSelectedDate);
  const availableDates = useStore((s) => s.availableDates);
  const dates = availableDates();
  const { min, max } = range();
  const raf = useRef(0);

  const marks = useMemo(() => {
    const hours = [9, 12, 15, 18, 21];
    const out: { ms: number; label: string }[] = hours.map((h) => {
      const hh = String(h).padStart(2, "0");
      return {
        ms: new Date(`${selectedDate}T${hh}:00:00+08:00`).getTime(),
        label: `${hh}:00`,
      };
    });
    const end = endOfDayLabel(selectedDate);
    out.push({ ms: end.midnight, label: end.text });
    return out.filter((m) => Number.isFinite(m.ms) && m.ms >= min && m.ms <= max);
  }, [selectedDate, min, max]);

  useEffect(() => {
    const cur = useStore.getState().t;
    if (cur < min || cur > max) setT(Math.min(max, Math.max(min, cur)));
  }, [min, max, selectedDate, setT]);

  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(raf.current);
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = useStore.getState().t + dt * 20 * 60 * 1000;
      const r = useStore.getState().range();
      if (next > r.max) next = r.min;
      setT(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, setT]);

  const clockLabel = (() => {
    const midnight = endOfDayLabel(selectedDate).midnight;
    if (t >= midnight) return "24:00";
    return shanghaiTime(t);
  })();

  return (
    <div className="timeline">
      <div className="date-chips" role="tablist" aria-label="选择日期">
        {dates.map((d) => {
          const lab = chipLabel(d);
          const on = d === selectedDate;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={on}
              className={"date-chip" + (on ? " on" : "")}
              onClick={() => setSelectedDate(d)}
            >
              <span className="date-chip-main">{lab.main}</span>
              <span className="date-chip-sub">{lab.sub}</span>
            </button>
          );
        })}
      </div>
      <div className="timeline-meta">
        <span>{clockLabel}</span>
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
      <div className="ticks ticks-day">
        {marks.map((m) => {
          const pct = max > min ? ((m.ms - min) / (max - min)) * 100 : 0;
          return (
            <span key={m.label} style={{ left: `${pct}%` }}>
              {m.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
