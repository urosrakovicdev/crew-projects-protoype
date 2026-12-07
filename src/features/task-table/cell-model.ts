import { parseDate, parseDuration, type DateContext, type ParseResult } from './parse'
import { ROLES } from './roles'
import { parseRowKey, type CellRef } from './store/grid-ui-store'
import { phaseOfTask, projectActions, useProjectStore } from './store/project-store'
import { TASK_STATUSES, type Task } from './types'
import { formatDuration } from './utils'

/*
 * What each cell is, how it's edited and how typed text is saved.
 * Cells not listed (rate, price, phase totals) are calculated and read-only.
 */

export type EditorKind = 'text' | 'role' | 'status' | 'duration' | 'date'

export function editorFor(cell: CellRef): EditorKind | null {
  const { kind } = parseRowKey(cell.row)
  if (kind === 'phase') return cell.col === 'name' ? 'text' : null
  switch (cell.col) {
    case 'name':
      return 'text'
    case 'role':
      return 'role'
    case 'status':
      return 'status'
    case 'estimate':
      return 'duration'
    case 'date':
    case 'deadline':
      return 'date'
    default:
      return null
  }
}

function getTask(cell: CellRef): Task | undefined {
  const { kind, id } = parseRowKey(cell.row)
  return kind === 'task' ? useProjectStore.getState().doc.tasks[id] : undefined
}

/** "2025-10-27" → "27.10.2025" (the editable form; the parser accepts it back). */
export function editableDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${Number(d)}.${Number(m)}.${y}`
}

/** The cell's current value as text, used when editing with Enter or double-click. */
export function editText(cell: CellRef): string {
  const { kind, id } = parseRowKey(cell.row)
  if (kind === 'phase') return useProjectStore.getState().doc.phases[id]?.name ?? ''
  const task = getTask(cell)
  if (!task) return ''
  switch (cell.col) {
    case 'name':
      return task.name
    case 'role':
      return task.role
    case 'status':
      return task.status
    case 'estimate':
      return task.estimateMinutes === null ? '' : formatDuration(task.estimateMinutes)
    case 'date':
      return editableDate(task.date)
    case 'deadline':
      return editableDate(task.deadline)
    default:
      return ''
  }
}

export function dateContext(cell: CellRef): DateContext {
  const task = getTask(cell)!
  if (cell.col === 'deadline') return { current: task.deadline, relativeTo: task.date }
  // "+2" in Date = 2 days after the previous task's date (or this task's own date for the first task).
  const phaseId = phaseOfTask(task.id)!
  const { doc } = useProjectStore.getState()
  const ids = doc.phases[phaseId].taskIds
  const prev = doc.tasks[ids[ids.indexOf(task.id) - 1]]
  return { current: task.date, relativeTo: prev?.date ?? task.date }
}

export const roleNames = ROLES.map((r) => r.name)

/** Lowercase, no accents: "Dobavljač" → "dobavljac". */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'dj').toLowerCase().trim()

/** Other words for statuses, so pasted sheets in Serbian or with "todo" still work (keys are folded). */
const STATUS_ALIASES: Record<string, (typeof TASK_STATUSES)[number]> = {
  todo: 'TO DO',
  'za uraditi': 'TO DO',
  'nije zapoceto': 'TO DO',
  'u toku': 'IN PROGRESS',
  'u radu': 'IN PROGRESS',
  'in-progress': 'IN PROGRESS',
  zavrseno: 'DONE',
  gotovo: 'DONE',
  uradjeno: 'DONE',
}

/**
 * Turn text into a change for one task column, without saving it. Used by typing, pasting and fill down.
 * Role and status accept any case and no accents (handy for pasting from Excel).
 */
export function parseTaskField(
  col: CellRef['col'],
  text: string,
  dates: DateContext,
): ParseResult<Partial<Task>> {
  switch (col) {
    case 'name':
      return { ok: true, value: { name: text.trim() } }
    case 'role': {
      const t = fold(text)
      const role = t === '' ? '' : roleNames.find((r) => fold(r) === t)
      if (role === undefined) return { ok: false, error: 'Izaberite rolu sa liste' }
      return { ok: true, value: { role } }
    }
    case 'status': {
      const status = TASK_STATUSES.find((s) => fold(s) === fold(text)) ?? STATUS_ALIASES[fold(text)]
      if (!status) return { ok: false, error: 'Izaberite status sa liste' }
      return { ok: true, value: { status } }
    }
    case 'estimate': {
      const r = parseDuration(text)
      return r.ok ? { ok: true, value: { estimateMinutes: r.value }, note: r.note } : r
    }
    case 'date':
    case 'deadline': {
      const r = parseDate(text, dates)
      return r.ok ? { ok: true, value: { [col]: r.value } } : r
    }
    default:
      return { ok: false, error: 'Ovo polje se računa automatski' }
  }
}

/** Save typed text into the cell. Returns an error (and saves nothing) if the text is invalid. */
export function commitText(cell: CellRef, text: string): ParseResult<void> {
  const { kind, id } = parseRowKey(cell.row)

  if (kind === 'phase') {
    if (cell.col !== 'name') return { ok: false, error: 'Ovo polje se računa automatski' }
    const name = text.trim()
    if (!name) return { ok: false, error: 'Naziv faze ne može biti prazan' }
    projectActions.renamePhase(id, name)
    return { ok: true, value: undefined }
  }

  const isDate = cell.col === 'date' || cell.col === 'deadline'
  const r = parseTaskField(cell.col, text, isDate ? dateContext(cell) : { current: '', relativeTo: '' })
  if (!r.ok) return r
  projectActions.updateTask(id, r.value, cell.col)
  const task = getTask(cell)!
  const note = isDate && task.deadline < task.date ? 'Deadline je pre datuma početka' : r.note
  return { ok: true, value: undefined, note }
}

/** Delete key: clear the cell where that makes sense. */
export function clearCell(cell: CellRef) {
  const { kind, id } = parseRowKey(cell.row)
  if (kind !== 'task') return
  if (cell.col === 'name') projectActions.updateTask(id, { name: '' }, 'name')
  if (cell.col === 'role') projectActions.updateTask(id, { role: '' }, 'role')
  if (cell.col === 'estimate') projectActions.updateTask(id, { estimateMinutes: null }, 'estimate')
}
