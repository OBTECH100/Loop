import { chromium } from "playwright-core";
import Papa from "papaparse";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * End-to-end smoke test for LOOP, driven by a real Chromium browser.
 *
 * Run it against a SEEDED demo instance that is already running (it creates feedback, a report and a team member):
 *   npm run db:seed && npm run build && npm start        # in one terminal
 *   npx playwright-core install chromium                  # once
 *   BASE_URL=http://localhost:3000 npm run e2e            # in another
 * Options: BASE_URL, SHOTS (screenshot folder), CHROME_PATH (use an existing Chrome/Chromium binary).
 * Needs the demo users from the README. Not for production data.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
// Which AI provider the app under test runs: "mock" (default), or a live one such as "gemini" / "openai". With a live provider
// the seeded embeddings (made by the mock) must be regenerated first; the suite does that through the Settings page.
const PROVIDER = process.env.PROVIDER ?? "mock";
const LIVE = PROVIDER !== "mock";
// Rate limits are keyed by client address. Give each run its own so repeated runs cannot lock each other out
// (in production the hosting proxy sets this header; here the test plays that role).
const CLIENT_IP = `203.0.113.${1 + Math.floor(Math.random() * 250)}`;
const HDRS = { "x-forwarded-for": CLIENT_IP };
const WORK = join(tmpdir(), "loop-e2e");
mkdirSync(WORK, { recursive: true });
const SHOTS = process.env.SHOTS ?? join(WORK, "shots");
mkdirSync(SHOTS, { recursive: true });
let expectCspViolations = false; // true only while the test deliberately tries to break the CSP
const results = [];
const problems = []; // console errors, page errors, failed requests
const step = async (name, fn) => {
  const t0 = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t0 }); console.log("PASS", name); }
  catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, error: String(e.message).split("\n")[0].slice(0, 240) });
    console.log("FAIL", name, "::", String(e.message).split("\n")[0].slice(0, 240));
    // keep evidence of what the page looked like when the step failed
    try {
      const file = join(SHOTS, `FAILED-${name.replace(/[^a-z0-9]+/gi, "-").slice(0, 50)}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log("EVIDENCE", file, "| text:", (await page.textContent("main").catch(() => "")).replace(/\s+/g, " ").slice(0, 300));
    } catch { /* page may be closed */ }
  }
};
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
const watch = (page, label) => {
  page.on("console", (m) => { if (m.type() === "error" && !/status of 400/.test(m.text()) && !(expectCspViolations && /Content Security Policy/.test(m.text()))) problems.push(`[${label}] console.error: ${m.text().slice(0, 200)} @ ${m.location().url.replace(BASE, "")}`); });
  page.on("pageerror", (e) => problems.push(`[${label}] pageerror: ${String(e.message).slice(0, 200)}`));
  page.on("response", (r) => { if (r.status() >= 400 && !((r.status() === 429 && r.url().includes("/api/ai/cluster")) || r.status() === 400 && (r.url().endsWith("/api/feedback") || /\/api\/workspaces\/members\//.test(r.url())))  /* expected: validation error and the last-admin rule */) problems.push(`[${label}] HTTP ${r.status()} ${r.url().replace(BASE, "")}`); });
};
const login = async (page, email, password) => {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await Promise.all([page.waitForURL("**/dashboard", { timeout: 20000 }), page.click('button[type="submit"]')]);
};
const shot = async (page, name, full = false) => {
  await page.mouse.move(0, 0); // keep stray hover tooltips out of the picture
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
};

const ctx = await browser.newContext({ extraHTTPHeaders: HDRS, viewport: { width: 1360, height: 860 }, acceptDownloads: true });
const page = await ctx.newPage();
watch(page, "admin");

await step("landing page renders and sends security headers", async () => {
  const res = await page.goto(BASE);
  assert(res.status() === 200, `status ${res.status()}`);
  assert((await page.textContent("h1")).includes("Close the loop on customer feedback."), "h1 missing");
  const h = res.headers();
  assert(h["x-frame-options"] === "DENY" && h["x-content-type-options"] === "nosniff" && !h["x-powered-by"], `headers: ${JSON.stringify(h)}`);
  await shot(page, "01-landing", true);
});

await step("Content-Security-Policy is sent, and the browser really blocks injected inline scripts and handlers", async () => {
  const res = await page.goto(BASE);
  const csp = res.headers()["content-security-policy"] ?? "";
  assert(/script-src[^;]*'nonce-[^']+'[^;]*'strict-dynamic'/.test(csp), `csp: ${csp.slice(0, 160)}`);
  assert(!/script-src[^;]*'unsafe-inline'/.test(csp), "script-src allows unsafe-inline");
  assert(/frame-ancestors 'none'/.test(csp), "no frame-ancestors");
  const nonces = new Set();
  for (let i = 0; i < 3; i++) nonces.add(/'nonce-([^']+)'/.exec((await page.goto(BASE)).headers()["content-security-policy"])?.[1]);
  assert(nonces.size === 3, "nonce is not fresh per request");
  // Simulate a real XSS bug: attacker-controlled HTML reaches the page with an inline <script> and an inline handler
  // (neither has this request's nonce). A working CSP must stop both. (A script created by already-trusted code is
  // allowed under 'strict-dynamic' by design, so the faithful test is injected HTML, not scripted DOM calls.)
  expectCspViolations = true;
  await page.route(`${BASE}/`, async (route) => {
    const resp = await route.fetch();
    const body = (await resp.text()).replace("</body>", '<script>window.__csp = (window.__csp || []).concat("inline-script")</script><img src="x:broken" onerror="window.__csp = (window.__csp || []).concat(\'inline-handler\')"></body>');
    await route.fulfill({ response: resp, body, headers: { ...resp.headers(), "content-length": String(Buffer.byteLength(body)) } });
  });
  await page.goto(BASE);
  await page.waitForTimeout(500);
  const ran = (await page.evaluate(() => window.__csp)) ?? [];
  await page.unroute(`${BASE}/`);
  expectCspViolations = false;
  assert(ran.length === 0, `CSP did not block: ${ran.join(",")}`);
});

await step("password forms never put credentials in the URL, even if submitted before the page's JavaScript has loaded", async () => {
  // Without JavaScript nothing can intercept a submission, which is exactly the situation of a very early click.
  const nojs = await browser.newContext({ javaScriptEnabled: false, extraHTTPHeaders: HDRS });
  const np = await nojs.newPage();
  const secret = "Sup3r-Secret-Pa55word";
  for (const path of ["/login", "/register"]) {
    await np.goto(`${BASE}${path}`);
    await np.fill('input[type="password"]', secret);
    const email = await np.$('input[type="email"]');
    if (email) await email.fill("leak-test@e2e.test");
    assert(await np.locator('form button[type="submit"]').first().isDisabled(), `${path}: the submit button must be disabled until JavaScript has loaded`);
    await Promise.all([np.waitForNavigation({ timeout: 8000 }).catch(() => {}), np.evaluate(() => document.querySelector("form").submit())]);
    assert(!np.url().includes(secret) && !/[?&](password|email)=/i.test(np.url()), `${path}: credentials appeared in the URL: ${np.url()}`);
  }
  await nojs.close();
});

await step("signed-out visit to /dashboard, /inbox, /reports redirects to /login", async () => {
  for (const p of ["/dashboard", "/inbox", "/reports", "/settings", "/ask-loop", "/themes"]) {
    await page.goto(`${BASE}${p}`);
    assert(page.url().includes("/login"), `${p} -> ${page.url()}`);
  }
});

await step("API is closed to signed-out callers (401 JSON, no data)", async () => {
  const r = await page.request.get(`${BASE}/api/feedback`);
  assert(r.status() === 401, `status ${r.status()}`);
  assert((await r.json()).error.code === "UNAUTHORIZED", "wrong body");
  assert((await page.request.get(`${BASE}/api/reports/anything/export`)).status() === 401, "export not 401");
});

await step("wrong password shows an error and stays signed out", async () => {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", "admin@demo.loop.test");
  await page.fill("#password", "not-the-password");
  await page.click('button[type="submit"]');
  await page.waitForSelector("text=Email or password is incorrect.", { timeout: 10000 });
  assert(page.url().includes("/login"), "left login page");
});

await step("admin logs in and sees the dashboard with real KPIs and rendered charts", async () => {
  await login(page, "admin@demo.loop.test", "Demo-Admin-2026");
  await page.waitForSelector("text=Total feedback");
  await page.waitForSelector(".recharts-surface", { timeout: 15000 });
  const charts = await page.locator(".recharts-surface").count();
  assert(charts >= 3, `only ${charts} charts rendered`);
  const body = await page.textContent("main");
  assert(/Trending issues/.test(body) && /Top themes/.test(body), "sections missing");
  await page.waitForTimeout(800);
  await shot(page, "02-dashboard", true);
});

if (LIVE) {
  await step("live provider: data-use notice, Ask LOOP says 'not indexed' until embeddings are regenerated, then the button fixes it", async () => {
    await page.goto(`${BASE}/settings`);
    await page.waitForSelector("text=Provider:");
    const settingsText = (await page.textContent("main")).replace(/\s+/g, " ");
    assert(new RegExp(`Provider:\\s*${PROVIDER}`).test(settingsText), `provider line: ${settingsText.slice(0, 200)}`);
    assert(!/Demo AI/.test(settingsText), "the Demo AI banner is shown for a live provider");
    if (PROVIDER === "gemini" && process.env.EXPECT_FREE_TIER_NOTICE !== "0") assert(/Google may use prompts and responses to improve its products/.test(settingsText), "free-tier data notice missing");
    await page.goto(`${BASE}/ask-loop`);
    await page.waitForLoadState("networkidle");
    await page.fill("#ask-input", "Why does the PDF export crash?");
    await page.keyboard.press("Enter");
    await page.waitForSelector("text=has not been indexed for search yet", { timeout: 30000 });
    await page.goto(`${BASE}/settings`);
    await page.waitForLoadState("networkidle");
    await page.locator("li", { hasText: "Generate missing embeddings" }).locator("button").click();
    await page.waitForSelector("text=/Indexed \\d+ items; 0 still to index/", { timeout: 60000 });
    await page.goto(`${BASE}/dashboard`); // the next step starts from the dashboard
  });
}

await step("dashboard filters work (channel + custom period) without errors", async () => {
  await page.selectOption('select[name="channel"]', "NPS_SURVEY");
  await Promise.all([page.waitForURL(/channel=NPS_SURVEY/), page.click('button:has-text("Apply")')]);
  await page.waitForSelector("text=Total feedback");
  await page.goto(`${BASE}/dashboard?from=2026-03-01`);
  await page.waitForSelector("text=Provide both from and to");
  await page.goto(`${BASE}/dashboard`);
});

await step("inbox: full-text search, filters, detail page", async () => {
  await page.goto(`${BASE}/inbox`);
  await page.fill('input[name="q"]', "saml");
  await Promise.all([page.waitForURL(/q=saml/), page.keyboard.press("Enter")]);
  await page.waitForSelector("text=SAML");
  const n = await page.locator("main li a[href^='/inbox/']").count();
  assert(n >= 2, `only ${n} search hits`);
  await shot(page, "03-inbox-search");
  await page.locator("main li a[href^='/inbox/']").first().click();
  await page.waitForURL(/\/inbox\/.+/);
  await page.waitForSelector("text=Classification");
});

await step("inbox: add feedback manually, it is classified immediately", async () => {
  await page.goto(`${BASE}/inbox`);
  await page.click('button:has-text("Add feedback")');
  await page.fill("#content", "The invoice PDF export crashes every time on my iPad, very frustrating and slow");
  await page.click('button:has-text("Save feedback")');
  await page.waitForSelector("text=Feedback added.");
  await page.waitForSelector("text=The invoice PDF export crashes every time on my iPad");
  const item = page.locator("li", { hasText: "The invoice PDF export crashes every time on my iPad" }).first();
  assert(/Negative/.test(await item.textContent()), "not classified negative");
  assert(!/Awaiting AI/.test(await item.textContent()), "still awaiting AI");
});

await step("inbox: invalid manual feedback shows field errors", async () => {
  await page.fill("#content", "hi");
  await page.click('button:has-text("Save feedback")');
  await page.waitForSelector("text=at least 5 characters");
});

await step("inbox: CSV import reports imported / duplicate / invalid rows", async () => {
  const csv = ["content,channel,customer_label,created_at", '"Checkout fails, again and again",support ticket,E2E Co,2026-03-01', "Love the new reports page,app store review,iOS user,2026-03-02", "Tiny,NPS_SURVEY,x,2026-03-03", "Something about fax,FAX,y,2026-03-04", "Love the new reports page,app store review,iOS user,2026-03-02"].join("\n");
  writeFileSync(join(WORK, "import.csv"), csv);
  await page.click('button:has-text("Import CSV")');
  await page.setInputFiles("#csv-file", join(WORK, "import.csv"));
  await page.click('form button[type="submit"]:has-text("Import")');
  await page.waitForSelector("text=Rows read", { timeout: 15000 });
  const txt = await page.textContent("[role=status]");
  assert(/Imported\s*2/.test(txt.replace(/\s+/g, " ")), `summary: ${txt.replace(/\s+/g, " ").slice(0, 200)}`);
  assert(/unknown channel/.test(await page.textContent("main")), "row error missing");
  await shot(page, "04-import-summary");
});

await step("inbox: queue banner appears and 'Classify now' drains it", async () => {
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("text=waiting for AI classification");
  await page.click('button:has-text("Classify now")');
  await page.waitForSelector("text=Classified 2", { timeout: 30000 });
  await page.waitForTimeout(1500); // regression: the confirmation used to vanish when the page refreshed with an empty queue
  assert(await page.locator("text=Classified 2").isVisible(), "the 'Classified 2' confirmation disappeared");
  await page.reload();
  assert((await page.locator("text=waiting for AI classification").count()) === 0, "banner still shown");
});

await step("inbox: status change and bulk selection work", async () => {
  const sel = page.locator("main li select").first();
  await sel.selectOption("REVIEWED");
  await page.waitForTimeout(1200);
  await page.locator('input[aria-label="Select feedback"]').nth(0).check();
  await page.locator('input[aria-label="Select feedback"]').nth(1).check();
  await page.waitForSelector("text=2 selected");
  await page.click('button:has-text("Set status")');
  await page.waitForSelector("text=2 items updated.");
});

await step("themes list and theme detail render with charts", async () => {
  await page.click('nav a:has-text("Themes")');
  await page.waitForSelector("h1:has-text('Themes')");
  const cards = await page.locator("main ul li").count();
  assert(cards >= 8, `only ${cards} theme cards`);
  await shot(page, "05-themes");
  await page.locator("main ul li a[href^='/themes/']").first().click();
  await page.waitForSelector("text=Mentions over time");
  await page.waitForSelector(".recharts-surface");
  await shot(page, "06-theme-detail");
});

await step("Ask LOOP: grounded answer with citations, sources link to real records", async () => {
  await page.click('nav a:has-text("Ask LOOP")');
  await page.fill("#ask-input", "Why does the PDF export crash?");
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=Answer from", { timeout: 30000 });
  assert(LIVE ? !/demo AI/.test(await page.textContent("main")) : /demo AI/.test(await page.textContent("main")), "the demo-AI label is wrong for this provider");
  await page.waitForSelector("text=Sources cited");
  const cites = await page.locator("a[href^='#src-']").count();
  assert(cites >= 1, "no citation links");
  assert((await page.locator("main a:has-text('Open in inbox')").count()) >= 1, "no source links");
  await shot(page, "07-ask-loop", true);
});

await step("Ask LOOP: clicking a suggested question gives a grounded answer", async () => {
  await page.reload();
  await page.click('button:has-text("What problems do customers report with exports?")');
  await page.waitForSelector("text=Answer from", { timeout: 30000 });
  assert((await page.locator("main li[id^='src-']").count()) >= 1, "no source cards");
});

await step("Ask LOOP: an unrelated question gets an honest 'not enough evidence' (no invented answer)", async () => {
  await page.fill("#ask-input", "quantum entanglement of tulips");
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=I don't have enough relevant feedback", { timeout: 30000 });
});

await step("reports: generate, view all ten sections, download a real PDF", async () => {
  await page.click('nav a:has-text("Reports")');
  await page.click('button:has-text("Generate report")');
  await page.fill("#rp-title", "E2E Voice of Customer");
  await Promise.all([page.waitForURL(/\/reports\/.+/, { timeout: 60000 }), page.click('form button[type="submit"]:has-text("Generate")')]);
  await page.waitForSelector("h1:has-text('E2E Voice of Customer')");
  for (const t of ["1. Executive summary", "2. Feedback volume", "3. Major themes", "4. Sentiment distribution", "5. Sentiment changes", "6. Important complaints", "7. Positive feedback", "8. Representative customer quotations", "9. Emerging trends", "10. Recommended actions"]) {
    assert((await page.locator(`h2:has-text("${t}")`).count()) === 1, `missing section ${t}`);
  }
  assert((await page.locator("blockquote").count()) >= 3, "no quotations");
  const reportText = await page.textContent("main");
  if (LIVE) assert(/Summary written by AI, checked against the figures/.test(reportText) && !/Demo AI/.test(reportText), "a live provider's report should be labelled as AI-written and verified");
  else assert(/Demo AI/.test(reportText), "the mock report should say Demo AI");
  await shot(page, "08-report", true);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.click('a:has-text("Download PDF")')]);
  const path = await dl.path();
  const bytes = readFileSync(path);
  assert(bytes.subarray(0, 5).toString() === "%PDF-", "not a PDF");
  assert(/^loop-e2e-voice-of-customer-\d{4}-\d{2}-\d{2}\.pdf$/.test(dl.suggestedFilename()), `filename ${dl.suggestedFilename()}`);
  writeFileSync(join(WORK, "report.pdf"), bytes);
});

await step("report print view hides the app chrome (sidebar/buttons) and keeps the content", async () => {
  await page.emulateMedia({ media: "print" });
  const sidebarVisible = await page.locator("aside").first().isVisible();
  const printBtn = await page.locator('button:has-text("Print")').isVisible();
  assert(!sidebarVisible && !printBtn, `sidebar visible=${sidebarVisible} print button visible=${printBtn}`);
  assert(await page.locator('h2:has-text("1. Executive summary")').isVisible(), "content hidden in print");
  await page.pdf({ path: join(WORK, "print-view.pdf"), format: "A4", printBackground: true });
  await page.emulateMedia({ media: "screen" });
});

await step("reports list shows the new report", async () => {
  await page.goto(`${BASE}/reports`);
  await page.waitForSelector("text=E2E Voice of Customer");
  await shot(page, "09-reports-list");
});

await step("settings: AI panel shows the demo provider; admin adds a team member", async () => {
  await page.click('nav a:has-text("Settings")');
  await page.waitForURL("**/settings");
  await page.waitForSelector("text=Provider:");
  assert(new RegExp(`Provider:\\s*${PROVIDER}`).test((await page.textContent("main")).replace(/\s+/g, " ")), "provider line missing");
  await page.fill("#m-name", "Eve Newhire");
  await page.fill("#m-email", "eve@e2e.test");
  await page.selectOption("#m-role", "VIEWER");
  await page.fill("#m-password", "Newhire-pass-2026");
  await page.click('button:has-text("Add member")');
  await page.waitForSelector("text=eve@e2e.test");
  await shot(page, "10-settings", true);
});

await step("last admin cannot be removed or demoted (server rule shown in the UI)", async () => {
  const meRow = page.locator("tr", { hasText: "Dana Admin" });
  await meRow.locator("select").selectOption("VIEWER").catch(() => {});
  await page.waitForTimeout(1200);
  await page.reload();
  assert(await page.locator("tr", { hasText: "Dana Admin" }).locator("select").inputValue() === "ADMIN", "last admin was demoted!");
});

// ----- a second, read-only user in a separate browser context
const vctx = await browser.newContext({ extraHTTPHeaders: HDRS, viewport: { width: 1360, height: 860 } });
const vpage = await vctx.newPage();
watch(vpage, "viewer");
await step("viewer: read-only UI and server-enforced 403 on writes", async () => {
  await login(vpage, "viewer@demo.loop.test", "Demo-Viewer-2026");
  await vpage.goto(`${BASE}/inbox`);
  await vpage.waitForSelector("text=Read-only access");
  assert((await vpage.locator('button:has-text("Import CSV")').count()) === 0, "viewer sees import");
  assert((await vpage.locator('input[aria-label="Select feedback"]').count()) === 0, "viewer sees bulk select");
  const post = await vpage.request.post(`${BASE}/api/feedback`, { data: { content: "Viewer should not be able to write this", channel: "NPS_SURVEY" } });
  assert(post.status() === 403, `POST status ${post.status()}`);
  assert((await vpage.request.post(`${BASE}/api/reports`, { data: {} })).status() === 403, "viewer could create report");
  assert((await vpage.request.get(`${BASE}/api/workspaces/members`)).status() === 403, "viewer could list members");
  await vpage.goto(`${BASE}/reports`);
  assert((await vpage.locator('button:has-text("Generate report")').count()) === 0, "viewer sees generate");
  await vpage.waitForSelector("text=E2E Voice of Customer");
});

await step("viewer can read reports and download the PDF, and Ask LOOP works", async () => {
  const link = await vpage.locator("main a[href^='/reports/']").first().getAttribute("href");
  const id = link.split("/").pop();
  const pdf = await vpage.request.get(`${BASE}/api/reports/${id}/export`);
  assert(pdf.status() === 200 && pdf.headers()["content-type"] === "application/pdf", `pdf status ${pdf.status()}`);
  await vpage.goto(`${BASE}/ask-loop`);
  // The fake provider's embeddings match on shared words, so a live run asks about the same words the seed comments use.
  await vpage.fill("#ask-input", LIVE ? "Why does the PDF export crash?" : "What do users think about onboarding?");
  await vpage.keyboard.press("Enter");
  await vpage.waitForSelector("text=Answer from", { timeout: 30000 });
});

await step("a new workspace is isolated: registering shows an empty product and cannot read demo data", async () => {
  const rctx = await browser.newContext({ extraHTTPHeaders: HDRS, viewport: { width: 1360, height: 860 } });
  const rp = await rctx.newPage();
  watch(rp, "register");
  await rp.goto(`${BASE}/register`);
  await rp.fill("#name", "Rae Founder");
  await rp.fill("#email", "rae@newco.test");
  await rp.fill("#workspaceName", "NewCo");
  await rp.fill("#password", "founder-pass-2026");
  await Promise.all([rp.waitForURL("**/dashboard", { timeout: 30000 }), rp.click('button[type="submit"]')]);
  await rp.waitForSelector("text=No feedback in this period");
  const list = await (await rp.request.get(`${BASE}/api/feedback`)).json();
  assert(list.data.total === 0, `new workspace sees ${list.data.total} items`);
  const demoId = (await (await page.request.get(`${BASE}/api/feedback?pageSize=1`)).json()).data.items[0].id;
  assert((await rp.request.get(`${BASE}/api/feedback/${demoId}`)).status() === 404, "guessed id from another workspace not 404");
  const rep = await (await page.request.get(`${BASE}/api/reports`)).json();
  assert((await rp.request.get(`${BASE}/api/reports/${rep.data.items[0].id}`)).status() === 404, "other workspace's report readable");
  await shot(rp, "11-new-workspace");
  await rctx.close();
});

// ----- responsive checks
const mctx = await browser.newContext({ extraHTTPHeaders: HDRS, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const mpage = await mctx.newPage();
watch(mpage, "mobile");
await step("mobile (390px): no horizontal overflow on every main page; menu drawer works", async () => {
  await login(mpage, "analyst@demo.loop.test", "Demo-Analyst-2026");
  for (const p of ["/dashboard", "/inbox", "/themes", "/ask-loop", "/reports", "/settings"]) {
    await mpage.goto(`${BASE}${p}`);
    await mpage.waitForLoadState("networkidle");
    const over = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(over <= 1, `${p} overflows by ${over}px`);
  }
  await mpage.goto(`${BASE}/dashboard`);
  await mpage.waitForLoadState("networkidle");
  await mpage.click('button[aria-label="Open menu"]');
  await mpage.waitForSelector('[role=dialog] a:has-text("Reports")');
  await shot(mpage, "12-mobile-menu");
  await mpage.click('[role=dialog] a:has-text("Inbox")');
  await mpage.waitForURL("**/inbox");
  await mpage.waitForSelector('h1:has-text("Feedback inbox")');
  await shot(mpage, "13-mobile-inbox");
});

await step("tablet (820px): dashboard and report fit the screen", async () => {
  const tctx = await browser.newContext({ extraHTTPHeaders: HDRS, viewport: { width: 820, height: 1100 } });
  const tp = await tctx.newPage();
  watch(tp, "tablet");
  await login(tp, "analyst@demo.loop.test", "Demo-Analyst-2026");
  await tp.waitForSelector(".recharts-surface");
  assert((await tp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, "tablet dashboard overflows");
  await shot(tp, "14-tablet-dashboard");
  await tctx.close();
});

await step("insights: dashboard card, then the full page with ranked priorities and how they are calculated", async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.waitForSelector("text=See all and what to fix first");
  await page.click("text=See all and what to fix first");
  await page.waitForURL("**/insights");
  await page.waitForSelector("h2:has-text('What to fix first')");
  assert((await page.locator('[aria-label^="Priority "]').count()) >= 1, "no ranked priorities");
  assert((await page.locator("h2:has-text('What we noticed')").count()) === 1, "no findings section");
  await page.click("summary:has-text('How is this calculated?')");
  await page.waitForSelector("text=negative mentions × (1 + growth)");
  await shot(page, "16-insights", true);
  await page.click('nav[aria-label="Period"] >> text=7 days');
  await page.waitForURL("**/insights?range=7d");
  assert(/aria-current="page"/.test(await page.content()), "the chosen period is not marked");
});

await step("customers: summary and table, health badges explain themselves, and a customer opens a filtered inbox", async () => {
  await page.goto(`${BASE}/customers`);
  await page.waitForSelector("h1:has-text('Customers')");
  assert((await page.locator("tbody tr").count()) >= 5, "too few customers listed");
  assert((await page.locator("tbody span[title*='days']").count()) >= 1, "health badges lack explanations");
  await shot(page, "17-customers", true);
  const link = page.locator("tbody tr td a").first();
  const name = ((await link.textContent()) ?? "").trim();
  await link.click();
  await page.waitForURL(/\/inbox\?customer=/);
  await page.waitForSelector("text=Showing feedback from");
  assert((await page.locator(`strong:has-text("${name}")`).count()) >= 1, "the customer chip is missing");
  assert((await page.locator('a[href^="/inbox/"]').count()) >= 1, "the filtered inbox is empty");
  await page.click("text=Show everyone");
  await page.waitForURL(`${BASE}/inbox`);
});

await step("export: the filtered inbox downloads as a real CSV that matches what the page says", async () => {
  await page.goto(`${BASE}/inbox?sentiment=NEGATIVE`);
  const label = (await page.locator('a:has-text("as CSV")').textContent()) ?? "";
  const expected = Number((/Export ([\d,]+) as CSV/.exec(label) ?? [])[1]?.replace(/,/g, ""));
  assert(expected > 0, `no count in "${label}"`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.click('a:has-text("as CSV")')]);
  assert(/^loop-feedback-\d{4}-\d{2}-\d{2}\.csv$/.test(download.suggestedFilename()), `filename ${download.suggestedFilename()}`);
  const file = join(WORK, "export.csv");
  await download.saveAs(file);
  const bytes = readFileSync(file);
  assert(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, "no UTF-8 byte order mark for Excel");
  const rows = Papa.parse(bytes.toString("utf8").replace(/^\uFEFF/, "").trim(), { skipEmptyLines: true }).data;
  assert(rows[0][0] === "id" && rows[0][10] === "content", `header ${rows[0]}`);
  assert(rows.length - 1 === expected, `file has ${rows.length - 1} rows, the page said ${expected}`);
  assert(rows.slice(1).every((r) => r[4] === "NEGATIVE"), "the export ignored the sentiment filter");
});

await step("detail page: similar feedback, a safe editable draft reply (formal tone differs), and viewers do not get the drafter", async () => {
  await page.goto(`${BASE}/inbox?sentiment=NEGATIVE`);
  await page.locator('a[href^="/inbox/"]').first().click();
  await page.waitForSelector("h2:has-text('Similar feedback')");
  await page.waitForSelector("text=/\\d+% similar/");
  const url = page.url();
  assert((await page.locator("text=It never sends anything").count()) === 1, "the 'never sends' reassurance is missing");
  await page.click('button:has-text("Draft a reply")');
  await page.waitForSelector("#reply-text");
  const friendly = await page.inputValue("#reply-text");
  assert(/sorry/i.test(friendly), `a negative item should be apologised to: ${friendly}`);
  assert(!/refund|tomorrow|guarantee|promise|within \d/i.test(friendly), `the draft makes a promise: ${friendly}`);
  await page.selectOption("#reply-tone", "formal");
  await page.click('button:has-text("Draft again")');
  await page.waitForFunction(() => /apologise/i.test(document.querySelector("#reply-text").value), null, { timeout: 30000 });
  await page.fill("#reply-text", "My own edited wording for the customer.");
  assert((await page.inputValue("#reply-text")) === "My own edited wording for the customer.", "the draft is not editable");
  await shot(page, "18-detail-reply", true);
  const vctx = await browser.newContext({ extraHTTPHeaders: HDRS, viewport: { width: 1360, height: 900 } });
  const vp = await vctx.newPage();
  await vp.goto(`${BASE}/login`);
  await vp.fill("#email", "viewer@demo.loop.test");
  await vp.fill("#password", "Demo-Viewer-2026");
  await Promise.all([vp.waitForURL("**/dashboard", { timeout: 20000 }), vp.click('button[type="submit"]')]);
  await vp.goto(url);
  await vp.waitForSelector("h2:has-text('Similar feedback')");
  assert((await vp.locator("text=Reply to this customer").count()) === 0, "a viewer can see the reply drafter");
  await vctx.close();
});

await step("login lockout: after 5 wrong passwords the page says so (same for an unknown email), other emails are unaffected", async () => {
  const lctx = await browser.newContext({ extraHTTPHeaders: HDRS });
  const lp = await lctx.newPage();
  watch(lp, "lockout");
  const tryLogin = async (email, pw) => { await lp.goto(`${BASE}/login`); await lp.waitForLoadState("networkidle"); await lp.fill("#email", email); await lp.fill("#password", pw); await lp.click('button[type="submit"]'); };
  for (let i = 0; i < 5; i++) { await tryLogin("victim@e2e.test", `wrong-password-${i}`); await lp.waitForSelector("text=Email or password is incorrect."); }
  await tryLogin("victim@e2e.test", "wrong-password-again");
  try {
    await lp.waitForSelector("text=Too many failed attempts", { timeout: 15000 });
  } catch (e) {
    // keep evidence of what the LOGIN page showed (the generic failure screenshot is of the admin page)
    await lp.screenshot({ path: join(SHOTS, "FAILED-lockout-login-page.png"), fullPage: true }).catch(() => {});
    console.log("EVIDENCE lockout page text:", ((await lp.textContent("body").catch(() => "")) ?? "").replace(/\s+/g, " ").slice(0, 300));
    throw e;
  }
  await shot(lp, "15-login-locked");
  await tryLogin("someone.else@e2e.test", "wrong-password-1"); // a different account is not locked
  await lp.waitForSelector("text=Email or password is incorrect.");
  await lctx.close();
});

await step("API limit: the 11th 'update themes' request in an hour is a 429 with Retry-After", async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await page.request.post(`${BASE}/api/ai/cluster`);
  assert(last.status() === 429, `status ${last.status()}`);
  assert(Number(last.headers()["retry-after"]) > 0, "no Retry-After header");
  assert((await last.json()).error.code === "RATE_LIMITED", "wrong error code");
});

await step("logout ends the session: protected pages redirect and the API returns 401", async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.click('button:has-text("Log out")');
  await page.waitForURL(BASE + "/", { timeout: 15000 });
  await page.goto(`${BASE}/dashboard`);
  assert(page.url().includes("/login"), `still signed in: ${page.url()}`);
  assert((await page.request.get(`${BASE}/api/feedback`)).status() === 401, "API still open after logout");
});

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\nRESULT ${results.length - failed.length}/${results.length} passed`);
console.log("PROBLEMS", JSON.stringify([...new Set(problems)], null, 1));
console.log(`Screenshots and files: ${WORK}`);
process.exitCode = failed.length ? 1 : 0;
writeFileSync(join(WORK, "results.json"), JSON.stringify({ results, problems: [...new Set(problems)] }, null, 2));
