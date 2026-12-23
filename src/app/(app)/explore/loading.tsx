export default function Loading() {
  return <div className="mx-auto max-w-6xl p-8" role="status">
    <p className="text-sm font-medium">Loading season…</p>
    <div className="mt-4 h-20 rounded-xl bg-[var(--card-bg)]" />
    <div className="mt-4 h-96 rounded-xl bg-[var(--card-bg)]" />
  </div>
}
