export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-5">
      <div className="h-7 w-48 rounded-lg bg-surface-line" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-surface-line" />
        ))}
      </div>
      <div className="h-72 rounded-xl bg-surface-line" />
    </div>
  );
}
