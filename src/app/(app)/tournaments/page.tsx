'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { exploreHref } from '@/lib/explorer'
import { useCallback, useEffect, useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { DocsRow } from '@/components/evidence/DocsLink'
import { TournamentDirectory } from '@/components/tournament/TournamentDirectory'
import { TournamentPicker } from '@/components/tournament/TournamentPicker'
import type { TournamentForecast } from '@/components/tournament/TournamentPicker'

/**
 * The tournament layer — the football, not the argument for it.
 *
 * Two views, the way a competition section works everywhere else: a directory
 * of what is on, and then one competition in full. The page used to open
 * straight into a dropdown — one competition visible, thirteen behind a click —
 * which is a control rather than a home page, and it made a section covering
 * the Champions League, the World Cup and twelve more look like it covered one.
 *
 * The model's own record is not here. The knockout backtest — ladder against a
 * coin flip, calibration, per-round accuracy, the progression check — is on
 * `/evaluation`, per competition, because a reader who came to see who plays
 * Real Madrid should not have to scroll a calibration table to reach it.
 */

export default function TournamentsPage() {
  const [forecasts, setForecasts] = useState<TournamentForecast[]>([])
  const [snapshot, setSnapshot] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState<string | null>(null)
  const [year, setYear] = useState<number | null>(null)

  // The open competition IS the URL — `?competition=<id>`. The first version
  // held it in component state only, which broke the two things a reader
  // expects of a page: the browser's Back button returned them to wherever
  // they were before /tournaments instead of to the directory, and a bracket
  // could not be linked to. Opening pushes a history entry; closing and
  // popstate walk it back. Read from `location` rather than `useSearchParams`
  // so the page needs no Suspense boundary to prerender.
  useEffect(() => {
    const sync = () => {
      const params = new URLSearchParams(window.location.search)
      setOpenId(params.get('competition'))
      setYear(Number(params.get('season')) || null)
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const openCompetition = useCallback((id: string) => {
    window.history.pushState(null, '', `/tournaments?competition=${encodeURIComponent(id)}`)
    setOpenId(id)
    setYear(null)
  }, [])

  const closeCompetition = useCallback(() => {
    window.history.pushState(null, '', '/tournaments')
    setOpenId(null)
  }, [])

  useEffect(() => {
    let live = true
    fetch('/api/v1/tournaments/predictions', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { tournaments: [] }))
      .then((p: { tournaments?: TournamentForecast[]; generated_at?: string }) => {
        if (!live) return
        setForecasts(p.tournaments ?? [])
        if (p.generated_at && Number.isFinite(Date.parse(p.generated_at))) {
          setSnapshot(new Date(p.generated_at).toISOString().slice(0, 10))
        }
        setLoading(false)
      })
      .catch(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [])

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          {openId ? (
            <button
              type="button"
              onClick={closeCompetition}
              className="-ml-1 inline-flex min-h-[36px] items-center gap-1 px-1 text-[12px] font-semibold text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All tournaments
            </button>
          ) : null}
          <h1 className="text-[22px] font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)] md:text-[28px]">
            Tournaments
          </h1>
          <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
            Saved brackets{snapshot ? ` from ${snapshot} UTC` : ''}. Results and draws may have changed.
            Completed editions show retrospective simulations, outside the verified accuracy record.
          </p>
        </div>
        <DocsRow
          docs={[
            { doc: 'tutorialBracket', label: 'How to read this' },
            { doc: 'models', hash: '3-knockout-tie--random-forest', label: 'How the model works' },
          ]}
        />
      </header>
      <Link href="/explore?competition=fifa.world" prefetch={false} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent-info)] hover:underline">
        Explore tournament results by season →
      </Link>

      {loading ? (
        <div
          className="mt-8 h-64 animate-pulse rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)]"
          role="status"
          aria-label="Loading tournaments"
        />
      ) : !forecasts.length || (openId && !forecasts.some(t => t.competition_id === openId)) ? (
        <div className="mt-8">
          <EmptyState
            title={openId ? 'No bracket forecast available' : 'No tournament forecast has been generated here'}
            description="Explore the tournament’s matches and results by season."
            action={<Link href={exploreHref({ competition: openId || 'fifa.world', season: year ? String(year) : '' })}>Season explorer →</Link>}
          />
        </div>
      ) : openId ? (
        <TournamentPicker key={openId + String(year)} className="mt-6" tournaments={forecasts} initialId={openId} initialSeason={year} />
      ) : (
        <TournamentDirectory
          className="mt-6"
          tournaments={forecasts}
          onOpen={openCompetition}
        />
      )}
    </div>
  )
}
