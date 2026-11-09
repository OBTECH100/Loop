import Link from "next/link";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";

const steps = [
  {
    title: "Collect",
    body: "Pull in support tickets, app-store reviews, NPS surveys, sales call notes and community posts. Add one by hand or import a CSV.",
  },
  {
    title: "Understand",
    body: "Every piece of feedback is classified by sentiment, feature area and theme, and similar feedback is grouped so patterns surface on their own.",
  },
  {
    title: "Act",
    body: "Ask LOOP a question in plain language and get an answer that links back to the real customer comments behind it, then share a Voice-of-Customer report.",
  },
];

const capabilities = [
  ["Sentiment and themes", "Each comment gets a sentiment score, a feature area and named themes you can filter and trend over time."],
  ["Answers with receipts", "Ask LOOP only answers from feedback it retrieved, cites the records, and says so when the evidence is thin."],
  ["Spike detection", "See which themes are growing against the previous period before they become escalations."],
  ["Workspaces and roles", "Each company’s data is isolated. Admins manage the team; analysts work the feedback; viewers read."],
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-surface-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Wordmark />
          <nav className="flex items-center gap-2" aria-label="Account">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-soft hover:text-ink">
              Log in
            </Link>
            <Link href="/register">
              <Button size="sm">Create workspace</Button>
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight text-navy-900 sm:text-6xl">
            Close the loop on customer feedback.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-ink-soft">
            Customers tell you what is broken, confusing and great in dozens of places. LOOP gathers it all, finds the patterns, and lets
            you ask it questions it can back up.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/register">
              <Button className="h-11 px-5">Create a workspace</Button>
            </Link>
            <Link href="/login">
              <Button variant="secondary" className="h-11 px-5">
                Log in to the demo
              </Button>
            </Link>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-surface-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.title}>
                <p className="text-sm font-medium text-brand-600">Step {i + 1}</p>
                <h2 className="mt-1 text-xl font-semibold text-navy-900">{s.title}</h2>
                <p className="mt-2 text-ink-soft">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-semibold text-navy-900">Built for teams who act on what customers say</h2>
          <dl className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {capabilities.map(([t, d]) => (
              <div key={t}>
                <dt className="font-medium text-navy-900">{t}</dt>
                <dd className="mt-1 text-ink-soft">{d}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t border-surface-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-ink-faint">
          <Wordmark className="text-base" />
          <p>Close the loop on customer feedback.</p>
        </div>
      </footer>
    </div>
  );
}
