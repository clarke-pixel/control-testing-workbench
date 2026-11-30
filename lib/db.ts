// Prisma client singleton (better-sqlite3 driver adapter for local SQLite).
// The AuditLog model is append-only: update/delete operations are refused here
// so no code path can rewrite history.
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/lib/generated/prisma/client";

const BLOCKED_AUDIT_OPS = new Set(["update", "updateMany", "upsert", "delete", "deleteMany"]);

function createClient() {
  const adapter = new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
  });
  return new PrismaClient({ adapter }).$extends({
    query: {
      auditLog: {
        async $allOperations({ operation, args, query }) {
          if (BLOCKED_AUDIT_OPS.has(operation)) {
            throw new Error(`AuditLog is append-only: '${operation}' is not permitted.`);
          }
          return query(args);
        },
      },
    },
  });
}

export type Db = ReturnType<typeof createClient>;

const globalForDb = globalThis as unknown as { db?: Db };
export const db: Db = globalForDb.db ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.db = db;
