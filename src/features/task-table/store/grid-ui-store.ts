import { create } from 'zustand'
import type { ColumnKey } from '../columns'
import { initialDoc } from '../mock-data'
import type { ProjectDoc } from '../types'
import { useProjectStore } from './project-store'

/** Row keys identify rows by id (not index), so the selected cell survives inserts and moves. */
export type RowKey = `p:${string}` | `t:${string}`

export interface CellRef {
  row: RowKey
  col: ColumnKey
}

interface GridUiState {
  /** The selected ('active') cell, like the highlighted cell in Excel. */
  active: CellRef | null
  /** Collapsed phases by id. Not part of undo history. */
  collapsed: Record<string, boolean>
  /** Move DOM focus to the active cell even if focus is currently outside the table. */
  forceFocus: boolean
  /** The cell being edited. 'replace' = started by typing (arrows save and move, like Excel); 'edit' = Enter/F2/double-click (arrows move the caret). */
  editing: { cell: CellRef; seed: string; mode: 'replace' | 'edit' } | null
  /** Short message shown under a cell, e.g. 'Zaokruženo na 02:15'. */
  hint: { cell: CellRef; message: string; tone: 'info' | 'error' } | null
  /** Whether the date editor shows its calendar. */
  calendarOpen: boolean
}

export const useGridUi = create<GridUiState>()(() => ({
  active: initialDoc.phaseOrder[0] ? { row: `p:${initialDoc.phaseOrder[0]}`, col: 'name' } : null,
  collapsed: {},
  forceFocus: false,
  editing: null,
  hint: null,
  calendarOpen: false,
}))

export const sameCell = (a: CellRef | null | undefined, b: CellRef | null | undefined) =>
  !!a && !!b && a.row === b.row && a.col === b.col

let hintTimer: ReturnType<typeof setTimeout> | undefined

export const rowKeyOf = {
  phase: (id: string): RowKey => `p:${id}`,
  task: (id: string): RowKey => `t:${id}`,
}

export function parseRowKey(key: RowKey): { kind: 'phase' | 'task'; id: string } {
  return { kind: key.startsWith('p:') ? 'phase' : 'task', id: key.slice(2) }
}

export function cellDomId({ row, col }: CellRef) {
  return `cell-${row}-${col}`
}

/** Visible rows top to bottom (tasks of collapsed phases are skipped). */
export function visibleRows(doc: ProjectDoc, collapsed: Record<string, boolean>): RowKey[] {
  const rows: RowKey[] = []
  for (const pid of doc.phaseOrder) {
    rows.push(rowKeyOf.phase(pid))
    if (!collapsed[pid]) doc.phases[pid].taskIds.forEach((tid) => rows.push(rowKeyOf.task(tid)))
  }
  return rows
}

export const gridUiActions = {
  setActive(cell: CellRef | null, { focus = false }: { focus?: boolean } = {}) {
    useGridUi.setState({ active: cell, forceFocus: focus })
  },

  startEdit(cell: CellRef, seed: string, mode: 'replace' | 'edit') {
    useGridUi.setState({ active: cell, editing: { cell, seed, mode }, hint: null, calendarOpen: false })
  },

  stopEdit() {
    useGridUi.setState({ editing: null, calendarOpen: false })
  },

  showHint(cell: CellRef, message: string, tone: 'info' | 'error' = 'info') {
    clearTimeout(hintTimer)
    useGridUi.setState({ hint: { cell, message, tone } })
    hintTimer = setTimeout(() => useGridUi.setState({ hint: null }), 2500)
  },

  setAllCollapsed(collapsed: boolean) {
    const { phaseOrder } = useProjectStore.getState().doc
    const { active } = useGridUi.getState()
    let nextActive = active
    if (collapsed && active?.row.startsWith('t:')) {
      const phaseId = phaseOrder.find((pid) =>
        useProjectStore.getState().doc.phases[pid].taskIds.includes(active.row.slice(2)),
      )
      if (phaseId) nextActive = { row: rowKeyOf.phase(phaseId), col: active.col }
    }
    useGridUi.setState({
      collapsed: Object.fromEntries(phaseOrder.map((pid) => [pid, collapsed])),
      active: nextActive,
    })
  },

  /** Put DOM focus back on the selected cell (e.g. after a menu closes). */
  refocusActive() {
    const { active, editing } = useGridUi.getState()
    if (active && !editing) useGridUi.setState({ active: { ...active }, forceFocus: true })
  },

  setCollapsed(phaseId: string, collapsed: boolean) {
    const { active, collapsed: map } = useGridUi.getState()
    let nextActive = active
    // Collapsing a phase that contains the selected cell → move selection to the phase row.
    if (collapsed && active) {
      const { kind, id } = parseRowKey(active.row)
      const doc = useProjectStore.getState().doc
      if (kind === 'task' && doc.phases[phaseId].taskIds.includes(id)) {
        nextActive = { row: rowKeyOf.phase(phaseId), col: active.col }
      }
    }
    useGridUi.setState({ collapsed: { ...map, [phaseId]: collapsed }, active: nextActive })
  },
}

/*
 * Keep the selected cell valid after any data change: if its row was deleted (or undo removed it),
 * select the row that now sits at the same position.
 */
useProjectStore.subscribe((state, prev) => {
  const { active, collapsed } = useGridUi.getState()
  if (!active) return
  const rows = visibleRows(state.doc, collapsed)
  if (rows.includes(active.row)) return
  if (useGridUi.getState().editing) useGridUi.setState({ editing: null })
  const oldIndex = visibleRows(prev.doc, collapsed).indexOf(active.row)
  const row = rows[Math.min(Math.max(oldIndex, 0), rows.length - 1)]
  useGridUi.setState({ active: row ? { row, col: active.col } : null })
})
