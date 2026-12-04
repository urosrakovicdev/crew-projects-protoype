import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { COLUMNS } from './columns'
import {
  gridUiActions,
  parseRowKey,
  rowKeyOf,
  useGridUi,
  visibleRows,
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
 *   Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z   undo / redo  (handled globally, see useUndoRedoShortcuts)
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

function moveTaskBy(taskId: string, delta: -1 | 1) {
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

/** Keydown handler for the grid container. */
export function handleGridKeyDown(e: ReactKeyboardEvent) {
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
    if (kind === 'task') projectActions.deleteTasks([id])
    return
  }
  if (e.altKey && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    handled()
    if (kind === 'task') moveTaskBy(id, e.key === 'ArrowUp' ? -1 : 1)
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
