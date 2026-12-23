import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import highlights from '../../../backend/data/explorer/highlights.json'
import { TeamCrest } from '@/components/primitives/TeamCrest'
import { LeagueMark } from '@/components/primitives/LeagueMark'
import { exploreHref } from '@/lib/explorer'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function SeasonHighlights() {
  return <section className="mt-6" aria-label="From the season explorer">
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Around the game</h2>
      <Link href="/explore" prefetch={false} className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[var(--accent-info)]">
        All seasons <ArrowUpRight size={14} />
      </Link>
    </div>
    <div className="grid gap-3 lg:grid-cols-3">
      {highlights.map(({ competition, label, game }) => {
        const playoffs = competition === 'usa.1'
        const score = 'pens' in game && Array.isArray(game.pens) ? game.pens : game.score
        const winner = score && score[1] > score[0] ? game.away : game.home
        return <Link key={game.id} prefetch={false}
          href={exploreHref({ competition, match: game.id, view: playoffs ? 'knockout' : '', team: playoffs ? winner : '' })}
          className="min-w-0 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 transition-colors hover:bg-[var(--card-hover)]">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <LeagueMark league={competition} size="xs" />{label}
            <time dateTime={game.date} className="ml-auto text-[11px] font-normal">{day.format(new Date(game.date))}</time>
          </div>
          {[game.home, game.away].map((team, i) => <div key={team} className="mt-2 flex items-center gap-2 text-sm font-semibold">
            <TeamCrest team={team} competitionId={competition} />
            <span className="truncate">{team}</span>
            <span className="ml-auto tabular-nums">{game.score?.[i] ?? '–'}</span>
          </div>)}
          <div className="mt-4 flex items-center justify-between border-t border-[var(--border-color)] pt-3 text-xs font-semibold text-[var(--accent-info)]">
            {playoffs ? 'Trace the playoff run' : game.score ? 'Review the match' : 'Compare your pick with AI'} <ArrowUpRight size={15} />
          </div>
        </Link>
      })}
    </div>
  </section>
}
