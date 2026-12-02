import { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapView } from "./components/MapView";
import { Timeline } from "./components/Timeline";
import { EntryForm } from "./components/EntryForm";
import { EntryList } from "./components/EntryList";
import { useStore } from "./store";
import type { LogData } from "./types";
import "./App.css";

function fmtClock(ts: number) {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  const wd = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  return {
    date: `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} 周${wd}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}

export default function App() {
  const data = useStore((s) => s.data);
  const meta = useStore((s) => s.meta);
  const selected = useStore((s) => s.selectedStation);
  const active = useStore((s) => s.activeEntries);
  const agents = useStore((s) => s.agents);
  const importData = useStore((s) => s.importData);
  const resetData = useStore((s) => s.resetData);
  const t = useStore((s) => s.t);
  const playing = useStore((s) => s.playing);
  const [panel, setPanel] = useState<"live" | "add" | "list">("live");
  const fileRef = useRef<HTMLInputElement>(null);

  const clock = fmtClock(t);
  const act = active();
  const agentList = agents();

  const stats = useMemo(() => {
    const people = act.reduce((s, e) => s + (Number(e.people) || 0), 0);
    const byRoom: Record<string, number> = {};
    for (const e of act) {
      const rid = meta.stations.find((s) => s.id === e.stationId)?.roomId || "";
      byRoom[rid] = (byRoom[rid] || 0) + (Number(e.people) || 0);
    }
    return {
      people,
      stations: new Set(act.map((e) => e.stationId)).size,
      ap: byRoom["advanced-prototyping"] || 0,
      el: byRoom["electronic-lab"] || 0,
      events: act.length,
      dots: agentList.length,
    };
  }, [act, agentList.length, meta.stations, t]);

  const selectedLabel = useMemo(() => {
    const st = meta.stations.find((s) => s.id === selected);
    const room = meta.rooms.find((r) => r.id === st?.roomId);
    return { room: room?.name_zh || "", st: st?.name_zh || selected };
  }, [meta, selected]);

  const story = useMemo(() => {
    if (!stats.people) return "此刻偏空，适合观察离开后的痕迹与再进入。";
    if (stats.ap > stats.el * 1.3) return "人流更集中在高级原型实验室。";
    if (stats.el > stats.ap * 1.3) return "人流更集中在电子实验室。";
    return "两侧都有活动，可对照同时段不同工位的占用。";
  }, [stats]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `presence-flow-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  return (
    <div className="page">
      <header className="top">
        <div className="top-left">
          <div className="brand-row">
            <span className="logo">OG</span>
            <div>
              <div className="eyebrow">Octo Graduation · Presence Flow</div>
              <h1>实验室使用流动观察</h1>
            </div>
          </div>
          <p className="lead">
            全宽平面上看人进入、停留与离开。记录时间、人数、工位与方式，服务 use plan 调研。
          </p>
        </div>
        <div className="top-right">
          <div className="clock-card">
            <div className="clock-date">{clock.date}</div>
            <div className="clock-time">{clock.time}</div>
            <div className={"status" + (playing ? " on" : "")}>{playing ? "流动播放中" : "已暂停"}</div>
          </div>
          <div className="top-actions">
            <a className="btn soft" href="/Octo-Graduation/">导图总览</a>
            <button type="button" className="btn soft" onClick={() => fileRef.current?.click()}>导入</button>
            <button type="button" className="btn soft" onClick={exportJson}>导出</button>
            <button type="button" className="btn soft" onClick={() => resetData()}>示例数据</button>
            <input
              ref={fileRef}
              hidden
              type="file"
              accept="application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                f.text().then((txt) => importData(JSON.parse(txt) as LogData));
              }}
            />
          </div>
        </div>
      </header>

      {/* FULL WIDTH MAP */}
      <section className="map-panel">
        <div className="map-panel-hd">
          <div>
            <h2>流动平面</h2>
            <p>点击工位选中 · 圆点从入口走入 / 离开</p>
          </div>
          <div className="map-hd-meta">
            <span>选中：{selectedLabel.room} · {selectedLabel.st}</span>
            <span>{stats.dots} agents</span>
          </div>
        </div>
        <div className="map-wide">
          <MapView />
          <div className="map-caption left">
            <strong>此刻</strong>
            <p>{story}</p>
          </div>
        </div>
        <div className="timeline-under-map">
          <Timeline />
        </div>
      </section>

      {/* METRICS BELOW MAP */}
      <section className="metrics">
        <div className="metric">
          <span>在场人数</span>
          <b>{stats.people}</b>
        </div>
        <div className="metric">
          <span>活跃工位</span>
          <b>{stats.stations}</b>
        </div>
        <div className="metric">
          <span>原型实验室</span>
          <b>{stats.ap}</b>
          <i className="track"><i style={{ width: `${Math.min(100, stats.ap * 8)}%` }} /></i>
        </div>
        <div className="metric">
          <span>电子实验室</span>
          <b>{stats.el}</b>
          <i className="track el"><i style={{ width: `${Math.min(100, stats.el * 8)}%` }} /></i>
        </div>
        <div className="metric legend-m">
          <span>活动图例</span>
          <div className="chips">
            {data.activityTypes.map((a) => (
              <em key={a.id}><i style={{ background: a.color }} />{a.label}</em>
            ))}
          </div>
        </div>
      </section>

      {/* EVERYTHING ELSE BELOW */}
      <section className="below">
        <div className="tabs">
          {(
            [
              ["live", "此刻清单"],
              ["add", "记一笔"],
              ["list", "全部记录"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={panel === id ? "on" : ""}
              onClick={() => setPanel(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={panel}
            className="below-body"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
          >
            {panel === "live" && (
              <div className="live-grid">
                {!act.length && <div className="empty">这一刻没有在场事件。拖动时间轴或点击播放。</div>}
                {act.map((e) => {
                  const st = meta.stations.find((s) => s.id === e.stationId);
                  const room = meta.rooms.find((r) => r.id === st?.roomId);
                  const color = data.activityTypes.find((a) => a.id === e.activity)?.color || "#888";
                  const label = data.activityTypes.find((a) => a.id === e.activity)?.label || e.activity;
                  return (
                    <article key={e.id} className="live-card">
                      <div className="accent" style={{ background: color }} />
                      <div>
                        <div className="lc-top">
                          <b>{e.people} 人</b>
                          <span style={{ color }}>{label}</span>
                        </div>
                        <h3>{room?.name_zh} · {st?.name_zh}</h3>
                        <p>{e.note || "无备注"}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            {panel === "add" && (
              <div className="narrow">
                <EntryForm />
              </div>
            )}
            {panel === "list" && (
              <div className="narrow wide">
                <EntryList />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  );
}