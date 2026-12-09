import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema.ts";

function createPool() {
  const uri = process.env.DATABASE_URL;
  if (!uri) throw new Error("DATABASE_URL is not set: copy .env.example to .env.local.");
  const pool = mysql.createPool({
    uri,
    charset: "utf8mb4_unicode_ci",
    // JSON comes back as a string on MariaDB; ask MySQL for a string too (parsed in schema.ts).
    jsonStrings: true,
  });
  // Timestamps are stored in UTC, including the CURRENT_TIMESTAMP defaults.
  pool.on("connection", (connection) => {
    connection.query("SET time_zone = '+00:00'");
  });
  return pool;
}

// One pool per process: in dev, hot reload would otherwise open a new pool on every edit.
const globalForDb = globalThis as unknown as { inkolorsPool?: mysql.Pool };
export const pool = globalForDb.inkolorsPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.inkolorsPool = pool;

export const db = drizzle({ client: pool, schema, mode: "default" });
