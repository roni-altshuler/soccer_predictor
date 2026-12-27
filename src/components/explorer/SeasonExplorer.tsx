'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowUpRight, ChevronLeft, ChevronRight, ListFilter, Sparkles } from 'lucide-react'
import { CompetitionSelect } from '@/components/forecast/CompetitionSelect'
import { categories, competitionsWithProjections, exploreHref, filterGames, initialSelection, involves,
  seasonLabel, stage, undecided, type ExplorerQuery, type Game } from '@/lib/explorer'
import type { ExplorerData } from '@/lib/server/explorer'
import { Badge, matchDate, MatchReview } from './MatchReview'
import { TeamJourney } from './TeamJourney'
import s from './explorer.module.css'

const shortcuts = [
  ['eng.1', 'Premier League'], ['uefa.champions', 'Champions League'], ['fifa.world', 'World Cup'],
  ['usa.1', 'MLS'], ['eng.1.w', 'WSL'],
]

function ModelNotes({ data }: { data: ExplorerData }) {
  const { competition, report } = data
  const group = report.groups[competition.kind]
  return <details className={s.notes}>
    <summary>How the forecasts work</summary>
    <p>Explorer AI combines team ratings, recent goal differences, venue assumptions and competition type.
      Club ratings carry across competitions. National teams and women’s football have separate rating histories.
      International matches and finals are treated as neutral. Long breaks reduce the weight of older results.</p>
    <p>We predict the score outcome through extra time. A draw followed by penalties counts as a draw.
      These percentages cover one match, including a single leg of a tie. A team needs at least four games of weighted history to qualify.</p>
    {group && <>
      <h3>{categories[competition.kind]} backtest · {group.model.n.toLocaleString('en-US')} games</h3>
      <p>Each year from {report.from} through {matchDate(report.through)} was tested using a model fit on earlier years.
        Ratings updated after each day. The baseline uses each competition’s prior win, draw and loss rates. Lower Brier scores and log loss are better.</p>
      <table><thead><tr><th>Method</th><th>Brier</th><th>Log loss</th><th>Accuracy</th></tr></thead>
        <tbody>{[group.model, group.prior].map((m, i) => <tr key={i}><th>{i ? 'Baseline' : 'Explorer'}</th>
          <td>{m.brier.toFixed(3)}</td><td>{m.logLoss.toFixed(3)}</td><td>{(m.accuracy * 100).toFixed(1)}%</td></tr>)}</tbody>
      </table>
    </>}
    <p>These are historical tests across the competition type. The <Link href="/accuracy">verified accuracy record</Link> uses separate season forecasts and regulation-time results.
      Matchday archive entries on finished games lack verified publication timing. Coverage and available statistics vary by edition.</p>
  </details>
}

