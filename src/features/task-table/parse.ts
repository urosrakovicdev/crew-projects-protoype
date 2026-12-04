/*
 * Free-text input parsers for the time estimate and date cells.
 * Pure functions (no React), so they're easy to test and reuse.
 */

export type ParseResult<T> = { ok: true; value: T; note?: string } | { ok: false; error: string }

const STEP = 15
const MAX_MINUTES = 999 * 60

// ── Estimated time ──────────────────────────────────────────────────────────

/**
 * Parses an estimate into minutes, rounded to the nearest 15.
 *   "2" → 120 · "1,5" / "1.5" → 90 · "1:30" / "1h30" / "1h 30m" → 90 · "90m" → 90
 *   "2:13" → 135 (rounded, with a note) · "" / "-" → null (no estimate)
 * A plain number is hours.
 */
export function parseDuration(input: string): ParseResult<number | null> {
  const s = input.trim().toLowerCase().replace(/\s+/g, ' ')
  if (s === '' || s === '-' || s === '—') return { ok: true, value: null }

  let minutes: number | null = null
  let m: RegExpMatchArray | null

  if ((m = s.match(/^(\d+)$/))) minutes = Number(m[1]) * 60
  else if ((m = s.match(/^(\d*)[.,](\d+)$/))) minutes = Number(`${m[1] || 0}.${m[2]}`) * 60
  else if ((m = s.match(/^(\d+):(\d{1,2})$/))) {
    if (Number(m[2]) >= 60) return { ok: false, error: 'Minuti moraju biti manji od 60' }
    minutes = Number(m[1]) * 60 + Number(m[2])
  } else if ((m = s.match(/^(\d+(?:[.,]\d+)?) ?h(?: ?(\d+) ?(?:m|min)?)?$/))) {
    minutes = Number(m[1].replace(',', '.')) * 60 + Number(m[2] ?? 0)
  } else if ((m = s.match(/^(\d+) ?(?:m|min)$/))) minutes = Number(m[1])

  if (minutes === null) return { ok: false, error: 'Unesite npr. 2, 1,5, 1:30 ili 90m' }
  if (minutes > MAX_MINUTES) return { ok: false, error: 'Najviše 999 sati' }

  const rounded = Math.round(minutes / STEP) * STEP
  if (rounded !== minutes) {
    return { ok: true, value: rounded, note: `Zaokruženo na ${formatMinutes(rounded)}` }
  }
  return { ok: true, value: rounded }
}

function formatMinutes(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Step an estimate up or down by 15 minutes (never below 0). */
export function stepDuration(minutes: number | null, direction: 1 | -1): number {
  return Math.max(0, (minutes ?? 0) + direction * STEP)
}

// ── Dates ───────────────────────────────────────────────────────────────────

const MONTH_NAMES: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, may: 5, jun: 6, jul: 7,
  avg: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dec: 12,
}

export interface DateContext {
  /** The cell's current value (ISO). Day-only / day.month input keeps its month / year. */
  current: string
  /** What "+2" / "-1" is relative to (ISO). */
  relativeTo: string
  /** Today (ISO). Injectable for tests. */
  today?: string
}

/**
 * Parses a typed date into ISO "yyyy-mm-dd".
 *   "27" → 27th of the current month · "27.10" / "27/10" / "27-10" → 27 Oct (current year)
 *   "27.10.25" / "27.10.2025" → full date · "27 okt" / "27 oct" (+ optional year)
 *   "+2" / "-1" → days relative to `relativeTo` · "d" / "danas" / "t" / "today" → today
 *   "2025-10-27" (ISO) also works.
 */
export function parseDate(input: string, ctx: DateContext): ParseResult<string> {
  const s = input.trim().toLowerCase()
  const [cy, cm] = ctx.current.split('-').map(Number)
  const invalid: ParseResult<string> = { ok: false, error: 'Unesite npr. 27, 27.10, 27 okt ili +2' }
  if (s === '') return invalid

  if (['d', 'danas', 't', 'today'].includes(s)) {
    return { ok: true, value: ctx.today ?? toIso(new Date()) }
  }

  let m: RegExpMatchArray | null
  if ((m = s.match(/^([+-])\s*(\d+)$/))) {
    const days = Number(m[2]) * (m[1] === '-' ? -1 : 1)
    const base = fromIso(ctx.relativeTo)
    base.setDate(base.getDate() + days)
    return { ok: true, value: toIso(base) }
  }
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return build(+m[3], +m[2], +m[1])
  if ((m = s.match(/^(\d{1,2})\.?$/))) return build(+m[1], cm, cy)
  if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-]?$/))) return build(+m[1], +m[2], cy)
  if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\.?$/))) return build(+m[1], +m[2], year(m[3]))
  if ((m = s.match(/^(\d{1,2})\.?\s*([a-zčćšđž]{3,})\.?\s*(\d{2}|\d{4})?\.?$/))) {
    const month = MONTH_NAMES[m[2].slice(0, 3)]
    if (!month) return invalid
    return build(+m[1], month, m[3] ? year(m[3]) : cy)
  }
  return invalid

  function build(d: number, mo: number, y: number): ParseResult<string> {
    const date = new Date(y, mo - 1, d)
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) {
      return { ok: false, error: 'Taj datum ne postoji' }
    }
    return { ok: true, value: toIso(date) }
  }
}

function year(y: string) {
  return y.length === 2 ? 2000 + Number(y) : Number(y)
}

function fromIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toIso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export { fromIso }
