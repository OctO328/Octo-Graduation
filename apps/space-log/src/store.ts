import { create } from "zustand";
import type { Agent, AgentStop, Entry, LogData, MapMeta } from "./types";
import { activityLegendColor, activityLabel } from "./activity";
import { DOOR_ENTER_MS, DOOR_EXIT_MS, personColor } from "./flow";
import seed from "./data/entries.json";
import mapMeta from "./data/map-meta.json";
import { normalizeRoomId } from "./geo";

const LS_KEY = "octo-flow-v9-flc";

function withSeedPalette(d: LogData): LogData {
  const seedTypes = (seed as LogData).activityTypes;
  const saved = d.activityTypes || [];
  const byId = new Map(saved.map((a) => [a.id, a]));
  const activityTypes = seedTypes.map((a) => ({
    ...(byId.get(a.id) || {}),
    ...a,
    color: a.color,
  }));
  for (const a of saved) {
    if (!seedTypes.some((s) => s.id === a.id)) activityTypes.push(a);
  }
  return { ...d, activityTypes };
}

const STATION_FALLBACK: Record<string, string> = {
  // keep known ids; map anything unknown to a safe bench
};

function migrate(e: Entry): Entry {
  const stationId = e.stationId || "learn-1";
  let roomId = e.roomId || "";
  if (roomId === "advanced-prototyping") roomId = "workshop";
  if (roomId === "electronic-lab") {
    // site-facing stations stay on site; benches stay workshop
    roomId =
      stationId === "el-collab" || stationId === "el-door" ? "site" : "workshop";
  }
  if (!roomId) roomId = normalizeRoomId(e.roomId);
  const known = (mapMeta as MapMeta).stations.some((s) => s.id === stationId);
  return {
    ...e,
    roomId,
    stationId: known ? stationId : STATION_FALLBACK[stationId] || "learn-1",
  };
}

function loadData(): LogData {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const d = JSON.parse(raw) as LogData;
      d.entries = (d.entries || []).map(migrate);
      return withSeedPalette(d);
    }
  } catch {
    /* ignore */
  }
  const d = structuredClone(seed) as LogData;
  d.entries = (d.entries || []).map(migrate);
  return withSeedPalette(d);
}

/** Asia/Shanghai calendar day key (YYYY-MM-DD). */
function dayKey(ms: number) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

/** Unique Shanghai days that have at least one usage entry, ascending. */
function availableDatesOf(entries: Entry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) {
    const a = new Date(e.start).getTime();
    const b = new Date(e.end || e.start).getTime();
    if (Number.isFinite(a)) set.add(dayKey(a));
    if (Number.isFinite(b)) set.add(dayKey(Math.max(a, b - 1)));
  }
  return [...set].sort();
}

/**
 * Playable window for one Shanghai calendar day: 09:00 → 24:00 (next midnight),
 * plus a short door-exit pad so a leave-at-24:00 walk can finish.
 */
function dayWindow(dateStr: string): { min: number; max: number } {
  const min = new Date(`${dateStr}T09:00:00+08:00`).getTime();
  const midnight = new Date(`${dateStr}T00:00:00+08:00`).getTime() + 24 * 60 * 60 * 1000;
  if (!Number.isFinite(min) || !Number.isFinite(midnight)) {
    const n = Date.now();
    return { min: n, max: n + 15 * 60 * 60 * 1000 };
  }
  return { min, max: midnight + DOOR_EXIT_MS };
}

type Store = {
  meta: MapMeta;
  data: LogData;
  t: number;
  /** Selected Asia/Shanghai day (YYYY-MM-DD). UI state, not persisted with log data. */
  selectedDate: string;
  selectedStation: string;
  playing: boolean;
  setT: (t: number) => void;
  setSelectedDate: (date: string) => void;
  setSelectedStation: (id: string) => void;
  setPlaying: (p: boolean) => void;
  upsertEntry: (e: Entry) => void;
  removeEntry: (id: string) => void;
  importData: (d: LogData) => void;
  resetData: () => void;
  persist: () => void;
  availableDates: () => string[];
  /** Playable slider/playback window for the selected day (09:00–24:00 + exit pad). */
  range: () => { min: number; max: number };
  activeEntries: () => Entry[];
  agents: () => Agent[];
};

