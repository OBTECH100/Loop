# Demo video script (3 to 5 minutes)

Target length **4:30**. Speak at about 150 words a minute. Every click below was exercised by the browser test suite, but **the video has not been recorded**. Do a dry run first.

## Before you record

- [ ] Fresh database: `npm run db:seed`, then `npm run dev` (or your deployed demo).
- [ ] Browser at about 1440×900, zoom 100%, a clean profile, notifications off, bookmarks bar hidden. Use a second window to show the mobile view at the end if you want it.
- [ ] Logged out. Keep the three demo logins handy (README).
- [ ] Have `docs/demo/demo-import.csv` ready to pick in the file dialog.
- [ ] Decide your provider. With the offline mock a "Demo AI" notice is shown; say so rather than hide it.
- [ ] **If you use Gemini's free tier:** run `npm run ai:check` first and fix any failure; then **Settings → Generate missing embeddings** (the seed was embedded with the mock). Do a dry run: the free tier allows only a few requests a minute, so avoid asking five questions in ten seconds. The amber "Gemini free tier" notice will be visible on some pages. Say that you are using demo data on purpose.
- [ ] With a live provider the new feedback you type is classified by the real model, so its sentiment and themes may differ from the seed's. That is fine; say "this one was classified by Gemini just now".
- [ ] Rehearse the typed feedback: *The invoice PDF export crashes every time on my iPad, very frustrating and slow*

## Timeline

| Time | Screen and action | Say (adapt to your own words) |
|---|---|---|
| 0:00 | **Landing page.** Slowly scroll. Click **Log in** | "Customers tell you what's broken and what works in dozens of places. LOOP gathers it, finds the patterns, and answers questions it can back up. This is my internship project: a multi-tenant SaaS built with Next.js, PostgreSQL, pgvector and an AI provider layer." |
| 0:25 | Log in as **Admin**. **Dashboard**: point at the KPI cards, the volume line, the sentiment donut, the top-themes bars, trending issues | "Everything here is calculated from PostgreSQL, not hard-coded, and compared with the previous period. The seed data has a billing complaint spike. LOOP flags it as a spike and it appears under Trending issues." |
| 0:55 | **Feedback inbox.** Search `saml`, then clear. Apply a Negative filter. Open one item | "Server-side pagination and real full-text search with stemming. Each item has an AI sentiment, score, feature area and themes." |
| 1:20 | **Add feedback**: type the rehearsed sentence, choose Support ticket, **Save feedback** | "A new item is classified immediately: Negative, with themes. If the AI ever fails, the feedback is still saved and retried. After three failures it's flagged for human review." |
| 1:45 | **Import CSV** → choose `demo-import.csv` → **Import**. Point at the summary and the row errors | "CSV import validates every row. Four imported, one duplicate, two invalid, with the exact row numbers. Nothing is silently dropped." Click **Classify now** on the purple banner |
| 2:10 | (Optional, 10 s) **Simulate channels** | "These are labelled sample data. LOOP does not claim live integrations." |
| 2:20 | **Themes.** Open a theme with a Spike badge | "Similar feedback is grouped into named themes by embedding similarity. Each theme has its trend, sentiment split and mentions over time." |
| 2:45 | **Ask LOOP.** Click *What problems do customers report with exports?* Point at the citation chips; click a source's **Open in inbox** | "Ask LOOP retrieves the most relevant feedback from this workspace only, and every claim cites a real record. I can click through and check it." |
| 3:10 | Ask `quantum entanglement of tulips` | "And when the evidence isn't there, it says so. It doesn't invent an answer, and it doesn't even call the model." |
| 3:25 | **Reports** → **Generate report** → **Generate**. Scroll through the ten sections; point at the quotations | "Voice-of-Customer report. The numbers are calculated in code, the quotations are copied word for word from real feedback, and the AI only writes the narrative. That narrative is checked against the figures, and if it invents a number or a quote, it's rejected." Click **Download PDF** and open it |
| 4:00 | Log out. Log in as **Viewer**. Open **Inbox** and **Reports** | "Roles are enforced on the server, not just hidden in the UI. The viewer can read but can't write or generate. Each company's data is isolated, down to database constraints." |
| 4:20 | Back to the dashboard (or your editor on the README test table) | "460 automated tests plus a 36-scenario browser suite, including tests for tenant isolation, login lockout, a Content-Security-Policy that blocks injected scripts, and a test that checks the AI can't fabricate numbers or quotes. Limits I'm upfront about: live AI providers are untested, and there's no password reset yet." |
| 4:30 | End | "Thanks for watching." |

## Optional segments (swap in for Themes, or extend to about 6 minutes)

| Segment | Screen and action | Say |
|---|---|---|
| Insights (30 s) | **Insights**. Point at "What to fix first", open "How is this calculated?", then at a spike and "customers at risk" | "These findings are calculated from the data with fixed rules, so nothing is invented. Each one links to the evidence, and the ranking formula is shown." |
| Customers (20 s) | **Customers**. Point at the At risk badge, hover it, click a customer | "Health is a plain rule over the last 30 days. Click through to see exactly that customer's feedback." |
| Close the loop (40 s) | Open a negative item. Show **Similar feedback**, then **Draft a reply**, switch to Formal, edit the text | "LOOP finds similar feedback with no extra AI call, and drafts a reply. It never sends anything, and code rejects any draft that promises a fix, a date or a refund." |
| Export (10 s) | Inbox, filter to Negative, **Export … as CSV**, open the file | "Any view can be exported. Customer text can't run as a spreadsheet formula." |

## If something goes wrong on camera

- **Ask LOOP refuses a suggested question** with the mock provider: say "this is the honest refusal path", then click another suggestion. The six built-in suggestions all answer on the seed data.
- **Import shows different counts:** you imported the file earlier, so rows are "already existed". Reseed (`npm run db:seed`) and try again.
- **A report takes a while** with a live provider: cut the wait in editing.

## Recording tips

Record the screen at 1080p with your voice. Cut dead air. Keep the cursor slow. Add captions if your accent or audio is a concern. Export under the submission size limit, and re-watch once at normal speed to check nothing private (tokens, other tabs) appears.

---

# Self-feedback video (1 to 2 minutes)

Look at the camera, no slides. About 200 words. Suggested structure:

1. **What I built** (15 s): one sentence on LOOP.
2. **What I'm proudest of** (30 s). For example: making the AI auditable (verified citations, a checked report narrative), proving tenant isolation with tests, or finding real bugs by testing in a browser.
3. **What was hard** (30 s). For example: keeping data isolated across SQL, the ORM and the database; designing for AI that can fail or lie.
4. **What I learned** (20 s): a technical skill and a working-habits lesson.
5. **What I'd do next** (15 s): rate limiting, live-provider tuning, deployment hardening.

Be specific and honest. A concrete example beats a general claim.
