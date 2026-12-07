/**
 * Browser test of what a free-tier user SEES when the AI provider's quota is used up.
 * Needs the fake provider, which answers 429 for regular (non Flash-Lite) Gemini models like Google's free tier does:
 *
 *   npx tsx scripts/fake-openai.ts gemini 4021 &
 *   AI_PROVIDER=gemini GEMINI_API_KEY=AIzaFakeOkBrowser0123456789012345 GEMINI_MODEL=gemini-3.6-flash \
 *   GEMINI_BASE_URL=http://127.0.0.1:4021/v1beta/openai GEMINI_CHAT_RPM=0 GEMINI_EMBED_RPM=0 npm run start
 *   BASE_URL=http://localhost:3000 npm run e2e:limits        # on a seeded demo database
 *
 * It checks that nothing is lost or broken: feedback is still saved and queued, the confirmation does not vanish,
 * the messages explain the situation, reports still generate (from the figures), and no 500 errors appear.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CLIENT_IP = `198.51.100.${1 + Math.floor(Math.random() * 250)}`;
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const SHOTS = process.env.SHOTS ?? join(tmpdir(), "loop-e2e-limits");
mkdirSync(SHOTS, { recursive: true });
const shot = async (name) => { await page.mouse.move(0, 0); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };
const results = [];
const problems = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const step = async (name, fn) => {
  try { await fn(); results.push({ name, ok: true }); console.log("PASS", name); }
  catch (e) { results.push({ name, ok: false }); console.log("FAIL", name, "::", String(e.message).split("\n")[0].slice(0, 260)); }
};

const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, extraHTTPHeaders: { "x-forwarded-for": CLIENT_IP } });
const page = await ctx.newPage();
page.on("response", (r) => { if (r.status() >= 500 || (r.status() === 429 && !r.url().includes("/api/ai/ask"))) problems.push(`HTTP ${r.status()} ${r.url().replace(BASE, "")}`); });
page.on("pageerror", (e) => problems.push(`pageerror: ${String(e.message).slice(0, 160)}`));
page.on("console", (m) => { if (m.type() === "error" && !/status of 429/.test(m.text())) problems.push(`console.error: ${m.text().slice(0, 160)}`); });

await step("sign in; embeddings still work while chat is rate limited", async () => {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", "admin@demo.loop.test");
  await page.fill("#password", "Demo-Admin-2026");
  await Promise.all([page.waitForURL("**/dashboard", { timeout: 20000 }), page.click('button[type="submit"]')]);
  await page.goto(`${BASE}/settings`);
  await page.waitForLoadState("networkidle");
  await page.locator("li", { hasText: "Generate missing embeddings" }).locator("button").click();
  await page.waitForSelector("text=/Indexed \\d+ items; 0 still to index/", { timeout: 60000 });
});

await step("adding feedback while the provider is rate limited still saves it, and it waits in the queue", async () => {
  await page.goto(`${BASE}/inbox`);
  await page.waitForLoadState("networkidle");
  await page.click('button:has-text("Add feedback")');
  await page.fill("#content", "The PDF export crashes every time on my iPad and support never replied");
  await page.click('button:has-text("Save feedback")');
  await page.waitForSelector("text=Feedback added.");
  const item = page.locator("li", { hasText: "The PDF export crashes every time on my iPad and support never replied" }).first();
  await item.waitFor();
  assert(/Awaiting AI/.test(await item.textContent()), "the item should be waiting for AI, not lost");
});

await step("'Classify now' explains the rate limit and keeps the explanation on screen", async () => {
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("text=waiting for AI classification");
  await page.click('button:has-text("Classify now")');
  await page.waitForSelector("text=rate limit was reached", { timeout: 30000 });
  await page.waitForTimeout(1500); // the confirmation must not vanish when the page refreshes
  const text = (await page.locator('[aria-label="Classification queue"]').textContent()).replace(/\s+/g, " ");
  assert(/free tiers allow only a few requests per minute and per day/.test(text), `message: ${text}`);
  assert(/Try again in about 60 minutes/.test(text), "no wait time given");
  assert(/^1 item is waiting for AI classification\s*Nothing could be classified yet\./.test(text), `unclear lead: ${text.slice(0, 120)}`);
  assert(/still waiting/.test(text), "does not say items are still waiting");
  await shot("limits-1-classify-banner");
});

await step("Ask LOOP says the provider is rate limiting (not a generic error) and stays usable", async () => {
  await page.goto(`${BASE}/ask-loop`);
  await page.waitForLoadState("networkidle");
  await page.fill("#ask-input", "Why does the PDF export crash?");
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=The AI provider is rate-limiting requests right now", { timeout: 30000 });
  assert(!/Something went wrong on our side/.test(await page.textContent("main")), "generic 500-style message shown");
  assert(await page.locator("#ask-input").isEnabled(), "the input stays usable after the error");
  await shot("limits-2-ask-error");
});

await step("a report still generates from the figures, and says why there is no AI narrative", async () => {
  await page.goto(`${BASE}/reports`);
  await page.waitForLoadState("networkidle");
  await page.click('button:has-text("Generate report")');
  await Promise.all([page.waitForURL(/\/reports\/.+/, { timeout: 60000 }), page.click('form button[type="submit"]:has-text("Generate")')]);
  await page.waitForSelector("h2:has-text('1. Executive summary')");
  const text = await page.textContent("main");
  assert(/The AI provider was unavailable/.test(text), "no explanation of the fallback");
  assert(/Summary generated from the figures/.test(text) && !/Summary written by AI/.test(text), "wrongly labelled as AI-written");
  assert((await page.locator("blockquote").count()) >= 3, "quotations missing");
  for (let i = 1; i <= 10; i++) assert((await page.locator("h2", { hasText: new RegExp(`^${i}\\. `) }).count()) === 1, `section ${i} missing`);
});

await step("Settings → 'Classify waiting feedback' reports the limit in plain words", async () => {
  await page.goto(`${BASE}/settings`);
  await page.waitForLoadState("networkidle");
  await page.locator("li", { hasText: "Classify waiting feedback" }).locator("button").click();
  await page.waitForSelector("text=rate limit was reached", { timeout: 30000 });
});

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\nRESULT ${results.length - failed.length}/${results.length} passed`);
console.log("PROBLEMS", JSON.stringify([...new Set(problems)], null, 1));
process.exitCode = failed.length ? 1 : 0;
