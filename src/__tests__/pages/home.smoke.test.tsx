import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import HomePage from '@/app/(app)/page'

/** Matchday uses a separate archive from the season report shown below it.
 * An unavailable report must never hide the scores or imply a zero sample. */
const MATCHES = {
  live: [],
  upcoming: [
    {
      id: '401879301',
      league: 'Premier League',
      leagueId: 'eng.1',
      home_team: 'Arsenal',
      away_team: 'Fulham',
      status: 'STATUS_SCHEDULED',
    },
  ],
  completed: [],
  source: 'espn',
}

const EVALUATION = {
  historical: {
    available: true,
    n: 43433,
    brier: 0.59303,
    ece: 0.0099,
  },
  live: { n: 0 },
}

function mockFetch({
  matches = MATCHES,
  evaluation = EVALUATION,
  evaluationFails = false,
}: {
  matches?: unknown
  evaluation?: unknown
  evaluationFails?: boolean
} = {}) {
  global.fetch = jest.fn().mockImplementation((url: string) => {
    const u = String(url)
    if (u.includes('/api/v1/evaluation')) {
      if (evaluationFails) return Promise.reject(new Error('offline'))
      return Promise.resolve({ ok: true, json: async () => evaluation })
    }
    return Promise.resolve({ ok: true, json: async () => matches })
  }) as unknown as typeof fetch
}

afterEach(() => {
  // Unmount BEFORE resetting mocks. This page polls `/api/todays_matches` on a
  // 60s `setInterval`, and only the effect cleanup clears it — testing-library's
  // automatic cleanup runs after this hook, so without an explicit unmount the
  // interval outlives the suite and jest force-exits the worker.
  cleanup()
  jest.resetAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

beforeEach(() => { window.scrollTo = jest.fn() })

describe('HomePage — the list, and the record behind it', () => {
  it('opens on the scores list and carries the evidence below it', async () => {
    mockFetch()
    render(<HomePage />)

    // The scores list is still the page.
    await waitFor(() => expect(screen.getByRole('link', { name: /Arsenal.*Fulham/ })).toBeInTheDocument())

    // ...and the claim it makes is checkable on the same page.
    expect(screen.getByText(/Season forecast evidence/i)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('43,433')).toBeInTheDocument())
    expect(screen.getByText('0.59303')).toBeInTheDocument()
  })

  it('scopes zero to the older report and links to strict eligibility separately', async () => {
    mockFetch()
    render(<HomePage />)

    await waitFor(() =>
      expect(screen.getByText(/older report contains zero scored matches/i)).toBeInTheDocument(),
    )
    expect(screen.getByRole('link', { name: 'accuracy record' })).toHaveAttribute('href', '/accuracy')
    expect(screen.getByRole('link', { name: 'Season forecast record' })).toHaveAttribute('href', '/evaluation')
    expect(screen.getByText(/separate archive/)).toBeInTheDocument()
    expect(screen.queryByText(/recorded before kickoff|live published forecasts/i)).not.toBeInTheDocument()
  })

  it('keeps the scores list when the evidence fetch fails', async () => {
    // Football is the product; the panel is the justification. Losing the
    // second must never cost the first.
    mockFetch({ evaluationFails: true })
    render(<HomePage />)

    await waitFor(() => expect(screen.getByRole('link', { name: /Arsenal.*Fulham/ })).toBeInTheDocument())
    expect(screen.getByText(/Season forecast evidence/i)).toBeInTheDocument()
    expect(screen.getByText('Saved forecast aggregate unavailable.')).toBeInTheDocument()
    expect(screen.queryByText(/older report contains zero scored matches/)).not.toBeInTheDocument()
  })

  it('follows a club from the matchday and immediately filters fixtures', async () => {
    mockFetch({ matches: { ...MATCHES, upcoming: [...MATCHES.upcoming, { id: '2', home_team: 'Barcelona', away_team: 'Valencia', league: 'La Liga', leagueId: 'esp.1', status: 'upcoming' }] } })
    render(<HomePage />)
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Arsenal.*Fulham/ })
    await user.click(screen.getByRole('button', { name: /Make it your matchday/ }))
    await user.click(screen.getByRole('button', { name: 'Follow Arsenal' }))
    await user.click(screen.getByRole('button', { name: /Following · 1/ }))
    expect(screen.queryByRole('link', { name: /Barcelona.*Valencia/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Arsenal.*Fulham/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Unfollow Arsenal' }))
    expect(screen.getByRole('link', { name: /Barcelona.*Valencia/ })).toBeInTheDocument()
  })

  it('filters the list by competition and restores all competitions', async () => {
    mockFetch({ matches: { ...MATCHES, upcoming: [...MATCHES.upcoming, { id: '2', home_team: 'Barcelona', away_team: 'Valencia', league: 'La Liga', leagueId: 'esp.1', status: 'upcoming' }] } })
    render(<HomePage />)
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Arsenal.*Fulham/ })
    await user.click(screen.getByRole('button', { name: /^La Liga 1$/ }))
    expect(screen.queryByRole('link', { name: /Arsenal.*Fulham/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /All competitions/ }))
    expect(screen.getByRole('link', { name: /Arsenal.*Fulham/ })).toBeInTheDocument()
  })

  it('puts canonical fixtures before supplemental forecast context and keeps club access', async () => {
    mockFetch({})
    render(<HomePage />)
    const fixture = await screen.findByRole('link', { name: /Arsenal.*Fulham/ })
    const spotlight = screen.getByRole('region', { name: 'Match spotlight' })
    expect(fixture.compareDocumentPosition(spotlight) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Follow clubs', exact: true })).toHaveAttribute('href', '#matchday-follow-tools')
    expect(screen.getByText(/Season forecast evidence/i)).toBeInTheDocument()
  })
})
