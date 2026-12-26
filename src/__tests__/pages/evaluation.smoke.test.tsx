import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import EvaluationPage from '@/app/(app)/evaluation/page'

/**
 * The evaluation dashboard.
 *
 * Two properties make this page honest, and both are structural rather than
 * cosmetic:
 *
 *  1. **The two records are never merged.** Historical walk-forward tests and
 *     saved forecasts are two samples measuring two things, and the page
 *     must never sum them or draw a chart from a sample too small to have a
 *     shape.
 *  2. **Evidence is attributed to the competition it was measured on.** The
 *     page is organised per competition precisely because the pooled headline
 *     is an average over leagues that differ by six Brier points. What is
 *     genuinely pooled has to say so rather than appear under whichever
 *     competition happens to be selected.
 */

const HISTORICAL = { available: true, n: 43433, brier: 0.59303, ece: 0.0099 }

const PROJECTIONS = {
  available: true,
  leagues: [
    {
      competition_id: 'eng.1',
      measured: {
        n_scored: 8373,
        brier: 0.58266,
        log_loss: 0.97986,
        accuracy: 0.53505,
        uniform: 0.66667,
        base_rate: 0.64322,
        always_home: 1.08758,
      },
    },
    {
      competition_id: 'usa.1',
      measured: { n_scored: 2411, brier: 0.62101, uniform: 0.66667 },
    },
  ],
}

const KNOCKOUT = {
  available: true,
  ties: {
    n_ties_scored: 2141,
    test_seasons: [2013, 2026],
    ladder: [
      { key: 'coin_flip', label: 'Coin flip', accuracy: 0.5, brier: 0.25 },
      { key: 'higher_elo', label: 'Higher-rated side advances', accuracy: 0.643, brier: 0.2381 },
      { key: 'model', label: 'This model (random_forest)', accuracy: 0.649, brier: 0.2175 },
    ],
    calibration: [
      { stated_low: 70, stated_high: 80, n: 408, observed: 0.743, mean_stated: 0.743 },
    ],
    by_round: { final: { correct: 79, n: 120, accuracy: 0.6583 } },
    by_competition: { 'uefa.champions': { n: 264, accuracy: 0.6742, brier: 0.2098 } },
    permutation_importance: [{ feature: 'elo_diff', importance: 0.02073, std: 0.00398 }],
    method: {
      competitions: new Array(14).fill('x'),
      progression_check: { checked: 2442, confirmed: 2433, rate: 0.9963 },
    },
  },
  brackets: {
    summary: {
      n_tournaments: 85,
      log_loss: { model: 1.9686, elo_simulation: 2.1453, uniform: 2.5606 },
      top1_hit_rate: { model: 0.3176, highest_rated: 0.2235 },
      top3_hit_rate: { model: 0.6353 },
    },
    events: [
      {
        competition: 'uefa.champions',
        season: 2024,
        field: 16,
        model_p: 0.2,
        elo_p: 0.15,
        uniform_p: 0.0625,
        model_top1_hit: 1,
        elo_leader_hit: 0,
        model_top3_hit: 1,
      },
      {
        competition: 'uefa.champions',
        season: 2025,
        field: 16,
        model_p: 0.1,
        elo_p: 0.12,
        uniform_p: 0.0625,
        model_top1_hit: 0,
        elo_leader_hit: 1,
        model_top3_hit: 1,
      },
    ],
  },
}

/** Each route answers with its own artifact, the way the real app is served. */
function mockFetch({
  evaluation,
  projections = PROJECTIONS,
  knockout = KNOCKOUT,
}: {
  evaluation: unknown
  projections?: unknown
  knockout?: unknown
}) {
  global.fetch = jest.fn().mockImplementation((url: string) => {
    const u = String(url)
    const body = u.includes('season/projections')
      ? projections
      : u.includes('tournaments/knockout')
        ? knockout
        : evaluation
    return Promise.resolve({ ok: true, json: async () => body })
  }) as unknown as typeof fetch
}

const EMPTY_LIVE = {
  available: true,
  historical: HISTORICAL,
  live: { n: 0 },
  snapshot_store: { rows: 2346, fixtures: 2346, versions: 1 },
}

afterEach(() => jest.resetAllMocks())

