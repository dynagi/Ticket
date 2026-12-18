import { z } from "zod";
import type { Check } from "../approvals/reasons";

// Seat map layout: rows of seats with positions, kinds and price zones.
export const layoutSchema = z.object({
  rows: z.array(z.object({
    label: z.string().min(1).max(8),
    y: z.number(),
    seats: z.array(z.object({
      key: z.string().min(1).max(16),
      label: z.string().min(1).max(8),
      x: z.number(),
      kind: z.enum(["STANDARD", "RECLINER", "WHEELCHAIR", "COMPANION", "BLOCKED"]).default("STANDARD"),
      zone: z.string().min(1).max(32),
    })).min(1).max(200),
  })).min(1).max(200),
  stage: z.object({ x: z.number(), y: z.number(), width: z.number().positive(), label: z.string().max(40).optional() }).optional(),
  aisles: z.array(z.object({ afterSeat: z.number().int(), rows: z.array(z.string()).optional() })).optional(),
}).strict();

export type Layout = z.infer<typeof layoutSchema>;

export function summarise(layout: Layout) {
  const keys = new Set<string>();
  const dupes: string[] = [];
  const zones = new Set<string>();
  let total = 0;
  let accessible = 0;
  for (const row of layout.rows) {
    for (const s of row.seats) {
      if (keys.has(s.key)) dupes.push(s.key);
      keys.add(s.key);
      if (s.kind === "BLOCKED") continue;
      total++;
      zones.add(s.zone);
      if (s.kind === "WHEELCHAIR") accessible++;
    }
  }
  return { totalSeats: total, zones: [...zones].sort(), duplicates: dupes, accessible };
}

export function layoutChecks(layout: Layout, venueCapacity: number): Check[] {
  const s = summarise(layout);
  const checks: Check[] = [];
  if (s.duplicates.length) checks.push({ code: "DUPLICATE_SEAT_KEYS", field: "layout", blocking: true, message: `Seat keys must be unique: ${s.duplicates.slice(0, 5).join(", ")}` });
  if (!s.totalSeats) checks.push({ code: "NO_SEATS", field: "layout", blocking: true, message: "The layout has no sellable seats" });
  if (s.totalSeats > venueCapacity) checks.push({ code: "CAPACITY_EXCEEDS_VENUE", field: "layout", blocking: true, message: `${s.totalSeats} seats is more than the venue capacity of ${venueCapacity}` });
  if (s.totalSeats >= 50 && !s.accessible) checks.push({ code: "NO_ACCESSIBLE_SEATS", field: "layout", blocking: false, weight: 20, message: "There are no wheelchair spaces" });
  return checks;
}
