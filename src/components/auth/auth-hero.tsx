"use client";

import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, ChevronDown, Settings, TrendingUp, Users, Zap, type LucideIcon } from "lucide-react";
import { LoopMark, Wordmark } from "@/components/ui/wordmark";
import { AnimatedValue } from "@/components/ui/motion";

const FEATURES: { icon: LucideIcon; text: string }[] = [
  { icon: BarChart3, text: "Turn customer feedback into actionable insights" },
  { icon: Zap, text: "Discover trends and solve problems early" },
  { icon: Users, text: "Make smarter decisions with AI" },
];

const rise = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } },
};

/** The brand side of the auth card. Always dark, in both light and dark themes. */
export function AuthHero() {
  const register = usePathname().startsWith("/register");
  return (
    <aside
      className="relative isolate hidden min-h-[780px] flex-col overflow-hidden bg-[linear-gradient(155deg,#0A1745_0%,#0F2A7A_48%,#1D44C7_100%)] p-10 text-white lg:flex xl:p-12"
      aria-label="About LOOP"
    >
      <Decor />

      <motion.div
        className="relative z-10 flex flex-1 flex-col"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09 } } }}
      >
        <motion.div variants={rise} className="flex items-center justify-between">
          <Wordmark light href="/" />
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-sm font-medium backdrop-blur">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34D399] opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
            </span>
            AI-Powered
          </span>
        </motion.div>

        <motion.div variants={rise} className="mt-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.h2
              key={register ? "r" : "l"}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="text-5xl font-bold leading-[1.08] tracking-tight xl:text-[3.4rem]"
            >
              {register ? "Get started with" : "Welcome back to"}
              <span className="block bg-gradient-to-r from-[#5C8DFF] to-[#8FB0FF] bg-clip-text text-transparent">Project LOOP</span>
            </motion.h2>
          </AnimatePresence>
          <p className="mt-5 text-xl font-medium leading-snug text-white/85">
            Understand Your Customers.
            <br />
            Act With Confidence.
          </p>
        </motion.div>

        <ul className="mt-8 space-y-4">
          {FEATURES.map(({ icon: Icon, text }) => (
            <motion.li key={text} variants={rise} className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15 backdrop-blur">
                <Icon size={22} className="text-[#9DB8FF]" aria-hidden="true" />
              </span>
              <span className="max-w-[15rem] text-[15px] leading-snug text-white/80">{text}</span>
            </motion.li>
          ))}
        </ul>

        <motion.div variants={rise} className="relative mt-auto h-[260px] pt-6">
          <div className="absolute right-0 top-0 z-20 animate-float" aria-hidden="true">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur-md">
              <TrendingUp size={28} className="text-white" />
            </span>
          </div>
          <MiniDashboard />
        </motion.div>
      </motion.div>
    </aside>
  );
}

function Decor() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      <div className="absolute -right-28 top-[34%] h-[520px] w-[520px] animate-drift rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(76,120,255,0.55),rgba(76,120,255,0)_68%)]" />
      <div className="absolute -left-20 bottom-24 h-[360px] w-[360px] animate-drift-slow rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.22),transparent_70%)]" />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 780" preserveAspectRatio="none" fill="none">
        <path d="M-20 330C150 300 220 210 360 150S560 90 640 120" stroke="white" strokeOpacity="0.07" strokeWidth="1.5" />
        <path d="M-20 520C180 470 330 520 470 380S600 250 640 240" stroke="white" strokeOpacity="0.06" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

const NAV = ["Dashboard", "Feedback", "Themes", "Analytics", "Ask LOOP", "Reports", "Settings"];

