import { useState } from 'react'
import { observedSquad, type MatchSheet } from '@/lib/dflMatchSheets'
import { seasonLabel, type Pair } from '@/lib/explorer'
import s from './MatchSheetPanel.module.css'

type Club = MatchSheet['clubs'][number]
const source = (file: number) => 'https://ndownloader.figshare.com/files/' + file

function ShotComparison({ sheet, archiveShots }: { sheet: MatchSheet; archiveShots?: Pair }) {
  const [half, setHalf] = useState(0)
  const [excludePenalty, setExcludePenalty] = useState(false)
  const all = sheet.events!.rows.filter(e => e.position)
  const shots = all.filter(e => (!half || half === e.half) && (!excludePenalty || !e.penalty))
  const counts = sheet.clubs.map(c => all.filter(e => e.club === c.id).length)
  const players = new Map(sheet.clubs.flatMap(c => c.players).map(p => [p.id, p.name]))
  const penalty = all.find(e => e.penalty)
  const penaltyClub = sheet.clubs.find(c => c.id === penalty?.club)
  const total = (rows: typeof all) => rows.reduce((sum, e) => sum + e.xg, 0)
  const mismatch = archiveShots && archiveShots.join(':') !== counts.join(':')
  return <details className={s.shots}>
    <summary>Shot map &amp; expected goals · {all.length} shots</summary>
    <p>DFL xG estimates the scoring chance of each shot. Totals describe chances after play, not pre-match win probabilities.</p>
    {mismatch && <p className={s.notice}>Full match · DFL counted {counts.join('–')} shots. The season archive lists {archiveShots.join('–')}. The map uses DFL events only.</p>}
    <div role="group" aria-label="Shot period" className={s.period}>
      {['Full match', 'First half', 'Second half'].map((label, index) =>
        <button key={label} aria-pressed={half === index} onClick={() => setHalf(index)}>{label}</button>)}
    </div>
    <label><input type="checkbox" checked={excludePenalty} onChange={e => setExcludePenalty(e.target.checked)} /> Exclude penalties</label>
    <div className={s.totals} aria-live="polite" aria-atomic="true">
      {sheet.clubs.map((c, i) => {
        const attempts = shots.filter(e => e.club === c.id)
        return <div key={c.id}>
          <span>{i === 0 ? '●' : '◆'} {c.name}</span>
          <b>{total(attempts).toFixed(2)} xG</b>
          <small>{attempts.length} shots</small>
        </div>
      })}
    </div>
    <svg className={s.pitch} viewBox="-2 -4 72 41" aria-hidden="true">
      <g fill="none" stroke="#b5cbbc" strokeWidth=".26">
        <path d="M0 35V0H68V35 M13.84 0V16.5H54.16V0 M24.84 0V5.5H43.16V0 M30.34 0V-2H37.66V0 M26.69 16.5A9.15 9.15 0 0 0 41.31 16.5"/>
        <circle cx="34" cy="11" r=".28" />
      </g>
      {shots.map(e => <g key={e.id} transform={'translate(' + e.position.join(' ') + ')'}
        fill={e.club === sheet.clubs[0].id ? '#c2f5ba' : '#ffc57f'} stroke="#10291e" strokeWidth=".22">
        {e.score && <circle r="1.85" stroke="#fff" fill="none" strokeWidth=".38" />}
        {e.club === sheet.clubs[0].id ? <circle r="1.12" /> : <path d="M0 -1.5L1.5 0L0 1.5L-1.5 0Z" />}
      </g>)}
    </svg>
    <p>Both sides attack upward. Rings mark goals. Approximate DFL event locations, without player tracking.</p>
    {!half && !excludePenalty && penalty && penaltyClub &&
      <p className={s.notice}>{penaltyClub.name} earned {penalty.xg.toFixed(2)} xG from one penalty.
        That accounts for {Math.round(100 * penalty.xg / total(all.filter(e => e.club === penalty.club)))}% of its total. Exclude penalties to compare the remaining chances.</p>}
    <details>
      <summary>Shot sequence · {shots.length}</summary>
      <ol className={s.events} aria-label="Shot sequence">
        {shots.map(e => <li key={e.id}>
          <time>{e.minute}′</time>
          <div>{players.get(e.player)}<small>{sheet.clubs.find(c => c.id === e.club)?.name} · {e.outcome}{e.penalty && ' (penalty)'}</small></div>
          <b>{e.xg.toFixed(3)} xG</b>
        </li>)}
      </ol>
    </details>
  </details>
}

