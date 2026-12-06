/** Four-way activity taxonomy + pale field tints for regional washes. */

export type FieldKind = "make" | "talk" | "class" | "machine";

export type FieldMeta = {
  kind: FieldKind;
  /** Canonical activity id stored / shown in legend */
  id: string;
  label: string;
  /** Solid swatch for legend chips */
  legend: string;
  /** Fill used under agent clusters */
  wash: string;
  /** Relative visual weight: talk/class stronger, make/machine quieter */
  strength: number;
};

export const FIELD_KINDS: FieldMeta[] = [
  {
    kind: "make",
    id: "prototype",
    label: "制作",
    legend: "#E6C7B0",
    wash: "rgba(214, 168, 138, 0.22)",
    strength: 0.7,
  },
  {
    kind: "talk",
    id: "meeting",
    label: "讨论",
    legend: "#B7D0C2",
    wash: "rgba(126, 168, 148, 0.34)",
    strength: 1,
  },
  {
    kind: "class",
    id: "class",
    label: "课程",
    legend: "#C9B8D8",
    wash: "rgba(160, 138, 188, 0.32)",
    strength: 1,
  },
  {
    kind: "machine",
    id: "machine",
    label: "设备",
    legend: "#B8C6D4",
    wash: "rgba(140, 164, 186, 0.24)",
    strength: 0.75,
  },
];

const BY_KIND = Object.fromEntries(FIELD_KINDS.map((f) => [f.kind, f])) as Record<
  FieldKind,
  FieldMeta
>;

/** Map raw entry activity → field kind. idle/路过 → null (no secluded field). */
export function simplifyActivity(raw: string | undefined | null): FieldKind | null {
  const id = String(raw || "");
  if (id === "idle") return null;
  if (id === "meeting") return "talk";
  if (id === "class") return "class";
  if (id === "machine") return "machine";
  // prototype, electronics, other → 制作
  if (id === "prototype" || id === "electronics" || id === "other" || id === "make") return "make";
  if (id === "talk") return "talk";
  return "make";
}

export function fieldMeta(kind: FieldKind | null): FieldMeta | null {
  if (!kind) return null;
  return BY_KIND[kind] || null;
}

export function activityLabel(raw: string | undefined | null): string {
  const kind = simplifyActivity(raw);
  if (!kind) return "路过";
  return BY_KIND[kind].label;
}

export function activityLegendColor(raw: string | undefined | null): string {
  const kind = simplifyActivity(raw);
  if (!kind) return "#C9B8AE";
  return BY_KIND[kind].legend;
}
