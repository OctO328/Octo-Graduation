import { useState, type CSSProperties } from "react";
import planUrl from "../assets/labs-plan.svg";
import { polyBox } from "../geo";
import { useStore } from "../store";
import type { Station } from "../types";
import { AgentLayer } from "./AgentLayer";

function polyPoints(poly: number[][]) {
  return poly.map((p) => `${p[0] * 3600},${p[1] * 1720}`).join(" ");
}

function popupStyle(st: Station): CSSProperties {
  const b = polyBox(st.poly);
  const cx = b.left + b.width / 2;
  const placeBelow = b.top < 0.36;
  const edge = cx < 0.24 ? "left" : cx > 0.72 ? "right" : "center";
  const left = edge === "left" ? b.left : edge === "right" ? b.left + b.width : cx;
  const shift = edge === "left" ? "0" : edge === "right" ? "-100%" : "-50%";
  return {
    left: `${left * 100}%`,
    top: placeBelow ? `${(b.top + b.height) * 100}%` : `${b.top * 100}%`,
    transform: placeBelow ? `translate(${shift}, 8px)` : `translate(${shift}, calc(-100% - 8px))`,
  };
}

export function MapView() {
  const meta = useStore((s) => s.meta);
  const setSelected = useStore((s) => s.setSelectedStation);
  const [tipId, setTipId] = useState<string | null>(null);

  const tip = meta.stations.find((st) => st.id === tipId) ?? null;

  return (
    <div className="map-stage">
      <img className="map-img" src={planUrl} alt="实验室平面线稿" draggable={false} />
      <svg className="station-layer" viewBox="0 0 3600 1720" preserveAspectRatio="none" pointerEvents="none">
        {meta.stations.map((st) => (
          <polygon
            key={st.id}
            className={"station-poly" + (st.kind === "circulation" ? " circulation" : "")}
            points={polyPoints(st.poly)}
            fill="transparent"
            stroke="none"
            onMouseEnter={() => setTipId(st.id)}
            onMouseLeave={() => setTipId((cur) => (cur === st.id ? null : cur))}
            onFocus={() => setTipId(st.id)}
            onBlur={() => setTipId((cur) => (cur === st.id ? null : cur))}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSelected(st.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelected(st.id);
              }
            }}
            role="button"
            tabIndex={0}
            pointerEvents="all"
            aria-label={st.note_zh ? `${st.name_zh}。${st.note_zh}` : st.name_zh}
          />
        ))}
      </svg>
      <AgentLayer />
      {tip ? (
        <div className="map-pop" style={popupStyle(tip)} role="tooltip">
          <p className="map-pop-name">{tip.name_zh}</p>
          {tip.note_zh ? <p className="map-pop-note">{tip.note_zh}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
