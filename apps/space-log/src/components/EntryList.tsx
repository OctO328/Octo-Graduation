import { useState } from "react";
import type { Entry } from "../types";
import { useStore } from "../store";
import { personColor } from "../flow";
import { EntryForm } from "./EntryForm";

function fmt(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function EntryList() {
  const data = useStore((s) => s.data);
  const meta = useStore((s) => s.meta);
  const remove = useStore((s) => s.removeEntry);
  const setT = useStore((s) => s.setT);
  const setSelected = useStore((s) => s.setSelectedStation);
  const [editing, setEditing] = useState<Entry | null>(null);

  const sorted = [...data.entries].sort(
    (a, b) => new Date(b.start).getTime() - new Date(a.start).getTime(),
  );

  function label(stationId: string) {
    const st = meta.stations.find((s) => s.id === stationId);
    const room = meta.rooms.find((r) => r.id === st?.roomId);
    return `${room?.name_zh || ""} · ${st?.name_zh || stationId}`;
  }
  function actLabel(id: string) {
    return data.activityTypes.find((a) => a.id === id)?.label || id;
  }
  function actColor(id: string) {
    return data.activityTypes.find((a) => a.id === id)?.color || "#C83C2F";
  }
  function rowColor(e: Entry) {
    return personColor(e.id, { stationId: e.stationId, groupId: e.groupId, personId: e.personId });
  }

  return (
    <div>
      {editing && (
        <div className="edit-box">
          <EntryForm editing={editing} onDone={() => setEditing(null)} />
          <button type="button" className="btn" onClick={() => setEditing(null)}>
            取消
          </button>
        </div>
      )}
      <div className="list">
        {sorted.map((e) => (
          <article key={e.id} className="entry">
            <div className="bar" style={{ background: rowColor(e), boxShadow: `inset -3px 0 0 ${actColor(e.activity)}` }} />
            <div>
              <h3>
                {label(e.stationId)} · {actLabel(e.activity)} · {e.people}人
              </h3>
              <p>
                {fmt(e.start)} – {fmt(e.end || e.start)}
              </p>
              <p>{e.note || "—"}</p>
            </div>
            <div className="ops">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setT(new Date(e.start).getTime() + 60000);
                  setSelected(e.stationId);
                }}
              >
                定位
              </button>
              <button type="button" className="btn" onClick={() => setEditing(e)}>
                编辑
              </button>
              <button type="button" className="btn" onClick={() => remove(e.id)}>
                删除
              </button>
            </div>
          </article>
        ))}
        {!sorted.length && (
          <div className="empty">
            <p>还没有记录</p>
            <span>在「记录」里写下一笔，人会从南侧门口走进来</span>
          </div>
        )}
      </div>
    </div>
  );
}
