import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { db, pool } from "./index.ts";
import { roles, users } from "./schema.ts";

// Creates an account that can log in with a magic link, or updates its name and role.
// pnpm user:create --email owner@example.com --name "Nom Prénom" --role admin
// Until the Utilisateurs screen exists (P1.12), this is how the shop's accounts are made.

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "staff" },
  },
});

const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
const role = roles.find((r) => r === values.role);
if (!email?.includes("@") || !name || !role) {
  console.error(
    `Usage: pnpm user:create --email <email> --name "<name>" [--role ${roles.join("|")}]`,
  );
  process.exit(1);
}

const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
if (existing) {
  await db.update(users).set({ name, role, active: true }).where(eq(users.id, existing.id));
  console.log(`Updated ${email}: ${role}`);
} else {
  await db.insert(users).values({ id: crypto.randomUUID(), email, name, role });
  console.log(`Created ${email}: ${role}`);
}

await pool.end();
