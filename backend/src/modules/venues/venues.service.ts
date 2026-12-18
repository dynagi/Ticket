import type { Prisma, Venue } from "@prisma/client";
import prisma from "../../config/prisma";
import { audit, type Actor } from "../../lib/audit";
import { conflict, invalidTransition, unprocessable } from "../../lib/errors";
import { slugify } from "../../lib/slug";
import { openRequest, registerEffects, withdraw } from "../approvals/engine";
import type { Check } from "../approvals/reasons";
import { layoutChecks, summarise, type Layout } from "./layout";

const editable = (s: string) => s === "DRAFT" || s === "CHANGES_REQUESTED";

export async function createVenue(orgId: string, data: Omit<Prisma.VenueUncheckedCreateInput, "orgId" | "slug">, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const base = slugify(data.name);
    const taken = await tx.venue.count({ where: { orgId, slug: { startsWith: base } } });
    const venue = await tx.venue.create({ data: { ...data, orgId, slug: taken ? `${base}-${taken + 1}` : base } });
    await audit(tx, actor, { action: "venue.created", subjectType: "Venue", subjectId: venue.id, orgId, after: venue });
    return venue;
  });
}

export async function updateVenue(venue: Venue, version: number, patch: Partial<Venue>, actor: Actor) {
  if (venue.version !== version) throw conflict("VERSION_CONFLICT", "Someone else changed this; reload it", { version: venue.version });
  if (venue.status === "PENDING_REVIEW") throw conflict("ALREADY_UNDER_REVIEW", "Withdraw the submission before editing");
  const always = ["name", "amenities"];
  const touched = Object.keys(patch).filter((k) => !always.includes(k));
  if (!editable(venue.status) && touched.length) {
    throw conflict("VENUE_LOCKED", `An approved venue's ${touched.join(", ")} cannot change. Contact AURA support.`);
  }
  const next = await prisma.venue.update({ where: { id: venue.id }, data: { ...patch, version: { increment: 1 } } });
  await audit(prisma, actor, { action: "venue.updated", subjectType: "Venue", subjectId: venue.id, orgId: venue.orgId, before: venue, after: next });
  return next;
}

export async function submitVenue(venueId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const venue = await tx.venue.findUniqueOrThrow({ where: { id: venueId }, include: { org: true, halls: true } });
    if (!editable(venue.status)) throw invalidTransition(venue.status, "submit");
    const checks: Check[] = [];
    if (venue.org.status !== "APPROVED") checks.push({ code: "ORG_NOT_APPROVED", blocking: true, message: "Your organisation must be approved first" });
    if (venue.lat < 6 || venue.lat > 37.6 || venue.lng < 68 || venue.lng > 97.5) checks.push({ code: "LOCATION_OUTSIDE_INDIA", field: "lat", blocking: true, message: "The map pin is outside India" });
    if (venue.capacity > 200_000) checks.push({ code: "CAPACITY_IMPLAUSIBLE", field: "capacity", blocking: true, message: "Capacity looks wrong" });
    const licence = await tx.kycDocument.count({ where: { orgId: venue.orgId, type: "VENUE_LICENCE", status: { not: "REJECTED" } } });
    if (!licence) checks.push({ code: "NO_VENUE_LICENCE", blocking: false, weight: 20, message: "No venue licence uploaded" });
    const blocking = checks.filter((c) => c.blocking);
    if (blocking.length) throw unprocessable("SUBMISSION_CHECKS_FAILED", "Fix these problems before submitting", blocking);
    const req = await openRequest(tx, {
      subjectType: "VENUE", subjectId: venueId, orgId: venue.orgId, submittedById: actor.id!,
      snapshot: { venue: { ...venue, org: undefined } }, checks,
    });
    await tx.venue.update({ where: { id: venueId }, data: { status: "PENDING_REVIEW", version: { increment: 1 } } });
    await audit(tx, actor, { action: "venue.submitted", subjectType: "Venue", subjectId: venueId, orgId: venue.orgId });
    return { request: req, warnings: checks.filter((c) => !c.blocking) };
  });
}

export const withdrawVenue = (venueId: string, actor: Actor) => prisma.$transaction((tx) => withdraw(tx, "VENUE", venueId, actor));

