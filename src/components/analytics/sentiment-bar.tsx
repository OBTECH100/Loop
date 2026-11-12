export function SentimentBar({ positive, neutral, negative }: { positive: number; neutral: number; negative: number }) {
  const total = positive + neutral + negative;
  if (total === 0) return <p className="text-xs text-ink-faint">Not classified yet</p>;
  const w = (n: number) => `${(n / total) * 100}%`;
  return (
    <div role="img" aria-label={`${positive} positive, ${neutral} neutral, ${negative} negative`}>
      <div className="flex h-2 overflow-hidden rounded-full bg-surface">
        <div style={{ width: w(positive), background: "#2F8F5B" }} />
        <div style={{ width: w(neutral), background: "#D9962B" }} />
        <div style={{ width: w(negative), background: "#C94040" }} />
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        {positive} positive · {neutral} neutral · {negative} negative
      </p>
    </div>
  );
}
