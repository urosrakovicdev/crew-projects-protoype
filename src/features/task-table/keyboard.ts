import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { deleteTasksWithUndo, targetTaskIds } from './bulk'
import { clearCell, editorFor, editText } from './cell-model'
import { fillDown, markInsertPaste } from './clipboard'
import { COLUMNS } from './columns'
import { stepDuration } from './parse'
import {
  gridUiActions,
  parseRowKey,
  rowKeyOf,
  selectedTaskIds,
  useGridUi,
  visibleRows,
  type CellRef,
  type RowKey,
} from './store/grid-ui-store'
import {
  phaseOfTask,
  projectActions,
  redo,
  undo,
  useProjectStore,
  type HistoryEntry,
} from './store/project-store'

/*
 * Navigation mode keys (Excel conventions where they exist):
 *
 *   ← ↑ → ↓            move one cell
 *   Tab / Shift+Tab    move right / left, wrapping to the next / previous row
 *   Home / End         first / last cell in the row     (+Ctrl: first / last cell in the table)
 *   PageUp / PageDown  move 10 rows
 *   Ctrl+↑ / Ctrl+↓    jump to the previous / next phase
 *   ← on first column  collapse the phase (on a phase row) / go to the phase (on a task row)
 *   → on first column  expand a collapsed phase
 *   Alt+Shift+↑ / ↓    move the task up / down (crosses into the neighbouring phase at the edge)
 *   Ctrl+Shift+= or Ctrl+Alt+=   insert a task below (on a phase row: as the phase's first task)
 *   Ctrl+- or Ctrl+Alt+-         delete the task
 *   Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z   undo / redo  (also handled outside the table, see useGlobalUndoRedo)
 *   Ctrl+. or Shift+F10          open the row's menu (the Menu key also works, natively)
 *
 * Ctrl also means Cmd on Mac throughout.
 *
 * Editing (see editors.tsx for keys while editing):
 *   any character      start editing, replacing the value
 *   Enter              edit the current value      Backspace   start editing, empty
 *   Delete             clear the cell (task name, role, estimate)
 *   Alt+↑ / Alt+↓      estimate ±15 min             Alt+↓ on a date   open the calendar
 *
 * Bulk selection (see bulk-bar.tsx for the floating bar):
 *   Shift+Space        select / unselect the row (on a phase row: all its tasks)
 *   Shift+↑ / Shift+↓  extend the selection        Ctrl+A   select the current phase's tasks
 *   Delete / Ctrl+-    delete the selected tasks   Esc      clear the selection
 *
 * Clipboard (see clipboard.ts): Ctrl+C / Ctrl+V (browser copy/paste events), Ctrl+Shift+V insert rows,
 *   Ctrl+D fill down.
 */

const PAGE = 10

function state() {
  const doc = useProjectStore.getState().doc
  const { active, collapsed } = useGridUi.getState()
  return { doc, active, collapsed, rows: visibleRows(doc, collapsed) }
}

function expandPhaseOf(row: RowKey) {
  const { kind, id } = parseRowKey(row)
  if (kind !== 'task') return
  const phaseId = phaseOfTask(id)
  if (phaseId && useGridUi.getState().collapsed[phaseId]) gridUiActions.setCollapsed(phaseId, false)
}

/** Select the cell an undo/redo step was about, so the user sees what changed. */
export function focusHistoryEntry(entry: HistoryEntry | null) {
  if (!entry?.focus) return
  const { doc } = useProjectStore.getState()
  const { kind, id } = parseRowKey(entry.focus.row)
  const exists = kind === 'task' ? !!doc.tasks[id] : !!doc.phases[id]
  if (!exists) return // e.g. undoing an insert: the selection repair in grid-ui-store handles it
  expandPhaseOf(entry.focus.row)
  gridUiActions.setActive(entry.focus)
}

export function handleUndoRedoKey(e: KeyboardEvent | ReactKeyboardEvent): boolean {
  const mod = e.ctrlKey || e.metaKey
  if (!mod || e.altKey) return false
  const key = e.key.toLowerCase()
  if (key === 'z' && !e.shiftKey) {
    focusHistoryEntry(undo())
  } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
    focusHistoryEntry(redo())
  } else {
    return false
  }
  e.preventDefault()
  return true
}

function isInsertShortcut(e: ReactKeyboardEvent, mod: boolean) {
  if (!mod) return false
  return e.key === '+' || (e.code === 'Equal' && (e.shiftKey || e.altKey)) || e.code === 'NumpadAdd'
}

function isDeleteShortcut(e: ReactKeyboardEvent, mod: boolean) {
  if (!mod || e.shiftKey) return false
  return e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract'
}

/** Ctrl+. (Cmd+. on Mac), or Shift+F10: open the row's menu. Most keyboards have no Menu key. */
function isMenuShortcut(e: ReactKeyboardEvent, mod: boolean) {
  if (mod && !e.shiftKey && !e.altKey) return e.key === '.' || e.code === 'Period'
  return e.key === 'F10' && e.shiftKey && !mod && !e.altKey
}

