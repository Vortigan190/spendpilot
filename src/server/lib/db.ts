import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env, LOCAL_DATABASE_URL } from "./env";

// Singleton: Next.js dev hot-reload would otherwise open a new pool per reload.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  // On Vercel a missing DATABASE_URL would silently fall back to localhost and
  // fail with a vague "connection refused" on every page.
  if (process.env.VERCEL && env.DATABASE_URL === LOCAL_DATABASE_URL) {
    throw new Error("DATABASE_URL is not set: connect the Neon database to this project in Vercel → Storage.");
  }
  // Production uses the pooled URL (Neon: DATABASE_URL). A few connections per
  // instance is plenty; the pooler multiplexes them.
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 5 });
  // Fluid compute: release idle clients before the function suspends (no-op elsewhere).
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

export const db = globalForPrisma.prisma ?? createClient();

if (env.NODE_ENV !== "production") globalForPrisma.prisma = db;