export function SeasonExplorer({ data }: { data: ExplorerData }) {
  const { competition, year, games, competitions, sheets } = data
  const { id, kind } = competition
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  // Native history changes keep the season loaded. Read the URL on Back and
  // Forward too, ignoring repeated keys just as the server does on a shared link.
  const params = useSearchParams()
  const single = (key: keyof ExplorerQuery) => {
    const values = params.getAll(key)
    return values.length === 1 ? values[0] : undefined
  }
  const requestedMatch = single('match')
  const { team, phase, view, match } = initialSelection(games, {
    team: single('team'), stage: single('stage'), view: single('view'), match: requestedMatch,
  })
  const [expanded, setExpanded] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const chooser = useRef<HTMLButtonElement>(null)
  const teams = Array.from(new Set(games.flatMap(g => [g.home, g.away]))).filter(t => !undecided(t)).sort((a, b) => a.localeCompare(b, 'en'))
  const subset = games.filter(g => involves(g, team))
  const phases = Array.from(new Set(subset.map(stage)))
  const tabs = [['results', 'Results'], ['fixtures', 'Fixtures'], ['knockout', kind === 'league' ? 'Playoffs' : 'Knockout']]
    .filter(([key]) => filterGames(subset, team, '', key).length > 0)
  const visible = filterGames(subset, team, phase, view)
  const withLineups = sheets.length ? visible.filter(g => sheets.some(s => s.match === g.id)) : []
  const index = visible.findIndex(g => g.id === match)
  const game = visible[index]
  const mls = id === 'usa.1'
  const options = competitions.map(c => ({ id: c.id, name: c.name,
    subtitle: categories[c.kind] + ' · ' + c.years.length + ' editions',
    triggerSubtitle: games.filter(g => g.score).length + ' results · ' + games.filter(g => !g.score).length + ' fixtures' }))
  const navigate = (q: ExplorerQuery) => startTransition(() => router.push(exploreHref(q), { scroll: false }))
  const update = (q: ExplorerQuery) => {
    const next = initialSelection(games, q)
    setExpanded(false)
    const href = exploreHref({ competition: id, season: String(year), team: next.team, view: next.view, stage: next.phase, match: next.match })
    if (next.match === match && next.team === team && next.phase === phase && next.view === view) {
      // Make an implicit selection shareable without adding a duplicate Back step.
      window.history.replaceState(null, '', href)
    } else {
      window.history.pushState(null, '', href)
    }
  }
  const selectGame = (g: Game) => {
    if (expanded) chooser.current?.focus({ preventScroll: true })
    update({ team, view, stage: phase, match: g.id })
    const panel = list.current?.closest('aside')?.nextElementSibling
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    const el = list.current
    const row = el?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!el || !row) return
    if (el.contains(document.activeElement)) row.focus({ preventScroll: true })
    if (row.offsetTop < el.scrollTop || row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) {
      el.scrollTop = row.offsetTop - el.clientHeight / 3
    }
  }, [match, expanded])
  return <div className={s.page} aria-busy={pending}>
    <div className={s.title}>
      <h1>Season explorer</h1>
      <span>{data.results.toLocaleString('en-US')} results · {competitions.length} competitions</span>
    </div>
    <div className={s.shortcuts}>
      {shortcuts.map(([cid, name]) => <button key={cid} aria-pressed={cid === id} onClick={() => navigate({ competition: cid })}>{name}</button>)}
      {!(id === 'ger.1' && year === 2022) && <button onClick={() => navigate({
        competition: 'ger.1', season: '2022', match: '2023-05-27-122-32',
      })}>Köln vs Bayern · 2022/23 lineups</button>}
    </div>
    <div className={s.controls}>
      <CompetitionSelect options={options} kind="Competition" value={id} onChange={competition => navigate({ competition })} className="min-w-0" />
      <select aria-label="Season" value={year} onChange={e => navigate({ competition: id, season: e.target.value, team })}>
        {competition.years.map(y => <option key={y} value={y}>{seasonLabel(id, y)}</option>)}
      </select>
      <select aria-label="Team journey" value={team} onChange={e => update({ team: e.target.value, view })}>
        <option value="">All teams</option>
        {teams.map(t => <option key={t}>{t}</option>)}
      </select>
      {phases.length > 1 && <select aria-label="Round" value={phase} onChange={e => update({ team, stage: e.target.value, view })}>
        <option value="">All rounds</option>
        {phases.map(p => <option key={p}>{p}</option>)}
      </select>}
    </div>
    {id === 'ger.2' && (year === 2022 || year === 2023) && games.length < 306 &&
      <p className={s.coverage}>Partial season · {games.length} of 306 matches in this archive. Team results cover recorded games only.</p>}
    {withLineups.length > 0 && <div className={s.sheetPicker}>
      <span>DFL match sheets · {withLineups.length} of {visible.length} in this list</span>
      <select aria-label="Matches with DFL lineups" value={withLineups.some(g => g.id === match) ? match : ''}
        onChange={e => {
          const next = withLineups.find(g => g.id === e.target.value)
          if (next) selectGame(next)
        }}>
        <option disabled value="">Choose a lineup</option>
        {withLineups.map(g => <option key={g.id} value={g.id}>{matchDate(g.date)} · {g.home} vs {g.away}</option>)}
      </select>
      {withLineups.some(g => g.id === match) && <a href="#match-sheet">Jump to match sheet</a>}
    </div>}
    {pending && <p role="status">Loading season…</p>}
    {requestedMatch && !games.some(g => g.id === requestedMatch) && <p role="status">This match isn’t in the archive. Showing the edition instead.</p>}
    {team && <TeamJourney key={team} games={games} team={team} game={game} path={data.paths[team]}
      onSelect={selectGame} clear={() => update({ match, view })} mls={mls} />}
    <div className={s.layout}>
      <aside className={s.schedule} aria-label="Season matches">
        <div className={s.tabs}>{tabs.map(([key, label]) => <button key={key} aria-pressed={key === view}
          onClick={() => update({ team, view: key })}>{label} <small>{filterGames(subset, team, '', key).length}</small></button>)}</div>
        <div className={s.mobile}>
          <button disabled={!index} aria-label="Previous in list" onClick={() => selectGame(visible[index - 1])}><ChevronLeft size={18} /></button>
          <button ref={chooser} aria-expanded={expanded} onClick={() => setExpanded(v => !v)}><ListFilter size={16} /> {expanded ? 'Close matches' : 'Choose match'} · {index + 1}/{visible.length}</button>
          <button disabled={index === visible.length - 1} aria-label="Next in list" onClick={() => selectGame(visible[index + 1])}><ChevronRight size={18} /></button>
        </div>
        <div className={s.list} ref={list} data-expanded={expanded}>
          {visible.map(g => <button key={g.id} aria-current={match === g.id} onClick={() => selectGame(g)}>
            <span className={s.meta}>{matchDate(g.date)}<span>{stage(g) !== 'Season' ? stage(g) : g.score ? 'FT' : 'UTC'}</span></span>
            {([0, 1] as const).map(side => <span className={s.line} key={side}>
              <Badge game={g} competition={competition} side={side} /><span>{side ? g.away : g.home}</span>
              {g.score ? <b>{g.pens && <small>({g.pens[side]}) </small>}{g.score[side]}</b>
                : side ? g.forecast && <Sparkles size={13} aria-label="Forecast available" /> : <b>{g.date.slice(11, 16)}</b>}
            </span>)}
          </button>)}
        </div>
      </aside>
      <div className="min-w-0 scroll-mt-20">
        <MatchReview key={game.id} game={game} games={games} competition={competition} sheets={sheets} teamFilter={team}
          onTeam={team => update({ team, view, match })} onSelect={selectGame} />
        <div className={s.links}>
          {competitionsWithProjections.includes(id) && <Link href={'/leagues/' + id}>League hub <ArrowUpRight size={14} /></Link>}
          {kind !== 'league' && !id.endsWith('.w') && <Link href={'/tournaments?competition=' + id + '&season=' + year}>Tournament hub <ArrowUpRight size={14} /></Link>}
          <Link href="/lab">Forecast Lab <ArrowUpRight size={14} /></Link>
          <Link href="/accuracy">Model record <ArrowUpRight size={14} /></Link>
        </div>
        <ModelNotes data={data} />
        <p className={s.source}>{sheets.length > 0 && 'Results and stats · '}ESPN &amp; Football-Data.co.uk · Snapshot {matchDate(data.asOf)} · Times in UTC.
          Schedules can change. Some seasons have partial coverage.</p>
      </div>
    </div>
  </div>
}
