import planUrl from "../assets/labs-plan.svg";
import { polyBox } from "../geo";
import { useStore } from "../store";
import { AgentLayer } from "./AgentLayer";

export function MapView() {
  const meta = useStore((s) => s.meta);
  const selected = useStore((s) => s.selectedStation);
  const setSelected = useStore((s) => s.setSelectedStation);
  const active = useStore((s) => s.activeEntries);
  const entries = active();

  const counts: Record<string, number> = {};
  for (const e of entries) {
    counts[e.stationId] = (counts[e.stationId] || 0) + (Number(e.people) || 0);
  }

  return (
    <div className="map-stage">
      <img className="map-img" src={planUrl} alt="实验室平面线稿" draggable={false} />
      <div className="overlay">
        {meta.stations.map((st) => {
          const b = polyBox(st.poly);
          const n = counts[st.id] || 0;
          return (
            <button
              key={st.id}
              type="button"
              className={
                "station" +
                (st.kind === "circulation" ? " circulation" : "") +
                (selected === st.id ? " active" : "")
              }
              style={{
                left: `${b.left * 100}%`,
                top: `${b.top * 100}%`,
                width: `${b.width * 100}%`,
                height: `${b.height * 100}%`,
              }}
              onClick={() => setSelected(st.id)}
              aria-label={st.note_zh ? `${st.name_zh}。${st.note_zh}` : st.name_zh}
              title={st.name_zh}
            >
              {n > 0 && <span className="badge">{n}</span>}
            </button>
          );
        })}
      </div>
      <AgentLayer />
    </div>
  );
}
