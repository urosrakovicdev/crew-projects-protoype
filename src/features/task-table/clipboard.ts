import { commitText, editableDate, editorFor, editText, parseTaskField } from './cell-model'
import { COLUMNS, type ColumnKey } from './columns'
import { toIso } from './parse'
import { priceFor, rateFor } from './roles'
import {
  gridUiActions,
  parseRowKey,
  rowKeyOf,
  selectedTaskIds,
  useGridUi,
  visibleRows,
  type CellRef,
} from './store/grid-ui-store'
import { phaseOfTask, projectActions, useProjectStore } from './store/project-store'
import type { Task } from './types'

/*
 * Copy / paste / fill down, Excel style. Clipboard text is tab-separated (rows on lines), so it
 * goes both ways between this table and Excel / Google Sheets.
 *
 *   Ctrl+C         copy the cell, or the selected rows (all columns) if the cell's row is selected
 *   Ctrl+V         paste from the selected cell, overwriting cells to the right and rows below;
 *                  rows that don't fit become new tasks at the end of the phase.
 *                  On a phase row: all pasted rows become new tasks at the end of that phase.
 *                  One value + selected rows: that value goes into the same column of every selected row.
 *   Ctrl+Shift+V   insert pasted rows as new tasks below the selected row (nothing is overwritten)
 *   Ctrl+D         fill down: copy the value from the task above (or from the first selected row into
 *                  all selected rows)
 *
 * A whole paste is one undo step. Values that can't be read (e.g. an unknown role) are skipped and
 * counted in a short message.
 * Calculated columns (EUR/h, price) can't be pasted into, so pasted values flow into the editable
 * columns only (Task, Rola, Status, Procena, Datum, Deadline) — that's how a client's own sheet
 * usually looks. Rows that have every column (like rows copied from this table) map 1:1 instead.
 */

const CALCULATED: ColumnKey[] = ['rate', 'price']

/** Serbian plural: 1 red, 2–4 reda, 5+ redova (11–14 → redova). */
function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10
  const dd = n % 100
  if (d === 1 && dd !== 11) return one
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return few
  return many
}
const rowsWord = (n: number) => `${n} ${plural(n, 'red', 'reda', 'redova')}`
const newTasksWord = (n: number) => `${n} ${plural(n, 'novi task', 'nova taska', 'novih taskova')}`

/** Text of a cell the way it's copied (parseable back by paste). */
function cellCopyText(task: Task, col: ColumnKey): string {
  switch (col) {
    case 'rate': {
      const rate = rateFor(task.role)
      return rate === null ? '' : rate.toFixed(2).replace('.', ',')
    }
    case 'price': {
      const price = priceFor(task.role, task.estimateMinutes)
      return price === null ? '' : price.toFixed(2).replace('.', ',')
    }
    case 'date':
      return editableDate(task.date)
    case 'deadline':
      return editableDate(task.deadline)
    default:
      return editText({ row: rowKeyOf.task(task.id), col })
  }
}

/** Rows copied from this table, remembered so pasting them lines up from the Task column. */
let lastCopiedRows: string | null = null

/**
 * Ctrl+Shift+V was pressed: a paste that follows right away inserts rows instead of overwriting.
 * Time-limited, so a Ctrl+Shift+V that never produced a paste can't affect a later Ctrl+V.
 */
const INSERT_WINDOW_MS = 1000
let insertPasteAt = 0
export function markInsertPaste() {
  insertPasteAt = Date.now()
}
export function takeInsertPaste() {
  const recent = Date.now() - insertPasteAt < INSERT_WINDOW_MS
  insertPasteAt = 0
  return recent
}

function activeRowSelected(active: CellRef) {
  const { kind, id } = parseRowKey(active.row)
  return kind === 'task' && !!useGridUi.getState().selected[id]
}

// ── Copy ────────────────────────────────────────────────────────────────────

/** Quote a cell for tab-separated text when needed (same rules as Excel). */
function quoteCell(cell: string) {
  return /[\t\n\r"]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
}

/** What Ctrl+C puts on the clipboard, or null when there's nothing to copy (clipboard left alone). */
export function copyText(): { text: string; message: string } | null {
  const { active } = useGridUi.getState()
  if (!active) return null
  const { doc } = useProjectStore.getState()

  if (activeRowSelected(active)) {
    const ids = selectedTaskIds()
    const text = ids.map((id) => COLUMNS.map((col) => quoteCell(cellCopyText(doc.tasks[id], col))).join('\t')).join('\n')
    lastCopiedRows = text
    return { text, message: `Kopirano: ${rowsWord(ids.length)}` }
  }

  const { kind, id } = parseRowKey(active.row)
  if (kind === 'phase' && active.col !== 'name') return null // phase totals: nothing useful to copy
  const text = kind === 'task' ? cellCopyText(doc.tasks[id], active.col) : editText(active)
  lastCopiedRows = null
  return { text: quoteCell(text), message: 'Kopirano' }
}

// ── Paste ───────────────────────────────────────────────────────────────────

/**
 * Tab-separated text → rows of cells, like Excel writes it: a cell in double quotes may contain
 * tabs, line breaks and doubled quotes (""). The trailing line break Excel adds is dropped.
 */
export function parseClipboard(text: string): string[][] {
  const src = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '')
  const rows: string[][] = []
  let row: string[] = []
  let i = 0
  while (i <= src.length) {
    let cell = ''
    if (src[i] === '"') {
      // Quoted cell: read until a quote that isn't doubled.
      i++
      while (i < src.length) {
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            cell += '"'
            i += 2
            continue
          }
          i++
          break
        }
        cell += src[i++]
      }
      // Anything after the closing quote up to the separator is kept as is (lenient).
      while (i < src.length && src[i] !== '\t' && src[i] !== '\n') cell += src[i++]
    } else {
      while (i < src.length && src[i] !== '\t' && src[i] !== '\n') cell += src[i++]
    }
    row.push(cell)
    if (i >= src.length || src[i] === '\n') {
      rows.push(row)
      row = []
    }
    i++ // skip the separator
  }
  return rows
}

