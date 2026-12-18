import type { Event, EventRevision, Organisation, Performance, TicketTier } from "@prisma/client";
import type { Tx } from "../../config/prisma";
import { getSetting } from "../../lib/settings";
import type { Check } from "../approvals/reasons";

const FILM_RATINGS = ["U", "UA", "UA_7", "UA_13", "UA_16", "A"];
const ADULT = ["A", "AGE_18_PLUS", "AGE_21_PLUS"];
const YOUTUBE = /^https:\/\/(www\.)?(youtube\.com\/(watch\?v=|embed\/)|youtu\.be\/)[\w-]{6,}/;
const LINK = /(https?:\/\/|www\.)\S+/i;
const MONTHS_18 = 18 * 30 * 86_400_000;

async function mediaCheck(tx: Tx, orgId: string, id: string | null | undefined, field: string, rule?: { minW: number; minH: number; ratio?: number }): Promise<Check[]> {
  if (!id) return [];
  const m = await tx.media.findUnique({ where: { id } });
  if (!m || m.orgId !== orgId || m.isPrivate) return [{ code: "MEDIA_NOT_FOUND", field, blocking: true, message: "That image was not found" }];
  if (m.status !== "READY") return [{ code: "MEDIA_NOT_READY", field, blocking: true, message: "The image has not finished uploading" }];
  if (rule && m.width && m.height) {
    if (m.width < rule.minW || m.height < rule.minH) {
      return [{ code: "MEDIA_TOO_SMALL", field, blocking: true, message: `Use at least ${rule.minW} x ${rule.minH} pixels` }];
    }
    if (rule.ratio && Math.abs(m.width / m.height - rule.ratio) / rule.ratio > 0.05) {
      return [{ code: "MEDIA_WRONG_SHAPE", field, blocking: true, message: "Posters must be portrait, 2:3" }];
    }
  }
  return [];
}

/** Checks on the content of a revision. */
export async function revisionChecks(tx: Tx, event: Event, rev: EventRevision, org: Organisation): Promise<Check[]> {
  const c: Check[] = [];
  if (org.status !== "APPROVED") c.push({ code: "ORG_NOT_APPROVED", blocking: true, message: "Your organisation must be approved first" });
  if (!rev.title || rev.title.trim().length < 2) c.push({ code: "REQUIRED", field: "title", blocking: true, message: "Add a title" });
  if (!rev.description || rev.description.trim().length < 30) c.push({ code: "TOO_SHORT", field: "description", blocking: true, message: "Write a description of at least 30 characters" });
  if (!rev.languages.length) c.push({ code: "REQUIRED", field: "languages", blocking: true, message: "Add at least one language" });
  if (!rev.posterMediaId) c.push({ code: "REQUIRED", field: "posterMediaId", blocking: true, message: "Add a poster" });
  c.push(...(await mediaCheck(tx, event.orgId, rev.posterMediaId, "posterMediaId", { minW: 600, minH: 900, ratio: 2 / 3 })));
  c.push(...(await mediaCheck(tx, event.orgId, rev.bannerMediaId, "bannerMediaId", { minW: 1600, minH: 600 })));
  for (const [i, id] of rev.galleryMediaIds.entries()) c.push(...(await mediaCheck(tx, event.orgId, id, `galleryMediaIds[${i}]`)));
  if (rev.trailerUrl && !YOUTUBE.test(rev.trailerUrl)) c.push({ code: "TRAILER_NOT_ALLOWED", field: "trailerUrl", blocking: true, message: "Trailers must be YouTube links" });
  if (LINK.test(rev.description ?? "")) c.push({ code: "LINK_IN_DESCRIPTION", field: "description", blocking: true, message: "Remove links from the description" });

  if (event.category === "MOVIE") {
    if (!FILM_RATINGS.includes(rev.ageRating)) c.push({ code: "FILM_CERTIFICATE", field: "ageRating", blocking: true, message: "Films need a CBFC certificate (U, UA, UA 7+, UA 13+, UA 16+ or A)" });
    if (rev.durationMin < 30 || rev.durationMin > 300) c.push({ code: "DURATION", field: "durationMin", blocking: true, message: "A film runs 30 to 300 minutes" });
  } else if (rev.durationMin < 5 || rev.durationMin > 7 * 24 * 60) {
    c.push({ code: "DURATION", field: "durationMin", blocking: true, message: "Enter how long it runs, in minutes" });
  }
  const details = (rev.details ?? {}) as Record<string, unknown>;
  if (event.category === "CONCERT" && !(Array.isArray(details.lineup) && details.lineup.length)) {
    c.push({ code: "REQUIRED", field: "details.lineup", blocking: true, message: "List the artists performing" });
  }

  // Non-blocking: these raise the risk score and so the review priority.
  if (event.category === "KIDS" && ADULT.includes(rev.ageRating)) {
    c.push({ code: "AGE_RATING_MISMATCH", field: "ageRating", blocking: false, weight: 30, message: "An adult rating on a kids' event" });
  }
  const words = await getSetting("checks.blockedWords");
  const text = `${rev.title} ${rev.tagline ?? ""} ${rev.description} ${rev.terms ?? ""}`.toLowerCase();
  const hits = words.filter((w) => text.includes(w));
  if (hits.length) c.push({ code: "PROHIBITED_WORDS", blocking: false, weight: 40, message: `Contains: ${hits.join(", ")}` });
  const dup = await tx.$queryRaw<{ n: bigint }[]>`
    SELECT count(*)::bigint AS n FROM "EventRevision" r JOIN "Event" e ON e.id = r."eventId"
    WHERE e."orgId" = ${event.orgId} AND e.id <> ${event.id}
      AND e.status NOT IN ('CANCELLED','ARCHIVED','REJECTED','DRAFT')
      AND r.id = e."liveRevisionId" AND similarity(r.title, ${rev.title}) > 0.8`;
  if (Number(dup[0]?.n ?? 0) > 0) c.push({ code: "POSSIBLE_DUPLICATE", blocking: false, weight: 30, message: "You already list an event with a very similar title" });
  if (org.trustTier === "NEW") c.push({ code: "NEW_ORGANISER", blocking: false, weight: 10, message: "First events from a new organiser" });
  return c;
}