const setVenue = (status: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "DRAFT") =>
  async (tx: Prisma.TransactionClient, req: { subjectId: string }) => {
    await tx.venue.update({ where: { id: req.subjectId }, data: { status, version: { increment: 1 } } });
  };
registerEffects("VENUE", { APPROVE: setVenue("APPROVED"), REJECT: setVenue("REJECTED"), REQUEST_CHANGES: setVenue("CHANGES_REQUESTED"), WITHDRAW: setVenue("DRAFT") });

// ----------------------------------------------------------------- seat maps
export async function createSeatMap(hallId: string, layout: Layout, actor: Actor, orgId: string) {
  const s = summarise(layout);
  return prisma.$transaction(async (tx) => {
    const last = await tx.seatMap.findFirst({ where: { hallId }, orderBy: { version: "desc" } });
    if (last && editable(last.status)) throw conflict("SEAT_MAP_IN_PROGRESS", `Version ${last.version} is still a draft; edit it instead`);
    const map = await tx.seatMap.create({
      data: { hallId, version: (last?.version ?? 0) + 1, layout: layout as Prisma.InputJsonValue, totalSeats: s.totalSeats, zones: s.zones },
    });
    await audit(tx, actor, { action: "seat_map.created", subjectType: "SeatMap", subjectId: map.id, orgId, after: { version: map.version, totalSeats: s.totalSeats } });
    return map;
  });
}

export async function updateSeatMap(mapId: string, layout: Layout, actor: Actor, orgId: string) {
  const map = await prisma.seatMap.findUniqueOrThrow({ where: { id: mapId } });
  if (!editable(map.status)) throw conflict("SEAT_MAP_LOCKED", "A submitted or approved seat map cannot change; create a new version");
  const s = summarise(layout);
  const next = await prisma.seatMap.update({ where: { id: mapId }, data: { layout: layout as Prisma.InputJsonValue, totalSeats: s.totalSeats, zones: s.zones } });
  await audit(prisma, actor, { action: "seat_map.updated", subjectType: "SeatMap", subjectId: mapId, orgId });
  return next;
}

export async function submitSeatMap(mapId: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const map = await tx.seatMap.findUniqueOrThrow({ where: { id: mapId }, include: { hall: { include: { venue: true } } } });
    if (!editable(map.status)) throw invalidTransition(map.status, "submit");
    const venue = map.hall.venue;
    const checks = layoutChecks(map.layout as Layout, venue.capacity);
    if (venue.status !== "APPROVED" && venue.status !== "PENDING_REVIEW") {
      checks.push({ code: "VENUE_NOT_SUBMITTED", blocking: true, message: "Submit the venue first" });
    }
    const blocking = checks.filter((c) => c.blocking);
    if (blocking.length) throw unprocessable("SUBMISSION_CHECKS_FAILED", "Fix these problems before submitting", blocking);
    const req = await openRequest(tx, {
      subjectType: "SEAT_MAP", subjectId: mapId, orgId: venue.orgId, submittedById: actor.id!,
      snapshot: { seatMap: { id: map.id, version: map.version, totalSeats: map.totalSeats, zones: map.zones, layout: map.layout }, hall: { id: map.hall.id, name: map.hall.name }, venue: { id: venue.id, name: venue.name, capacity: venue.capacity } },
      checks,
    });
    await tx.seatMap.update({ where: { id: mapId }, data: { status: "PENDING_REVIEW" } });
    await audit(tx, actor, { action: "seat_map.submitted", subjectType: "SeatMap", subjectId: mapId, orgId: venue.orgId });
    return { request: req, warnings: checks.filter((c) => !c.blocking) };
  });
}

const setMap = (status: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "DRAFT") =>
  async (tx: Prisma.TransactionClient, req: { subjectId: string }) => {
    const map = await tx.seatMap.update({ where: { id: req.subjectId }, data: { status } });
    if (status === "APPROVED") {
      // Older approved versions stay for performances that pinned them, but new ones use this.
      await tx.seatMap.updateMany({ where: { hallId: map.hallId, status: "APPROVED", version: { lt: map.version } }, data: { status: "ARCHIVED" } });
    }
  };
registerEffects("SEAT_MAP", { APPROVE: setMap("APPROVED"), REJECT: setMap("REJECTED"), REQUEST_CHANGES: setMap("CHANGES_REQUESTED"), WITHDRAW: setMap("DRAFT") });