export const useStore = create<Store>((set, get) => {
  const data = loadData();
  const dates0 = availableDatesOf(data.entries);
  const selectedDate0 =
    dates0[dates0.length - 1] ||
    dayKey(Date.now());
  const win0 = dayWindow(selectedDate0);
  return {
    meta: mapMeta as MapMeta,
    data,
    t: win0.min,
    selectedDate: selectedDate0,
    selectedStation: "learn-1",
    playing: false,
    setT: (t) => set({ t }),
    setSelectedDate: (date) => {
      const dates = availableDatesOf(get().data.entries);
      const next = dates.includes(date) ? date : dates[dates.length - 1] || date;
      const win = dayWindow(next);
      set({ selectedDate: next, t: win.min });
    },
    setSelectedStation: (id) => set({ selectedStation: id }),
    setPlaying: (p) => set({ playing: p }),
    persist: () => {
      localStorage.setItem(LS_KEY, JSON.stringify(get().data));
    },
    upsertEntry: (e) => {
      const cur = get().data;
      const entry = migrate(e);
      const exists = cur.entries.some((x) => x.id === entry.id);
      const entries = exists
        ? cur.entries.map((x) => (x.id === entry.id ? entry : x))
        : [...cur.entries, entry];
      set({ data: { ...cur, entries } });
      get().persist();
    },
    removeEntry: (id) => {
      const cur = get().data;
      set({ data: { ...cur, entries: cur.entries.filter((x) => x.id !== id) } });
      get().persist();
    },
    importData: (d) => {
      const next = withSeedPalette({ ...d, entries: (d.entries || []).map(migrate) });
      const dates = availableDatesOf(next.entries);
      const selectedDate = dates[dates.length - 1] || get().selectedDate;
      const win = dayWindow(selectedDate);
      set({ data: next, selectedDate, t: win.min });
      get().persist();
    },
    resetData: () => {
      localStorage.removeItem(LS_KEY);
      const d = withSeedPalette(structuredClone(seed) as LogData);
      d.entries = (d.entries || []).map(migrate);
      const dates = availableDatesOf(d.entries);
      const selectedDate = dates[dates.length - 1] || dayKey(Date.now());
      const win = dayWindow(selectedDate);
      set({ data: d, selectedDate, t: win.min });
    },
    availableDates: () => availableDatesOf(get().data.entries),
    range: () => {
      const dates = availableDatesOf(get().data.entries);
      let date = get().selectedDate;
      if (!dates.includes(date)) date = dates[dates.length - 1] || date;
      return dayWindow(date);
    },
    activeEntries: () => {
      const t = get().t;
      return get().data.entries.filter((e) => {
        const a = new Date(e.start).getTime();
        const b = new Date(e.end || e.start).getTime();
        return t >= a && t <= b;
      });
    },
    agents: () => {
      const t = get().t;
      const all = get().data.entries || [];
      const stations = get().meta.stations;
      const list: Agent[] = [];

      const actColor = (id: string) => activityLegendColor(id);
      const actLabel = (id: string) => activityLabel(id);

      // Named people: merge all their day segments into one agent when any segment is active.
      const byPerson = new Map<string, Entry[]>();
      const anon: Entry[] = [];
      for (const e of all) {
        if (e.personId) {
          const arr = byPerson.get(e.personId) || [];
          arr.push(e);
          byPerson.set(e.personId, arr);
        } else {
          anon.push(e);
        }
      }

      for (const [personId, entries] of byPerson) {
        const stops: AgentStop[] = entries
          .map((e) => {
            const start = new Date(e.start).getTime();
            const endRaw = new Date(e.end || e.start).getTime();
            const end = Number.isFinite(endRaw) && endRaw > start ? endRaw : start + 60_000;
            return {
              stationId: e.stationId,
              start,
              end,
              activity: e.activity,
              entryId: e.id,
              note: e.note,
            };
          })
          .sort((a, b) => a.start - b.start);
        // Only the current calendar day, and only while a stop is actually active.
        // Otherwise Friday/Sunday visits would fill Saturday, and lunch-to-evening
        // gaps would still show someone in the room.
        const dayKey = (ms: number) =>
          new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
        const today = dayKey(t);
        const dayStops = stops.filter(
          (s) => dayKey(s.start) === today || dayKey(Math.max(s.start, s.end - 1)) === today,
        );
        if (!dayStops.length) continue;

        // Split one calendar day into contiguous visits. A new visit starts when
        // the next stop begins more than ~20 minutes after the running visit's
        // max end (overlapping / back-to-back stays, e.g. desk+practice with the
        // same window, stay in one visit). Each visit gets its own enter/exit
        // door walk via buildRoute(start/end/stops of that visit only).
        const GAP_MS = 20 * 60_000;
        const visits: AgentStop[][] = [];
        let curVisit: AgentStop[] = [];
        let visitMaxEnd = -Infinity;
        for (const s of dayStops) {
          if (curVisit.length && s.start > visitMaxEnd + GAP_MS) {
            visits.push(curVisit);
            curVisit = [];
            visitMaxEnd = -Infinity;
          }
          curVisit.push(s);
          visitMaxEnd = Math.max(visitMaxEnd, s.end);
        }
        if (curVisit.length) visits.push(curVisit);

        // Visible during a short enter pad before the visit and exit pad after it,
        // so the door walk can start at the recorded leave time without eating the stay.
        // Pads are << visit-gap (20 min), so disjoint same-day visits stay split.
        const visit = visits.find((v) => {
          const vs = Math.min(...v.map((s) => s.start));
          const ve = Math.max(...v.map((s) => s.end));
          return t >= vs - DOOR_ENTER_MS && t <= ve + DOOR_EXIT_MS;
        });
        if (!visit) continue;

        const visitStart = Math.min(...visit.map((s) => s.start));
        const visitEnd = Math.max(...visit.map((s) => s.end));
        const cur =
          [...visit].reverse().find((s) => t >= s.start && t <= s.end) ||
          (t < visitStart ? visit[0] : visit[visit.length - 1]);
        const st = stations.find((s) => s.id === cur.stationId);
        const activity = cur.activity;
        const id = `person:${personId}`;
        list.push({
          id,
          entryId: cur.entryId,
          stationId: cur.stationId,
          roomId: st?.roomId || "workshop",
          color: personColor(id, { stationId: cur.stationId, personId, groupId: entries[0]?.groupId }),
          index: 0,
          total: 1,
          label: `${st?.name_zh || cur.stationId} · ${actLabel(activity)}`,
          start: visitStart - DOOR_ENTER_MS,
          end: visitEnd + DOOR_EXIT_MS,
          groupId: entries.find((e) => e.groupId)?.groupId,
          personId,
          activity,
          activityColor: actColor(activity),
          stops: visit,
        });
      }

      for (const e of anon) {
        const visitStart = new Date(e.start).getTime();
        const endRaw = new Date(e.end || e.start).getTime();
        const visitEnd = Number.isFinite(endRaw) && endRaw > visitStart ? endRaw : visitStart + 60_000;
        if (t < visitStart - DOOR_ENTER_MS || t > visitEnd + DOOR_EXIT_MS) continue;
        const n = Math.max(0, Math.min(14, Number(e.people) || 0));
        const st = stations.find((s) => s.id === e.stationId);
        const activity = e.activity;
        for (let i = 0; i < n; i++) {
          const id = `${e.id}#${i}`;
          list.push({
            id,
            entryId: e.id,
            stationId: e.stationId,
            roomId: e.roomId || st?.roomId || "workshop",
            color: personColor(id, { stationId: e.stationId, groupId: e.groupId, personId: e.personId }),
            index: i,
            total: n,
            label: `${st?.name_zh || e.stationId} · ${actLabel(activity)}`,
            start: visitStart - DOOR_ENTER_MS,
            end: visitEnd + DOOR_EXIT_MS,
            groupId: e.groupId,
            personId: e.personId,
            activity,
            activityColor: actColor(activity),
          });
        }
      }

      // Named people used to all sit at index 0 / total 1, so two people at one
      // desk stacked. Spread everyone currently at the same station.
      const byStation = new Map<string, Agent[]>();
      for (const a of list) {
        const arr = byStation.get(a.stationId) || [];
        arr.push(a);
        byStation.set(a.stationId, arr);
      }
      for (const group of byStation.values()) {
        group.sort((a, b) => a.id.localeCompare(b.id));
        const n = group.length;
        group.forEach((a, i) => {
          a.index = i;
          a.total = n;
        });
      }
      return list;
    },
  };
});
