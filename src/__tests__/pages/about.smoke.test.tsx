import { promises as fs } from 'fs'
import { render, screen } from '@testing-library/react'

import HowItWorksPage from '@/app/(app)/about/page'

afterEach(() => jest.restoreAllMocks())

it('labels retrospective evidence and directs readers to the separate eligibility checks', async () => {
  jest.spyOn(fs, 'readFile').mockImplementation(async (file) => {
    if (String(file).endsWith('live.json')) {
      return JSON.stringify({ historical: { n: 120, brier: 0.59 }, live: { n: 36 } })
    }
    if (String(file).endsWith('bracket_backtest.json')) {
      return JSON.stringify({ summary: { n_tournaments: 7, log_loss: { model: 2, elo_simulation: 2.3, uniform: 2.5 } } })
    }
    return '{}'
  })
  render(await HowItWorksPage())
  expect(screen.getByText('36')).toBeVisible()
  expect(screen.getByText(/without verifying original kickoff times or regulation-time scores/)).toBeVisible()
  expect(screen.getByText(/actual bracket and ratings updated during the tournament/)).toBeVisible()
  expect(screen.getByRole('link', { name: 'accuracy record' })).toHaveAttribute('href', '/accuracy')
  expect(screen.queryByText(/published live|published before kickoff/i)).not.toBeInTheDocument()
})

it('keeps missing report counts distinct from a measured zero', async () => {
  jest.spyOn(fs, 'readFile').mockRejectedValue(new Error('unavailable'))
  render(await HowItWorksPage())
  expect(screen.getAllByText('—')).toHaveLength(2)
  expect(screen.queryByText('0')).not.toBeInTheDocument()
})
