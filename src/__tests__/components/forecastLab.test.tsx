import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ForecastLab } from '@/components/forecast/ForecastLab'
import { forecastTime, labFromArtifact, pointsScenario, validLabFixture, type LabFixture } from '@/lib/forecastLab'

// Isolated scenario controls. No provider identity or publication claim.
const fixture: LabFixture = { fixture_uid: 'abc', competition_id: 'eng.1', season: 2026, date: '2027-02-20', kickoff: '12:30', kickoffAt: '2027-02-20T12:30:00.000Z', explorerId: 'abc', home: 'Arsenal', away: 'Fulham', p_home: .6, p_draw: .25, p_away: .15, xg_home: 1.8, xg_away: .9, scorelines: [{ score: '1-0', p: .15 }, { score: '2-0', p: .13 }] }
const artifact = { generated_at: '2026-09-18T12:00:00Z', fixtures: [fixture], method: { model_version: 'v1', trained_through: '2026-09-17' } }
const observed = new Date('2027-02-01T00:00:00Z')
const data = labFromArtifact(artifact, observed)

beforeEach(() => {
  localStorage.clear()
  jest.spyOn(Date, 'now').mockReturnValue(observed.getTime())
})
afterEach(() => { jest.restoreAllMocks() })

it('withholds malformed forecasts and excludes past dates', () => {
  expect(validLabFixture({ ...fixture, p_home: 2 })).toBe(false)
  expect(validLabFixture({ ...fixture, xg_away: NaN })).toBe(false)
  expect(validLabFixture({ ...fixture, scorelines: [{ score: '1-0', p: .8 }, { score: '2-0', p: .8 }] })).toBe(false)
  const result = labFromArtifact({ ...artifact, fixtures: [fixture, { ...fixture, p_draw: -1 }, { ...fixture, date: '2026-09-01' }] }, observed)
  expect(result.fixtures).toEqual([fixture])
  expect(result.excluded).toBe(1)
})

it('includes a shared future fixture outside the default browsing window', () => {
  const start = Date.parse(fixture.kickoffAt!)
  const edge = start - 28 * 86400000
  expect(labFromArtifact(artifact, new Date(edge)).fixtures).toHaveLength(0)
  expect(labFromArtifact(artifact, new Date(edge + 1)).fixtures).toHaveLength(1)
  expect(labFromArtifact(artifact, new Date(edge), fixture.fixture_uid).fixtures).toHaveLength(1)
  expect(labFromArtifact(artifact, new Date(start), fixture.fixture_uid).fixtures).toHaveLength(0)
})

it('requires clock evidence before showing a recorded estimate', () => {
  expect(labFromArtifact({ ...artifact, fixtures: [{ ...fixture, kickoffAt: undefined }] }, observed).fixtures).toHaveLength(0)
  expect(labFromArtifact({ ...artifact, generated_at: artifact.generated_at.slice(0, -1) }, observed).available).toBe(false)
  expect(labFromArtifact(artifact, new Date(Date.parse(artifact.generated_at) - 1)).available).toBe(false)
})

it('keeps hypothetical points separate from model probabilities', async () => {
  expect(pointsScenario(fixture, 'D').conditional).toEqual([1, 1])
  expect(pointsScenario(fixture, null).expected[0]).toBeCloseTo(2.05)
  render(<ForecastLab initialData={data} />)
  await userEvent.click(screen.getByRole('button', { name: /Away win/ }))
  expect(screen.getByRole('heading', { name: 'If the away side wins…' })).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Selected forecast' })).getByText('60.0%')).toBeInTheDocument()
  expect(screen.getByText('A hypothetical result, not a new prediction.', { exact: false })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(screen.getByRole('heading', { name: 'What could this match mean?' })).toBeInTheDocument()
})

it('offers a recoverable empty search', async () => {
  render(<ForecastLab initialData={data} />)
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search clubs' }), 'No such club')
  expect(screen.queryByRole('region', { name: 'Selected forecast' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Show all matches' }))
  expect(screen.getByRole('region', { name: 'Selected forecast' })).toBeInTheDocument()
})

it('accepts equivalent offsets but no normalized invalid dates or unknown offsets', () => {
  const at = forecastTime(fixture.kickoffAt)
  expect(forecastTime('2027-02-20T13:30:00+01:00')).toBe(at)
  expect(forecastTime('2027-02-20T12:30Z')).toBe(at)
  for (const value of ['2027-02-29T12:30Z', '2027-02-20', '2027-02-20T12:30-00:00', '2027-02-20T12:30']) {
    expect(forecastTime(value)).toBeNaN()
  }
})