/** Open the right-click menu for a cell, as if it had been right-clicked at its bottom-left corner. */
function openMenuAt(cell: CellRef) {
  const rowEl = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(cell.row)}"]`)
  const el = rowEl?.querySelector<HTMLElement>(`[data-col="${CSS.escape(cell.col)}"]`) ?? rowEl
  if (!el) return
  const rect = el.getBoundingClientRect()
  el.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: rect.left, clientY: rect.bottom }),
  )
}

export function moveTaskBy(taskId: string, delta: -1 | 1) {
  const { doc } = useProjectStore.getState()
  const phaseId = phaseOfTask(taskId)
  if (!phaseId) return
  const ids = doc.phases[phaseId].taskIds
  const index = ids.indexOf(taskId)
  const target = index + delta

  if (target >= 0 && target < ids.length) {
    projectActions.moveTask(taskId, phaseId, target)
    return
  }
  // At the edge of a phase: move into the neighbouring phase (end of previous / start of next).
  const phaseIndex = doc.phaseOrder.indexOf(phaseId)
  const neighbourId = doc.phaseOrder[phaseIndex + delta]
  if (!neighbourId) return
  const neighbour = doc.phases[neighbourId]
  projectActions.moveTask(taskId, neighbourId, delta === -1 ? neighbour.taskIds.length : 0)
  if (useGridUi.getState().collapsed[neighbourId]) gridUiActions.setCollapsed(neighbourId, false)
}

export type MoveDirection = 'up' | 'down' | 'left' | 'right'

/**
 * Called by editors after saving (Enter = down, Tab = right…). Moves the selection and focus.
 * Enter on the last task of a phase adds a new task below it, so you can keep typing rows.
 */
export function moveAfterEdit(from: CellRef, direction: MoveDirection) {
  const { doc, rows } = state()
  const r = rows.indexOf(from.row)
  const c = COLUMNS.indexOf(from.col)
  if (r === -1) return
  const { kind, id } = parseRowKey(from.row)

  if (direction === 'down' && kind === 'task') {
    const phaseId = phaseOfTask(id)!
    const ids = doc.phases[phaseId].taskIds
    if (ids.at(-1) === id) {
      const newId = projectActions.insertTask(phaseId, ids.length)
      gridUiActions.setActive({ row: rowKeyOf.task(newId), col: 'name' }, { focus: true })
      return
    }
  }

  let row = r
  let col = c
  if (direction === 'up') row--
  if (direction === 'down') row++
  if (direction === 'left' || direction === 'right') {
    const flat = r * COLUMNS.length + c + (direction === 'right' ? 1 : -1)
    if (flat >= 0 && flat < rows.length * COLUMNS.length) {
      row = Math.floor(flat / COLUMNS.length)
      col = flat % COLUMNS.length
    }
  }
  row = Math.min(Math.max(row, 0), rows.length - 1)
  gridUiActions.setActive({ row: rows[row], col: COLUMNS[col] }, { focus: true })
}

function isPrintableKey(e: ReactKeyboardEvent) {
  return e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey
}

