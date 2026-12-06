/** Activity labels + pale field tints. Only 讨论 / 课程 draw washes. */

export type FieldKind = "make" | "talk" | "class" | "machine";

export type FieldMeta = {
  kind: FieldKind;
  id: string;
  label: string;
  legend: string;
  wash: string;
};

/** All four labels for lists. Only talk/class appear in the field legend. */
export const ACTIVITY_KINDS: FieldMeta[] = [
  { kind: "make", id: "prototype", label: "制作", legend: "#E6C7B0", wash: "transparent" },
  { kind: "talk", id: "meeting", label: "讨论", legend: "#B7D0C2", wash: "rgba(126, 168, 148, 0.36)" },
  { kind: "class", id: "class", label: "课程", legend: "#C9B8D8", wash: "rgba(160, 138, 188, 0.34)" },
  { kind: "machine", id: "machine", label: "设备", legend: "#B8C6D4", wash: "transparent" },
];

/** Legend chips: discussion and course fields only. */
export const FIELD_KINDS: FieldMeta[] = ACTIVITY_KINDS.filter((f) => f.kind === "talk" || f.kind === "class");

const BY_KIND = Object.fromEntries(ACTIVITY_KINDS.map((f) => [f.kind, f])) as Record<
  FieldKind,
  FieldMeta
>;

/** Raw activity → four-way label kind. idle/路过 stays unlabeled as transit. */
export function simplifyActivity(raw: string | undefined | null): FieldKind | null {
  const id = String(raw || "");
  if (id === "idle") return null;
  if (id === "meeting" || id === "talk") return "talk";
  if (id === "class") return "class";
  if (id === "machine") return "machine";
  if (id === "prototype" || id === "electronics" || id === "other" || id === "make") return "make";
  return "make";
}

/** Only 讨论 / 课程 get a secluded field. */
export function washKind(raw: string | undefined | null): "talk" | "class" | null {
  const kind = simplifyActivity(raw);
  if (kind === "talk" || kind === "class") return kind;
  return null;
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
