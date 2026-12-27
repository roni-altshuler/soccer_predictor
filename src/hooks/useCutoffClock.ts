'use client'

import { useEffect, useRef, useState } from 'react'

// Never move back across a cutoff, even with a slow device clock. Recheck
// after sleep, background throttling and restoring a page from browser history.
export function useCutoffClock(serverTime: number, cutoffs: number[]) {
  const [now, setNow] = useState(serverTime)
  const origin = useRef<{ server: number; device: number } | null>(null)
  const next = Math.min(...cutoffs.filter(t => t > now))
  useEffect(() => {
    if (origin.current?.server !== serverTime) origin.current = { server: serverTime, device: performance.now() }
    const start = origin.current.device
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      clearTimeout(timer)
      const current = Math.max(Date.now(), serverTime + performance.now() - start)
      setNow(previous => Math.max(previous, current))
      if (Number.isFinite(next) && next > current) {
        timer = setTimeout(tick, Math.min(next - current, 60_000))
      }
    }
    tick()
    window.addEventListener('pageshow', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pageshow', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [serverTime, next])
  return now
}
