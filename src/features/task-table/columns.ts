/** Navigable columns, left to right. Drag handle and row number are not navigable. */
export const COLUMNS = ['name', 'role', 'status', 'estimate', 'rate', 'price', 'date', 'deadline'] as const

export type ColumnKey = (typeof COLUMNS)[number]

export const COLUMN_LABELS: Record<ColumnKey, string> = {
  name: 'Task',
  role: 'Rola',
  status: 'Status',
  estimate: 'Procena sati',
  rate: 'EUR / h',
  price: 'Cena EUR',
  date: 'Datum',
  deadline: 'Deadline',
}

/*
 * Column widths from the design (1260px total):
 * drag 30 | number 60 | task 348 (phase: toggle 30 + name 318) | role/owner 220 |
 * status 112 | estimate 80 | EUR/h 80 | price EUR 110 | date 110 | deadline 110
 */
export const ROW_GRID = 'grid grid-cols-[30px_60px_348px_220px_112px_80px_80px_110px_110px_110px]'
