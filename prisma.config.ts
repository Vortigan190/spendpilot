import "dotenv/config";
import { defineConfig } from "prisma/config";

// Same default as src/server/lib/env.ts: the local PGlite server (`npm run db`).
const LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:6543/postgres?sslmode=disable";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
  },
});
