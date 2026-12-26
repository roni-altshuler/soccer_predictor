import { render, screen } from '@testing-library/react'

import { RecordedForecastPanel } from '@/components/fixture/RecordedForecast'
import type { RecordedForecast } from '@/lib/server/recordedForecast'

const recorded = (over: Partial<RecordedForecast> = {}): RecordedForecast => ({
  matchId: '401879301',
  league: 'Premier League',
  homeTeam: 'Arsenal',
  awayTeam: 'Fulham',
  p: [0.62, 0.22, 0.16],
  recordedAt: '2026-05-01T09:00:00+00:00',
  hoursBeforeKickoff: 31.5,
  beforeKickoff: true,
  outcome: 'home',
  homeGoals: 3,
  awayGoals: 0,
  calledIt: true,
  pActual: 0.62,
  brier: 0.2184,
  ...over,
})

const draw = (r: RecordedForecast) => render(
  <RecordedForecastPanel recorded={r} homeName="Arsenal" awayName="Fulham" />,
)

describe('RecordedForecastPanel', () => {
  it('hides rows identified as late', () => {
    expect(draw(recorded({ beforeKickoff: false })).container).toBeEmptyDOMElement()
  })

  it.each([true, null])('never infers publication or a grade from legacy fields (timing flag %p)', (beforeKickoff) => {
    const { container } = draw(recorded({ beforeKickoff }))
    expect(container.querySelector('[data-recorded-forecast]')).toHaveAttribute('data-recorded-forecast', 'unverified')
    expect(screen.getByRole('heading', { name: 'Saved pick · Monthly archive' })).toBeInTheDocument()
    expect(screen.getByText(/Publication timing is unverified/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'verified accuracy record' })).toHaveAttribute('href', '/accuracy')
    expect(screen.getByText('62.0%')).toBeInTheDocument()
    expect(container.querySelector('[data-p-actual], [data-lead-time]')).toBeNull()
    expect(container).not.toHaveTextContent(/before kickoff|Arsenal won|landed|Brier|3-0|issued/i)
  })

  it('shows the same caveat when the legacy pick missed', () => {
    const { container } = draw(recorded({ calledIt: false, outcome: 'away', pActual: 0.16, brier: 0.9 }))
    expect(container).not.toHaveTextContent(/Fulham won|did not land|missed/i)
    expect(container).toHaveTextContent('Publication timing is unverified')
  })

  it('keeps a pending pick ungraded', () => {
    const { container } = draw(recorded({ outcome: null, homeGoals: null, awayGoals: null, recordedAt: null }))
    expect(container).toHaveTextContent('Publication timing is unverified')
    expect(container.querySelector('[data-p-actual], [data-lead-time]')).toBeNull()
  })
})
