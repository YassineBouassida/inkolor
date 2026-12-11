import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

// Settings the back office reads and writes (table `settings`, one JSON value per key).

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key));
  return row?.value as T | undefined;
}

/** VAT in basis points (1900 = 19 %), set in Paramètres; 19 % until then. */
export async function vatBasisPoints() {
  const value = await getSetting<number>("vatRateBasisPoints");
  return typeof value === "number" && value >= 0 ? value : 1900;
}
