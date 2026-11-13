import Link from "next/link";
import { ArrowRight, BarChart3, FileText, Inbox, Sparkles, Tags, Wand2 } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { buttonClass } from "@/components/ui/button-styles";
import { Reveal } from "@/components/marketing/reveal";
import { ProductPreview } from "@/components/marketing/product-preview";

const features = [
  {
    icon: Wand2,
    title: "AI feedback classification",
    body: "Every comment gets a sentiment, a score and a feature area, with a short explanation you can check.",
  },
  {
    icon: Tags,
    title: "Intelligent theme discovery",
    body: "Similar feedback is grouped into named themes, so patterns surface without manual tagging.",
  },
  {
    icon: BarChart3,
    title: "Customer sentiment analytics",
    body: "Track volume, sentiment and channels over time and compare against the previous period.",
  },
  {
    icon: Sparkles,
    title: "Ask LOOP assistant",
    body: "Ask plain-language questions and get answers that link back to the real customer comments behind them.",
  },
  {
    icon: FileText,
    title: "Voice-of-customer reports",
    body: "Turn any date range into a shareable report with themes, quotes and recommended actions.",
  },
  {
    icon: Inbox,
    title: "Centralized feedback management",
    body: "Support tickets, reviews, surveys, call notes and community posts in one searchable inbox.",
  },
];

const steps = [
  { title: "Collect customer feedback", body: "Add feedback by hand, import a CSV, or connect channels as they become available." },
  { title: "Let AI understand it", body: "Sentiment, feature area and themes are assigned automatically and can be reviewed." },
  { title: "Discover important insights", body: "Spot growing issues and spikes before they become escalations." },
  { title: "Make better decisions", body: "Prioritise with evidence, then share a report your whole team can act on." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-surface-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Wordmark />
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-soft md:flex" aria-label="Sections">
            <a href="#features" className="hover:text-ink">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-ink">
              How it works
            </a>
          </nav>
          <nav className="flex items-center gap-2" aria-label="Account">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-soft hover:text-ink">
              Log in
            </Link>
            <Link href="/register" className={buttonClass("primary", "sm")}>
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,#E0E7FF_0%,rgba(255,255,255,0)_70%)]"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-16 sm:pt-24">
            <Reveal className="mx-auto max-w-3xl text-center">
              <p className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-full border border-surface-line bg-white px-3 py-1 text-xs font-medium text-ink-soft shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-ai-500" aria-hidden="true" />
                AI-powered customer feedback intelligence
              </p>
              <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-navy-900 sm:text-6xl">
                Turn customer feedback into your next big opportunity.
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg text-ink-soft">
                Project LOOP helps businesses understand customer sentiment, discover emerging themes and make smarter decisions using
                AI-powered feedback intelligence.
              </p>
              <div className="mt-9 flex flex-wrap justify-center gap-3">
                <Link href="/register" className={buttonClass("primary", "lg")}>
                  Get started <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <a href="#features" className={buttonClass("secondary", "lg")}>
                  Explore features
                </a>
              </div>
              <p className="mt-4 text-sm text-ink-faint">Understand your customers. Act with confidence.</p>
            </Reveal>
            <Reveal delay={0.12} className="mx-auto mt-14 max-w-4xl">
              <ProductPreview />
              <p className="mt-3 text-center text-xs text-ink-faint">Illustrative preview with sample numbers.</p>
            </Reveal>
          </div>
        </section>

        <section id="features" className="border-t border-surface-line bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <Reveal className="max-w-2xl">
              <p className="text-sm font-medium text-brand-600">Features</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-navy-900">
                Everything customers say, in one place you can act on
              </h2>
            </Reveal>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, body }, i) => (
                <Reveal key={title} delay={(i % 3) * 0.06}>
                  <div className="h-full rounded-xl border border-surface-line bg-white p-6 shadow-card transition-shadow hover:shadow-pop">
                    <span
                      className={`mb-4 flex h-10 w-10 items-center justify-center rounded-lg ${title.includes("Ask") || title.includes("AI") ? "bg-ai-50 text-ai-700" : "bg-brand-50 text-brand-600"}`}
                    >
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <h3 className="font-semibold text-navy-900">{title}</h3>
                    <p className="mt-1.5 text-sm text-ink-soft">{body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-20">
          <Reveal className="max-w-2xl">
            <p className="text-sm font-medium text-brand-600">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-navy-900">From raw comments to confident decisions</h2>
          </Reveal>
          <ol className="mt-10 grid gap-6 md:grid-cols-4">
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.07}>
                <li className="relative list-none border-t-2 border-navy-900 pt-5">
                  <span className="text-sm font-semibold text-brand-600">0{i + 1}</span>
                  <h3 className="mt-1 font-semibold text-navy-900">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-ink-soft">{s.body}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </section>

        <section className="px-5 pb-20">
          <Reveal className="mx-auto max-w-6xl overflow-hidden rounded-2xl bg-navy-900 px-8 py-14 text-center">
            <h2 className="text-3xl font-semibold tracking-tight text-white">Close the loop on customer feedback</h2>
            <p className="mx-auto mt-3 max-w-xl text-navy-200">
              Create a workspace in a minute, or log in to the demo to explore sample data.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/register" className={buttonClass("primary", "lg")}>
                Create a workspace
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center rounded-lg border border-white/20 px-5 text-sm font-medium text-white hover:bg-white/10"
              >
                Log in
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-surface-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-ink-soft">
          <Wordmark className="text-base" />
          <p>Understand your customers. Act with confidence.</p>
          <nav className="flex gap-5" aria-label="Footer">
            <Link href="/login" className="hover:text-ink">
              Log in
            </Link>
            <Link href="/register" className="hover:text-ink">
              Register
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
