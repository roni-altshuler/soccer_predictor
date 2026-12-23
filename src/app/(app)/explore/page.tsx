import Link from 'next/link'
import { SeasonExplorer } from '@/components/explorer/SeasonExplorer'
import { type ExplorerQuery } from '@/lib/explorer'
import { explorerData } from '@/lib/server/explorer'

export const metadata = { title: 'Season explorer · Pitchverse' }

export default async function Explore({ searchParams }: { searchParams: Promise<ExplorerQuery> }) {
  const params = await searchParams
  const query: ExplorerQuery = Object.fromEntries(Object.entries(params).filter(([, v]) => typeof v === 'string'))
  const data = await explorerData(query)
  if (!data) return <section className="mx-auto max-w-3xl p-8">
    <h1 className="text-2xl font-semibold">Season unavailable</h1>
    <p className="my-4">We haven’t recorded this competition or season yet.</p>
    <Link className="underline" href="/explore">Browse available seasons</Link>
  </section>
  return <SeasonExplorer key={data.competition.id + data.year} data={data} query={query} />
}
