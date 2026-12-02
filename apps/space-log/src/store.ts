import { create } from "zustand";
import type { Agent, Entry, LogData, MapMeta } from "./types";
import seed from "./data/entries.json";
import mapMeta from "./data/map-meta.json";

const LS_KEY = "octo-flow-v2-presence";

function migrate(e: Entry): Entry {
  if (e.stationId) return e;
  if (e.zoneId === "electronic-lab") {
    return { ...e, roomId: "electronic-lab", stationId: "el-bench-a" };
  }
  return {
    ...e,
    roomId: e.roomId || "advanced-prototyping",
    stationId: e.stationId || "ap-bench-b",
  };
}

function loadData(): LogData {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const d = JSON.parse(raw) as LogData;
      d.entries = (d.entries || []).map(migrate);
      return d;
    }
  } catch {
    /* ignore */
  }
  const d = seed as LogData;
  d.entries = (d.entries || []).map(migrate);
  return d;
}

function rangeOf(entries: Entry[]) {
  if (!entries.length) {
    const n = Date.now();
    return { min: n - 86400000, max: n + 86400000 };
  }
  let min = Infinity;
  let max = -Infinity;
  for (const e of entries) {
    const a = new Date(e.start).getTime();
    const b = new Date(e.end || e.start).getTime();
    min = Math.min(min, a);
    max = Math.max(max, b);
  }
  return { min: min - 3600000, max: max + 3600000 };
}

type Store = {
  meta: MapMeta;
  data: LogData;
  t: number;
  selectedStation: string;
  playing: boolean;
  setT: (t: number) => void;
  setSelectedStation: (id: string) => void;
  setPlaying: (p: boolean) => void;
  upsertEntry: (e: Entry) => void;
  removeEntry: (id: string) => void;
  importData: (d: LogData) => void;
  resetData: () => void;
  persist: () => void;
  range: () => { min: number; max: number };
  activeEntries: () => Entry[];
  agents: () => Agent[];
};

export const useStore = create<Store>((set, get) => {
  const data = loadData();
  const { min, max } = rangeOf(data.entries);
  return {
    meta: mapMeta as MapMeta,
    data,
    t: min + (max - min) * 0.35,
    selectedStation: "ap-bench-b",
    playing: false,
    setT: (t) => set({ t }),
    setSelectedStation: (id) => set({ selectedStation: id }),
    setPlaying: (p) => set({ playing: p }),
    persist: () => {
      localStorage.setItem(LS_KEY, JSON.stringify(get().data));
    },
    upsertEntry: (e) => {
      const cur = get().data;
      const exists = cur.entries.some((x) => x.id === e.id);
      const entries = exists
        ? cur.entries.map((x) => (x.id === e.id ? e : x))
        : [...cur.entries, e];
      set({ data: { ...cur, entries } });
      get().persist();
    },
    removeEntry: (id) => {
      const cur = get().data;
      set({ data: { ...cur, entries: cur.entries.filter((x) => x.id !== id) } });
      get().persist();
    },
    importData: (d) => {
      d.entries = (d.entries || []).map(migrate);
      set({ data: d });
      get().persist();
      const r = rangeOf(d.entries);
      set({ t: r.min + (r.max - r.min) * 0.35 });
    },
    resetData: () => {
      localStorage.removeItem(LS_KEY);
      const d = seed as LogData;
      d.entries = (d.entries || []).map(migrate);
      set({ data: structuredClone(d) });
      const r = rangeOf(d.entries);
      set({ t: r.min + (r.max - r.min) * 0.35 });
    },
    range: () => rangeOf(get().data.entries),
    activeEntries: () => {
      const t = get().t;
      return get().data.entries.filter((e) => {
        const a = new Date(e.start).getTime();
        const b = new Date(e.end || e.start).getTime();
        return t >= a && t <= b;
      });
    },
    agents: () => {
      const act = get().activeEntries();
      const types = get().data.activityTypes;
      const list: Agent[] = [];
      for (const e of act) {
        const color =
          types.find((a) => a.id === e.activity)?.color || "#868E96";
        const label =
          types.find((a) => a.id === e.activity)?.label || e.activity;
        const n = Math.max(0, Math.min(14, Number(e.people) || 0));
        const st = get().meta.stations.find((s) => s.id === e.stationId);
        for (let i = 0; i < n; i++) {
          list.push({
            id: `${e.id}#${i}`,
            entryId: e.id,
            stationId: e.stationId,
            roomId: e.roomId || st?.roomId || "advanced-prototyping",
            color,
            index: i,
            total: n,
            label: `${e.stationId} · ${label}`,
          });
        }
      }
      return list;
    },
  };
});