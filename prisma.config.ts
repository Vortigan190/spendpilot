import "dotenv/config";
import { defineConfig } from "prisma/config";

// Same default as src/server/lib/env.ts: the local PGlite server (`npm run db`).
const LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:6543/postgres?sslmode=disable";

// Migrations need a direct connection, not the pooler. Neon on Vercel provides
// it as DATABASE_URL_UNPOOLED; DIRECT_URL works for any other host.
const migrationUrl =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.DIRECT_URL ??
  process.env.DATABASE_URL ??
  LOCAL_DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: migrationUrl,
  },
});
