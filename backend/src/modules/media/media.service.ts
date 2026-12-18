import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import prisma from "../../config/prisma";
import { env } from "../../config/env";
import { badRequest, conflict, notFound, unprocessable } from "../../lib/errors";
import { dimensions, sniff, type Kind } from "../../lib/image";

export const PURPOSES = {
  POSTER: { private: false, types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 10 * 1024 * 1024 },
  BANNER: { private: false, types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 10 * 1024 * 1024 },
  GALLERY: { private: false, types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 10 * 1024 * 1024 },
  LOGO: { private: false, types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * 1024 * 1024 },
  KYC: { private: true, types: ["image/jpeg", "image/png", "application/pdf"], maxBytes: 15 * 1024 * 1024 },
} as const;
export type Purpose = keyof typeof PURPOSES;

const EXT: Record<Kind, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

// Storage driver: local disk for now. A Supabase Storage / S3 driver keeps the same three functions.
const root = () => path.resolve(env.MEDIA_DIR);
const fileOf = (key: string) => {
  const p = path.resolve(root(), key);
  if (!p.startsWith(root() + path.sep)) throw badRequest("BAD_KEY", "Invalid media key");
  return p;
};
export const storage = {
  async put(key: string, data: Buffer) {
    const p = fileOf(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
  },
  get: (key: string) => fs.readFile(fileOf(key)),
};

export async function createUpload(input: { purpose: Purpose; orgId: string; mime: string; bytes: number; ownerId: string }) {
  const rule = PURPOSES[input.purpose];
  if (!(rule.types as readonly string[]).includes(input.mime)) throw badRequest("TYPE_NOT_ALLOWED", `Allowed types: ${rule.types.join(", ")}`);
  if (input.bytes > rule.maxBytes) throw badRequest("FILE_TOO_LARGE", `The limit is ${Math.round(rule.maxBytes / 1024 / 1024)} MB`);
  const key = `${rule.private ? "private" : "public"}/${input.orgId}/${crypto.randomUUID()}.${EXT[input.mime as Kind]}`;
  return prisma.media.create({
    data: { orgId: input.orgId, ownerId: input.ownerId, key, mime: input.mime, bytes: input.bytes, isPrivate: rule.private, status: "UPLOADING" },
  });
}

export async function putContent(mediaId: string, userId: string, data: Buffer) {
  const m = await prisma.media.findUnique({ where: { id: mediaId } });
  if (!m || m.ownerId !== userId) throw notFound("Media");
  if (m.status !== "UPLOADING") throw conflict("ALREADY_UPLOADED", "This file was already uploaded");
  if (!data.length) throw badRequest("EMPTY_FILE", "The file is empty");
  if (data.length > m.bytes + 1024) throw badRequest("SIZE_MISMATCH", "The file is larger than declared");
  const kind = sniff(data);
  if (kind !== m.mime) {
    await prisma.media.update({ where: { id: mediaId }, data: { status: "REJECTED" } });
    throw unprocessable("CONTENT_MISMATCH", "The file's content does not match its type");
  }
  const dims = kind === "application/pdf" ? null : dimensions(data, kind);
  if (kind !== "application/pdf" && !dims) {
    await prisma.media.update({ where: { id: mediaId }, data: { status: "REJECTED" } });
    throw unprocessable("IMAGE_UNREADABLE", "The image could not be read");
  }
  await storage.put(m.key, data);
  // Virus scanning (ClamAV worker) would sit between SCANNING and READY; images are not re-encoded yet.
  return prisma.media.update({
    where: { id: mediaId },
    data: { status: "READY", bytes: data.length, width: dims?.width ?? null, height: dims?.height ?? null },
  });
}

export const publicMedia = (m: { id: string; mime: string; width: number | null; height: number | null; status: string; isPrivate: boolean }) => ({
  id: m.id, mime: m.mime, width: m.width, height: m.height, status: m.status,
  url: m.isPrivate ? null : `/api/v1/media/${m.id}/content`,
});