/** Which column each pasted cell goes into, for a row pasted at `startCol`. */
function targetColumns(cellCount: number, startCol: number, fullRows: boolean): ColumnKey[] {
  const visible = COLUMNS.slice(startCol)
  return fullRows || cellCount === visible.length ? visible : visible.filter((c) => !CALCULATED.includes(c))
}

interface RowBase {
  /** The row's current (or default) dates. */
  date: string
  deadline: string
  /** Date of the task above: "+2" in Datum is relative to it, same as typing. */
  prevDate: string
}

/** Parse one pasted row into task changes; cell j goes into `cols[j]`. */
function rowChanges(cells: string[], cols: ColumnKey[], base: RowBase) {
  const changes: Partial<Omit<Task, 'id'>> = {}
  const notes: string[] = []
  let skipped = 0
  cells.forEach((raw, j) => {
    const col = cols[j]
    if (!col || CALCULATED.includes(col)) return
    const text = raw.replace(/\s*\n\s*/g, ' ').trim() // line breaks inside a cell → spaces
    // An empty status / date can't mean anything: keep what's there.
    if (text === '' && (col === 'status' || col === 'date' || col === 'deadline')) return
    const dates =
      col === 'deadline'
        ? { current: base.deadline, relativeTo: changes.date ?? base.date }
        : { current: base.date, relativeTo: base.prevDate }
    const r = parseTaskField(col, text, dates)
    if (r.ok) {
      Object.assign(changes, r.value)
      if (r.note) notes.push(r.note)
    } else skipped++
  })
  const date = changes.date ?? base.date
  const deadline = changes.deadline ?? base.deadline
  if ((changes.date || changes.deadline) && deadline < date) notes.push('Deadline je pre datuma početka')
  return { changes, skipped, notes, date, deadline }
}

/** The date of the task right above `taskId` in its phase (or its own date for the first task). */
function prevDateOf(taskId: string): string {
  const { doc } = useProjectStore.getState()
  const ids = doc.phases[phaseOfTask(taskId) ?? '']?.taskIds ?? []
  return doc.tasks[ids[ids.indexOf(taskId) - 1]]?.date ?? doc.tasks[taskId].date
}

/** Hint text: the main message plus skipped values and the first note (rounding, deadline). */
function pasteHint(cell: CellRef, message: string, skipped: number, notes: string[]) {
  const parts = [message]
  if (skipped) parts.push(`${skipped} ${plural(skipped, 'vrednost nije prepoznata', 'vrednosti nisu prepoznate', 'vrednosti nije prepoznato')}`)
  if (notes.length) parts.push(notes[0])
  gridUiActions.showHint(cell, parts.join(' · '), skipped ? 'error' : 'info')
}

