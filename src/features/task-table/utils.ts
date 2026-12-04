import { priceFor } from './roles'
import type { Task, TaskStatus } from './types'

const EMPTY = '—'

/** 90 → "01:30", 6795 → "113:15" */
export function formatDuration(minutes: number | null): string {
  if (minutes === null) return EMPTY
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 1259.76 → "1259,76" (comma decimal, no thousands separator, as in the design) */
export function formatMoney(value: number | null): string {
  if (value === null) return EMPTY
  return value.toFixed(2).replace('.', ',')
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2025-10-27" → "27 Oct 2025" */
export function formatDate(iso: string | null): string {
  if (!iso) return EMPTY
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export interface PhaseSummary {
  status: TaskStatus
  estimateMinutes: number
  price: number
  date: string | null
  deadline: string | null
}

/** Phase header values are rollups of its tasks. */
export function summarizeTasks(tasks: Task[]): PhaseSummary {
  const done = tasks.filter((t) => t.status === 'DONE').length
  const started = tasks.some((t) => t.status !== 'TO DO')

  const status: TaskStatus =
    tasks.length > 0 && done === tasks.length ? 'DONE' : started ? 'IN PROGRESS' : 'TO DO'

  const estimateMinutes = tasks.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)
  // Sum in cents to avoid floating-point drift.
  const cents = tasks.reduce(
    (sum, t) => sum + Math.round((priceFor(t.role, t.estimateMinutes) ?? 0) * 100),
    0,
  )

  const dates = tasks.map((t) => t.date).sort()
  const deadlines = tasks.map((t) => t.deadline).sort()

  return {
    status,
    estimateMinutes,
    price: cents / 100,
    date: dates[0] ?? null,
    deadline: deadlines.at(-1) ?? null,
  }
}
