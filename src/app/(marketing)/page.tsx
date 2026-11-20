import Link from "next/link";
import { ArrowRight, Eye, FileCheck2, Inbox } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { ThemeToggle } from "@/components/ui/theme";
import { buttonClass } from "@/components/ui/button-styles";
import { Reveal } from "@/components/marketing/reveal";
import { HeroVisual } from "@/components/marketing/hero-visual";
import { FeatureBento } from "@/components/marketing/bento";
import { HowItWorks } from "@/components/marketing/how-it-works";

const promises = [
  { icon: Inbox, title: "One inbox", body: "Five channels, searchable together." },
  { icon: Eye, title: "Evidence first", body: "Every answer links to the real comment." },
  { icon: FileCheck2, title: "Reports in minutes", body: "Pick dates, get a shareable document." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-surface-card">
      <header className="sticky top-0 z-30 border-b border-surface-line bg-surface-card/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Wordmark />
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-soft md:flex" aria-label="Sections">
            <a href="#features" className="transition-colors hover:text-ink">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-ink">
              How it works
            </a>
          </nav>
          <nav className="flex items-center gap-1.5" aria-label="Account">
            <ThemeToggle />
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-soft transition-colors hover:text-ink">
              Log in
            </Link>
            <Link href="/register" className={buttonClass("primary", "sm")}>
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative">
          {/* Soft moving colour behind the hero. Decorative only. */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="absolute -left-24 -top-24 h-[28rem] w-[28rem] animate-drift rounded-full bg-brand-500/20 blur-3xl" />
            <div className="absolute -right-24 top-10 h-[26rem] w-[26rem] animate-drift rounded-full bg-ai-500/15 blur-3xl [animation-delay:-6s]" />
            <div
              className="absolute inset-0 opacity-[0.5] [mask-image:radial-gradient(60%_50%_at_50%_0%,black,transparent)]"
              style={{ backgroundImage: "radial-gradient(rgb(var(--c-line)) 1px, transparent 1px)", backgroundSize: "22px 22px" }}
            />
          </div>

          <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-16 sm:pt-24">
            <Reveal className="mx-auto max-w-3xl text-center">
              <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-surface-line bg-surface-card/80 px-3 py-1 text-xs font-medium text-ink-soft shadow-sm backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-ai-500" />
                  <span className="relative h-2 w-2 rounded-full bg-ai-500" />
                </span>
                AI-powered customer feedback intelligence
              </p>
              <h1 className="text-4xl font-semibold leading-[1.06] tracking-tight text-ink sm:text-6xl">
                Turn customer feedback into your next{" "}
                <span className="bg-gradient-to-r from-brand-600 via-ai-500 to-brand-500 bg-clip-text text-transparent">
                  big opportunity.
                </span>
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg text-ink-soft">
                Project LOOP helps businesses understand customer sentiment, discover emerging themes and make smarter decisions using
                AI-powered feedback intelligence.
              </p>
              <div className="mt-9 flex flex-wrap justify-center gap-3">
                <Link href="/register" className={`${buttonClass("primary", "lg")} group shadow-glow`}>
                  Get started <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
                <a href="#features" className={buttonClass("secondary", "lg")}>
                  Explore features
                </a>
              </div>
              <p className="mt-4 text-sm text-ink-faint">Understand your customers. Act with confidence.</p>
            </Reveal>

            <div className="mt-16">
              <HeroVisual />
              <p className="mt-10 text-center text-xs text-ink-faint">Illustrative preview with sample numbers.</p>
            </div>

            <ul className="mx-auto mt-12 grid grid-cols-1 max-w-4xl gap-4 sm:grid-cols-3">
              {promises.map(({ icon: Icon, title, body }, i) => (
                <Reveal key={title} delay={i * 0.08}>
                  <li className="flex items-start gap-3 rounded-xl border border-surface-line bg-surface-card/70 p-4 backdrop-blur">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">{title}</span>
                      <span className="block text-sm text-ink-soft">{body}</span>
                    </span>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        <section id="features" className="border-t border-surface-line bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <Reveal className="max-w-2xl">
              <p className="text-sm font-medium text-brand-600">Features</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                Everything customers say, in one place you can act on
              </h2>
            </Reveal>
            <FeatureBento />
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-24">
          <Reveal className="max-w-2xl">
            <p className="text-sm font-medium text-brand-600">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">From raw comments to confident decisions</h2>
          </Reveal>
          <HowItWorks />
        </section>

        <section className="px-5 pb-24">
          <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-navy-900 px-8 py-16 text-center">
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              <div className="absolute -left-10 -top-16 h-64 w-64 animate-drift rounded-full bg-brand-600/40 blur-3xl" />
              <div className="absolute -bottom-16 right-0 h-64 w-64 animate-drift rounded-full bg-ai-500/30 blur-3xl [animation-delay:-8s]" />
            </div>
            <div className="relative">
              <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Close the loop on customer feedback</h2>
              <p className="mx-auto mt-3 max-w-xl text-navy-200">
                Create a workspace in a minute, or log in to the demo to explore sample data.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/register" className={buttonClass("primary", "lg")}>
                  Create a workspace
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center rounded-lg border border-white/20 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  Log in
                </Link>
              </div>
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
