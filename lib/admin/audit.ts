import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";

// "Every action logged" (docs/BACK-OFFICE.md): who did what, on which record, when. Shown on a
// request's timeline and as the global Journal.

type Executor = Pick<typeof db, "insert">;

export async function logAction(
  entry: {
    userId: string | null;
    action: string;
    entityType: string;
    entityId: string | number;
    data?: Record<string, unknown>;
  },
  executor: Executor = db,
) {
  await executor.insert(auditLog).values({
    userId: entry.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: String(entry.entityId),
    data: entry.data ?? null,
  });
}

/** One record's history, newest first, with the name of who did each thing. */
export async function entityHistory(entityType: string, entityId: string | number) {
  return db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      data: auditLog.data,
      createdAt: auditLog.createdAt,
      userName: users.name,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .where(and(eq(auditLog.entityType, entityType), eq(auditLog.entityId, String(entityId))))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id));
}
