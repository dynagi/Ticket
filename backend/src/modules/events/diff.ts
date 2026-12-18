import type { EventRevision } from "@prisma/client";

export const CONTENT_FIELDS = [
  "title", "tagline", "description", "languages", "genres", "tags", "ageRating", "durationMin",
  "posterMediaId", "bannerMediaId", "galleryMediaIds", "trailerUrl", "cast", "crew", "terms", "details",
] as const;
export type ContentField = (typeof CONTENT_FIELDS)[number];

const MINOR: ContentField[] = ["tags", "galleryMediaIds"];
const LINK = /(https?:\/\/|www\.)/gi;

export interface FieldChange { field: ContentField; before: unknown; after: unknown; material: boolean }

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Share of the text that changed, from the common prefix and suffix (cheap, and enough for small edits). */
export function changedShare(a: string, b: string) {
  if (a === b) return 0;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return Math.max(a.length - p - s, b.length - p - s) / Math.max(a.length, b.length, 1);
}

/**
 * Compares a working revision with the live one. A change is material (needs a person to review it)
 * unless it is a tag or gallery change, or a description edit under 5% that adds no links.
 */
export function diffRevisions(live: Partial<EventRevision> | null, next: Partial<EventRevision>) {
  if (!live) return { changes: [] as FieldChange[], material: true };
  const changes: FieldChange[] = [];
  for (const f of CONTENT_FIELDS) {
    const before = live[f as keyof EventRevision];
    const after = next[f as keyof EventRevision];
    if (same(before, after)) continue;
    let material = !MINOR.includes(f);
    if (f === "description") {
      const a = String(before ?? "");
      const b = String(after ?? "");
      const newLinks = (b.match(LINK)?.length ?? 0) > (a.match(LINK)?.length ?? 0);
      material = newLinks || changedShare(a, b) >= 0.05;
    }
    changes.push({ field: f, before, after, material });
  }
  return { changes, material: changes.some((c) => c.material) };
}