describe('EvaluationPage - one competition at a time', () => {
  it.each(['evaluation', 'projections'] as const)('withholds empty claims for an initially unreadable %s source and retains evidence after recovery', async (source) => {
    const recorded = {
      ...EMPTY_LIVE,
      generated_at: '2026-10-08T14:00:00Z',
      live: { n: 311, brier: 0.60123, last_kickoff: '2026-09-20T20:45:00Z', by_league: { 'eng.1': { n: 50, brier: 0.61234 } } },
    }
    mockFetch({ evaluation: recorded })
    const goodFetch = global.fetch
    let sourceFailed = true
    let knockoutFailed = false
    global.fetch = jest.fn().mockImplementation((url: string) => (
      sourceFailed && url.includes(source === 'evaluation' ? '/evaluation' : 'season/projections')
    ) || (knockoutFailed && url.includes('knockout'))
      ? Promise.resolve({ ok: false, status: 503 }) : goodFetch(url))
    render(<EvaluationPage />)
    await screen.findByRole('status', { name: 'Evidence read failure' })
    if (source === 'evaluation') {
      expect(screen.getAllByText('0.58266')).toHaveLength(2)
      expect(screen.queryByRole('region', { name: 'The two records' })).not.toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Evidence dates' })).not.toBeInTheDocument()
      expect(screen.queryByText(/No backtest has been generated here/)).not.toBeInTheDocument()
      expect(screen.queryByText(/Nothing (has been )?scored/)).not.toBeInTheDocument()
      expect(screen.queryByText(/A fact about the calendar/)).not.toBeInTheDocument()
      expect(screen.queryAllByText('0', { exact: true })).toHaveLength(0)
    } else {
      expect(screen.getAllByText('0.60123').length).toBeGreaterThan(0)
      expect(screen.getByText('0.61234')).toBeInTheDocument()
      expect(screen.getByText('8 Oct 2026 (UTC)')).toBeInTheDocument()
      expect(screen.queryByText(/No measured block has been published/)).not.toBeInTheDocument()
      expect(screen.queryByText(/no measured block yet/)).not.toBeInTheDocument()
    }

    // The requested source recovers; an independent knockout failure keeps
    // retry available so the next attempt can verify retention in this session.
    sourceFailed = false
    knockoutFailed = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('region', { name: 'Evidence dates' })
    await waitFor(() => expect(screen.getByRole('status', { name: 'Evidence read failure' })).not.toHaveTextContent(source === 'evaluation' ? 'Saved forecast aggregate' : 'League record'))
    expect(screen.getAllByText('0.58266')).toHaveLength(2)
    expect(screen.getAllByText('0.60123').length).toBeGreaterThan(0)
    expect(screen.getByText('8 Oct 2026 (UTC)')).toBeInTheDocument()

    sourceFailed = true
    knockoutFailed = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByRole('status', { name: 'Evidence read failure' })).toHaveTextContent(source === 'evaluation' ? 'Saved forecast aggregate' : 'League record'))
    expect(screen.getAllByText('0.58266')).toHaveLength(2)
    expect(screen.getAllByText('0.60123').length).toBeGreaterThan(0)
    expect(screen.getByText('8 Oct 2026 (UTC)')).toBeInTheDocument()
    expect(screen.queryByText(/(record|aggregate) couldn’t be read/)).not.toBeInTheDocument()

    sourceFailed = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Evidence read failure' })).not.toBeInTheDocument())
  })

  it('does not call a failed read an empty evaluation and can retry', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 })
    render(<EvaluationPage />)
    await screen.findByRole('status', { name: 'Evidence read failure' })
    expect(screen.queryByText('No evaluation has been generated here')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Evidence dates' })).not.toBeInTheDocument()
    mockFetch({ evaluation: EMPTY_LIVE })
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('region', { name: 'Evidence dates' })
    expect(screen.queryByRole('status', { name: 'Evidence read failure' })).not.toBeInTheDocument()
  })

  it.each(['transport', 'json', 'shape'])('reports %s read failures without inventing an empty sample', async (failure) => {
    global.fetch = jest.fn().mockImplementation(async () => {
      if (failure === 'transport') throw new Error('offline')
      return { ok: true, json: async () => {
        if (failure === 'json') throw new Error('bad JSON')
        return null
      } }
    })
    render(<EvaluationPage />)
    await screen.findByRole('status', { name: 'Evidence read failure' })
    expect(screen.queryByText('No evaluation has been generated here')).not.toBeInTheDocument()
  })

  it('keeps successful sections and their dates when another read fails, including a failed retry', async () => {
    const previous = { ...EMPTY_LIVE, generated_at: '2026-10-08T14:00:00Z' }
    mockFetch({ evaluation: previous })
    const goodFetch = global.fetch
    global.fetch = jest.fn().mockImplementation((url: string) => url.includes('knockout')
      ? Promise.resolve({ ok: false, status: 503 }) : goodFetch(url))
    render(<EvaluationPage />)
    const notice = await screen.findByRole('status', { name: 'Evidence read failure' })
    expect(notice).toHaveTextContent('Tournament record')
    expect(notice).not.toHaveTextContent('Saved forecast aggregate')
    expect(screen.getByText('8 Oct 2026 (UTC)')).toBeInTheDocument()
    expect(screen.getAllByText('0.58266')).toHaveLength(2)
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('status', { name: 'Evidence read failure' })
    expect(screen.getByText('8 Oct 2026 (UTC)')).toBeInTheDocument()
    expect(screen.getAllByText('0.58266')).toHaveLength(2)
  })

  it('distinguishes report publication from the latest scored match', async () => {
    mockFetch({ evaluation: {
      ...EMPTY_LIVE, generated_at: '2026-10-02T14:05:41Z',
      live: { n: 349, last_kickoff: '2026-09-20T20:45:00Z' },
    } })
    render(<EvaluationPage />)
    const dates = await screen.findByRole('region', { name: 'Evidence dates' })
    expect(within(dates).getByText('2 Oct 2026 (UTC)')).toBeInTheDocument()
    expect(within(dates).getByText('20 Sept 2026 (UTC)')).toBeInTheDocument()
    expect(within(dates).getByText(/pooled saved forecast aggregate/)).toBeInTheDocument()
  })

  it('shows missing evidence timestamps as unavailable', async () => {
    mockFetch({ evaluation: { ...EMPTY_LIVE, generated_at: 'invalid' } })
    render(<EvaluationPage />)
    const dates = await screen.findByRole('region', { name: 'Evidence dates' })
    expect(within(dates).getAllByText('Not available')).toHaveLength(2)
  })

  it('opens on a league and shows that league alone, against its own baselines', async () => {
    mockFetch({ evaluation: EMPTY_LIVE })
    render(<EvaluationPage />)

    // Twice on purpose: the headline tile, and the model's own bar in the
    // ladder it is being compared against.
    await waitFor(() => expect(screen.getAllByText('0.58266')).toHaveLength(2))
    // The Premier League's own walk-forward, not the pooled .59303 headline.
    expect(screen.getByText('8,373')).toBeInTheDocument()
    // And the three baselines it had to beat to appear on the site at all.
    expect(screen.getByText('0.66667')).toBeInTheDocument()
    expect(screen.getByText('0.64322')).toBeInTheDocument()
    expect(screen.getByText('1.08758')).toBeInTheDocument()
  })

  it('changes every number when the competition changes', async () => {
    // The failure this guards is a picker that moves a label and nothing else.
    mockFetch({ evaluation: EMPTY_LIVE })
    render(<EvaluationPage />)
    await waitFor(() => expect(screen.getAllByText('0.58266').length).toBeGreaterThan(0))

    await userEvent.click(screen.getByRole('button', { name: /change league/i }))
    await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /MLS/i }))

    await waitFor(() => expect(screen.getAllByText('0.62101').length).toBeGreaterThan(0))
    expect(screen.queryByText('0.58266')).not.toBeInTheDocument()
  })

  it('says a competition has no measured block rather than printing a zero', async () => {
    mockFetch({
      evaluation: EMPTY_LIVE,
      projections: { available: true, leagues: [{ competition_id: 'eng.1' }] },
    })
    render(<EvaluationPage />)

    await waitFor(() =>
      expect(screen.getByText(/No measured block has been published/i)).toBeInTheDocument(),
    )
    expect(screen.queryByText('0.00000')).not.toBeInTheDocument()
  })

  it('switches to the knockout layer and scores that competition alone', async () => {
    mockFetch({ evaluation: EMPTY_LIVE })
    render(<EvaluationPage />)
    await waitFor(() => expect(screen.getAllByText('0.58266').length).toBeGreaterThan(0))

    await userEvent.click(screen.getByRole('tab', { name: /tournaments/i }))

    // Two Champions League editions, at 20% and 10% on the actual champion:
    // mean surprisal is (1.6094 + 2.3026) / 2 = 1.9560, and the model called
    // one of the two outright.
    // Twice: the headline tile and the model's own bar in the ladder below it.
    expect(screen.getAllByText('1.9560')).toHaveLength(2)
    // Scoped to its own tile: 50.0% is also the coin-flip floor in the pooled
    // ladder further down the page, and the two mean different things.
    const replay = screen.getByRole('heading', { name: 'Historical trophy simulations' }).closest('section')!
    expect(within(replay).getByText('Winner ranked first').parentElement).toHaveTextContent('50.0%')
    expect(within(replay).getByText(/information from later rounds/)).toBeVisible()
    // Its own tie record, not the pooled 64.9%.
    expect(screen.getByText('67.4%')).toBeInTheDocument()
  })

  it('marks the pooled record as pooled instead of hanging it on one competition', async () => {
    mockFetch({ evaluation: EMPTY_LIVE })
    render(<EvaluationPage />)
    await waitFor(() => expect(screen.getAllByText('0.58266').length).toBeGreaterThan(0))

    expect(screen.getByText(/Across the reported leagues/i)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: /tournaments/i }))
    await waitFor(() => expect(screen.getByText(/Across all 14 knockout competitions/i)).toBeInTheDocument())
  })
})

