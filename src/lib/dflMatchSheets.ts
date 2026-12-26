import type { Game } from './explorer'
import type sheets from '@/data/dfl-match-sheets.v1.json'

export type MatchSheet = typeof sheets[number]
type Club = MatchSheet['clubs'][number]

// Only attach a sheet to its one reviewed, completed fixture. No fuzzy club joins.
export function matchSheets(source: MatchSheet[], competition: string, year: number, games: Game[]) {
  const scope = source.filter(s => s.competition === competition && s.year === year)
  return scope.filter(s => {
    const matches = games.filter(g => g.id === s.match)
    const game = matches[0]
    return matches.length === 1 && scope.filter(row => row.match === s.match).length === 1 &&
      s.competitionId === ({ 'ger.1': 'DFL-COM-000001', 'ger.2': 'DFL-COM-000002' }[competition]) &&
      s.seasonId === 'DFL-SEA-0001K6' && year === 2022 &&
      game.date.slice(0, 10) === s.kickoff.slice(0, 10) &&
      !game.aet && !game.pens && game.score?.join(':') === s.result.join(':') &&
      game.home === s.clubs[0].explorer && game.away === s.clubs[1].explorer
  })
}

// These are post-match observations. Keep them out of training and forecast inputs.
export function observedSquad(sheets: MatchSheet[], selected: MatchSheet, club: Club) {
  const history = sheets.filter(s => s.competitionId === selected.competitionId &&
    s.seasonId === selected.seasonId && s.year === selected.year && s.kickoff <= selected.kickoff)
    .flatMap(s => s.clubs.filter(c => c.id === club.id))
  const people = new Map<string, { id: string; name: string; starts: number; bench: number }>()
  for (const team of history) {
    for (const player of team.players) {
      const { id, name } = player
      const row = people.get(id) ?? { id, name, starts: 0, bench: 0 }
      if (player.start) row.starts++
      else row.bench++
      people.set(id, row)
    }
  }
  const players = Array.from(people.values()).sort((a, b) =>
    b.starts - a.starts || b.bench - a.bench || a.name.localeCompare(b.name, 'de'))
  return { count: history.length, players }
}
