import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders, quoteRequests, users } from "@/db/schema";
import { isDuplicateKey } from "@/lib/quotes/create";

// Customer accounts (docs/PLAN.md P3.4). Nobody signs up: a customer's account is made the first
// time they ask for a login link with the email of one of their orders or quote requests. The
// link only reaches that inbox, so whoever opens it owns the email, and with it those orders and
// requests. (The emails' collation ignores case: "Sami@X.tn" finds "sami@x.tn".)

/** The latest order or request with this email, for the account's name and phone. */
async function latestContact(email: string) {
  const [[order], [quote]] = await Promise.all([
    db
      .select({ name: orders.name, phone: orders.phone, createdAt: orders.createdAt })
      .from(orders)
      .where(eq(orders.email, email))
      .orderBy(desc(orders.createdAt))
      .limit(1),
    db
      .select({
        name: quoteRequests.name,
        phone: quoteRequests.phone,
        createdAt: quoteRequests.createdAt,
      })
      .from(quoteRequests)
      .where(eq(quoteRequests.email, email))
      .orderBy(desc(quoteRequests.createdAt))
      .limit(1),
  ]);
  if (!order) return quote ?? null;
  if (!quote) return order;
  return order.createdAt >= quote.createdAt ? order : quote;
}

/** The account for a login link: an existing one, or a customer's made now. Null otherwise. */
export async function accountForLogin(email: string) {
  const address = email.trim().toLowerCase();
  const select = () =>
    db
      .select({ name: users.name, active: users.active })
      .from(users)
      .where(eq(users.email, address));
  const [existing] = await select();
  if (existing) return existing;
  const contact = await latestContact(address);
  if (!contact) return null;
  try {
    await db.insert(users).values({
      id: crypto.randomUUID(),
      name: contact.name,
      email: address,
      phone: contact.phone,
      role: "customer",
    });
  } catch (error) {
    // Two links asked for at once: the other made it.
    if (!isDuplicateKey(error)) throw error;
  }
  const [created] = await select();
  return created ?? null;
}
