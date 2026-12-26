'use client'

import { StatTile } from '@/components/evidence/primitives'
import { cn } from '@/lib/utils'

/** Keep historical replays separate from the older result join.
 * Neither sample is the strict game-level record shown on Accuracy. */
interface Side {
  eyebrow: string
  n?: number
  brier?: number
  what: string
  /** Shown instead of the numbers when there is no sample at all. */
  empty: string
}

export function RecordsHero({
  historical,
  live,
  className,
}: {
  historical?: { n?: number; brier?: number; protocol?: string }
  live?: { n?: number; brier?: number }
  className?: string
}) {
  const sides: Side[] = [
    {
      eyebrow: 'Historical backtest',
      n: historical?.n,
      brier: historical?.brier,
      what: 'The model replayed earlier seasons using rolling training cutoffs.',
      empty: 'Historical sample unavailable.',
    },
    {
      eyebrow: 'Saved forecast aggregate',
      n: live?.n,
      brier: live?.brier,
      what: 'The older report matched snapshots to results. Original kickoff times and regulation-time scores remain unverified.',
      empty: 'No scored sample is available from the older report.',
    },
  ]

  return (
    <section
      className={cn(
        'rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)]',
        className,
      )}
      aria-label="The two records"
    >
      <div className="grid divide-y divide-[var(--border-color)] md:grid-cols-2 md:divide-x md:divide-y-0">
        {sides.map((side) => (
          <div key={side.eyebrow} className="px-4 py-4 md:px-5 md:py-5">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
              {side.eyebrow}
            </div>

            {side.n ? (
              <>
                <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3">
                  <StatTile
                    label="Brier"
                    value={side.brier != null ? side.brier.toFixed(5) : '—'}
                    size="lead"
                  />
                  <StatTile label="Matches" value={side.n.toLocaleString()} />
                </div>
                <p className="mt-3 max-w-sm text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  {side.what}
                </p>
              </>
            ) : (
              <>
                <div className="mt-3">
                  <StatTile label="Matches" value={side.n === 0 ? '0' : '—'} size="lead" tone="muted" />
                </div>
                <p className="mt-3 max-w-sm text-[12px] leading-relaxed text-[var(--text-tertiary)]">
                  {side.empty}
                </p>
              </>
            )}
          </div>
        ))}
      </div>

      <p className="border-t border-[var(--border-color)] px-4 py-2.5 text-[11px] leading-relaxed text-[var(--text-tertiary)] md:px-5">
        These samples are never added together. Accuracy checks each fixture separately.
      </p>
    </section>
  )
}
