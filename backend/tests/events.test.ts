import { beforeEach, describe, expect, it } from "vitest";
import { api, approvedOrganisation, decide, makeUser, png, prisma, resetDb, upload, type TestUser } from "./helpers";
import { performanceSales, publishDue } from "../src/jobs/jobs";

const DAY = 86_400_000;
const at = (days: number, hour = 19) => { const d = new Date(Date.now() + days * DAY); d.setUTCHours(hour - 5, 30, 0, 0); return d; };

function layout(rows = 5, perRow = 12) {
  return {
    rows: Array.from({ length: rows }, (_, r) => ({
      label: String.fromCharCode(65 + r),
      y: r,
      seats: Array.from({ length: perRow }, (_, s) => ({
        key: `${String.fromCharCode(65 + r)}${s + 1}`,
        label: String(s + 1),
        x: s,
        zone: r < 2 ? "PREMIUM" : "CLASSIC",
        kind: r === rows - 1 && s === 0 ? "WHEELCHAIR" : "STANDARD",
      })),
    })),
  };
}

/** An approved organisation with an approved venue, hall and seat map. */
async function stage(trust?: "VERIFIED" | "TRUSTED") {
  const owner = await makeUser();
  const reviewer = await makeUser({ admin: "REVIEWER" });
  const orgId = await approvedOrganisation(owner, reviewer);
  if (trust) await prisma.organisation.update({ where: { id: orgId }, data: { trustTier: trust } });
  const v = await api().post(`/api/v1/organisations/${orgId}/venues`).set(owner.auth).send({
    name: "Skyline Arena", kind: "AUDITORIUM", addressLine: "Plot 4, Worli", cityId: "mumbai", postcode: "400018", lat: 19.01, lng: 72.82, capacity: 2000, amenities: ["Parking"],
  });
  expect(v.status).toBe(201);
  const venueId = v.body.data.venue.id;
  const vs = await api().post(`/api/v1/venues/${venueId}/submit`).set(owner.auth);
  expect(vs.status).toBe(202);
  expect((await decide(reviewer, vs.body.data.approvalRequestId, "APPROVE")).status).toBe(200);
  const h = await api().post(`/api/v1/venues/${venueId}/halls`).set(owner.auth).send({ name: "Main Hall", formats: ["LIVE"] });
  const hallId = h.body.data.hall.id;
  const m = await api().post(`/api/v1/halls/${hallId}/seat-maps`).set(owner.auth).send({ layout: layout() });
  expect(m.status).toBe(201);
  const seatMapId = m.body.data.seatMap.id;
  expect(m.body.data.seatMap).toMatchObject({ totalSeats: 60, zones: ["CLASSIC", "PREMIUM"] });
  const ms = await api().post(`/api/v1/seat-maps/${seatMapId}/submit`).set(owner.auth);
  expect(ms.status).toBe(202);
  expect((await decide(reviewer, ms.body.data.approvalRequestId, "APPROVE")).status).toBe(200);
  return { owner, reviewer, orgId, venueId, hallId, seatMapId };
}

async function draftConcert(s: Awaited<ReturnType<typeof stage>>, extra: Record<string, unknown> = {}) {
  const poster = await upload(s.owner, s.orgId, "POSTER", png(1000, 1500), "image/png");
  const e = await api().post(`/api/v1/organisations/${s.orgId}/events`).set(s.owner.auth).send({
    category: "CONCERT",
    ...extra,
    revision: {
      title: "Prateek Kuhad Live in Mumbai",
      description: "An evening of songs from cold/mess and The Way That Lovers Do, with a full band.",
      languages: ["English", "Hindi"], genres: ["Indie"], ageRating: "ALL_AGES", durationMin: 120,
      posterMediaId: poster, trailerUrl: "https://www.youtube.com/watch?v=abcdefgh123",
      details: { lineup: ["Prateek Kuhad"] },
    },
  });
  expect(e.status).toBe(201);
  const eventId = e.body.data.event.id;
  const p = await api().post(`/api/v1/events/${eventId}/performances`).set(s.owner.auth).send({
    items: [{
      venueId: s.venueId, hallId: s.hallId, seatMapId: s.seatMapId, inventoryMode: "SEATED",
      startsAt: at(20), endsAt: new Date(at(20).getTime() + 2.5 * 3_600_000), salesStartAt: new Date(Date.now() - 60_000), salesEndAt: at(20),
      tiers: [{ name: "Premium", zone: "PREMIUM", priceMinor: 349_900 }, { name: "Classic", zone: "CLASSIC", priceMinor: 199_900 }],
    }],
  });
  expect(p.status).toBe(201);
  return { eventId, revisionId: e.body.data.revision.id as string, poster, performanceId: p.body.data.performances[0].id as string };
}

