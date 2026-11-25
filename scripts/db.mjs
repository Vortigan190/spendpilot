// Starts the local Postgres (PGlite) on 127.0.0.1:6543.
//
// The data lives OUTSIDE the project folder on purpose: the project sits in
// OneDrive, and OneDrive locks files while it syncs them, so a live database
// there fails to start ("could not create lock file postmaster.pid").
// Override the location with SPENDPILOT_DB_DIR.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const dir = process.env.SPENDPILOT_DB_DIR ?? join(homedir(), ".spendpilot", "pglite");
mkdirSync(dir, { recursive: true });

const server = join("node_modules", "@electric-sql", "pglite-socket", "dist", "scripts", "server.js");
console.log(`Database folder: ${dir}`);

const child = spawn(process.execPath, [server, `--db=${dir}`, "--port=6543", "--max-connections=10"], {
  stdio: "inherit",
});
child.on("exit", (code) => process.exit(code ?? 0));
