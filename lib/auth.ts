import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, roles, sessions, users, verifications } from "@/db/schema";
import { routing } from "@/i18n/routing";
import { magicLinkMinutes } from "./auth-constants";
import { magicLinkEmail } from "./auth-emails";
import { sendEmail } from "./email";

// Email + magic link, no passwords. Accounts are created by an admin (`pnpm user:create` for now,
// the Utilisateurs screen in P1.12), so the magic link never signs anyone up.

async function findUser(email: string) {
  const [user] = await db
    .select({ name: users.name, active: users.active })
    .from(users)
    .where(eq(users.email, email.toLowerCase()));
  return user;
}

export const auth = betterAuth({
  appName: "INK'OLORS",
  // On in production (the magic link allows 5 requests per minute), off on the e2e test server.
  rateLimit: { enabled: process.env.NODE_ENV === "production" && process.env.E2E !== "1" },
  database: drizzleAdapter(db, {
    provider: "mysql",
    schema: { user: users, session: sessions, account: accounts, verification: verifications },
  }),
  user: {
    additionalFields: {
      role: { type: [...roles], required: false, defaultValue: "customer", input: false },
      phone: { type: "string", required: false, input: false },
      active: { type: "boolean", required: false, defaultValue: true, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // A deactivated account can't start a session, even with a link sent before.
        before: async (session) => {
          const [user] = await db
            .select({ active: users.active })
            .from(users)
            .where(eq(users.id, session.userId));
          return user?.active === true;
        },
      },
    },
  },
  plugins: [
    magicLink({
      disableSignUp: true,
      expiresIn: magicLinkMinutes * 60,
      sendMagicLink: async ({ email, url, metadata }) => {
        // Unknown or deactivated: send nothing, and answer exactly as for a real account so the
        // form doesn't reveal which emails exist.
        const user = await findUser(email);
        if (!user?.active) return;
        const locale = routing.locales.find((l) => l === metadata?.locale) ?? routing.defaultLocale;
        await sendEmail(magicLinkEmail({ to: email, name: user.name, url, locale }));
      },
    }),
    // Lets server actions set the session cookie; must stay last.
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
