'use client'

import Link from 'next/link'

import { DocsLink } from '@/components/evidence/DocsLink'
import { cn } from '@/lib/utils'

/** The API's legacy "live" field describes a result join against saved
 * snapshots. Only the separate Accuracy ledger checks strict eligibility. */
export interface Historical {
  available?: boolean
  n?: number
  brier?: number
  log_loss?: number
  accuracy?: number
  ece?: number
  protocol?: string
  note?: string
}

export interface Live {
  n: number
  brier?: number
  log_loss?: number
  ece?: number
  note?: string
}

export function EvidencePanel({
  historical,
  live,
  className,
  matchday = false,
}: {
  historical?: Historical | null
  live?: Live | null
  className?: string
  /** Today uses a different match-pick source; scope the season record explicitly. */
  matchday?: boolean
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-4 md:px-5 md:py-5',
        className,
      )}
      aria-labelledby="evidence-heading"
    >
      <h2
        id="evidence-heading"
        className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-tertiary)]"
      >
        Season forecast evidence
      </h2>
      {matchday && (
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          Matchday picks come from a separate archive. See the{' '}
          <Link href="/accuracy" className="text-[var(--accent-info)] underline underline-offset-2">
            accuracy record
          </Link>{' '}
          for fixtures that pass the pre-match checks.
        </p>
      )}

      <div className="mt-3.5 grid gap-4 md:grid-cols-2">
        {/* ---- retrospective ------------------------------------------- */}
        <div className="rounded-lg border border-[var(--border-color)] px-3.5 py-3">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
            Historical walk-forward
          </h3>
          {historical?.available && historical.n ? (
            <>
              <dl className="mt-2.5 space-y-1.5">
                <Metric label="Matches scored" value={historical.n.toLocaleString()} />
                <Metric label="Brier score" value={historical.brier?.toFixed(5) ?? '—'} />
                <Metric
                  label="Calibration error"
                  value={historical.ece?.toFixed(4) ?? '—'}
                />
              </dl>
              <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--text-tertiary)]">
                The model replayed past seasons using earlier results.
              </p>
            </>
          ) : (
            <p className="mt-2.5 text-[12px] text-[var(--text-tertiary)]">Not available.</p>
          )}
        </div>

        {/* ---- saved snapshots --------------------------------------------- */}
        <div className="rounded-lg border border-[var(--border-color)] px-3.5 py-3">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
            Saved forecast aggregate
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            This older report matched saved forecasts to results without verifying original kickoff times or regulation-time scores.
          </p>
          {live && live.n > 0 ? (
            <>
              <dl className="mt-2.5 space-y-1.5">
                <Metric label="Matches scored" value={live.n.toLocaleString()} />
                <Metric label="Brier score" value={live.brier?.toFixed(5) ?? '—'} />
                <Metric label="Calibration error" value={live.ece?.toFixed(4) ?? '—'} />
              </dl>
              {live.n < 100 ? (
                <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--accent-warn)]">
                  Small sample. A few results can shift these estimates.
                </p>
              ) : null}
            </>
          ) : live?.n === 0 ? (
            <p className="mt-2.5 text-[12px] leading-relaxed text-[var(--text-tertiary)]">
              The older report contains zero scored matches.
            </p>
          ) : (
            <p className="mt-2.5 text-[12px] text-[var(--text-tertiary)]">Saved forecast aggregate unavailable.</p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-color)] pt-3.5">
        <Link
          href="/evaluation"
          className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-tertiary)] underline-offset-4 transition-colors hover:text-[var(--accent-primary)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
        >
          {matchday ? 'Season forecast record' : 'This league’s full record'}
        </Link>
        <DocsLink doc="scoring" label="What these numbers mean" />
        <DocsLink doc="models" label="What was measured and dropped" hash="what-the-model-looks-at" />
      </div>
    </section>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[12px] text-[var(--text-tertiary)]">{label}</dt>
      <dd className="font-mono text-[14px] tabular-nums text-[var(--text-primary)]">
        {value}
      </dd>
    </div>
  )
}
