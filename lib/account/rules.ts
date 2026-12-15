import type { orderStatuses } from "@/db/schema";

// Pure rules of the customer's order page (docs/PLAN.md P3.4), unit-tested.

/** Until the BAT is approved, the customer can still send or replace files. */
export const filesOpen = (status: (typeof orderStatuses)[number]) =>
  status === "new" || status === "file_check" || status === "proof_sent";

/**
 * The statuses the customer is emailed about when the shop sets them (P3.5). The BAT has its own
 * email; "Nouvelle", "Fichier à vérifier" and "BAT validé" come from the customer's own steps.
 */
export const notifiedStatuses = [
  "production",
  "ready",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export type NotifiedStatus = (typeof notifiedStatuses)[number];

export const isNotified = (status: string): status is NotifiedStatus =>
  (notifiedStatuses as readonly string[]).includes(status);