describe('EvaluationPage — the two records', () => {
  it('distinguishes a zero in the older report from strict eligibility', async () => {
    mockFetch({ evaluation: EMPTY_LIVE })
    render(<EvaluationPage />)

    await waitFor(() =>
      expect(screen.getByText(/The older report contains zero scored matches/)).toBeVisible(),
    )
    // The provenance record is real and is shown even when the score is not.
    expect(screen.getAllByText('2,346').length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: 'Live published forecasts' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^0\.0%$/)).not.toBeInTheDocument()
  })

  it('withholds missing sample counts and provides a link to strict eligibility', async () => {
    mockFetch({ evaluation: { available: true, snapshot_store: { rows: 37, fixtures: 3, versions: 1 }, join: {} } })
    render(<EvaluationPage />)
    const comparison = await screen.findByRole('region', { name: 'The two records' })
    expect(within(comparison).getAllByText('—')).toHaveLength(2)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    expect(screen.queryByText(/zero unmatched clubs|zero scored matches/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /prediction accuracy/i })).toHaveAttribute('href', '/accuracy')
    expect(screen.getByText(/pre-match timing, fixture identity and regulation-time results/)).toBeVisible()
  })

  it('never presents the historical sample as the live one', async () => {
    mockFetch({ evaluation: EMPTY_LIVE })
    const { container } = render(<EvaluationPage />)

    await waitFor(() => expect(screen.getAllByText('43,433').length).toBeGreaterThan(0))
    expect(container.textContent).toMatch(/never added together/i)
  })

  it('refuses to draw a reliability chart from a tiny sample', async () => {
    mockFetch({
      evaluation: {
        available: true,
        historical: HISTORICAL,
        live: {
          n: 42,
          brier: 0.58,
          log_loss: 0.99,
          ece: 0.03,
          reliability: [{ bin_low: 0.3, bin_high: 0.4, n: 12, stated: 0.35, observed: 0.41 }],
        },
        snapshot_store: { rows: 2346, fixtures: 2346, versions: 1 },
      },
    })
    render(<EvaluationPage />)

    await waitFor(() => expect(screen.getAllByText('42').length).toBeGreaterThan(0))
    expect(screen.getByText(/too small for a reliability chart/i)).toBeInTheDocument()
    expect(screen.queryByText(/what it said, against what happened/i)).not.toBeInTheDocument()
  })

  it('shows the reliability bars once the sample is large enough', async () => {
    mockFetch({
      evaluation: {
        available: true,
        historical: HISTORICAL,
        live: {
          n: 900,
          brier: 0.58,
          log_loss: 0.99,
          ece: 0.012,
          reliability: [
            { bin_low: 0.3, bin_high: 0.4, n: 320, stated: 0.35, observed: 0.36 },
            { bin_low: 0.4, bin_high: 0.5, n: 280, stated: 0.44, observed: 0.43 },
          ],
          by_league: { 'eng.1': { n: 300, brier: 0.57 }, 'usa.1': { n: 4, brier: null } },
        },
        snapshot_store: { rows: 5000, fixtures: 2346, versions: 2 },
      },
    })
    render(<EvaluationPage />)

    await waitFor(() =>
      expect(screen.getByText(/what it said, against what happened/i)).toBeInTheDocument(),
    )
    // Stated and observed are paired bars per band: a calibrated band is two
    // bars the same length, which the numbers alone made a reader work out.
    expect(screen.getByText('36.0%')).toBeInTheDocument()
    expect(screen.getAllByText(/^Said$/).length).toBeGreaterThan(0)
    // The selected league's saved aggregate, scored.
    expect(screen.getByText('0.57000')).toBeInTheDocument()
  })

  it('reports how many saved forecasts are present when no Brier score is available', async () => {
    mockFetch({
      evaluation: {
        available: true,
        historical: HISTORICAL,
        live: { n: 304, brier: 0.58, by_league: { 'usa.1': { n: 4, brier: null } } },
        snapshot_store: { rows: 5000, fixtures: 2346, versions: 2 },
      },
    })
    render(<EvaluationPage />)
    await waitFor(() => expect(screen.getAllByText('0.58266').length).toBeGreaterThan(0))

    await userEvent.click(screen.getByRole('button', { name: /change league/i }))
    await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /MLS/i }))

    await waitFor(() => expect(screen.getByText(/4 forecasts in this sample. No Brier score is available./i)).toBeInTheDocument())
  })
})

