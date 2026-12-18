import prisma from "../config/prisma";

// Admin-editable configuration in the Setting table, cached for a minute.
const cache = new Map<string, { value: unknown; at: number }>();

export const DEFAULTS = {
  "approvals.slaHours": { LOW: 48, NORMAL: 24, HIGH: 4, URGENT: 2 },
  "approvals.highRiskScore": 50,
  "approvals.claimMinutes": 120,
  "checks.priceBandMaxMinor": 5_000_000,
  "checks.blockedWords": ["guaranteed entry", "black ticket", "resale only", "whatsapp me", "pay outside"],
  "twoPerson.cancellationTickets": 500,
} as const;

export type SettingKey = keyof typeof DEFAULTS;

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof DEFAULTS)[K]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.value as (typeof DEFAULTS)[K];
  const row = await prisma.setting.findUnique({ where: { key } });
  const value = (row?.value ?? DEFAULTS[key]) as (typeof DEFAULTS)[K];
  cache.set(key, { value, at: Date.now() });
  return value;
}

export const forgetSetting = (key: string) => cache.delete(key);
