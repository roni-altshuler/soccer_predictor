/** @jest-environment node */
import source from '@/data/dfl-match-sheets.v1.json'
import { matchSheets, observedSquad } from '@/lib/dflMatchSheets'
import { explorerData } from '@/lib/server/explorer'

const cologne = source.find(s => s.id === 'DFL-MAT-J03WMX')!

it('joins all seven DFL sheets to their real Explorer games with no new forecasts', async () => {
  for (const [competition, n] of [['ger.1', 2], ['ger.2', 5]] as const) {
    const { sheets, games } = (await explorerData({ competition, season: '2022' }))!
    expect(sheets).toHaveLength(n)
    for (const sheet of sheets) {
      const game = games.find(g => g.id === sheet.match)!
      expect(game.forecast).toBeUndefined()
      expect(game.score).toEqual(sheet.result)
      expect(sheet.clubs.map(c => c.explorer)).toEqual([game.home, game.away])
      for (const c of sheet.clubs) {
        expect(c.players.filter(p => p.start)).toHaveLength(11)
        expect(c.players.filter(p => p.captain && p.start)).toHaveLength(1)
        expect(c.coach.id).toMatch(/^DFL-OBJ-/)
      }
    }
  }
  expect((await explorerData({ competition: 'ger.1', season: '2023' }))!.sheets).toEqual([])
  expect((await explorerData({ competition: 'eng.1', season: '2022' }))!.sheets).toEqual([])
})

it('refuses wrong identity, result, date, missing result and ambiguous matches', async () => {
  const { games } = (await explorerData({ competition: 'ger.1', season: '2022' }))!
  const game = games.find(g => g.id === cologne.match)!
  const sameScore = games.find(g => g.id === '2023-05-27-39-123')!
  expect(sameScore.score).toEqual(game.score)
  expect(sameScore.date).toBe(game.date)
  for (const changed of [sameScore, { ...sameScore, id: game.id }, { ...game, score: null },
    { ...game, date: '2023-05-28' }, { ...game, home: game.away }, { ...game, aet: true },
    { ...game, score: [0, 2] as [number, number] }]) {
    expect(matchSheets(source, 'ger.1', 2022, [changed])).toEqual([])
  }
  expect(matchSheets(source, 'ger.1', 2022, [game, game])).toEqual([])
  expect(matchSheets([cologne, cologne], 'ger.1', 2022, [game])).toEqual([])
  expect(matchSheets(source, 'ger.2', 2022, [game])).toEqual([])
  expect(matchSheets(source, 'ger.1', 2023, [game])).toEqual([])
})

it('uses the sheet roles and goal sequence, including a bench scorer and a penalty', () => {
  const [home, away] = cologne.clubs
  expect([home.coach.name, away.coach.name]).toEqual(['Steffen Baumgart', 'Thomas Tuchel'])
  const player = away.players.find(p => p.name === 'Jamal Musiala')!
  expect(player).toMatchObject({ id: 'DFL-OBJ-002GCR', start: false, number: 42 })
  const rows = cologne.events!.rows
  expect(rows.filter(e => e.off)).toHaveLength(10)
  expect(rows.filter(e => e.player === player.id).map(e => e.minute)).toEqual([85, 89])
  expect(rows.filter(e => e.score).map(e => [e.id, e.minute, e.score, e.penalty])).toEqual([
    ['18226500000187', 8, [0, 1], false], ['18226500001426', 81, [1, 1], true],
    ['18226500001554', 89, [1, 2], false],
  ])
  expect(source.filter(s => s.events)).toHaveLength(1)
})

it('limits season counts to the selected club and observations through its match', () => {
  const first = source.find(s => s.match === '638797')!
  const fifth = source.find(s => s.match === '638890')!
  const early = observedSquad(source, first, first.clubs[0])
  expect(early.count).toBe(1)
  expect(early.players).toHaveLength(20)
  expect(early.players.map(p => p.name)).not.toContain('Daniel Bunk')
  const late = observedSquad(source, fifth, fifth.clubs[0])
  expect(late.count).toBe(5)
  expect(late.players).toHaveLength(28)
  expect(late.players.reduce((n, p) => n + p.starts, 0)).toBe(55)
  expect(late.players.reduce((n, p) => n + p.bench, 0)).toBe(45)
  expect(observedSquad(source, first, first.clubs[1]).players).toHaveLength(19)
})

it('reconciles July opening matches by season without changing the warehouse or forecast feed', async () => {
  const a = (await explorerData({ competition: 'ger.2', season: '2022' }))!
  const b = (await explorerData({ competition: 'ger.2', season: '2023' }))!
  expect(a.games).toHaveLength(288)
  expect(a.games.every(g => g.phase === '2022-23-german-2-bundesliga')).toBe(true)
  expect(a.games.at(-1)?.date.slice(0, 10)).toBe('2023-05-28')
  expect(b.games).toHaveLength(126)
  expect(b.games.every(g => g.phase === '2023-24-german-2-bundesliga')).toBe(true)
  expect(new Set([...a.games, ...b.games].map(g => g.id)).size).toBe(414)
  expect((await explorerData({ competition: 'ger.2', match: '677893' }))?.year).toBe(2023)
  expect(b.sheets).toHaveLength(0)
})

it('preserves the source disagreement and keeps every shot and expected-goal value', async () => {
  const { games } = (await explorerData({ competition: 'ger.1', season: '2022' }))!
  expect(games.find(g => g.id === cologne.match)!.shots).toEqual([9, 11])
  const shots = cologne.events!.rows.filter(e => e.position)
  expect(shots).toHaveLength(21)
  // Corners in the event file establish attack-relative left and right in both halves.
  expect(shots.filter(e => e.score).map(e => e.position)).toEqual([[20.37, 15.49], [34, 11], [25.88, 17.63]])
  expect(shots.every(e => e.xg >= 0 && e.xg <= 1 && e.position[0] >= 0 &&
    e.position[0] <= 68 && e.position[1] >= 0 && e.position[1] <= 35)).toBe(true)
  const sides = cologne.clubs.map(c => shots.filter(e => e.club === c.id))
  expect(sides.map(side => side.length)).toEqual([9, 12])
  expect(sides.map(side => side.reduce((a, e) => a + e.xg, 0).toFixed(4))).toEqual(['1.3287', '1.1772'])
  expect(shots.filter(e => e.penalty).map(e => e.xg)).toEqual([0.767])
})