describe('EvaluationPage — the join', () => {
  // A rehearsal against last season found the snapshot->result join silently
  // discarding 31% of fixtures because one source says "Gladbach" and the
  // other "Borussia Mönchengladbach". On the page that looked exactly like a
  // small sample. These make the difference visible.

  it('distinguishes unmatched results from unresolved clubs without assuming games are unplayed', async () => {
    mockFetch({
      evaluation: {
        ...EMPTY_LIVE,
        join: {
          snapshots: 2346,
          scored: 0,
          awaiting_result: 2203,
          unresolved_count: 143,
          unresolved_clubs: { 'eng.1:Coventry City': 38, 'ger.1:Elversberg': 34 },
        },
      },
    })
    render(<EvaluationPage />)

    await waitFor(() =>
      expect(screen.getByText(/Why the sample is this size/i)).toBeInTheDocument(),
    )
    expect(screen.getByText('No result matched')).toBeVisible()
    expect(screen.queryByText('Not played yet')).not.toBeInTheDocument()
    expect(screen.getByText('2,203')).toBeInTheDocument()
    expect(screen.getByText('143')).toBeInTheDocument()
    expect(screen.getByText(/eng.1:Coventry City · 38/)).toBeInTheDocument()
    expect(screen.getByText(/ger.1:Elversberg · 34/)).toBeInTheDocument()
  })

  it('says plainly when every club matched', async () => {
    mockFetch({
      evaluation: {
        ...EMPTY_LIVE,
        join: {
          snapshots: 380,
          scored: 0,
          awaiting_result: 380,
          unresolved_count: 0,
          unresolved_clubs: {},
        },
      },
    })
    render(<EvaluationPage />)
    await waitFor(() =>
      expect(
        screen.getByText(/older report lists zero unmatched clubs/i),
      ).toBeInTheDocument(),
    )
  })
})

