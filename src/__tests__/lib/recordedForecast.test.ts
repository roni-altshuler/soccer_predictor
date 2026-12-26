import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'

let dir: string
let cwd: jest.SpyInstance

const row = (over: Record<string, unknown> = {}) => ({
  match_id: '401879301',
  league: 'Premier League',
  home_team: 'Arsenal',
  away_team: 'Fulham',
  predicted_home_win: 0.62,
  predicted_draw: 0.22,
  predicted_away_win: 0.16,
  prediction_timestamp: '2026-05-01T09:00:00+00:00',
  actual_winner: 'home',
  actual_home_goals: 3,
  actual_away_goals: 0,
  ...over,
})

const KICKOFF = '2026-05-02T16:30Z'

async function write(name: string, rows: unknown[]) {
  await fs.writeFile(
    path.join(dir, 'backend', 'data', 'predictions', name),
    JSON.stringify({ month: name, count: rows.length, predictions: rows }),
    'utf8',
  )
}

/** Fresh module per test: the index caches on file mtime. */
async function load() {
  let mod!: typeof import('@/lib/server/recordedForecast')
  await jest.isolateModulesAsync(async () => {
    mod = await import('@/lib/server/recordedForecast')
  })
  return mod
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'recorded-'))
  await fs.mkdir(path.join(dir, 'backend', 'data', 'predictions'), { recursive: true })
  cwd = jest.spyOn(process, 'cwd').mockReturnValue(dir)
})

afterEach(async () => {
  cwd.mockRestore()
  await fs.rm(dir, { recursive: true, force: true })
})

describe('recordedForecast', () => {
  const ungraded = { calledIt: null, pActual: null, brier: null, hoursBeforeKickoff: null }

  it('preserves saved probabilities and consistent result facts without certifying an earlier generation timestamp', async () => {
    await write('predictions_2026-05.json', [row()])
    const { recordedForecast } = await load()
    expect(await recordedForecast('401879301', KICKOFF)).toMatchObject({
      p: [0.62, 0.22, 0.16], outcome: 'home', homeGoals: 3, awayGoals: 0,
      recordedAt: row().prediction_timestamp, beforeKickoff: null, ...ungraded,
    })
    expect(await recordedForecast('999999', KICKOFF)).toBeNull()
  })

  it.each(['', '2026-05-02', '2026-05-02T18:00:00', '2026-05-02T23:00:00+02:72'])(
    'keeps timing unknown for an incomplete or invalid clock %s', async (timestamp) => {
      await write('predictions_2026-05.json', [row({ prediction_timestamp: timestamp })])
      const { recordedForecast } = await load()
      expect(await recordedForecast('401879301', KICKOFF)).toMatchObject({ beforeKickoff: null, ...ungraded })
    },
  )

  it.each(['2026-05-02T18:30:00+02:00', '2026-05-02T16:31Z'])(
    'rules out a timestamp at or after kickoff %s only with two explicit clocks', async (timestamp) => {
      await write('predictions_2026-05.json', [row({ prediction_timestamp: timestamp })])
      const { recordedForecast } = await load()
      expect(await recordedForecast('401879301', KICKOFF)).toMatchObject({ beforeKickoff: false, ...ungraded })
      expect(await recordedForecast('401879301', '2026-05-02')).toMatchObject({ beforeKickoff: null, ...ungraded })
    },
  )

  it.each([{ actual_winner: null }, { actual_winner: 'away' }, { actual_home_goals: -1 }, { actual_home_goals: 1.5 }])(
    'withholds incomplete or inconsistent result facts %p', async (overrides) => {
      await write('predictions_2026-05.json', [row(overrides)])
      const { recordedForecast } = await load()
      expect(await recordedForecast('401879301', KICKOFF)).toMatchObject({
        outcome: null, homeGoals: null, awayGoals: null, ...ungraded,
      })
    },
  )

  it.each([{ predicted_draw: null }, { predicted_home_win: -0.1 }, { predicted_draw: 0.225 },
    { predicted_home_win: 1.24, predicted_draw: 0.44, predicted_away_win: 0.32 }])(
    'rejects unusable probability triples %p', async (overrides) => {
      await write('predictions_2026-05.json', [row(overrides)])
      const { recordedForecast } = await load()
      expect(await recordedForecast('401879301', KICKOFF)).toBeNull()
    },
  )

  it('normalizes small rounding drift', async () => {
    await write('predictions_2026-05.json', [row({ predicted_home_win: 0.6201 })])
    const { recordedForecast } = await load()
    const got = (await recordedForecast('401879301', KICKOFF))!
    expect(got.p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
    expect(got.p[0]).toBeCloseTo(0.6201 / 1.0001, 6)
  })

  it('keeps both archive rows without arbitrarily choosing one pick for a repeated fixture', async () => {
    await write('predictions_2026-04.json', [row({ predicted_home_win: 0.1, predicted_draw: 0.1, predicted_away_win: 0.8 })])
    await write('predictions_2026-05.json', [row()])
    const { recordedForecast, readPredictionArchive } = await load()
    expect(await recordedForecast('401879301', KICKOFF)).toBeNull()
    expect((await readPredictionArchive()).entries).toHaveLength(2)
  })

  it('survives a corrupt month without losing the others', async () => {
    await fs.writeFile(
      path.join(dir, 'backend', 'data', 'predictions', 'predictions_2026-04.json'),
      '{ broken',
      'utf8',
    )
    await write('predictions_2026-05.json', [row()])
    const { recordedForecast } = await load()
    expect(await recordedForecast('401879301', KICKOFF)).not.toBeNull()
  })
})
