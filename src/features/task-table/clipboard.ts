import { commitText, editableDate, editorFor, editText, parseTaskField } from './cell-model'
import { COLUMNS, type ColumnKey } from './columns'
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

/** Ctrl+Shift+V was pressed: the next paste inserts rows instead of overwriting. */
let insertNextPaste = false
export function markInsertPaste() {
  insertNextPaste = true
}
export function takeInsertPaste() {
  const value = insertNextPaste
  insertNextPaste = false
  return value
}

function activeRowSelected(active: CellRef) {
  const { kind, id } = parseRowKey(active.row)
  return kind === 'task' && !!useGridUi.getState().selected[id] && Object.keys(useGridUi.getState().selected).length > 0
}

// ── Copy ────────────────────────────────────────────────────────────────────

export function copyText(): { text: string; message: string } | null {
  const { active } = useGridUi.getState()
  if (!active) return null
  const { doc } = useProjectStore.getState()

  if (activeRowSelected(active)) {
    const ids = selectedTaskIds()
    const text = ids.map((id) => COLUMNS.map((col) => cellCopyText(doc.tasks[id], col)).join('\t')).join('\n')
    lastCopiedRows = text
    return { text, message: `Kopirano: ${rowsWord(ids.length)}` }
  }

  const { kind, id } = parseRowKey(active.row)
  const text = kind === 'task' ? cellCopyText(doc.tasks[id], active.col) : active.col === 'name' ? editText(active) : ''
  lastCopiedRows = null
  return { text, message: 'Kopirano' }
}

// ── Paste ───────────────────────────────────────────────────────────────────

/** Tab-separated text → rows of cells. Trailing empty line (Excel adds one) is dropped. */
export function parseClipboard(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n')
  return lines.map((line) =>
    line.split('\t').map((cell) => (/^".*"$/s.test(cell) ? cell.slice(1, -1).replace(/""/g, '"') : cell)),
  )
}

/** Which column each pasted cell goes into, for a row pasted at `startCol`. */
function targetColumns(cellCount: number, startCol: number, fullRows: boolean): ColumnKey[] {
  const visible = COLUMNS.slice(startCol)
  return fullRows || cellCount === visible.length ? visible : visible.filter((c) => !CALCULATED.includes(c))
}

/** Parse one pasted row into task changes; cell j goes into `cols[j]`. */
function rowChanges(
  cells: string[],
  cols: ColumnKey[],
  base: { date: string; deadline: string },
): { changes: Partial<Omit<Task, 'id'>>; skipped: number } {
  const changes: Partial<Omit<Task, 'id'>> = {}
  let skipped = 0
  cells.forEach((raw, j) => {
    const col = cols[j]
    if (!col || CALCULATED.includes(col)) return
    const text = raw.trim()
    // An empty status / date can't mean anything: keep what's there.
    if (text === '' && (col === 'status' || col === 'date' || col === 'deadline')) return
    const date = changes.date ?? base.date
    const dates =
      col === 'deadline'
        ? { current: base.deadline, relativeTo: date }
        : { current: base.date, relativeTo: base.date }
    const r = parseTaskField(col, text, dates)
    if (r.ok) Object.assign(changes, r.value)
    else skipped++
  })
  return { changes, skipped }
}

export function pasteText(text: string, { insert = false }: { insert?: boolean } = {}) {
  const { active, collapsed } = useGridUi.getState()
  if (!active) return
  const { doc } = useProjectStore.getState()
  const rows = parseClipboard(text)
  if (rows.length === 0) return
  const { kind, id } = parseRowKey(active.row)
  const single = rows.length === 1 && rows[0].length === 1

  // One value into one cell: same as typing it.
  if (single && !insert && !activeRowSelected(active)) {
    if (!editorFor(active)) return gridUiActions.showHint(active, 'Ovo polje se računa automatski')
    const r = commitText(active, rows[0][0])
    if (!r.ok) gridUiActions.showHint(active, r.error, 'error')
    else if (r.note) gridUiActions.showHint(active, r.note)
    return
  }

  // One value + selected rows: put it into the same column of every selected row.
  if (single && !insert) {
    if (CALCULATED.includes(active.col)) return gridUiActions.showHint(active, 'Ovo polje se računa automatski')
    const ids = selectedTaskIds()
    const edits: { taskId: string; changes: Partial<Omit<Task, 'id'>> }[] = []
    let skipped = 0
    for (const tid of ids) {
      const r = rowChanges(rows[0], [active.col], doc.tasks[tid])
      skipped += r.skipped
      if (Object.keys(r.changes).length) edits.push({ taskId: tid, changes: r.changes })
    }
    if (edits.length) projectActions.applyTaskEdits(`Nalepi u ${rowsWord(edits.length)}`, edits, null, active)
    gridUiActions.showHint(active, skipped ? 'Vrednost nije prepoznata' : `Nalepljeno u ${rowsWord(edits.length)}`, skipped ? 'error' : 'info')
    return
  }

  // Rows.
  const phaseId = kind === 'phase' ? id : phaseOfTask(id)
  if (!phaseId) return
  const taskIds = doc.phases[phaseId].taskIds
  const fromOwnCopy = text.replace(/\r/g, '').replace(/\n+$/, '') === lastCopiedRows
  const startCol = kind === 'phase' || fromOwnCopy ? 0 : COLUMNS.indexOf(active.col)
  const overwriteFrom = kind === 'task' && !insert ? taskIds.indexOf(id) : taskIds.length

  const edits: { taskId: string; changes: Partial<Omit<Task, 'id'>> }[] = []
  const created: Partial<Omit<Task, 'id'>>[] = []
  let skipped = 0
  const lastTask = doc.tasks[taskIds.at(-1) ?? '']
  let base: { date: string; deadline: string } = lastTask ?? { date: new Date().toISOString().slice(0, 10), deadline: new Date().toISOString().slice(0, 10) }
  rows.forEach((cells, i) => {
    const existing = doc.tasks[taskIds[overwriteFrom + i]]
    const overwrite = existing && (kind === 'task' && !insert)
    const r = rowChanges(cells, targetColumns(cells.length, startCol, fromOwnCopy), overwrite ? existing : base)
    skipped += r.skipped
    if (overwrite) edits.push({ taskId: existing.id, changes: r.changes })
    else {
      created.push(r.changes)
      base = { date: r.changes.date ?? base.date, deadline: r.changes.deadline ?? base.deadline }
    }
  })

  const insertAt = insert && kind === 'task' ? taskIds.indexOf(id) + 1 : taskIds.length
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
  const msg = `Nalepljeno: ${rowsWord(n)}${added}`
  gridUiActions.showHint(cell, skipped ? `${msg} · ${skipped} vrednosti nije prepoznato` : msg, skipped ? 'error' : 'info')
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
