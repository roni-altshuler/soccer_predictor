import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'

import { AIPredictionTab } from '@/components/match/AIPredictionTab'

jest.mock('next/navigation', () => ({ useParams: () => ({ id: '740936' }) }))
jest.mock('@/hooks/useGenderQuery', () => ({ useGenderQuery: () => ({ asQueryParam: 'M' }) }))
jest.mock('framer-motion', () => ({
  motion: new Proxy({}, { get: () => (p: Record<string, unknown>) => <div>{p.children as never}</div> }),
}))
jest.mock('@/components/prediction/PredictionResult', () => ({
  PredictionResult: ({ prediction }: { prediction: { home_team: string } }) => (
    <div data-testid="viz">{prediction.home_team}</div>
  ),
}))

const CTX = { home_team: 'Arsenal', away_team: 'Fulham', league: 'eng.1' }

const LEGACY = {
  success: true,
  predictions: { home_win: 0.62, draw: 0.22, away_win: 0.16 },
  home_team: 'Arsenal',
  away_team: 'Fulham',
  confidence: 62,
  predicted_home_goals: 2.1,
  predicted_away_goals: 0.9,
}

const answer = (body: unknown = LEGACY, ok = true) => {
  global.fetch = jest.fn().mockResolvedValue({ ok, json: async () => body }) as unknown as typeof fetch
}

afterEach(() => jest.resetAllMocks())

describe('AIPredictionTab', () => {
  it('fetches the prediction on mount, with nothing to click', async () => {
    answer()
    render(<AIPredictionTab prediction={null} matchState="finished" retrospectiveContext={CTX} />)
    await waitFor(() => expect(screen.getByTestId('viz')).toBeInTheDocument())
    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /run/i })).not.toBeInTheDocument()
  })

  it('does not turn a successful sparse response without probabilities into a prediction', async () => {
    answer({ success: true, home_team: 'Arsenal', away_team: 'Fulham' })
    render(<AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={CTX} />)
    await screen.findByText('Prediction unavailable for this match')
    expect(screen.queryByTestId('viz')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('holds the space while it waits rather than offering a button', () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch
    render(<AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={CTX} />)
    expect(document.querySelector('[data-prediction="loading"]')).toBeTruthy()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it.each(['finished', 'live'] as const)('labels an on-demand estimate for a %s match as retrospective', async (matchState) => {
    answer()
    render(<AIPredictionTab prediction={null} matchState={matchState} retrospectiveContext={CTX} />)
    await screen.findByTestId('viz')
    const note = document.querySelector('[data-provenance="retrospective"]')
    expect(note).toHaveTextContent('Retrospective estimate')
    expect(note).toHaveTextContent('excluded from verified accuracy')
  })

  it('does not promise a saved forecast for an upcoming fixture', async () => {
    answer()
    render(<AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={CTX} />)
    await screen.findByTestId('viz')
    const note = document.querySelector('[data-provenance="on-demand"]')
    expect(note).toHaveTextContent('On-demand estimate · Timing unverified')
    expect(note).not.toHaveTextContent(/real pre-match forecast|next refresh/i)
  })

  it('labels supplied estimates without a second request', () => {
    answer()
    render(
      <AIPredictionTab
        prediction={{ home_team: 'Arsenal' } as never}
        matchState="upcoming"
        retrospectiveContext={CTX}
      />,
    )
    expect(screen.getByTestId('viz')).toBeInTheDocument()
    expect(document.querySelector('[data-provenance="supplied"]')).toHaveTextContent('Timing unverified')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('offers a retry only once the request has actually failed', async () => {
    answer({ error: 'upstream exploded' }, false)
    render(<AIPredictionTab prediction={null} matchState="live" retrospectiveContext={CTX} />)
    await waitFor(() => expect(screen.getByText(/upstream exploded/i)).toBeInTheDocument())
    const retry = screen.getByRole('button', { name: /try again/i })

    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => LEGACY })
    await userEvent.click(retry)
    await waitFor(() => expect(screen.getByTestId('viz')).toBeInTheDocument())
  })

  it('survives a re-render with a fresh context object', async () => {
    // The parent builds `retrospectiveContext` inline, so it is a new object
    // on every render. Depending on it would refire the fetch each time.
    answer()
    const { rerender } = render(
      <AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={{ ...CTX }} />,
    )
    await waitFor(() => expect(screen.getByTestId('viz')).toBeInTheDocument())
    rerender(
      <AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={{ ...CTX }} />,
    )
    rerender(
      <AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={{ ...CTX }} />,
    )
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('asks once under StrictMode, which mounts effects twice', async () => {
    // This is what the `started` ref is actually for, and a plain re-render
    // does not reach it: StrictMode runs the effect, tears it down and runs it
    // again on the same instance. Without the guard that is two POSTs for one
    // fixture on every dev page load.
    answer()
    render(
      <StrictMode>
        <AIPredictionTab prediction={null} matchState="upcoming" retrospectiveContext={CTX} />
      </StrictMode>,
    )
    await waitFor(() => expect(screen.getByTestId('viz')).toBeInTheDocument())
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })
})