function Events({ sheet, archiveShots }: { sheet: MatchSheet; archiveShots?: Pair }) {
  if (!sheet.events) return <p>No DFL event log included for this match.</p>
  const players = new Map(sheet.clubs.flatMap(c => c.players).map(p => [p.id, p.name]))
  const goals = sheet.events.rows.filter(e => e.score)
  const subs = sheet.events.rows.filter(e => e.off)
  return <>
    <ol className={s.events} aria-label="Goals in match order">
      {goals.map(e => <li key={e.id}>
        <time>{e.minute}′</time>
        <div>{players.get(e.player)}{e.penalty && ' (penalty)'}
          <small>{sheet.clubs.find(c => c.id === e.club)?.name}</small>
        </div>
        <b>{e.score.join('–')}</b>
      </li>)}
    </ol>
    <ShotComparison sheet={sheet} archiveShots={archiveShots} />
    <details>
      <summary>Substitutions · {subs.length}</summary>
      <ol className={s.events}>
        {subs.map(e => <li key={e.id}>
          <time>{e.minute}′</time>
          <div>{players.get(e.player)} on <small>{players.get(e.off)} off · {sheet.clubs.find(c => c.id === e.club)?.name}</small></div>
        </li>)}
      </ol>
    </details>
  </>
}

function Selection({ club, starters }: { club: Club; starters: boolean }) {
  const players = club.players.filter(p => p.start === starters)
  return <div>
    <h4>{starters ? 'Starting XI' : 'Bench'} <span>{players.length}</span></h4>
    <ul aria-label={starters ? 'Starting XI' : 'Bench'}>
      {players.map(p => <li key={p.id}>
        <span className={s.shirt}>{p.number}</span>
        <span>{p.name}{p.captain && <strong className={s.captain}>Captain</strong>}</span>
      </li>)}
    </ul>
  </div>
}

export function MatchSheetPanel({ sheets, sheet, team, archiveShots }: {
  sheets: MatchSheet[]; sheet: MatchSheet; team: string; archiveShots?: Pair
}) {
  const [side, setSide] = useState(sheet.clubs[1].explorer === team ? 1 : 0)
  const club = sheet.clubs[side]
  const history = observedSquad(sheets, sheet, club)
  return <section id="match-sheet" tabIndex={-1} className={s.panel} aria-label="DFL match sheet">
    <div className={s.heading}>
      <h3>Match sheet</h3>
      <span>{seasonLabel(sheet.competition, sheet.year)} · Matchday {sheet.matchday}</span>
    </div>
    <p>{sheet.venue} · Kickoff {sheet.kickoff.slice(11, 16)} UTC</p>
    <Events sheet={sheet} archiveShots={archiveShots} />
    <div className={s.teams} role="group" aria-label="Choose a lineup">
      {sheet.clubs.map((c, i) => <button key={c.id} aria-pressed={i === side} onClick={() => setSide(i)}>{c.name}</button>)}
    </div>
    <div className={s.coach} aria-live="polite">
      <span>Head coach <b>{club.coach.name}</b></span><b>{club.formation}</b>
    </div>
    <div className={s.lineups}>
      <Selection club={club} starters />
      <Selection club={club} starters={false} />
    </div>
    <p>Bench selection alone does not establish minutes played.</p>
    <details key={club.id}>
      <summary>Season sample · {history.players.length} players</summary>
      <p>{club.name} · {history.count} recorded match {history.count === 1 ? 'sheet' : 'sheets'} through {sheet.kickoff.slice(0, 10)}.
        Full season roster unavailable.</p>
      <table aria-label="Selections in sampled matches">
        <thead><tr><th scope="col">Player</th><th scope="col">Starts</th><th scope="col">Bench</th></tr></thead>
        <tbody>{history.players.map(p => <tr key={p.id}>
          <th scope="row">{p.name}</th><td>{p.starts}</td><td>{p.bench}</td>
        </tr>)}</tbody>
      </table>
    </details>
    <footer>
      Deutsche Fußball Liga (DFL) · <a href="https://doi.org/10.1038/s41597-025-04505-y">Bassek et al. (2025)</a> ·{' '}
      <a href="https://doi.org/10.6084/m9.figshare.28196177.v1">Dataset</a> ·{' '}
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
      <p>Historical records only. Names and formations shortened where applicable.
        {' '}<a href={source(sheet.file)}>Match sheet XML</a> dated {sheet.recorded.slice(0, 10)} · {sheet.id}
        {sheet.events && <> · <a href={source(sheet.events.file)}>Events XML</a> dated {sheet.events.recorded.slice(0, 10)}.
          Shots, xG and substitutions. Both halves oriented toward one goal. Minutes calculated from each half’s kickoff.</>}</p>
    </footer>
  </section>
}