describe('EvaluationPage — absence', () => {
  it('renders an honest empty state when nothing has been measured at all', async () => {
    mockFetch({
      evaluation: { available: false, live: { n: 0 } },
      projections: { available: false },
      knockout: { available: false },
    })
    render(<EvaluationPage />)

    await waitFor(() =>
      expect(screen.getByText(/No evaluation has been generated here/i)).toBeInTheDocument(),
    )
  })

  it('offers only the layer that has evidence', async () => {
    // With no knockout artifact the tournaments tab is not a live control that
    // leads to an empty page.
    mockFetch({ evaluation: EMPTY_LIVE, knockout: { available: false } })
    render(<EvaluationPage />)

    await waitFor(() => expect(screen.getAllByText('0.58266').length).toBeGreaterThan(0))
    expect(screen.getByRole('tab', { name: /tournaments/i })).toBeDisabled()
  })
})

it('keeps completed regular-season observations separate from historical forecast evaluation', async () => {
  const { completedArtifact } = await import('@/testFixtures/completedRegularSeason')
  const completed = completedArtifact().leagues[0]
  mockFetch({ evaluation: EMPTY_LIVE, projections: { available: true, leagues: [
    PROJECTIONS.leagues[0], { ...completed, measured: PROJECTIONS.leagues[1].measured },
  ] } })
  render(<EvaluationPage />)
  await waitFor(() => expect(screen.getAllByText('0.58266').length).toBeGreaterThan(0))
  await userEvent.click(screen.getByRole('button', { name: /change league/i }))
  await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /MLS/i }))
  await waitFor(() => expect(screen.getAllByText('0.62101').length).toBeGreaterThan(0))
  expect(screen.getByText('2,411')).toBeInTheDocument()
  expect(screen.queryByText('510', { exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText('East Club 01')).not.toBeInTheDocument()
  expect(screen.queryByText('0.00000')).not.toBeInTheDocument()
})