type PerfWithTiers = Performance & { tiers: TicketTier[] };

/** Checks on showtimes being submitted. */
export async function performanceChecks(tx: Tx, orgId: string, perfs: PerfWithTiers[]): Promise<Check[]> {
  const c: Check[] = [];
  const now = Date.now();
  const band = await getSetting("checks.priceBandMaxMinor");
  if (!perfs.length) c.push({ code: "NO_PERFORMANCES", field: "performances", blocking: true, message: "Add at least one showtime" });
  for (const [i, p] of perfs.entries()) {
    const f = `performances[${i}]`;
    const venue = await tx.venue.findUnique({ where: { id: p.venueId } });
    if (!venue || venue.orgId !== orgId) { c.push({ code: "VENUE_NOT_FOUND", field: `${f}.venueId`, blocking: true, message: "Unknown venue" }); continue; }
    if (venue.status !== "APPROVED") c.push({ code: "VENUE_NOT_APPROVED", field: `${f}.venueId`, blocking: true, message: `${venue.name} is not approved yet` });
    if (p.startsAt.getTime() <= now) c.push({ code: "IN_THE_PAST", field: `${f}.startsAt`, blocking: true, message: "This showtime has already started" });
    if (p.startsAt.getTime() - now > MONTHS_18) c.push({ code: "TOO_FAR_AHEAD", field: `${f}.startsAt`, blocking: true, message: "List events at most 18 months ahead" });
    if (p.inventoryMode === "SEATED") {
      const map = p.seatMapId ? await tx.seatMap.findUnique({ where: { id: p.seatMapId } }) : null;
      if (!map || map.hallId !== p.hallId) c.push({ code: "SEAT_MAP_NOT_FOUND", field: `${f}.seatMapId`, blocking: true, message: "Choose this hall's seat map" });
      else if (map.status !== "APPROVED") c.push({ code: "SEAT_MAP_NOT_APPROVED", field: `${f}.seatMapId`, blocking: true, message: "The seat map is not approved yet" });
    } else if (p.capacity > venue.capacity) {
      c.push({ code: "CAPACITY_EXCEEDS_VENUE", field: `${f}.capacity`, blocking: true, message: `More tickets than ${venue.name} holds (${venue.capacity})` });
    }
    if (p.hallId) {
      const clash = await tx.performance.findFirst({
        where: {
          hallId: p.hallId, id: { not: p.id }, status: { notIn: ["CANCELLED", "DRAFT"] },
          startsAt: { lt: p.endsAt }, endsAt: { gt: p.startsAt },
        },
      });
      const clashInBatch = perfs.some((q, j) => j !== i && q.hallId === p.hallId && q.startsAt < p.endsAt && q.endsAt > p.startsAt);
      if (clash || clashInBatch) c.push({ code: "OVERLAP", field: `${f}.startsAt`, blocking: true, message: "Another showtime uses this hall at that time" });
    }
    if (!p.tiers.length) c.push({ code: "NO_TIERS", field: `${f}.tiers`, blocking: true, message: "Add at least one ticket type" });
    for (const t of p.tiers) {
      if (t.priceMinor > band) c.push({ code: "PRICE_BAND_HIGH", field: `${f}.tiers`, blocking: false, weight: 20, message: `${t.name} costs more than usual for this category` });
      if (t.priceMinor === 0) c.push({ code: "FREE_TIER", field: `${f}.tiers`, blocking: false, weight: 10, message: `${t.name} is free` });
    }
  }
  return c;
}
