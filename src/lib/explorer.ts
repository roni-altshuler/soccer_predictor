export type Kind = 'league' | 'clubCup' | 'international'
export type Competition = { id: string; name: string; kind: Kind; years: number[] }
export type Pair = [number, number]
export type Game = {
  id: string
  date: string
  home: string
  away: string
  phase?: string
  badges?: [string, string]
  venue?: string
  score: Pair | null
  pens?: Pair
  goals?: [string, 0 | 1, string | null, string][]
  aet?: boolean
  shots?: Pair
  target?: Pair
  possession?: Pair
  corners?: Pair
  fouls?: Pair
  forecast?: { model: string; asOf: string; p: [number, number, number] }
}
export type Snapshot = { played: number; date: string; probability: number }
export type Journey = {
  snapshots: Snapshot[]
  finish?: { position: number; group: string; points: number; qualified: boolean }
}
export type ExplorerQuery = Partial<Record<'competition' | 'season' | 'match' | 'team' | 'stage' | 'view', string>>

export const competitionsWithProjections = ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'usa.1']
export const categories = { league: 'League', clubCup: 'Club tournament', international: 'International' }
export const involves = (g: Game, team: string) => !team || g.home === team || g.away === team
export const undecided = (name: string) => /\b(TBD|winner|loser|runner.up|place|qualifier)\b/i.test(name)
export function seasonLabel(id: string, year: number) {
  const split = /^(eng|esp|ita|fra|ger|por|tur|ned)\.|^uefa\.(champions|europa|conference|nations)/.test(id)
  return split ? year + '/' + String(year + 1).slice(-2) : String(year)
}
export function stage(g: Game) {
  if (!g.phase || /^\d{4}-\d{2,4}-/.test(g.phase)) return 'Season'
  return g.phase.replace(/^mls-cup$/, 'MLS Cup').replace(/(east|west)ern-conference-playoffs---/, '$1 · ')
    .replace(/---/g, ' · ').replace(/-/g, ' ').replace(/^./, s => s.toUpperCase())
}
export const knockout = (g: Game) => /final|play.?off|round.of.\d|second.round|wild.card|mls.cup|knockout|third.place|3rd.place|promotion/i.test(g.phase ?? '')
export function teamResult(g: Game, team: string) {
  const score = g.pens ?? g.score
  if (!score) return '–'
  const diff = (score[0] - score[1]) * (g.home === team ? 1 : -1)
  return diff > 0 ? 'W' : diff < 0 ? 'L' : 'D'
}
export function exploreHref(query: ExplorerQuery) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value)
  return '/explore?' + params
}

export function filterGames(games: Game[], team: string, phase: string, view: string) {
  const filtered = games.filter(g => involves(g, team) && (!phase || stage(g) === phase))
  if (view === 'fixtures') return filtered.filter(g => !g.score)
  if (view === 'knockout') return filtered.filter(knockout).reverse()
  return filtered.filter(g => g.score).reverse()
}

export function initialSelection(games: Game[], query: ExplorerQuery) {
  const selected = games.find(g => g.id === query.match)
  const team = query.team && !undecided(query.team) && games.some(g => involves(g, query.team!)) &&
    (!selected || involves(selected, query.team)) ? query.team : ''
  const subset = games.filter(g => involves(g, team))
  const phase = subset.some(g => stage(g) === query.stage) && (!selected || stage(selected) === query.stage) ? query.stage! : ''
  const active = subset.filter(g => !phase || phase === stage(g))
  const view = query.view === 'knockout' && active.some(knockout) && (!selected || knockout(selected))
    ? 'knockout' : selected ? selected.score ? 'results' : 'fixtures'
      : (query.view === 'fixtures' && active.some(g => !g.score)) || !active.some(g => g.score) ? 'fixtures' : 'results'
  return { team, phase, view, match: selected?.id ?? filterGames(active, team, phase, view)[0].id }
}
