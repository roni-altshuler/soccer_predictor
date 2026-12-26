import { useState } from 'react'
import { ArrowUpRight, ChartNoAxesColumn, ChevronRight, CircleDot, MapPin, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { TeamCrest } from '@/components/primitives/TeamCrest'
import { FlagBadge } from '@/components/primitives/FlagBadge'
import { involves, stage, teamResult, undecided, type Competition, type Game, type Pair } from '@/lib/explorer'
import type { MatchSheet } from '@/lib/dflMatchSheets'
import { MatchSheetPanel } from './MatchSheetPanel'
import s from './explorer.module.css'

export function Badge({ game, competition, side, large = false }: {
  game: Game; competition: Competition; side: 0 | 1; large?: boolean
}) {
  const team = side === 0 ? game.home : game.away
  const id = game.badges?.[side]
  const [failed, setFailed] = useState(false)
  const size = large ? 60 : 20
  if (competition.kind === 'international') return <span aria-hidden>
    <FlagBadge country={team} teamName={team} size={size} />
  </span>
  if (!failed && id && /^\d+$/.test(id) && !undecided(team)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={'https://a.espncdn.com/i/teamlogos/soccer/500/' + id + '.png'}
      width={size} height={size} alt="" loading={large ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
  }
  return <TeamCrest team={team} competitionId={competition.id} size={large ? 'lg' : 'sm'} className={large ? '!h-[60px] !w-[60px]' : ''} />
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
export const matchDate = (date: string) => dateFormat.format(new Date(date.slice(0, 10) + 'T00:00Z'))
const percent = (p: number) => (100 * p).toFixed(1) + '%'

function Stat({ label, values, suffix = '' }: { label: string; values?: Pair; suffix?: string }) {
  if (!values) return null
  const [a, b] = values
  return <div className={s.stat}>
    <div><strong>{a}{suffix}</strong><span>{label}</span><strong>{b}{suffix}</strong></div>
    <div className={s.meter} aria-hidden>
      <i style={{ flex: a }} /><i style={{ flex: b }} />
    </div>
  </div>
}

function Prediction({ game }: { game: Game }) {
  const { forecast, score } = game
  const [pick, setPick] = useState<number>()
  if (!forecast) return score ? null : <p className={s.note}>
    {undecided(game.home) || undecided(game.away) ? 'Waiting for the draw or the previous round.' : 'No validated forecast available for this pairing.'}
  </p>
  const labels = [game.home, 'Draw', game.away]
  const result = score ? score[0] === score[1] ? 1 : score[0] > score[1] ? 0 : 2 : -1
  const best = forecast.p.indexOf(Math.max(...forecast.p))
  const explorer = forecast.model.startsWith('explorer-')
  return <section className={s.block}>
    <h3><Sparkles size={16} />Saved forecast <small>{explorer ? 'Explorer AI' : 'Matchday'}</small></h3>
    <div className={s.meter} aria-hidden>{forecast.p.map((v, i) => <i key={i} style={{ flex: v }} />)}</div>
    <div className={s.odds}>
      {labels.map((label, i) => {
        const content = <><strong>{percent(forecast.p[i])}</strong>{label}</>
        return score ? <div key={i} data-active={i === result}>{content}{i === result && <small>Result</small>}</div>
          : <button key={i} aria-pressed={i === pick} onClick={() => setPick(i === pick ? undefined : i)}>{content}</button>
      })}
    </div>
    <p aria-live="polite">{score
      ? 'The result is shown for comparison. This forecast is ungraded because its timing and scoring period are unverified.'
      : pick === undefined ? 'Tap an outcome to compare your pick with the model.'
        : (pick === best ? 'You picked the model’s favourite. ' : 'You went against the model’s favourite. ') +
          'It gives your pick a ' + percent(forecast.p[pick]) + ' chance.'}</p>
    <small>{explorer ? `Model date ${matchDate(forecast.asOf)} · Includes extra time. Excludes shootouts.` : 'Matchday archive · Original publication time unverified.'}</small>
  </section>
}

function Form({ games, game, onSelect }: { games: Game[]; game: Game; onSelect: (g: Game) => void }) {
  const form = [game.home, game.away].map(team => {
    const recent = games.filter(g => g.score && involves(g, team) && g.date.slice(0, 10) < game.date.slice(0, 10)).slice(-5)
    const goals = (forTeam: boolean) => recent.reduce((sum, m) => sum + m.score![(m.home === team) === forTeam ? 0 : 1], 0)
    return { team, recent, scored: goals(true), allowed: goals(false) }
  })
  if (!form.some(side => side.recent.length)) return null
  return <section className={s.block}>
    <h3><ChartNoAxesColumn size={17} />Form before kickoff</h3>
    {form.map(({ team, recent, scored, allowed }) => <div key={team} className={s.form}>
      <div><b>{team}</b><small>{recent.length ? scored + ' scored · ' + allowed + ' conceded' : 'No earlier results'}</small></div>
      <div className={s.trail}>{recent.map(g => <ResultButton key={g.id} game={g} team={team} onSelect={onSelect} />)}</div>
    </div>)}
    <small>Last five in this edition, newest on the right. Select a result to review it.</small>
  </section>
}

export function ResultButton({ game, team, onSelect, active }: {
  game: Game; team: string; onSelect: (game: Game) => void; active?: boolean
}) {
  const result = teamResult(game, team)
  const title = [matchDate(game.date), stage(game), game.home, game.score?.join('–') ?? 'vs', game.away, game.pens && 'pens ' + game.pens.join('–')].filter(Boolean).join(' ')
  return <button title={title} aria-label={title} data-result={result} aria-current={active || undefined}
    onClick={() => onSelect(game)}>{result}</button>
}

export function MatchReview({ game, games, competition, sheets, teamFilter, onTeam, onSelect }: {
  sheets: MatchSheet[]; teamFilter: string
  game: Game; games: Game[]; competition: Competition; onTeam: (team: string) => void; onSelect: (game: Game) => void
}) {
  const [goal, setGoal] = useState<number>()
  const { score, goals, pens, aet } = game
  const sheet = sheets.find(row => row.match === game.id)
  const shown = goal === undefined ? score : [0, 1].map(side => goals!.slice(0, goal + 1).filter(g => g[1] === side).length)
  const status = goal !== undefined ? goals![goal][0] : pens ? 'Penalties' : aet ? 'After extra time' : score ? 'Full time' : 'Kickoff · UTC'
  const team = (side: 0 | 1) => {
    const name = side === 0 ? game.home : game.away
    return <button className={s.side} onClick={() => onTeam(name)} disabled={undecided(name)} aria-label={'Follow the season of ' + name}>
      <Badge game={game} competition={competition} side={side} large />
      <b>{name}</b>
      {!undecided(name) && <small>Team journey <ChevronRight size={13} /></small>}
    </button>
  }
  return <article className={s.review}>
    <header className={s.hero}>
      <p>{stage(game) === 'Season' ? competition.name : stage(game)} <span>·</span> {matchDate(game.date)}</p>
      <div className={s.scoreboard}>
        {team(0)}
        <div aria-live="polite">
          <strong>{shown ? shown.join('–') : game.date.slice(11, 16)}</strong>
          <small>{status}</small>
          {pens && goal === undefined && <b>{pens.join('–')}</b>}
        </div>
        {team(1)}
      </div>
      {game.venue && !sheet && <p><MapPin size={13} />{game.venue}</p>}
    </header>
    {sheet ? <MatchSheetPanel key={teamFilter} sheet={sheet} sheets={sheets} team={teamFilter} archiveShots={game.shots} />
      : sheets.length > 0 && <p className={s.note}>No DFL lineup or coaching record in this sample for this match.</p>}
    {goals && !sheet?.events && <section className={s.block}>
      <h3><CircleDot size={16} />{sheet ? 'Archive goals · separate source' : 'Goal replay'} <button className={s.reset} onClick={() => setGoal(undefined)} aria-pressed={goal === undefined}>Full time</button></h3>
      <div className={s.goals}>{goals.map(([minute, side, player, kind], i) => (
        <button key={i} aria-pressed={goal === i} onClick={() => setGoal(goal === i ? undefined : i)}>
          <span>{side === 0 && (player || game.home)}{!side && kind && ' (' + kind + ')'}</span>
          <b>{minute}</b>
          <span>{side === 1 && (player || game.away)}{!!side && kind && ' (' + kind + ')'}</span>
        </button>
      ))}</div>
    </section>}
    {score && (game.shots || game.possession || game.corners || game.target || game.fouls)
      ? <section className={s.block}>
        <h3><ChartNoAxesColumn size={17} />{sheet ? 'Archive match stats' : 'Match stats'} <small>Full time</small></h3>
        <Stat label="Possession" values={game.possession} suffix="%" />
        <Stat label="Shots" values={game.shots} />
        <Stat label="On target" values={game.target} />
        <Stat label="Corners" values={game.corners} />
        <Stat label="Fouls" values={game.fouls} />
      </section> : score && <p className={s.note}>Detailed match stats weren’t recorded for this game.</p>}
    <Prediction game={game} />
    <Form games={games} game={game} onSelect={onSelect} />
    {/^\d+$/.test(game.id) && <Link className={s.more} prefetch={false} href={'/matches/' + game.id + '?league=' + competition.id}>
      Open match centre <ArrowUpRight size={16} />
    </Link>}
  </article>
}
