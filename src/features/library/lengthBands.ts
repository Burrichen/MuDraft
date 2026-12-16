/** The "Album length" filter choices. Bounds are whole minutes: at least `min`, under `max`. */
export interface LengthBand {
  id: string;
  label: string;
  min?: number;
  max?: number;
  /** Albums with no known track length. */
  unknown?: boolean;
}

export const LENGTH_BANDS: readonly LengthBand[] = [
  { id: "under30", label: "Under 30 min", max: 30 },
  { id: "30-45", label: "30–45 min", min: 30, max: 45 },
  { id: "45-60", label: "45–60 min", min: 45, max: 60 },
  { id: "60-80", label: "60–80 min", min: 60, max: 80 },
  { id: "over80", label: "Over 80 min", min: 80 },
  { id: "unknown", label: "Length unknown", unknown: true },
];

/** A band for a URL value; anything unrecognised means no length filter. */
export function lengthBand(id: string | null): LengthBand | undefined {
  return LENGTH_BANDS.find((b) => b.id === id);
}
