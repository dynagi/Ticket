export const REASON_CODES = [
  "INCOMPLETE_INFORMATION",
  "MISLEADING_CONTENT",
  "RIGHTS_NOT_SHOWN",
  "PROHIBITED_CONTENT",
  "WRONG_CATEGORY",
  "AGE_RATING_MISMATCH",
  "PRICE_ANOMALY",
  "VENUE_OR_DATE_ISSUE",
  "CAPACITY_EXCEEDS_VENUE",
  "DUPLICATE_LISTING",
  "MISSING_LICENCE",
  "KYC_MISMATCH",
  "BANK_MISMATCH",
  "POOR_MEDIA_QUALITY",
  "OTHER",
] as const;

export type ReasonCode = (typeof REASON_CODES)[number];

/** One automated check result, stored on the request and shown to reviewers. */
export interface Check {
  code: string;
  message: string;
  field?: string;
  /** Blocking checks stop a submission; the rest add to the risk score. */
  blocking: boolean;
  weight?: number;
}
