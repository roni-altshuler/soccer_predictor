import { readFile } from 'fs/promises'
import path from 'path'
import { forecastTime, labFromArtifact, validLabFixture, type LabFixture } from '@/lib/forecastLab'
import { undecided, type Game } from '@/lib/explorer'
import { normTeam } from '@/lib/normTeam'
import crestData from '@/data/teamCrests.json'
import { competitionGames } from './explorer'

const scheduleNames: Record<string, Record<string, string>> = {
  'ita.1': { Inter: 'Internazionale' },
  'esp.1': { 'Dep. A Coruña': 'Deportivo', 'Racing Sant': 'Racing Santander' },
}

// Retain the forecast ID and model outputs. Only update its schedule when
// both clubs resolve unambiguously in the same competition and edition.
export function scheduledFixture(f: LabFixture, games: Game[], now: Date): LabFixture | null {
  const crests = (crestData.crests as Record<string, Record<string, string>>)[f.competition_id] ?? {}
  const matcher = (team: string) => {
    const canonical = scheduleNames[f.competition_id]?.[team] ?? team
    const key = normTeam(canonical)
    const url = crests[normTeam(team)]
    return (name: string, badge?: string) => name === canonical || normTeam(name) === key ||
      Boolean(badge && url?.endsWith('/' + badge + '.png'))
  }
  const home = matcher(f.home), away = matcher(f.away)
  const pairing = games.filter(g => home(g.home, g.badges?.[0]) && away(g.away, g.badges?.[1]))
  if (pairing.length !== 1) return null
  const g = pairing[0]
  if (g.score !== null || !g.id || undecided(g.home) || undecided(g.away)) return null
  const instant = forecastTime(g.date)
  if (!(instant > now.getTime())) return null
  const kickoffAt = new Date(instant).toISOString()
  const date = kickoffAt.slice(0, 10)
  if (Math.abs(Date.parse(f.date) - Date.parse(date)) > 7 * 86400000) return null
  return { ...f, date, kickoffAt, kickoff: kickoffAt.slice(11, 16), sourceDate: f.date, explorerId: g.id }
}

export async function readForecastLab(requested?: string) {
  try {
    const raw = await readFile(path.join(process.cwd(), 'backend/data/predictions/season_fixtures.json'), 'utf8')
    const artifact = JSON.parse(raw)
    const now = new Date()
    if (!Array.isArray(artifact?.fixtures)) return labFromArtifact(null)
    const fixtures: unknown[] = artifact.fixtures
    const ids = [...new Set(fixtures.filter(validLabFixture).map(f => f.competition_id))]
    const feeds = new Map(await Promise.all(ids.map(async id => {
      const feed = await competitionGames(id).catch(() => null)
      return [id, feed] as const
    })))
    artifact.fixtures = fixtures.map(f => validLabFixture(f)
      ? scheduledFixture(f, feeds.get(f.competition_id)?.[f.season] ?? [], now) : f)
    return labFromArtifact(artifact, now, requested)
  } catch {
    return labFromArtifact(null)
  }
}
