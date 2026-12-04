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

/** The cell's current value as text, used when editing with Enter / F2. */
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

/** Save typed text into the cell. Returns an error (and saves nothing) if the text is invalid. */
export function commitText(cell: CellRef, text: string): ParseResult<void> {
  const { kind, id } = parseRowKey(cell.row)

  if (kind === 'phase') {
    const name = text.trim()
    if (!name) return { ok: false, error: 'Naziv faze ne može biti prazan' }
    projectActions.renamePhase(id, name)
    return { ok: true, value: undefined }
  }

  const update = (changes: Partial<Task>) => projectActions.updateTask(id, changes, cell.col)

  switch (cell.col) {
    case 'name':
      update({ name: text.trim() })
      return { ok: true, value: undefined }
    case 'role': {
      const t = text.trim().toLowerCase()
      const role = t === '' ? '' : roleNames.find((r) => r.toLowerCase() === t)
      if (role === undefined) return { ok: false, error: 'Izaberite rolu sa liste' }
      update({ role })
      return { ok: true, value: undefined }
    }
    case 'status': {
      const status = TASK_STATUSES.find((s) => s.toLowerCase() === text.trim().toLowerCase())
      if (!status) return { ok: false, error: 'Izaberite status sa liste' }
      update({ status })
      return { ok: true, value: undefined }
    }
    case 'estimate': {
      const r = parseDuration(text)
      if (!r.ok) return r
      update({ estimateMinutes: r.value })
      return { ok: true, value: undefined, note: r.note }
    }
    case 'date':
    case 'deadline': {
      const r = parseDate(text, dateContext(cell))
      if (!r.ok) return r
      update({ [cell.col]: r.value })
      const task = getTask(cell)!
      const note = task.deadline < task.date ? 'Deadline je pre datuma početka' : undefined
      return { ok: true, value: undefined, note }
    }
    default:
      return { ok: false, error: 'Ovo polje se računa automatski' }
  }
}

/** Delete key: clear the cell where that makes sense. */
export function clearCell(cell: CellRef) {
  const { kind, id } = parseRowKey(cell.row)
  if (kind !== 'task') return
  if (cell.col === 'name') projectActions.updateTask(id, { name: '' }, 'name')
  if (cell.col === 'role') projectActions.updateTask(id, { role: '' }, 'role')
  if (cell.col === 'estimate') projectActions.updateTask(id, { estimateMinutes: null }, 'estimate')
}
