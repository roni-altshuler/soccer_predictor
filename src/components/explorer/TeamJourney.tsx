import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { involves, teamResult, type Game, type Journey, type Snapshot } from '@/lib/explorer'
import { matchDate, ResultButton } from './MatchReview'
import s from './explorer.module.css'

function OddsHistory({ snapshots, mls }: { snapshots: Snapshot[]; mls: boolean }) {
  const last = snapshots.length - 1
  const [index, setIndex] = useState(last)
  const [open, setOpen] = useState(false)
  const current = snapshots[index]
  const x = (i: number) => i * 300 / last
  const y = (i: number) => 60 - snapshots[i].probability * 60
  const path = snapshots.map((_, i) => x(i) + ',' + y(i)).join(' ')
  return <div className={s.history} data-open={open}>
    <button className={s.expand} onClick={() => setOpen(!open)} aria-expanded={open}>
      {open ? 'Hide' : 'View'} {mls ? 'playoff' : 'top four'} odds history {open ? '−' : '+'}
    </button>
    <div>
    <p><b>{mls ? 'Playoff' : 'Top four'} probability</b><strong>{(100 * current.probability).toFixed(1)}%</strong></p>
    <svg viewBox="0 -5 300 70" preserveAspectRatio="none" aria-hidden>
      <path d="M0 0H300 M0 30H300 M0 60H300" stroke="var(--border-color)" strokeDasharray="4 3" />
      <polygon points={'0,60 ' + path + ' 300,60'} fill="currentColor" opacity=".10" />
      <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2" />
      <line x1={x(index)} y1="0" x2={x(index)} y2="60" stroke="currentColor" />
      <circle cx={x(index)} cy={y(index)} r="3" fill="currentColor" />
    </svg>
    <input aria-label="Projection snapshot" type="range" min={0} max={last} value={index}
      aria-valuetext={current.played + ' played, ' + (100 * current.probability).toFixed(1) + ' percent'}
      onChange={event => setIndex(Number(event.target.value))} />
    <small>{matchDate(current.date)} · {current.played} played · Last estimate at each match count</small>
    </div>
  </div>
}

export function TeamJourney({ games, team, game, path, onSelect, clear, mls }: {
  games: Game[]; team: string; game: Game; path?: Journey; onSelect: (game: Game) => void; clear: () => void; mls: boolean
}) {
  const trail = useRef<HTMLDivElement>(null)
  const season = games.filter(g => involves(g, team))
  const played = season.filter(g => g.score)
  const results = played.map(g => teamResult(g, team))
  const { snapshots, finish } = path ?? {}
  useEffect(() => {
    const el = trail.current
    const item = el?.querySelector<HTMLElement>('[aria-current="true"]')
    if (el && item) el.scrollLeft = item.offsetLeft - (el.clientWidth - item.clientWidth) / 2
  }, [game.id])
  return <section className={s.journey}>
    <div className="min-w-0">
      <h2>{team}<button className={s.reset} onClick={clear} aria-label="Clear team filter"><X size={17} /></button></h2>
      {finish && <p>#{finish.position} in the {finish.group} · {finish.points} pts · {finish.qualified ? 'Qualified for playoffs' : 'Missed playoffs'}</p>}
      <p>{played.length} played · {['W','D','L'].map(r => results.filter(v => r === v).length + r).join(' · ')}</p>
      <div className={s.trail} ref={trail}>{season.map(g => <ResultButton key={g.id} game={g} team={team} active={g.id === game.id} onSelect={onSelect} />)}</div>
      <small>Season start to finish · Select a match{season.some(g => g.pens) && ' · Shootouts count as wins or losses'}</small>
    </div>
    {snapshots && snapshots.length > 1 && <OddsHistory mls={mls} snapshots={snapshots} />}
  </section>
}
