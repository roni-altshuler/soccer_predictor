import { cloneElement } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Explore from '@/app/(app)/explore/page'
import type { ExplorerQuery } from '@/lib/explorer'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(location.search),
}))
const route = (query: ExplorerQuery) => {
  history.replaceState(null, '', '/explore?' + new URLSearchParams(query))
  return Explore({ searchParams: Promise.resolve(query) })
}

// jsdom has no App Router to re-render the mounted season after pushState.
const mountSeason = async (query: ExplorerQuery) => {
  const season = await route(query)
  const { rerender } = render(season)
  return () => rerender(cloneElement(season))
}
const panel = () => within(screen.getByRole('region', { name: 'DFL match sheet' }))

it('opens a real result from the lineup selector, changes sides and keeps the fixture in the URL', async () => {
  const user = userEvent.setup()
  const syncUrl = await mountSeason({ competition: 'ger.1', season: '2022', match: '2023-05-27-39-123' })
  expect(screen.getByText(/No DFL lineup/)).toBeVisible()
  await user.selectOptions(screen.getByLabelText('Matches with DFL lineups'), '2023-05-27-122-32')
  expect(location.search).toContain('match=2023-05-27-122-32')
  syncUrl()
  expect(panel().getByText(/RheinEnergieSTADION/)).toBeVisible()
  expect(panel().getByText('Steffen Baumgart')).toBeVisible()
  expect(within(panel().getByRole('list', { name: 'Goals in match order' })).getByText('89′')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Jump to match sheet' })).toHaveAttribute('href', '#match-sheet')
  await user.click(panel().getByText(/Shot map & expected goals/))
  expect(panel().getByText(/DFL counted 9–12 shots/)).toBeVisible()
  expect(panel().getByText('1.33 xG')).toBeVisible()
  expect(panel().getByText('1.18 xG')).toBeVisible()
  await user.click(panel().getByLabelText('Exclude penalties'))
  expect(panel().getByText('0.56 xG')).toBeVisible()
  await user.click(panel().getByRole('button', { name: 'First half' }))
  expect(panel().getByText('0.27 xG')).toBeVisible()
  expect(panel().getByText('0.31 xG')).toBeVisible()
  await user.click(panel().getByText('Shot sequence · 9'))
  expect(panel().getByText('0.040 xG')).toBeVisible()
  await user.click(panel().getByRole('button', { name: 'FC Bayern München' }))
  expect(panel().getByText('Thomas Tuchel')).toBeVisible()
  expect(within(panel().getByRole('list', { name: 'Bench' })).getByText('Jamal Musiala')).toBeVisible()
  await user.click(panel().getByText(/Substitutions ·/))
  expect(panel().getByText('Jamal Musiala on')).toBeVisible()
  expect(panel().getByText('CC BY 4.0')).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
  await user.selectOptions(screen.getByLabelText('Matches with DFL lineups'), '2023-05-27-124-35')
  syncUrl()
  expect(panel().getByText(/No DFL event log/)).toBeVisible()
  expect(panel().queryByText('Thomas Tuchel')).toBeNull()
  expect(panel().queryByText('89′')).toBeNull()
  expect(screen.getByText(/Archive goals/)).toBeVisible()
})

it('honours an away-team journey and clears stale lineups when the season changes', async () => {
  const { rerender } = render(await route({ competition: 'ger.1', season: '2022', team: 'Bayern Munich', match: '2023-05-27-122-32' }))
  expect(panel().getByRole('button', { name: 'FC Bayern München', pressed: true })).toBeVisible()
  expect(screen.getByText(/DFL match sheets · 1 of 34/)).toBeVisible()
  rerender(await route({ competition: 'ger.1', season: '2023', team: 'Bayern Munich' }))
  expect(screen.queryByLabelText('Matches with DFL lineups')).toBeNull()
  expect(screen.queryByText('Thomas Tuchel')).toBeNull()
})

it('shows only sampled Düsseldorf match sheets through the chosen date', async () => {
  const user = userEvent.setup()
  const syncUrl = await mountSeason({ competition: 'ger.2', season: '2022', team: 'Fortuna Düsseldorf', match: '638890' })
  expect(screen.getByText(/288 of 306 matches/)).toBeVisible()
  await user.click(panel().getByText('Season sample · 28 players'))
  expect(panel().getByText(/5 recorded match sheets/)).toBeVisible()
  await user.selectOptions(screen.getByLabelText('Matches with DFL lineups'), '638797')
  syncUrl()
  await user.click(panel().getByText('Season sample · 20 players'))
  expect(panel().getByText(/1 recorded match sheet through 2022-08-26/)).toBeVisible()
  expect(panel().queryByText('Daniel Bunk')).toBeNull()
})

it('allows a visitor to find the archive example from a different competition', async () => {
  const user = userEvent.setup()
  render(await route({ competition: 'eng.1', season: '2022' }))
  await user.click(screen.getByRole('button', { name: 'Köln vs Bayern · 2022/23 lineups' }))
  expect(push).toHaveBeenCalledWith('/explore?competition=ger.1&season=2022&match=2023-05-27-122-32', { scroll: false })
})
