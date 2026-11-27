import { defineConfig } from "vitest/config";
import path from "node:path";

const useWasm = process.env.LOOP_TEST_WASM === "1"; // sandbox-only, see scripts/prepare-wasm-test-client.mjs

export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    fileParallelism: false, // DB-backed tests share one database
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://loop:loop_dev_pw@localhost:5432/loop_test?schema=public",
      AUTH_SECRET: "test-secret-test-secret-test-secret",
      REQUIRE_EMAIL_VERIFICATION: "false", // most tests sign people in directly; the verification tests switch it on themselves
    },
    testTimeout: 20_000,
    server: { deps: { inline: ["next-auth", "@auth/core"] } }, // next-auth imports "next/server" without extension
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      ...(useWasm ? { "@prisma/client": path.resolve(__dirname, "node_modules/.prisma/client/wasm-node.js") } : {}),
    },
  },
});
