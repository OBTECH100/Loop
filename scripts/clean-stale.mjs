/**
 * Removes files that older versions of this project shipped and later versions deleted.
 *
 * Unzipping a new version over an old folder adds and overwrites files but never deletes the ones that were dropped, and a
 * leftover file can break the build (for example a route that imports something that no longer exists). This runs before
 * `npm run dev` and `npm run fast`, so updating just works. It only ever touches the exact paths listed here.
 */
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const OBSOLETE = [
  "src/app/api/auth/verify-email", // sign-up now confirms with a 6-digit code (sign-in provider), not a link route
  "src/components/auth/verify-pending.tsx", // replaced by the /verify-email page
  "src/components/auth/verify-email-client.tsx", // replaced by verify-email-form.tsx
];

for (const rel of OBSOLETE) {
  const full = resolve(process.cwd(), rel);
  if (existsSync(full)) {
    rmSync(full, { recursive: true, force: true });
    console.log(`  Removed leftover file from an older version: ${rel}`);
  }
}