/** Keydown handler for the grid container. */
export function handleGridKeyDown(e: ReactKeyboardEvent) {
  // Keys from popups (menus, dropdowns) reach us through React portals: those are not ours.
  if (!(e.currentTarget as Node).contains(e.target as Node)) return
  // While a cell is being edited, its editor handles all keys.
  if (useGridUi.getState().editing) return
  if (handleUndoRedoKey(e)) return

  const { doc, active, collapsed, rows } = state()
  if (!active || rows.length === 0) return

  const mod = e.ctrlKey || e.metaKey
  const r = Math.max(0, rows.indexOf(active.row))
  const c = COLUMNS.indexOf(active.col)
  const { kind, id } = parseRowKey(active.row)

  const go = (row: number, col: number) => {
    const clampedRow = Math.min(Math.max(row, 0), rows.length - 1)
    const clampedCol = Math.min(Math.max(col, 0), COLUMNS.length - 1)
    gridUiActions.setActive({ row: rows[clampedRow], col: COLUMNS[clampedCol] })
  }
  const handled = () => e.preventDefault()

  // ── Bulk selection ──
  const hasSelection = Object.keys(useGridUi.getState().selected).length > 0
  if (e.key === ' ' && e.shiftKey && !mod && !e.altKey) {
    handled()
    if (kind === 'task') gridUiActions.toggleSelected(id)
    else gridUiActions.togglePhaseSelected(id)
    return
  }
  if (e.shiftKey && !mod && !e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    handled()
    const delta = e.key === 'ArrowUp' ? -1 : 1
    if (!useGridUi.getState().selectionAnchor && kind === 'task') gridUiActions.toggleSelected(id)
    let i = r + delta
    while (i >= 0 && i < rows.length && rows[i].startsWith('p:')) i += delta // step over phase rows
    if (i < 0 || i >= rows.length) return
    gridUiActions.setActive({ row: rows[i], col: active.col })
    gridUiActions.selectRangeTo(rows[i].slice(2))
    return
  }
  if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') {
    handled()
    const phaseId = kind === 'phase' ? id : phaseOfTask(id)
    if (phaseId) gridUiActions.selectPhase(phaseId)
    return
  }
  if (e.key === 'Escape' && hasSelection) {
    handled()
    gridUiActions.clearSelection()
    return
  }
  if (e.key === 'Delete' && !mod && hasSelection) {
    handled()
    deleteTasksWithUndo(selectedTaskIds())
    return
  }

  // ── Clipboard ──
  if (mod && !e.altKey && e.key.toLowerCase() === 'd' && !e.shiftKey) {
    handled() // (also stops the browser's "bookmark" shortcut)
    fillDown()
    return
  }
  if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
    markInsertPaste() // the paste event that follows inserts rows; don't prevent it
    return
  }

  // ── Editing ──
  const editor = editorFor(active)
  if (isPrintableKey(e)) {
    // Typing on a selected cell starts editing and replaces the value (like Excel).
    handled()
    if (editor) gridUiActions.startEdit(active, e.key, 'replace')
    else gridUiActions.showHint(active, 'Ovo polje se računa automatski')
    return
  }
  if (e.key === 'Enter' && !mod && !e.altKey) {
    handled()
    if (editor) gridUiActions.startEdit(active, editText(active), 'edit')
    return
  }
  if (e.key === 'Backspace' && !mod) {
    handled()
    if (editor) gridUiActions.startEdit(active, '', 'replace')
    return
  }
  if (e.key === 'Delete' && !mod) {
    handled()
    clearCell(active)
    return
  }
  if (e.altKey && !e.shiftKey && active.col === 'estimate' && kind === 'task' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    handled()
    const task = doc.tasks[id]
    projectActions.updateTask(id, { estimateMinutes: stepDuration(task.estimateMinutes, e.key === 'ArrowUp' ? 1 : -1) }, 'estimate')
    return
  }
  if (e.altKey && !e.shiftKey && editor === 'date' && e.key === 'ArrowDown') {
    // Open the editor with the calendar showing.
    handled()
    gridUiActions.startEdit(active, editText(active), 'edit')
    useGridUi.setState({ calendarOpen: true })
    return
  }

  // ── Row commands ──
  if (isInsertShortcut(e, mod)) {
    handled()
    let newId: string
    if (kind === 'phase') {
      if (collapsed[id]) gridUiActions.setCollapsed(id, false)
      newId = projectActions.insertTask(id, 0)
    } else {
      const phaseId = phaseOfTask(id)!
      newId = projectActions.insertTask(phaseId, doc.phases[phaseId].taskIds.indexOf(id) + 1)
    }
    gridUiActions.setActive({ row: rowKeyOf.task(newId), col: 'name' })
    return
  }
  if (isDeleteShortcut(e, mod)) {
    handled()
    if (kind === 'task') deleteTasksWithUndo(targetTaskIds(id))
    else if (hasSelection) deleteTasksWithUndo(selectedTaskIds())
    return
  }
  if (e.altKey && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    handled()
    if (kind === 'task') moveTaskBy(id, e.key === 'ArrowUp' ? -1 : 1)
    return
  }
  if (isMenuShortcut(e, mod)) {
    handled() // (also stops Windows' own Shift+F10 menu event, so the menu opens once)
    openMenuAt(active)
    return
  }

  // ── Navigation ──
  switch (e.key) {
    case 'ArrowUp':
    case 'ArrowDown': {
      handled()
      const delta = e.key === 'ArrowUp' ? -1 : 1
      if (mod) {
        // Jump to the nearest phase row above / below (from a task, Ctrl+↑ lands on its own phase).
        let i = r + delta
        while (i >= 0 && i < rows.length && !rows[i].startsWith('p:')) i += delta
        if (i >= 0 && i < rows.length) go(i, c)
      } else {
        go(r + delta, c)
      }
      return
    }
    case 'ArrowLeft': {
      handled()
      if (c === 0) {
        if (kind === 'phase' && !collapsed[id]) gridUiActions.setCollapsed(id, true)
        else if (kind === 'task') {
          const phaseId = phaseOfTask(id)
          if (phaseId) gridUiActions.setActive({ row: rowKeyOf.phase(phaseId), col: 'name' })
        }
      } else go(r, mod ? 0 : c - 1)
      return
    }
    case 'ArrowRight': {
      handled()
      if (c === 0 && kind === 'phase' && collapsed[id]) gridUiActions.setCollapsed(id, false)
      else go(r, mod ? COLUMNS.length - 1 : c + 1)
      return
    }
    case 'Home':
      handled()
      go(mod ? 0 : r, 0)
      return
    case 'End':
      handled()
      go(mod ? rows.length - 1 : r, COLUMNS.length - 1)
      return
    case 'PageUp':
      handled()
      go(r - PAGE, c)
      return
    case 'PageDown':
      handled()
      go(r + PAGE, c)
      return
    case 'Tab': {
      const step = e.shiftKey ? -1 : 1
      const flat = r * COLUMNS.length + c + step
      // Let Tab leave the table from its first / last cell.
      if (flat < 0 || flat >= rows.length * COLUMNS.length) return
      handled()
      go(Math.floor(flat / COLUMNS.length), flat % COLUMNS.length)
      return
    }
  }
}
