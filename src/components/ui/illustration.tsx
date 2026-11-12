/** Friendly empty-state art: the LOOP ring with a few feedback "bubbles" orbiting it. Pure SVG, animates only if motion is allowed. */
export function LoopIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} role="img" aria-label="" aria-hidden="true">
      <defs>
        <linearGradient id="li-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4B73F0" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <circle cx="80" cy="60" r="34" fill="none" stroke="rgb(var(--c-line))" strokeWidth="2" strokeDasharray="3 6" />
      <path d="M114 60a34 34 0 1 1-10-24" fill="none" stroke="url(#li-g)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="104" cy="36" r="6" fill="#4B73F0" />
      <g className="animate-float">
        <rect x="14" y="22" width="38" height="20" rx="8" fill="rgb(var(--c-card))" stroke="rgb(var(--c-line))" />
        <rect x="21" y="29" width="18" height="3" rx="1.5" fill="rgb(var(--c-ink-faint))" />
        <rect x="21" y="35" width="11" height="3" rx="1.5" fill="rgb(var(--c-line))" />
      </g>
      <g className="animate-float-slow">
        <rect x="112" y="76" width="36" height="20" rx="8" fill="rgb(var(--c-card))" stroke="rgb(var(--c-line))" />
        <circle cx="122" cy="86" r="3.5" fill="#16A37A" />
        <rect x="130" y="84" width="12" height="3" rx="1.5" fill="rgb(var(--c-line))" />
      </g>
    </svg>
  );
}
