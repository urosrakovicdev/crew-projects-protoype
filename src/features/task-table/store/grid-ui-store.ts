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
  /** The selected ("active") cell, like the highlighted cell in Excel. */
  active: CellRef | null
  /** Collapsed phases by id. Not part of undo history. */
  collapsed: Record<string, boolean>
  /** Move DOM focus to the active cell even if focus is currently outside the table. */
  forceFocus: boolean
}

export const useGridUi = create<GridUiState>()(() => ({
  active: initialDoc.phaseOrder[0] ? { row: `p:${initialDoc.phaseOrder[0]}`, col: 'name' } : null,
  collapsed: {},
  forceFocus: false,
}))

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
  const oldIndex = visibleRows(prev.doc, collapsed).indexOf(active.row)
  const row = rows[Math.min(Math.max(oldIndex, 0), rows.length - 1)]
  useGridUi.setState({ active: row ? { row, col: active.col } : null })
})