/** A small illustration of the product. The numbers are sample values and are labelled as such. */
function MiniDashboard() {
  return (
    <div
      className="absolute inset-x-0 bottom-0"
      style={{ perspective: 1400 }}
      role="img"
      aria-label="Illustrative LOOP dashboard preview with sample data"
    >
      <motion.div
        initial={{ y: 70, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 70, damping: 16, delay: 0.5 }}
        style={{ rotate: -4, transformOrigin: "20% 100%" }}
      >
        <div className="animate-float-slow overflow-hidden rounded-2xl bg-white p-3 text-slate-900 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.6)] ring-1 ring-white/60">
          <div className="grid grid-cols-[88px_1fr] gap-3">
            <div className="rounded-xl bg-slate-50 p-2">
              <div className="mb-2 flex items-center gap-1 px-1">
                <LoopMark size={14} />
                <span className="text-[10px] font-bold">LOOP</span>
              </div>
              {NAV.map((n, i) => (
                <div
                  key={n}
                  className={`mb-0.5 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[8px] ${i === 0 ? "bg-blue-100 font-semibold text-blue-700" : "text-slate-500"}`}
                >
                  {n === "Settings" ? <Settings size={8} /> : <span className="h-1.5 w-1.5 rounded-sm bg-current opacity-60" />}
                  {n}
                </div>
              ))}
            </div>
            <div className="min-w-0">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-bold leading-tight">Good morning!</p>
                  <p className="text-[7.5px] text-slate-500">Here’s what’s happening with your customers.</p>
                </div>
                <span className="flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[7.5px] text-slate-600">
                  Last 30 days <ChevronDown size={8} />
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  { l: "Total Feedback", v: "12.5K", d: "↑ +12%", c: "text-emerald-600" },
                  { l: "Negative", v: "1.8K", d: "↓ -8%", c: "text-rose-500" },
                  { l: "Active Themes", v: "24", d: "↑ +2%", c: "text-emerald-600" },
                ].map((k) => (
                  <div key={k.l} className="rounded-lg border border-slate-100 bg-white p-1.5 shadow-sm">
                    <p className="text-[7px] text-slate-500">{k.l}</p>
                    <AnimatedValue value={k.v} className="text-[13px] font-bold leading-tight" />
                    <p className={`text-[7px] font-medium ${k.c}`}>{k.d}</p>
                  </div>
                ))}
              </div>
              <div className="mt-1.5 grid grid-cols-[1.5fr_1fr] gap-1.5">
                <div className="rounded-lg border border-slate-100 p-1.5">
                  <p className="text-[8px] font-semibold">Feedback Trend</p>
                  <svg viewBox="0 0 200 64" className="mt-0.5 h-[58px] w-full" aria-hidden="true">
                    <defs>
                      <linearGradient id="ah-a" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#315BEA" stopOpacity="0.25" />
                        <stop offset="1" stopColor="#315BEA" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 52 L18 44 L34 48 L52 34 L68 40 L86 24 L104 32 L122 22 L140 30 L158 12 L176 20 L200 8 L200 64 L0 64Z"
                      fill="url(#ah-a)"
                    />
                    <path
                      d="M0 52 L18 44 L34 48 L52 34 L68 40 L86 24 L104 32 L122 22 L140 30 L158 12 L176 20 L200 8"
                      fill="none"
                      stroke="#315BEA"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      pathLength={1}
                      strokeDasharray={1}
                      className="animate-draw"
                    />
                    <circle cx="122" cy="22" r="2.6" fill="#fff" stroke="#315BEA" strokeWidth="1.4" />
                    <rect x="108" y="4" width="28" height="12" rx="3" fill="#0F172A" />
                    <text x="122" y="12.6" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff">
                      2.4K
                    </text>
                  </svg>
                </div>
                <div className="rounded-lg border border-slate-100 p-1.5">
                  <p className="text-[8px] font-semibold">Sentiment</p>
                  <p className="text-[7px] text-slate-500">78% Positive</p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <svg viewBox="0 0 42 42" className="h-11 w-11 -rotate-90" aria-hidden="true">
                      <circle cx="21" cy="21" r="15.9" fill="none" stroke="#16A37A" strokeWidth="6" strokeDasharray="78 22" />
                      <circle
                        cx="21"
                        cy="21"
                        r="15.9"
                        fill="none"
                        stroke="#E9A23B"
                        strokeWidth="6"
                        strokeDasharray="12 88"
                        strokeDashoffset="-78"
                      />
                      <circle
                        cx="21"
                        cy="21"
                        r="15.9"
                        fill="none"
                        stroke="#E05252"
                        strokeWidth="6"
                        strokeDasharray="10 90"
                        strokeDashoffset="-90"
                      />
                    </svg>
                    <ul className="space-y-0.5 text-[7px] text-slate-600">
                      {[
                        ["Positive", "#16A37A"],
                        ["Neutral", "#E9A23B"],
                        ["Negative", "#E05252"],
                      ].map(([n, c]) => (
                        <li key={n} className="flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
                          {n}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p className="mt-1.5 text-right text-[7px] text-slate-400">Sample data for illustration</p>
        </div>
      </motion.div>
    </div>
  );
}