export function pasteText(text: string, { insert = false }: { insert?: boolean } = {}) {
  const { active, collapsed } = useGridUi.getState()
  if (!active) return
  // Nothing as text on the clipboard (e.g. an image): never treat it as "paste an empty value".
  if (text.trim() === '') return gridUiActions.showHint(active, 'Nema teksta za lepljenje')
  const { doc } = useProjectStore.getState()
  const rows = parseClipboard(text)
  const { kind, id } = parseRowKey(active.row)
  const single = rows.length === 1 && rows[0].length === 1
  const selectedRows = activeRowSelected(active)

  // One value into one task cell: same as typing it.
  if (single && !insert && kind === 'task' && !selectedRows) {
    if (!editorFor(active)) return gridUiActions.showHint(active, 'Ovo polje se računa automatski')
    const r = commitText(active, rows[0][0].replace(/\s*\n\s*/g, ' '))
    if (!r.ok) gridUiActions.showHint(active, r.error, 'error')
    else if (r.note) gridUiActions.showHint(active, r.note)
    return
  }

  // One value + selected rows: put it into the same column of every selected row.
  if (single && !insert && selectedRows) {
    if (CALCULATED.includes(active.col)) return gridUiActions.showHint(active, 'Ovo polje se računa automatski')
    const edits: { taskId: string; changes: Partial<Omit<Task, 'id'>> }[] = []
    const notes: string[] = []
    let skipped = 0
    for (const tid of selectedTaskIds()) {
      const task = doc.tasks[tid]
      const r = rowChanges(rows[0], [active.col], { date: task.date, deadline: task.deadline, prevDate: prevDateOf(tid) })
      skipped += r.skipped
      notes.push(...r.notes)
      if (Object.keys(r.changes).length) edits.push({ taskId: tid, changes: r.changes })
    }
    if (edits.length === 0) {
      return gridUiActions.showHint(active, skipped ? 'Vrednost nije prepoznata' : 'Nema šta da se nalepi', skipped ? 'error' : 'info')
    }
    projectActions.applyTaskEdits(`Nalepi u ${rowsWord(edits.length)}`, edits, null, active)
    pasteHint(active, `Nalepljeno u ${rowsWord(edits.length)}`, skipped, notes)
    return
  }

  // Rows. (A single value on a phase row also lands here: it becomes a new task.)
  const phaseId = kind === 'phase' ? id : phaseOfTask(id)
  if (!phaseId) return
  const taskIds = doc.phases[phaseId].taskIds
  const fromOwnCopy = text.replace(/\r/g, '').replace(/\n+$/, '') === lastCopiedRows
  const startCol = kind === 'phase' || fromOwnCopy ? 0 : COLUMNS.indexOf(active.col)
  const overwrite = kind === 'task' && !insert
  const overwriteFrom = overwrite ? taskIds.indexOf(id) : -1
  const insertAt = kind === 'task' && insert ? taskIds.indexOf(id) + 1 : taskIds.length

  // Dates are worked out row by row, so "+1" and missing dates follow the row above,
  // including rows changed earlier in this same paste.
  const above = doc.tasks[taskIds[(overwrite ? overwriteFrom : insertAt) - 1]]
  const today = toIso(new Date())
  let prev = { date: above?.date ?? today, deadline: above?.deadline ?? today }

  const edits: { taskId: string; changes: Partial<Omit<Task, 'id'>> }[] = []
  const created: Partial<Omit<Task, 'id'>>[] = []
  const notes: string[] = []
  let skipped = 0
  rows.forEach((cells, i) => {
    const existing = overwrite ? doc.tasks[taskIds[overwriteFrom + i]] : undefined
    const cols = targetColumns(cells.length, startCol, fromOwnCopy)
    const own = existing ?? prev // a new task starts with the dates of the row above
    const r = rowChanges(cells, cols, { date: own.date, deadline: own.deadline, prevDate: prev.date })
    skipped += r.skipped
    notes.push(...r.notes)
    if (existing) edits.push({ taskId: existing.id, changes: r.changes })
    else created.push({ ...r.changes, date: r.date, deadline: r.deadline })
    prev = { date: r.date, deadline: r.deadline }
  })

  const n = rows.length
  const newIds = projectActions.applyTaskEdits(
    `Nalepi ${rowsWord(n)}`,
    edits,
    created.length ? { phaseId, index: insertAt, tasks: created } : null,
    active,
  )

  if (collapsed[phaseId]) gridUiActions.setCollapsed(phaseId, false)
  const firstRow = edits[0] ? rowKeyOf.task(edits[0].taskId) : rowKeyOf.task(newIds[0])
  const cell: CellRef = { row: firstRow, col: COLUMNS[startCol] }
  gridUiActions.setActive(cell, { focus: true })
  const added = created.length ? ` (${newTasksWord(created.length)})` : ''
  pasteHint(cell, `Nalepljeno: ${rowsWord(n)}${added}`, skipped, notes)
}

// ── Fill down ───────────────────────────────────────────────────────────────

const FIELD: Partial<Record<ColumnKey, keyof Omit<Task, 'id'>>> = {
  name: 'name',
  role: 'role',
  status: 'status',
  estimate: 'estimateMinutes',
  date: 'date',
  deadline: 'deadline',
}

export function fillDown() {
  const { active, collapsed } = useGridUi.getState()
  if (!active) return
  const { kind, id } = parseRowKey(active.row)
  const field = FIELD[active.col]
  if (kind !== 'task') return
  if (!field) return gridUiActions.showHint(active, 'Ovo polje se računa automatski')
  const { doc } = useProjectStore.getState()

  let source: Task | undefined
  let targets: string[]
  if (activeRowSelected(active) && selectedTaskIds().length > 1) {
    // Selected rows: the first one's value goes into all the others.
    const ids = selectedTaskIds()
    source = doc.tasks[ids[0]]
    targets = ids.slice(1)
  } else {
    // The task above (skipping phase rows).
    const taskRows = visibleRows(doc, collapsed).filter((r) => r.startsWith('t:'))
    const above = taskRows[taskRows.indexOf(active.row) - 1]
    source = above ? doc.tasks[above.slice(2)] : undefined
    targets = [id]
  }
  if (!source) return gridUiActions.showHint(active, 'Nema reda iznad')
  const value = source[field]
  projectActions.applyTaskEdits(
    targets.length === 1 ? 'Popuni nadole' : `Popuni nadole (${targets.length})`,
    targets.map((taskId) => ({ taskId, changes: { [field]: value } })),
    null,
    active,
  )
}
