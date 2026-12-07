import { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { MapView } from "./components/MapView";
import { Timeline } from "./components/Timeline";
import { EntryForm } from "./components/EntryForm";
import { EntryList } from "./components/EntryList";
import { FIELD_KINDS, activityLabel } from "./activity";
import { useStore } from "./store";
import type { LogData } from "./types";
import "./App.css";

function fmtClock(ts: number, selectedDate?: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ts));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  const day = selectedDate || `${get("year")}-${get("month")}-${get("day")}`;
  const midnight = new Date(`${day}T00:00:00+08:00`).getTime() + 24 * 60 * 60 * 1000;
  const atEndPad = ts >= midnight;
  const weekday = ["日", "一", "二", "三", "四", "五", "六"][
    new Date(`${day}T12:00:00+08:00`).getUTCDay()
  ];
  return {
    date: day.replace(/-/g, "."),
    wd: `周${weekday}`,
    time: atEndPad ? "24:00" : `${get("hour")}:${get("minute")}`,
  };
}

export default function App() {
  const reduce = useReducedMotion();
  const data = useStore((s) => s.data);
  const meta = useStore((s) => s.meta);
  const selected = useStore((s) => s.selectedStation);
  const active = useStore((s) => s.activeEntries);
  const agents = useStore((s) => s.agents);
  const importData = useStore((s) => s.importData);
  const resetData = useStore((s) => s.resetData);
  const t = useStore((s) => s.t);
  const selectedDate = useStore((s) => s.selectedDate);
  const playing = useStore((s) => s.playing);
  const [panel, setPanel] = useState<"live" | "add" | "list">("live");
  const fileRef = useRef<HTMLInputElement>(null);

  const clock = fmtClock(t, selectedDate);
  const act = active();
  const agentList = agents();

  const stats = useMemo(() => {
    const byRoom: Record<string, number> = {};
    for (const a of agentList) {
      const rid = a.roomId || meta.stations.find((s) => s.id === a.stationId)?.roomId || "";
      byRoom[rid] = (byRoom[rid] || 0) + 1;
    }
    return {
      people: agentList.length,
      stations: new Set(agentList.map((a) => a.stationId)).size,
      workshop: byRoom["workshop"] || 0,
      site: byRoom["site"] || 0,
      events: act.length,
      dots: agentList.length,
    };
  }, [act.length, agentList, meta.stations]);

  const selectedLabel = useMemo(() => {
    const st = meta.stations.find((s) => s.id === selected);
    const room = meta.rooms.find((r) => r.id === st?.roomId);
    return {
      room: room?.name_zh || "",
      st: st?.name_zh || selected,
      note: st?.note_zh || "",
    };
  }, [meta, selected]);

  const story = useMemo(() => {
    if (!stats.people) return "此刻偏空。拖动时间，看人从南侧门口进来，在场地里走动，再离开。";
    if (stats.workshop > stats.site * 1.4) return "人主要停在右侧房间。";
    if (stats.site > stats.workshop * 1.2) return "人主要停在左侧房间。";
    return "左右两个房间同时有人。";
  }, [stats]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `space-flow-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  const panelMotion = reduce
    ? { initial: false, animate: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
        transition: { duration: 0.22 },
      };

  return (
    <div className="page">
      <header className="top">
        <div className="top-left">
          <p className="kicker">Space Flow</p>
          <h1>实验室使用流动</h1>
        </div>
        <div className="top-actions">
          <a className="btn" href="/Octo-Graduation/">
            导图
          </a>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            导入
          </button>
          <button type="button" className="btn" onClick={exportJson}>
            导出
          </button>
          <button type="button" className="btn" onClick={() => resetData()}>
            示例
          </button>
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
      </header>

      <section className="map-panel" aria-label="平面">
        <div className="map-wide">
          <MapView />
        </div>
        <div className="map-caption">
          <p className="map-where">
            <span>{selectedLabel.room || "平面"}</span>
            {selectedLabel.st ? <span>{selectedLabel.st}</span> : null}
          </p>
          <p className="map-note">{selectedLabel.note || story}</p>
          <p className="map-count">
            {stats.people} 人在场
            <span className="sep" />
            {stats.stations} 处有人
          </p>
        </div>
        <div className="under-plan">
          <div className="clock-block">
            <div className="clock-time">{clock.time}</div>
            <div className="clock-date">
              {clock.date}
              <span>{clock.wd}</span>
              <span className={playing ? "status on" : "status"}>{playing ? "播放" : "暂停"}</span>
            </div>
          </div>
          <Timeline />
        </div>
      </section>

      <section className="metrics" aria-label="概览">
        <p>
          <span>在场</span>
          <b>{stats.people}</b>
        </p>
        <p>
          <span>右侧房间</span>
          <b>{stats.workshop}</b>
        </p>
        <p>
          <span>左侧房间</span>
          <b>{stats.site}</b>
        </p>
        <p className="legend-m">
          <span>方式</span>
          <span className="chips">
            {FIELD_KINDS.map((a) => (
              <em key={a.id}>
                <i className="field-swatch" style={{ background: a.legend }} />
                {a.label}
              </em>
            ))}
          </span>
          <span className="legend-cap">浅色场域=讨论/课程氛围；圆点填充=人/小组</span>
        </p>
      </section>

      <section className="below">
        <div className="tabs" role="tablist">
          {(
            [
              ["live", "此刻"],
              ["add", "记录"],
              ["list", "全部"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={panel === id}
              className={panel === id ? "on" : ""}
              onClick={() => setPanel(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={panel} className="below-body" {...panelMotion}>
            {panel === "live" && (
              <div className="live-grid">
                {!agentList.length && (
                  <div className="empty">
                    <p>这一刻没有在场记录</p>
                    <span>拖动时间，或点播放</span>
                  </div>
                )}
                {agentList.map((a) => {
                  const st = meta.stations.find((s) => s.id === a.stationId);
                  const room = meta.rooms.find((r) => r.id === st?.roomId);
                  const actLabel = activityLabel(a.activity);
                  const who =
                    a.personId === "octo"
                      ? "Octo"
                      : a.personId === "vecto"
                        ? "Vecto"
                        : a.personId === "saverio"
                          ? "Saverio"
                          : a.groupId
                            ? "同组同学"
                            : "同学";
                  const note =
                    a.stops?.find((s) => t >= s.start && t <= s.end)?.note ||
                    a.stops?.[0]?.note ||
                    "";
                  return (
                    <article key={a.id} className="live-row">
                      <i className="dot" style={{ background: a.color }} />
                      <div>
                        <div className="lc-top">
                          {who} · {actLabel}
                        </div>
                        <h3>
                          {room?.name_zh} · {st?.name_zh}
                        </h3>
                        <p>{note || a.label || "—"}</p>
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
