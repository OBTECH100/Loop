import { LoopMark } from "@/components/ui/wordmark";

/**
 * Illustrative product preview drawn in HTML/SVG. The numbers are sample values for the
 * marketing page only and are labelled as such. They are not read from any database.
 */
const BARS = [38, 52, 44, 61, 57, 72, 66, 84, 78, 92, 88, 97];

export function ProductPreview({ compact = false }: { compact?: boolean }) {
  const pts = BARS.map((v, i) => `${(i / (BARS.length - 1)) * 300},${110 - v}`).join(" ");
  return (
    <div
      className="overflow-hidden rounded-2xl border border-surface-line bg-surface-card shadow-pop"
      role="img"
      aria-label="Illustrative preview of the LOOP dashboard with sample data"
    >
      <div className="flex items-center gap-1.5 border-b border-surface-line bg-surface px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-negative-500/60" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-500/60" />
        <span className="h-2.5 w-2.5 rounded-full bg-positive-500/60" />
        <span className="ml-3 rounded-md bg-surface-card px-2 py-0.5 text-[10px] text-ink-faint">loop · dashboard · sample data</span>
      </div>
      <div className="grid grid-cols-[56px_1fr] sm:grid-cols-[150px_1fr]">
        <div className="hidden bg-navy-900 p-3 sm:block">
          <div className="mb-4 flex items-center gap-1.5 text-white">
            <LoopMark size={16} />
            <span className="text-xs font-semibold">LOOP</span>
          </div>
          {["Dashboard", "Inbox", "Themes", "Analytics", "Ask LOOP"].map((l, i) => (
            <div key={l} className={`mb-1 rounded-md px-2 py-1.5 text-[10px] ${i === 0 ? "bg-navy-700 text-white" : "text-navy-300"}`}>
              {l}
            </div>
          ))}
        </div>
        <div className="bg-surface p-3 sm:hidden" />
        <div className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              ["Total feedback", "1,284", "+12.4%", "text-positive-700"],
              ["Negative", "21%", "−3.1 pts", "text-positive-700"],
              ["Active themes", "14", "+2", "text-ink-soft"],
              ["Needs review", "37", "+8", "text-negative-700"],
            ].map(([l, v, d, c]) => (
              <div key={l} className="rounded-lg border border-surface-line bg-surface-card p-2.5">
                <p className="text-[9px] text-ink-soft">{l}</p>
                <p className="mt-0.5 text-base font-semibold text-ink">{v}</p>
                <p className={`text-[9px] ${c}`}>{d}</p>
              </div>
            ))}
          </div>
          {!compact && (
            <div className="grid gap-2.5 sm:grid-cols-[1.6fr_1fr]">
              <div className="rounded-lg border border-surface-line bg-surface-card p-3">
                <p className="mb-1 text-[10px] font-medium text-ink">Feedback volume</p>
                <svg viewBox="0 0 300 120" className="h-24 w-full" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="pv" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#315BEA" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#315BEA" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon points={`0,120 ${pts} 300,120`} fill="url(#pv)" />
                  <polyline
                    points={pts}
                    fill="none"
                    stroke="#4B73F0"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    pathLength="1"
                    strokeDasharray="1"
                    className="animate-draw"
                  />
                </svg>
              </div>
              <div className="rounded-lg border border-surface-line bg-surface-card p-3">
                <p className="mb-1 text-[10px] font-medium text-ink">Sentiment</p>
                <div className="flex items-center gap-3">
                  <svg viewBox="0 0 42 42" className="h-20 w-20 -rotate-90" aria-hidden="true">
                    <circle cx="21" cy="21" r="15.9" fill="none" stroke="#16A37A" strokeWidth="6" strokeDasharray="58 42" />
                    <circle
                      cx="21"
                      cy="21"
                      r="15.9"
                      fill="none"
                      stroke="#E9A23B"
                      strokeWidth="6"
                      strokeDasharray="21 79"
                      strokeDashoffset="-58"
                    />
                    <circle
                      cx="21"
                      cy="21"
                      r="15.9"
                      fill="none"
                      stroke="#E05252"
                      strokeWidth="6"
                      strokeDasharray="21 79"
                      strokeDashoffset="-79"
                    />
                  </svg>
                  <ul className="space-y-1 text-[9px] text-ink-soft">
                    <li>
                      <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-positive-500" />
                      Positive
                    </li>
                    <li>
                      <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-neutral-500" />
                      Neutral
                    </li>
                    <li>
                      <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-negative-500" />
                      Negative
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
