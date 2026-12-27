/** @jest-environment node */
import { filterGames, initialSelection, seasonLabel, teamResult, type Game } from '@/lib/explorer'
import type { LabFixture } from '@/lib/forecastLab'
import { scheduledFixture } from '@/lib/server/forecastLab'
import { competitionGames, explorerData } from '@/lib/server/explorer'

const game: Game = { id: '1', date: '2026-12-27T12:00Z', home: 'Arsenal', away: 'Fulham', score: null }
const final: Game = { ...game, id: '2', date: '2026-11-19', phase: 'final', score: [2, 2], pens: [5, 4] }
const games = [final, game]

it('derives the tab from a shared match and recovers from incompatible filters', () => {
  expect(initialSelection(games, { match: '1', team: 'Milan', stage: 'Final', view: 'knockout' }))
    .toEqual({ view: 'fixtures', match: '1', phase: '', team: '' })
  expect(initialSelection(games, { match: '2', view: 'fixtures' }).view).toBe('results')
  expect(filterGames(games, 'Fulham', '', 'knockout')).toEqual([final])
  expect(teamResult(final, 'Fulham')).toBe('L')
  expect(teamResult(final, 'Arsenal')).toBe('W')
  expect(seasonLabel('eng.1', 2026)).toBe('2026/27')
  expect(seasonLabel('usa.1', 2027)).toBe('2027')
})

it('updates only a unique ordered fixture and keeps previously played games out of the lab', () => {
  const f = { competition_id: 'eng.1', home: 'Arsenal', away: 'Fulham', date: '2026-12-26' } as LabFixture
  const now = new Date('2026-12-20')
  expect(scheduledFixture(f, [game], now)).toMatchObject({ sourceDate: f.date, date: '2026-12-27', explorerId: '1' })
  expect(scheduledFixture(f, games, now)).toBeNull()
  expect(scheduledFixture(f, [], now)).toBeNull()
  for (const date of [game.date.slice(0, 10), game.date.slice(0, -1), game.date.replace('Z', '-00:00')]) {
    expect(scheduledFixture(f, [{ ...game, date }], now)).toBeNull()
  }
  expect(scheduledFixture(f, [game], new Date(game.date))).toBeNull()
  expect(scheduledFixture(f, [final], now)).toBeNull()
  expect(scheduledFixture(f, [game], new Date('2027-01-01'))).toBeNull()
  expect(scheduledFixture(f, [{ ...game, away: f.home, home: f.away }], now)).toBeNull()
})

it('loads a historical edition by event ID, keeping penalty scores separate', async () => {
  const world = await explorerData({ competition: 'fifa.world', match: '633850' })
  expect(world?.year).toBe(2022)
  expect(world?.games.at(-1)).toMatchObject({ home: 'Argentina', score: [3, 3], pens: [4, 2] })
  expect(world?.games.at(-1)?.forecast).toBeUndefined()
  expect(await competitionGames('../predictions')).toEqual({})
  expect(await explorerData({ competition: 'eng.1', season: '9999' })).toBeNull()
})

it('keeps ambiguous club abbreviations within their own competition', () => {
  const g = { ...game, home: 'Internazionale' }
  const now = new Date('2026-12-20')
  const f = { competition_id: 'ita.1', home: 'Inter', away: g.away, date: '2026-12-26' } as LabFixture
  expect(scheduledFixture(f, [g], now)?.explorerId).toBe(g.id)
  expect(scheduledFixture({ ...f, competition_id: 'usa.1' }, [g], now)?.explorerId).toBeUndefined()
})

it('separates the MLS regular season from the postseason', async () => {
  const mls = (await competitionGames('usa.1'))['2026']
  expect(mls.filter(g => g.phase === 'regular-season')).toHaveLength(510)
  expect(filterGames(mls, '', '', 'knockout')).toHaveLength(28)
  expect(mls.filter(g => g.pens)).toHaveLength(2)
})
