/**
 * Starts the production server (`next start`) on the port set by PORT in .env (default 3000), and explains clearly when
 * that port is already taken instead of failing with a stack trace.
 */
import "dotenv/config";
import net from "node:net";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const port = Number(process.env.PORT) || 3000;

const isFree = (p) =>
  new Promise((done) => {
    const probe = net.createServer();
    probe.once("error", (e) => done(e.code !== "EADDRINUSE"));
    probe.once("listening", () => probe.close(() => done(true)));
    probe.listen(p); // same wildcard address Next binds, so a busy port is detected the same way
  });

if (!(await isFree(port))) {
  console.error(`
  Port ${port} is already in use. Another program (often another project, or an older copy of this app) is running there.

  Easiest: use a different port. Add this line to .env, then run the command again:
      PORT=${port === 3001 ? 3002 : 3001}
  and set AUTH_URL to match, for example:  AUTH_URL="http://localhost:${port === 3001 ? 3002 : 3001}"

  Or free port ${port} (PowerShell):
      netstat -ano | findstr :${port}
      taskkill /PID <the number in the last column> /F
`);
  process.exit(1);
}

const auth = (process.env.AUTH_URL ?? "").match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::(\d+))?/i);
if (auth && Number(auth[1] ?? 80) !== port) {
  console.warn(`\n  Note: AUTH_URL says port ${auth[1] ?? 80} but the server will run on ${port}. Set AUTH_URL="http://localhost:${port}" (Google sign-in needs it to match).\n`);
}

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
