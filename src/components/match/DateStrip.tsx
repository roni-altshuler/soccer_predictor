'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { CalendarDays } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'
import { springSnappy } from '@/lib/motion'

/**
 * Sticky date strip — FotMob tab grammar: compact day buttons with a green
 * underline bar on the active day. Sits directly under the topbar on scores
 * surfaces; the strip itself is the page header (no hero above it).
 */

export interface DateOption {
  label: string
  date: string
  isToday: boolean
}

export interface DateStripProps {
  dateOptions: DateOption[]
  selectedDate: string
  onSelectDate: (date: string) => void
  className?: string
}

export function DateStrip({ dateOptions, selectedDate, onSelectDate, className }: DateStripProps) {
  const reduceMotion = useReducedMotion()
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = strip.current
    const active = row?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (row && active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.clientWidth) / 2
  }, [selectedDate])
  return (
    <div
      className={cn(
        'sticky top-[var(--shell-topbar-h)] z-20 border-b border-[var(--nav-border)] bg-[var(--nav-bg)] backdrop-blur-md',
        className
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl">
      <div ref={strip}
        className="relative flex min-w-0 flex-1 items-stretch overflow-x-auto px-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Select date"
      >
        {dateOptions.map((opt) => {
          const active = opt.date === selectedDate
          return (
            <button
              key={opt.date}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectDate(opt.date)}
              className={cn(
                'relative flex min-h-[44px] flex-1 items-center justify-center whitespace-nowrap px-3 text-xs font-semibold transition-colors',
                active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'
              )}
            >
              {opt.label}
              {active && (
                <motion.span
                  {...(reduceMotion ? {} : { layoutId: 'datestrip-active', transition: springSnappy })}
                  className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[var(--accent-primary)]"
                  aria-hidden
                />
              )}
            </button>
          )
        })}
      </div>
      <label className="relative grid w-12 shrink-0 place-items-center border-l border-[var(--border-color)] focus-within:outline">
        <CalendarDays size={18} aria-hidden />
        <input className="absolute inset-0 h-full w-full cursor-pointer opacity-0" type="date" aria-label="Go to date"
          value={selectedDate} onClick={e => {
            try { e.currentTarget.showPicker?.() } catch { /* Native input still works in embedded views. */ }
          }}
          onChange={e => e.target.value && onSelectDate(e.target.value)} />
      </label>
      </div>
    </div>
  )
}