describe("events, revisions and showtimes", () => {
  beforeEach(resetDb);

  it("publishes a new event only after approval, then opens sales", async () => {
    const s = await stage();
    const { eventId, revisionId, performanceId } = await draftConcert(s);
    const perf = await prisma.performance.findUniqueOrThrow({ where: { id: performanceId }, include: { tiers: true } });
    expect(perf.capacity).toBe(60);
    expect(perf.tiers.map((t) => [t.name, t.quantity])).toEqual([["Premium", 24], ["Classic", 36]]);

    const sub = await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(s.owner.auth);
    expect(sub.status).toBe(202);
    expect(sub.body.data.autoApproved).toBe(false);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("IN_REVIEW");

    // The reviewer sees the snapshot with its showtimes and the automated checks.
    const ws = await api().get(`/api/v1/admin/approvals/${sub.body.data.approvalRequestId}`).set(s.reviewer.auth);
    expect(ws.body.data.approval.snapshot.performances).toHaveLength(1);
    expect(ws.body.data.approval.autoChecks.map((c: { code: string }) => c.code)).toContain("NEW_ORGANISER");

    expect((await decide(s.reviewer, sub.body.data.approvalRequestId, "APPROVE")).status).toBe(200);
    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(event).toMatchObject({ status: "PUBLISHED", liveRevisionId: revisionId });
    expect((await prisma.performance.findUniqueOrThrow({ where: { id: performanceId } })).status).toBe("SCHEDULED");

    const r = await performanceSales();
    expect(r.opened).toBe(1);
    expect(await prisma.performanceSeat.count({ where: { performanceId } })).toBe(60);
    expect((await prisma.performance.findUniqueOrThrow({ where: { id: performanceId } })).status).toBe("ON_SALE");
  });

  it("refuses submissions with blocking problems and lists them", async () => {
    const s = await stage();
    const small = await upload(s.owner, s.orgId, "POSTER", png(300, 450), "image/png");
    const e = await api().post(`/api/v1/organisations/${s.orgId}/events`).set(s.owner.auth).send({
      category: "CONCERT",
      revision: { title: "Untitled", description: "Short. Tickets at www.example.com", languages: [], ageRating: "ALL_AGES", durationMin: 60, posterMediaId: small, trailerUrl: "https://vimeo.com/123456" },
    });
    const sub = await api().post(`/api/v1/events/${e.body.data.event.id}/revisions/${e.body.data.revision.id}/submit`).set(s.owner.auth);
    expect(sub.status).toBe(422);
    const codes = sub.body.error.details.map((d: { code: string }) => d.code);
    expect(codes).toEqual(expect.arrayContaining(["MEDIA_TOO_SMALL", "TRAILER_NOT_ALLOWED", "LINK_IN_DESCRIPTION", "NO_PERFORMANCES", "REQUIRED"]));
  });

  it("validates showtimes against the seat map and the hall's schedule", async () => {
    const s = await stage();
    const { eventId } = await draftConcert(s);
    const base = {
      venueId: s.venueId, hallId: s.hallId, seatMapId: s.seatMapId, inventoryMode: "SEATED",
      startsAt: at(30), endsAt: new Date(at(30).getTime() + 7_200_000), salesStartAt: new Date(), salesEndAt: at(30),
    };
    const missingZone = await api().post(`/api/v1/events/${eventId}/performances`).set(s.owner.auth).send({ items: [{ ...base, tiers: [{ name: "Premium", zone: "PREMIUM", priceMinor: 1000 }] }] });
    expect(missingZone.body.error.code).toBe("ZONE_WITHOUT_TIER");
    const badDates = await api().post(`/api/v1/events/${eventId}/performances`).set(s.owner.auth).send({ items: [{ ...base, salesEndAt: new Date(at(30).getTime() + 60_000), tiers: [{ name: "P", zone: "PREMIUM", priceMinor: 1 }, { name: "C", zone: "CLASSIC", priceMinor: 1 }] }] });
    expect(badDates.body.error.code).toBe("DATE_INVALID");
  });

  it("keeps the live version on sale while a material change is reviewed", async () => {
    const s = await stage();
    const { eventId, revisionId } = await draftConcert(s);
    const sub = await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(s.owner.auth);
    await decide(s.reviewer, sub.body.data.approvalRequestId, "APPROVE");

    const rev2 = await api().post(`/api/v1/events/${eventId}/revisions`).set(s.owner.auth);
    expect(rev2.status).toBe(201);
    expect((await api().post(`/api/v1/events/${eventId}/revisions`).set(s.owner.auth)).body.error.code).toBe("REVISION_IN_PROGRESS");
    const r2 = rev2.body.data.revision.id;
    await api().patch(`/api/v1/events/${eventId}/revisions/${r2}`).set(s.owner.auth).send({ title: "Prateek Kuhad: The Way That Lovers Do Tour" });
    const diff = await api().get(`/api/v1/events/${eventId}/revisions/${r2}/diff`).set(s.owner.auth);
    expect(diff.body.data).toMatchObject({ material: true, changes: [{ field: "title", material: true }] });

    const sub2 = await api().post(`/api/v1/events/${eventId}/revisions/${r2}/submit`).set(s.owner.auth);
    expect(sub2.body.data.autoApproved).toBe(false);
    // Still live with the old title while in review.
    const live = await prisma.event.findUniqueOrThrow({ where: { id: eventId }, include: { liveRevision: true } });
    expect(live.status).toBe("PUBLISHED");
    expect(live.liveRevision!.title).toBe("Prateek Kuhad Live in Mumbai");

    await decide(s.reviewer, sub2.body.data.approvalRequestId, "APPROVE");
    const after = await prisma.event.findUniqueOrThrow({ where: { id: eventId }, include: { liveRevision: true } });
    expect(after.liveRevision!.title).toBe("Prateek Kuhad: The Way That Lovers Do Tour");
    expect((await prisma.eventRevision.findUniqueOrThrow({ where: { id: revisionId } })).status).toBe("SUPERSEDED");
  });

  it("approves minor edits automatically for verified organisers, never for new ones", async () => {
    for (const [trust, expected] of [["VERIFIED", true], [undefined, false]] as const) {
      await resetDb();
      const s = await stage(trust);
      const { eventId, revisionId } = await draftConcert(s);
      const sub = await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(s.owner.auth);
      await decide(s.reviewer, sub.body.data.approvalRequestId, "APPROVE");
      const r2 = (await api().post(`/api/v1/events/${eventId}/revisions`).set(s.owner.auth)).body.data.revision.id;
      await api().patch(`/api/v1/events/${eventId}/revisions/${r2}`).set(s.owner.auth).send({ tags: ["live music", "indie"] });
      const sub2 = await api().post(`/api/v1/events/${eventId}/revisions/${r2}/submit`).set(s.owner.auth);
      expect(sub2.body.data.autoApproved).toBe(expected);
      if (expected) {
        const d = await prisma.approvalDecision.findFirstOrThrow({ where: { requestId: sub2.body.data.approvalRequestId } });
        expect(d.reviewerId).toBe("system-auto-approver");
        expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).liveRevisionId).toBe(r2);
      }
    }
  });

  it("holds an approved event until its publish time", async () => {
    const s = await stage();
    const { eventId, revisionId } = await draftConcert(s, { publishAt: new Date(Date.now() + 3_600_000) });
    const sub = await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(s.owner.auth);
    await decide(s.reviewer, sub.body.data.approvalRequestId, "APPROVE");
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("APPROVED");
    expect(await publishDue()).toBe(0);
    await prisma.event.update({ where: { id: eventId }, data: { publishAt: new Date(Date.now() - 1000) } });
    expect(await publishDue()).toBe(1);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("PUBLISHED");
  });

  it("sends a rejected first submission back, with its showtimes, to draft", async () => {
    const s = await stage();
    const { eventId, revisionId, performanceId } = await draftConcert(s);
    const sub = await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(s.owner.auth);
    const r = await decide(s.reviewer, sub.body.data.approvalRequestId, "REJECT", { reasonCodes: ["RIGHTS_NOT_SHOWN"], note: "Show you have the artist's agreement." });
    expect(r.status).toBe(200);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("REJECTED");
    expect((await prisma.performance.findUniqueOrThrow({ where: { id: performanceId } })).status).toBe("DRAFT");
  });

  it("cancels only after approval, and restores the event if the request is turned down", async () => {
    const s = await stage();
    const { eventId, revisionId, performanceId } = await draftConcert(s);
    const sub = await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(s.owner.auth);
    await decide(s.reviewer, sub.body.data.approvalRequestId, "APPROVE");

    const c1 = await api().post(`/api/v1/events/${eventId}/cancel-request`).set(s.owner.auth).send({ reason: "The artist is unwell and the tour is postponed." });
    expect(c1.status).toBe(202);
    const req1 = await prisma.approvalRequest.findUniqueOrThrow({ where: { id: c1.body.data.approvalRequestId } });
    expect(req1.priority).toBe("URGENT");
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("CANCELLATION_REQUESTED");
    await decide(s.reviewer, req1.id, "REJECT", { reasonCodes: ["OTHER"], note: "Move the date instead." });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("PUBLISHED");

    const c2 = await api().post(`/api/v1/events/${eventId}/cancel-request`).set(s.owner.auth).send({ reason: "The artist is unwell and the tour is cancelled." });
    await decide(s.reviewer, c2.body.data.approvalRequestId, "APPROVE");
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).status).toBe("CANCELLED");
    expect((await prisma.performance.findUniqueOrThrow({ where: { id: performanceId } })).status).toBe("CANCELLED");
  });

  it("applies the organiser role matrix to events", async () => {
    const s = await stage();
    const editor: TestUser = await makeUser();
    const outsider = await makeUser();
    const inv = await api().post(`/api/v1/organisations/${s.orgId}/invites`).set(s.owner.auth).send({ email: editor.email, role: "EDITOR" });
    await api().post(`/api/v1/invites/${inv.body.data.invite.token}/accept`).set(editor.auth);
    const { eventId, revisionId } = await draftConcert(s);
    expect((await api().patch(`/api/v1/events/${eventId}/revisions/${revisionId}`).set(editor.auth).send({ tagline: "One night only" })).status).toBe(200);
    expect((await api().post(`/api/v1/events/${eventId}/revisions/${revisionId}/submit`).set(editor.auth)).status).toBe(403);
    expect((await api().post(`/api/v1/events/${eventId}/cancel-request`).set(editor.auth).send({ reason: "no reason given here" })).status).toBe(403);
    expect((await api().get(`/api/v1/events/${eventId}`).set(outsider.auth)).status).toBe(404);
  });

  it("puts overlapping showtimes in one hall out of reach of the database", async () => {
    const s = await stage();
    const a = await draftConcert(s);
    const sub = await api().post(`/api/v1/events/${a.eventId}/revisions/${a.revisionId}/submit`).set(s.owner.auth);
    await decide(s.reviewer, sub.body.data.approvalRequestId, "APPROVE");
    const b = await draftConcert(s); // same hall, same time
    const sub2 = await api().post(`/api/v1/events/${b.eventId}/revisions/${b.revisionId}/submit`).set(s.owner.auth);
    expect(sub2.status).toBe(422);
    expect(sub2.body.error.details.map((d: { code: string }) => d.code)).toContain("OVERLAP");
    // Even bypassing the API, the exclusion constraint refuses it.
    await expect(prisma.performance.update({ where: { id: b.performanceId }, data: { status: "SCHEDULED" } })).rejects.toThrow(/perf_no_overlap|exclusion/i);
  });
});
