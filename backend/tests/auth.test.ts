import { beforeEach, describe, expect, it } from "vitest";
import { api, deliver, makeUser, prisma, resetDb } from "./helpers";
import { sentMail } from "../src/modules/notifications/mailer";

const cookieOf = (res: { headers: Record<string, unknown> }) =>
  ((res.headers["set-cookie"] as string[] | undefined) ?? []).find((c) => c.startsWith("aura_rt="))?.split(";")[0];

describe("auth", () => {
  beforeEach(resetDb);

  it("registers, sends a verification email, and verifies", async () => {
    const r = await api().post("/api/v1/auth/register").send({ name: "Asha Rao", email: "Asha@Example.test", password: "a-long-safe-passphrase" });
    expect(r.status).toBe(201);
    expect(r.body.data.user).toMatchObject({ email: "asha@example.test", emailVerified: false, role: "USER" });
    expect(r.body.data.accessToken).toBeTypeOf("string");
    expect(cookieOf(r)).toBeTruthy();
    expect(r.headers["set-cookie"][0]).toMatch(/HttpOnly/);

    await deliver();
    const mail = sentMail.filter((m) => m.to === "asha@example.test").at(-1)!;
    const token = /token=([\w-]+)/.exec(mail.text)![1];
    const v = await api().post("/api/v1/auth/verify-email").send({ token });
    expect(v.status).toBe(200);
    expect(v.body.data.user.emailVerified).toBe(true);
    // A link works once.
    expect((await api().post("/api/v1/auth/verify-email").send({ token })).status).toBe(400);
  });

  it("rejects weak passwords and duplicate emails", async () => {
    expect((await api().post("/api/v1/auth/register").send({ name: "A B", email: "a@example.test", password: "short" })).body.error.code).toBe("WEAK_PASSWORD");
    expect((await api().post("/api/v1/auth/register").send({ name: "A B", email: "a@example.test", password: "password12345" })).body.error.code).toBe("WEAK_PASSWORD");
    await api().post("/api/v1/auth/register").send({ name: "A B", email: "a@example.test", password: "a-long-safe-passphrase" });
    expect((await api().post("/api/v1/auth/register").send({ name: "A B", email: "A@example.test", password: "a-long-safe-passphrase" })).status).toBe(409);
  });

  it("locks an account after 5 wrong passwords", async () => {
    const u = await makeUser();
    for (let i = 0; i < 5; i++) {
      const r = await api().post("/api/v1/auth/login").send({ email: u.email, password: "wrong-password-x" });
      expect(r.status).toBe(401);
    }
    const locked = await api().post("/api/v1/auth/login").send({ email: u.email, password: u.password });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe("ACCOUNT_LOCKED");
  });

  it("answers the same for unknown emails and wrong passwords", async () => {
    const u = await makeUser();
    const a = await api().post("/api/v1/auth/login").send({ email: "nobody@example.test", password: "whatever-123" });
    const b = await api().post("/api/v1/auth/login").send({ email: u.email, password: "whatever-123" });
    expect(a.status).toBe(401);
    expect(a.body.error).toMatchObject({ code: b.body.error.code, message: b.body.error.message });
  });

  it("rotates refresh tokens and detects reuse", async () => {
    const u = await makeUser();
    const login = await api().post("/api/v1/auth/login").send({ email: u.email, password: u.password });
    const first = cookieOf(login)!;
    const r1 = await api().post("/api/v1/auth/refresh").set("Cookie", first);
    expect(r1.status).toBe(200);
    const second = cookieOf(r1)!;
    expect(second).not.toBe(first);
    // Replaying the old one ends the whole session family, including the new token.
    const replay = await api().post("/api/v1/auth/refresh").set("Cookie", first);
    expect(replay.body.error.code).toBe("REFRESH_REUSED");
    expect((await api().post("/api/v1/auth/refresh").set("Cookie", second)).status).toBe(401);
  });

  it("logout-all revokes access tokens at once", async () => {
    const u = await makeUser();
    expect((await api().get("/api/v1/auth/me").set(u.auth)).status).toBe(200);
    expect((await api().post("/api/v1/auth/logout-all").set(u.auth)).status).toBe(200);
    const after = await api().get("/api/v1/auth/me").set(u.auth);
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe("TOKEN_REVOKED");
  });

  it("resets a password, which ends other sessions", async () => {
    const u = await makeUser();
    expect((await api().post("/api/v1/auth/password/forgot").send({ email: "nobody@example.test" })).status).toBe(202);
    expect((await api().post("/api/v1/auth/password/forgot").send({ email: u.email })).status).toBe(202);
    await deliver();
    const token = /token=([\w-]+)/.exec(sentMail.filter((m) => m.to === u.email).at(-1)!.text)![1];
    expect((await api().post("/api/v1/auth/password/reset").send({ token, password: "a-brand-new-passphrase" })).status).toBe(200);
    expect((await api().get("/api/v1/auth/me").set(u.auth)).status).toBe(401);
    expect((await api().post("/api/v1/auth/login").send({ email: u.email, password: "a-brand-new-passphrase" })).status).toBe(200);
  });

  it("keeps the original /api/auth response shape for the current frontend", async () => {
    const u = await makeUser();
    const r = await api().post("/api/auth/login").send({ email: u.email, password: u.password });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ success: true, message: "Login successful", user: { email: u.email, role: "USER" } });
    expect(r.body.token).toBeTypeOf("string");
    const me = await api().get("/api/auth/me").set("Authorization", `Bearer ${r.body.token}`);
    expect(me.body).toMatchObject({ success: true, user: { email: u.email } });
    const bad = await api().post("/api/auth/login").send({ email: u.email, password: "nope-nope-nope" });
    expect(bad.status).toBe(401);
    expect(bad.body.message).toBe("Invalid email or password");
  });

  it("a demoted admin loses admin access at once", async () => {
    const boss = await makeUser({ admin: "SUPER_ADMIN" });
    const other = await makeUser({ admin: "REVIEWER" });
    expect((await api().get("/api/admin/stats").set(other.auth)).status).toBe(200);
    const r = await api().patch(`/api/v1/admin/users/${other.id}`).set(boss.auth).send({ role: "USER" });
    expect(r.status).toBe(200);
    expect((await api().get("/api/admin/stats").set(other.auth)).status).toBe(403);
    expect(await prisma.auditLog.count({ where: { action: "user.access_changed", subjectId: other.id } })).toBe(1);
  });
});
