// Vercel runs this instead of `next build` (package.json "vercel-build").
// 1. Checks the database is connected, with a message that says how to fix it.
// 2. Applies pending migrations (prisma/migrations), so the tables always match the code.
// 3. Builds the app.
import { spawnSync } from "node:child_process";

function run(command) {
  console.log(`\n▶ ${command}`);
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) process.exit(status ?? 1);
}

if (!process.env.DATABASE_URL) {
  console.error(
    "\n✖ No database. In Vercel: Storage → Create Database → Neon → connect it to this project, then redeploy.\n",
  );
  process.exit(1);
}

run("npx prisma migrate deploy");
run("npx next build");
