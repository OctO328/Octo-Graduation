import planUrl from "../assets/labs-plan.svg";
import { polyBox } from "../geo";
import { useStore } from "../store";
import { AgentLayer } from "./AgentLayer";

function polyPoints(poly: number[][]) {
  return poly.map((p) => `${p[0]},${p[1]}`).join(" ");
}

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
      <svg className="station-layer" viewBox="0 0 1 1" preserveAspectRatio="none">
        {meta.stations.map((st) => (
          <polygon
            key={st.id}
            className={
              "station-poly" +
              (st.kind === "circulation" ? " circulation" : "") +
              (selected === st.id ? " active" : "")
            }
            points={polyPoints(st.poly)}
            onClick={() => setSelected(st.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelected(st.id);
              }
            }}
            role="button"
            tabIndex={0}
            aria-label={st.note_zh ? `${st.name_zh}。${st.note_zh}` : st.name_zh}
          >
            <title>{st.name_zh}</title>
          </polygon>
        ))}
      </svg>
      <div className="overlay">
        {meta.stations.map((st) => {
          const n = counts[st.id] || 0;
          if (n <= 0) return null;
          const b = polyBox(st.poly);
          return (
            <span
              key={st.id}
              className="badge"
              style={{
                left: `${(b.left + b.width) * 100}%`,
                top: `${b.top * 100}%`,
                transform: "translate(-100%, 0)",
                marginTop: 2,
              }}
            >
              {n}
            </span>
          );
        })}
      </div>
      <AgentLayer />
    </div>
  );
}
