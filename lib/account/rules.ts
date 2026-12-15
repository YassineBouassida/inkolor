import type { orderStatuses } from "@/db/schema";

// Pure rules of the customer's order page (docs/PLAN.md P3.4), unit-tested.

/** Until the BAT is approved, the customer can still send or replace files. */
export const filesOpen = (status: (typeof orderStatuses)[number]) =>
  status === "new" || status === "file_check" || status === "proof_sent";
