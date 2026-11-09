// SANDBOX-ONLY helper. In environments where Prisma's native engine cannot be downloaded,
// this creates a copy of the generated WASM client that can load its engine in Node, so the
// DB-backed tests can run (LOOP_TEST_WASM=1). On a normal machine you do NOT need this.
import { readFileSync, writeFileSync } from "node:fs";
const src = "node_modules/.prisma/client/wasm.js";
const s = readFileSync(src, "utf8");
const needle =
  /const loader = \(await import\('#wasm-engine-loader'\)\)\.default\s*const engine = \(await loader\)\.default\s*return engine/;
if (!needle.test(s)) throw new Error("Unexpected generated wasm.js layout; run `prisma generate` first.");
const patched = s.replace(
  needle,
  "const fs = require('fs'); const path = require('path'); return new WebAssembly.Module(fs.readFileSync(path.join(__dirname, 'query_engine_bg.wasm')))",
);
writeFileSync("node_modules/.prisma/client/wasm-node.js", patched);
console.log("wrote node_modules/.prisma/client/wasm-node.js");
