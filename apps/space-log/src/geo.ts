import type { Station } from "./types";

export function polyBox(poly: number[][]) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

export function stationCenter(st: Station) {
  const b = polyBox(st.poly);
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
}

export function slotInStation(st: Station, index: number, total: number) {
  const b = polyBox(st.poly);
  const cols = Math.ceil(Math.sqrt(Math.max(total, 1)));
  const rows = Math.ceil(total / cols);
  const c = index % cols;
  const r = Math.floor(index / cols);
  const padX = b.width * 0.2;
  const padY = b.height * 0.22;
  const x =
    b.left +
    padX +
    (cols <= 1 ? b.width / 2 - padX : (c / Math.max(cols - 1, 1)) * (b.width - 2 * padX));
  const y =
    b.top +
    padY +
    (rows <= 1 ? b.height / 2 - padY : (r / Math.max(rows - 1, 1)) * (b.height - 2 * padY));
  return { x, y };
}

/** Door / circulation station used when agents walk in or out. */
export function doorId(roomId: string) {
  if (roomId === "site" || roomId === "electronic-lab") return "el-door";
  return "ap-door";
}

export function normalizeRoomId(roomId?: string) {
  if (!roomId) return "workshop";
  if (roomId === "advanced-prototyping" || roomId === "electronic-lab") return "workshop";
  return roomId;
}
