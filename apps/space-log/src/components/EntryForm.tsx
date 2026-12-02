import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Entry } from "../types";
import { useStore } from "../store";

function toLocal(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function EntryForm({ editing, onDone }: { editing?: Entry | null; onDone?: () => void }) {
  const meta = useStore((s) => s.meta);
  const data = useStore((s) => s.data);
  const selected = useStore((s) => s.selectedStation);
  const upsert = useStore((s) => s.upsertEntry);

  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [stationId, setStationId] = useState(selected);
  const [people, setPeople] = useState(1);
  const [activity, setActivity] = useState(data.activityTypes[0]?.id || "prototype");
  const [note, setNote] = useState("");
  const [images, setImages] = useState<string[]>([]);

  useEffect(() => setStationId(selected), [selected]);
  useEffect(() => {
    if (!editing) return;
    setStart(toLocal(editing.start));
    setEnd(toLocal(editing.end || editing.start));
    setStationId(editing.stationId);
    setPeople(editing.people);
    setActivity(editing.activity);
    setNote(editing.note || "");
    setImages(editing.images || []);
  }, [editing]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const urls = await Promise.all(
      [...files].map(
        (f) =>
          new Promise<string>((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result));
            r.onerror = rej;
            r.readAsDataURL(f);
          }),
      ),
    );
    setImages(urls);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!start) return;
    const st = meta.stations.find((s) => s.id === stationId);
    const entry: Entry = {
      id: editing?.id || `e${Math.random().toString(36).slice(2, 9)}`,
      start: new Date(start).toISOString(),
      end: new Date(end || start).toISOString(),
      roomId: st?.roomId || "",
      stationId,
      people,
      activity,
      note,
      images,
    };
    upsert(entry);
    onDone?.();
    if (!editing) {
      setNote("");
      setImages([]);
      setPeople(1);
    }
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="row2">
        <label className="field">
          <span>开始</span>
          <input type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span>结束</span>
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>工位</span>
        <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
          {meta.rooms.map((r) => (
            <optgroup key={r.id} label={r.name_zh}>
              {meta.stations
                .filter((s) => s.roomId === r.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name_zh}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="row2">
        <label className="field">
          <span>人数</span>
          <input type="number" min={0} max={40} value={people} onChange={(e) => setPeople(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>使用方式</span>
          <select value={activity} onChange={(e) => setActivity(e.target.value)}>
            {data.activityTypes.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>备注</span>
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="field">
        <span>照片</span>
        <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e.target.files)} />
      </label>
      <button className="btn primary" type="submit">
        {editing ? "更新记录" : "保存（人会从入口走入）"}
      </button>
    </form>
  );
}