// Formats and checksums for Indian identifiers.

export const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const PHONE = /^(\+91)?[6-9]\d{9}$/;
export const PINCODE = /^[1-9]\d{5}$/;
const GSTIN_SHAPE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** GSTIN: shape plus the base-36 check character. */
export function isGstin(gstin: string) {
  if (!GSTIN_SHAPE.test(gstin)) return false;
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = chars.indexOf(gstin[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return chars[(36 - (sum % 36)) % 36] === gstin[14];
}

/** The PAN inside a GSTIN (characters 3-12). */
export const panOfGstin = (gstin: string) => gstin.slice(2, 12);
