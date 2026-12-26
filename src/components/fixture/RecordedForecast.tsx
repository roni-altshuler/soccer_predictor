'use client'

import { ProbabilityBar } from '@/components/forecast/ProbabilityBar'
import type { RecordedForecast as Recorded } from '@/lib/server/recordedForecast'

/** A saved match pick has no independently verified publication receipt. */
export function RecordedForecastPanel({
  recorded,
  homeName,
  awayName,
}: {
  recorded: Recorded
  homeName: string
  awayName: string
}) {
  if (recorded.beforeKickoff === false) return null

  return (
    <div data-recorded-forecast="unverified">
      <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
        Saved pick · Monthly archive
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
        Publication timing is unverified. A model timestamp alone cannot show when this pick was available.
      </p>
      <ProbabilityBar
        className="mt-3"
        probabilities={{ home: recorded.p[0], draw: recorded.p[1], away: recorded.p[2] }}
        homeLabel={recorded.homeTeam || homeName}
        awayLabel={recorded.awayTeam || awayName}
      />
      <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
        This archive is separate from the <a href="/accuracy" className="underline underline-offset-2">verified accuracy record</a>.
      </p>
    </div>
  )
}
