import { Router, type Request } from "express";
import { z } from "zod";
import prisma from "../../config/prisma";
import { actorOf } from "../../lib/audit";
import { notFound } from "../../lib/errors";
import { ifMatch, ok, parse, param } from "../../lib/http";
import { PINCODE } from "../../lib/india";
import { authenticate } from "../../middleware/authenticate";
import { requireOrg, type Perm } from "../organisations/policy";
import { layoutSchema } from "./layout";
import * as venues from "./venues.service";

const FORMATS = ["F2D", "F3D", "IMAX_3D", "FOUR_DX", "FOUR_DX_SCREEN", "DOLBY_ATMOS", "LIVE"] as const;
const venueFields = {
  name: z.string().trim().min(2).max(120),
  kind: z.enum(["CINEMA", "AUDITORIUM", "STADIUM", "ARENA", "CLUB", "OPEN_AIR", "CONFERENCE_HALL", "OTHER"]),
  addressLine: z.string().trim().min(5).max(300),
  cityId: z.string().min(1),
  postcode: z.string().trim().regex(PINCODE, "Enter a 6-digit PIN code"),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  amenities: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  capacity: z.number().int().positive().max(500_000),
};

// Loads a venue and checks the caller's role in the organisation that owns it.
async function venueFor(req: Request, id: string, perm: Perm) {
  const v = await prisma.venue.findUnique({ where: { id } });
  if (!v) throw notFound("Venue");
  await requireOrg(req, v.orgId, perm, "Venue");
  return v;
}
async function hallFor(req: Request, id: string, perm: Perm) {
  const h = await prisma.hall.findUnique({ where: { id }, include: { venue: true } });
  if (!h) throw notFound("Hall");
  await requireOrg(req, h.venue.orgId, perm, "Hall");
  return h;
}
async function mapFor(req: Request, id: string, perm: Perm) {
  const m = await prisma.seatMap.findUnique({ where: { id }, include: { hall: { include: { venue: true } } } });
  if (!m) throw notFound("Seat map");
  await requireOrg(req, m.hall.venue.orgId, perm, "Seat map");
  return m;
}

// Mounted behind authenticate (see app.ts).
const router = Router();

router.post("/organisations/:orgId/venues", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "places.edit");
  const body = parse(z.object(venueFields).strict(), req.body);
  if (!(await prisma.city.findUnique({ where: { id: body.cityId } }))) throw notFound("City");
  ok(res, { venue: await venues.createVenue(param(req, "orgId"), body, actorOf(req)) }, 201);
});

router.get("/organisations/:orgId/venues", async (req, res) => {
  await requireOrg(req, param(req, "orgId"), "events.read");
  const rows = await prisma.venue.findMany({ where: { orgId: param(req, "orgId") }, include: { halls: true }, orderBy: { createdAt: "asc" } });
  ok(res, { venues: rows });
});

router.get("/venues/:id", async (req, res) => {
  await venueFor(req, param(req, "id"), "events.read");
  const v = await prisma.venue.findUniqueOrThrow({
    where: { id: param(req, "id") },
    include: { halls: { include: { seatMaps: { orderBy: { version: "desc" }, select: { id: true, version: true, status: true, totalSeats: true, zones: true, createdAt: true } } } } },
  });
  ok(res, { venue: v });
});

router.patch("/venues/:id", async (req, res) => {
  const v = await venueFor(req, param(req, "id"), "places.edit");
  const body = parse(z.object(venueFields).partial().strict(), req.body);
  ok(res, { venue: await venues.updateVenue(v, ifMatch(req), body, actorOf(req)) });
});

router.post("/venues/:id/submit", async (req, res) => {
  await venueFor(req, param(req, "id"), "places.submit");
  const r = await venues.submitVenue(param(req, "id"), actorOf(req));
  ok(res, { approvalRequestId: r.request.id, status: r.request.status, warnings: r.warnings }, 202);
});

router.post("/venues/:id/withdraw", async (req, res) => {
  await venueFor(req, param(req, "id"), "places.submit");
  await venues.withdrawVenue(param(req, "id"), actorOf(req));
  ok(res, { withdrawn: true });
});

const hallBody = z.object({ name: z.string().trim().min(1).max(60), formats: z.array(z.enum(FORMATS)).min(1) }).strict();

router.post("/venues/:id/halls", async (req, res) => {
  const v = await venueFor(req, param(req, "id"), "places.edit");
  const hall = await prisma.hall.create({ data: { venueId: v.id, ...parse(hallBody, req.body) } });
  ok(res, { hall }, 201);
});

router.patch("/halls/:id", async (req, res) => {
  await hallFor(req, param(req, "id"), "places.edit");
  const hall = await prisma.hall.update({ where: { id: param(req, "id") }, data: parse(hallBody.partial(), req.body) });
  ok(res, { hall });
});

router.post("/halls/:id/seat-maps", async (req, res) => {
  const h = await hallFor(req, param(req, "id"), "places.edit");
  const { layout } = parse(z.object({ layout: layoutSchema }).strict(), req.body);
  ok(res, { seatMap: await venues.createSeatMap(h.id, layout, actorOf(req), h.venue.orgId) }, 201);
});

router.get("/seat-maps/:id", async (req, res) => {
  const m = await mapFor(req, param(req, "id"), "events.read");
  const { hall: _h, ...map } = m;
  ok(res, { seatMap: map });
});

router.patch("/seat-maps/:id", async (req, res) => {
  const m = await mapFor(req, param(req, "id"), "places.edit");
  const { layout } = parse(z.object({ layout: layoutSchema }).strict(), req.body);
  ok(res, { seatMap: await venues.updateSeatMap(m.id, layout, actorOf(req), m.hall.venue.orgId) });
});

router.post("/seat-maps/:id/submit", async (req, res) => {
  await mapFor(req, param(req, "id"), "places.submit");
  const r = await venues.submitSeatMap(param(req, "id"), actorOf(req));
  ok(res, { approvalRequestId: r.request.id, status: r.request.status, warnings: r.warnings }, 202);
});

export default router;
