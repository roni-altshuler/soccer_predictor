import { promises as fs } from 'fs'
import path from 'path'
import { awareTime } from '@/lib/publishedTrackRecord'
import { isValidProbabilityTriple } from '@/lib/probabilityValidation'
export { brierScore } from '@/lib/forecastScoring'

/**
 * The monthly match archive is separate from the verified accuracy ledger.
 * A generation timestamp cannot prove when a reader saw a forecast. Preserve
 * the stored facts without deriving a grade or certifying a publication time.
 */
const DIR = path.join(process.cwd(), 'backend', 'data', 'predictions')

export const OUTCOMES = ['home', 'draw', 'away'] as const
export type Outcome = (typeof OUTCOMES)[number]

export interface RecordedForecast {
  matchId: string
  league: string
  homeTeam: string
  awayTeam: string
  /** home, draw, away — normalized only for small rounding drift. */
  p: [number, number, number]
  recordedAt: string | null
  /** Legacy timing fields. An explicit late timestamp can rule a row out. */
  hoursBeforeKickoff: number | null
  beforeKickoff: boolean | null
  outcome: Outcome | null
  homeGoals: number | null
  awayGoals: number | null
  /** Legacy grading fields stay null for these unverified archival rows. */
  calledIt: boolean | null
  pActual: number | null
  brier: number | null
}

interface Row {
  match_id?: string
  league?: string
  home_team?: string
  away_team?: string
  predicted_home_win?: number
  predicted_draw?: number
  predicted_away_win?: number
  prediction_timestamp?: string
  actual_winner?: string | null
  actual_home_goals?: number | null
  actual_away_goals?: number | null
}

/** Read once per process, re-read when any file's mtime moves. */
export interface PredictionArchiveEntry { source: string; row: unknown }
let cache: { stamp: string; rows: Map<string, Row | null>; entries: PredictionArchiveEntry[]; failedFiles: string[] } | null = null

/** Same durable files as match detail, retaining duplicates for an explicit audit. */
export async function readPredictionArchive() {
  await index()
  return { entries: cache?.entries ?? [], failedFiles: cache?.failedFiles ?? [] }
}

async function index(): Promise<Map<string, Row | null>> {
  let names: string[]
  try {
    names = (await fs.readdir(DIR)).filter(
      (f) => f.startsWith('predictions_') && f.endsWith('.json'),
    )
  } catch {
    cache = { stamp: '', rows: new Map(), entries: [], failedFiles: ['prediction directory unavailable'] }
    return new Map()
  }
  names.sort()

  const stats = await Promise.all(
    names.map((n) => fs.stat(path.join(DIR, n)).catch(() => null)),
  )
  const stamp = names.map((n, i) => `${n}:${stats[i]?.mtimeMs ?? 0}`).join('|')
  if (cache?.stamp === stamp) return cache.rows

  const rows = new Map<string, Row | null>()
  const entries: PredictionArchiveEntry[] = []
  const failedFiles: string[] = []
  for (const name of names) {
    try {
      const blob = JSON.parse(await fs.readFile(path.join(DIR, name), 'utf8'))
      if (!Array.isArray(blob.predictions)) throw new Error('Missing prediction rows')
      for (const row of (blob.predictions ?? []) as Row[]) {
        entries.push({ source: name, row })
        // Rescheduled games can occur in two months. A later filename
        // cannot establish which prediction, if any, was shown for this game.
        if (row && row.match_id) {
          const id = String(row.match_id)
          rows.set(id, rows.has(id) ? null : row)
        }
      }
    } catch {
      failedFiles.push(name)
      // A corrupt month costs that month, never the rest.
    }
  }
  cache = { stamp, rows, entries, failedFiles }
  return rows
}

// ESPN card clocks can omit seconds. Date-only and offset-free values
// remain unknown, even when the server happens to run in UTC.
function archiveTime(value?: string | null) {
  return typeof value === 'string'
    ? awareTime(value.replace(/(T[0-9]{2}:[0-9]{2})(?=Z|[+-])/, '$1:00'))
    : null
}

export async function recordedForecast(
  matchId: string,
  kickoff?: string | null,
): Promise<RecordedForecast | null> {
  const row = (await index()).get(String(matchId))
  if (!row) return null

  const raw = { home: row.predicted_home_win, draw: row.predicted_draw, away: row.predicted_away_win }
  if (!isValidProbabilityTriple(raw)) return null
  const total = raw.home + raw.draw + raw.away
  if (Math.abs(total - 1) > .001) return null

  const recordedAt = typeof row.prediction_timestamp === 'string' && row.prediction_timestamp.trim()
    ? row.prediction_timestamp : null
  const made = archiveTime(recordedAt)
  const off = archiveTime(kickoff)
  const home = row.actual_home_goals, away = row.actual_away_goals
  const hasScore = typeof home === 'number' && typeof away === 'number'
    && Number.isSafeInteger(home) && Number.isSafeInteger(away) && home >= 0 && away >= 0
  const outcome = hasScore ? (home > away ? 'home' : home < away ? 'away' : 'draw') : null
  const consistent = hasScore && outcome === row.actual_winner

  return {
    matchId: String(matchId),
    league: row.league ?? '',
    homeTeam: row.home_team ?? '',
    awayTeam: row.away_team ?? '',
    p: [raw.home / total, raw.draw / total, raw.away / total],
    recordedAt,
    hoursBeforeKickoff: null,
    beforeKickoff: made !== null && off !== null && made >= off ? false : null,
    outcome: consistent ? outcome : null,
    homeGoals: consistent ? home : null,
    awayGoals: consistent ? away : null,
    calledIt: null,
    pActual: null,
    brier: null,
  }
}
