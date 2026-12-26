import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import index from '../../../backend/data/explorer/index.json'
import crestData from '@/data/teamCrests.json'
import { competitionsWithProjections, type Competition, type ExplorerQuery, type Game, type Journey } from '@/lib/explorer'
import { matchSheets } from '@/lib/dflMatchSheets'
import { readCompletedRegularSeason } from '@/lib/completedRegularSeason'
import { matchEvidence } from '@/lib/matchEvidence'
import { normTeam } from '@/lib/normTeam'
import { readPredictionArchive } from './recordedForecast'
import { readProjectionHistory } from './projectionHistory'

const competitions = index.competitions as Competition[]
const inflate = promisify(gunzip)
// Keep the variable filename under a literal directory so Next's file tracer
// cannot widen this dependency to the entire warehouse and model cache.
const archiveDir = path.join(process.cwd(), 'backend/data/explorer')
const projections = path.join(process.cwd(), 'backend/data/predictions/season_projections.json')

export async function competitionGames(id: string): Promise<Record<string, Game[]>> {
  if (!competitions.some(c => c.id === id)) return {}
  const bytes = await readFile(path.join(archiveDir, id + '.json.gz'))
  const data: Record<string, (Game & { pending?: boolean })[]> = JSON.parse((await inflate(bytes)).toString('utf8'))
  return Object.fromEntries(Object.entries(data).map(([year, rows]) => [year, rows.filter(g => !g.pending)]))
}

async function addRecorded(games: Game[], id: string) {
  const archive = await readPredictionArchive()
  if (archive.failedFiles.length) return
  const evidence = matchEvidence(archive.entries, id, 'M', index.asOf.slice(0, 10), games[0].date.slice(0, 10))
  const records = new Map(evidence.records.map(r => [r.id, r]))
  for (const game of games) {
    const r = records.get(game.id)
    if (game.score && r?.result?.goals && r.date === game.date.slice(0, 10) &&
      r.home === game.home && r.away === game.away && r.result.goals.every((v, i) => v === game.score![i])) {
      game.forecast = { p: r.p, model: r.model, asOf: r.recordedAt }
    }
  }
}

async function journeys(games: Game[], id: string, year: number) {
  const clubs = new Map<string, string>()
  for (const g of games) {
    if (g.badges) {
      clubs.set(g.badges[0], g.home)
      clubs.set(g.badges[1], g.away)
    }
  }
  const crests = (crestData.crests as Record<string, Record<string, string>>)[id] ?? {}
  const byTeam = new Map<string, Journey>()
  const journey = (team: string) => {
    if (!byTeam.has(team)) byTeam.set(team, { snapshots: [] })
    return byTeam.get(team)!
  }
  const history = await readProjectionHistory()
  for (const r of history) {
    const p = id === 'usa.1' ? r.p_qualify : r.p_top_cut
    if (r.competition_id !== id || r.season !== year || !r.team || !r.generated_at ||
      typeof r.played !== 'number' || typeof p !== 'number' || !(p >= 0 && p <= 1)) continue
    const badge = crests[normTeam(r.team)]?.match(/\/(\d+)\.png$/)?.[1]
    const team = (badge && clubs.get(badge)) || r.team
    const snapshots = journey(team).snapshots
    const next = { date: r.generated_at.slice(0, 10), played: r.played, probability: p }
    if (snapshots.at(-1)?.played === r.played) snapshots[snapshots.length - 1] = next
    else snapshots.push(next)
  }
  if (id === 'usa.1' && year === 2026) {
    const artifact = await readFile(projections, 'utf8').then(JSON.parse).catch(() => null)
    const season = readCompletedRegularSeason(artifact, { competitionId: id, season: year, gender: 'M' })
    if (season.kind === 'completed') {
      for (const { team_id, group, points, position, qualified } of season.season.clubs) {
        const team = clubs.get(team_id)
        if (team) journey(team).finish = { group, points, position, qualified }
      }
    }
  }
  return Object.fromEntries(byTeam)
}

// Nine July fixtures in the frozen archive are filed under the previous year.
// Reconcile only these season views. Never modify the source or the forecast feed.
function germanSecondTier(seasons: Record<string, Game[]>) {
  if (!seasons[2022] || !seasons[2023]) return seasons
  const isOpener = (g: Game) => g.phase === '2023-24-german-2-bundesliga' &&
    /^2023-07-(28|29|30)T/.test(g.date)
  const moved = seasons[2022].filter(isOpener)
  const existing = new Set(seasons[2023].map(g => g.id))
  return {
    ...seasons,
    2022: seasons[2022].filter(g => !isOpener(g)),
    2023: [...moved.filter(g => !existing.has(g.id)), ...seasons[2023]].sort((a, b) => a.date.localeCompare(b.date)),
  }
}

export async function explorerData(query: ExplorerQuery) {
  const competition = competitions.find(c => c.id === (query.competition || 'eng.1'))
  if (!competition) return null
  const { years, id } = competition
  const archive = await competitionGames(id)
  const seasons = id === 'ger.2' ? germanSecondTier(archive) : archive
  const year = query.season ? Number(query.season)
    : (query.match && years.find(y => seasons[y]?.some(g => g.id === query.match))) ||
      years.find(y => seasons[y]?.some(g => g.score)) || years[0]
  if (!years.includes(year) || !seasons[year]?.length) return null
  const games = seasons[year]
  const supported = competitionsWithProjections.includes(id) && year >= 2025
  const [paths] = supported ? await Promise.all([journeys(games, id, year), addRecorded(games, id)]) : [{}]
  const sheets = year === 2022 && (id === 'ger.1' || id === 'ger.2')
    ? matchSheets((await import('@/data/dfl-match-sheets.v1.json')).default, id, year, games)
    : []
  return { competition, year, games, sheets, paths: paths as Record<string, Journey>, competitions,
    asOf: index.asOf, report: index.report, results: index.results }
}

export type ExplorerData = NonNullable<Awaited<ReturnType<typeof explorerData>>>
