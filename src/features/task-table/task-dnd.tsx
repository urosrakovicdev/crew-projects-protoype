import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
} from '@dnd-kit/core'
import { create } from 'zustand'
import { targetTaskIds } from './bulk'
import { gridUiActions, rowKeyOf, useGridUi, type RowKey } from './store/grid-ui-store'
import { phaseOfTask, projectActions, useProjectStore } from './store/project-store'

/*
 * Drag & drop of tasks (within a phase and between phases).
 *
 * dnd-kit runs the drag itself (pointer tracking, the floating preview, auto-scrolling).
 * Where the tasks will land is worked out from the row under the pointer:
 *   - upper half of a task row  → before that task
 *   - lower half of a task row  → after it
 *   - lower half of a phase row → first in that phase  (upper half → end of the phase above)
 * A purple line shows the spot. Nothing changes until the drop, which is one undo step.
 * Dragging a selected row drags the whole selection. Hovering a collapsed phase opens it.
 */

export interface DropTarget {
  phaseId: string
  /** Insert before this task; null = at the end of the phase. */
  beforeId: string | null
}

interface DragUi {
  dragging: string[] | null
  target: DropTarget | null
  /** Where to draw the drop line (viewport coordinates). */
  line: { top: number; left: number; width: number } | null
}

export const useDragUi = create<DragUi>()(() => ({ dragging: null, target: null, line: null }))

const EXPAND_DELAY_MS = 600

const rowEl = (key: RowKey) => document.querySelector<HTMLElement>(`[data-row="${key}"]`)

/** Work out the drop spot for a pointer position. */
function targetAt(x: number, y: number, grid: HTMLElement): { target: DropTarget; lineY: number; hoverPhase?: string } | null {
  const gridRect = grid.getBoundingClientRect()
  // Use a point inside the table even if the pointer drifted sideways.
  const px = Math.min(Math.max(x, gridRect.left + 100), gridRect.left + 500)
  const el = document.elementFromPoint(px, y)?.closest<HTMLElement>('[data-row]')
  const { doc } = useProjectStore.getState()
  const { collapsed } = useGridUi.getState()

  if (!el) {
    // Below the last row → end of the last phase.
    const lastPhase = doc.phaseOrder.at(-1)
    if (!lastPhase || y < gridRect.top) return null
    return { target: { phaseId: lastPhase, beforeId: null }, lineY: endLineY(lastPhase) }
  }

  const key = el.dataset.row as RowKey
  const rect = el.getBoundingClientRect()
  const upper = y < rect.top + rect.height / 2
  const id = key.slice(2)

  if (key.startsWith('p:')) {
    const index = doc.phaseOrder.indexOf(id)
    const prev = doc.phaseOrder[index - 1]
    if (upper && prev) return { target: { phaseId: prev, beforeId: null }, lineY: endLineY(prev) }
    const first = collapsed[id] ? null : (doc.phases[id].taskIds[0] ?? null)
    return {
      target: { phaseId: id, beforeId: collapsed[id] ? null : first },
      lineY: rect.bottom,
      hoverPhase: collapsed[id] ? id : undefined,
    }
  }

  const phaseId = phaseOfTask(id)
  if (!phaseId) return null
  const ids = doc.phases[phaseId].taskIds
  if (upper) return { target: { phaseId, beforeId: id }, lineY: rect.top }
  return { target: { phaseId, beforeId: ids[ids.indexOf(id) + 1] ?? null }, lineY: rect.bottom }
}

/** Y of the line for "end of this phase": below its last visible row. */
function endLineY(phaseId: string): number {
  const { doc } = useProjectStore.getState()
  const { collapsed } = useGridUi.getState()
  const last = collapsed[phaseId] ? undefined : doc.phases[phaseId].taskIds.at(-1)
  const el = rowEl(last ? rowKeyOf.task(last) : rowKeyOf.phase(phaseId))
  return el?.getBoundingClientRect().bottom ?? 0
}

export function TaskDndProvider({ gridRef, children }: { gridRef: React.RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const pointer = useRef({ x: 0, y: 0 })
  const expandTimer = useRef<{ phaseId: string; timer: ReturnType<typeof setTimeout> } | null>(null)

  function clearExpandTimer() {
    if (expandTimer.current) clearTimeout(expandTimer.current.timer)
    expandTimer.current = null
  }

  function update() {
    const grid = gridRef.current
    if (!grid || !useDragUi.getState().dragging) return
    const found = targetAt(pointer.current.x, pointer.current.y, grid)
    if (!found) {
      useDragUi.setState({ target: null, line: null })
      clearExpandTimer()
      return
    }
    const gridRect = grid.getBoundingClientRect()
    useDragUi.setState({
      target: found.target,
      line: { top: found.lineY, left: gridRect.left, width: gridRect.width },
    })
    // Hovering a collapsed phase for a moment opens it, so the task can be dropped at a precise spot.
    if (found.hoverPhase) {
      if (expandTimer.current?.phaseId !== found.hoverPhase) {
        clearExpandTimer()
        const phaseId = found.hoverPhase
        expandTimer.current = {
          phaseId,
          timer: setTimeout(() => {
            gridUiActions.setCollapsed(phaseId, false)
            requestAnimationFrame(update)
          }, EXPAND_DELAY_MS),
        }
      }
    } else {
      clearExpandTimer()
    }
  }

  // Track the pointer ourselves (also while auto-scrolling, when no move events fire).
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY }
      update()
    }
    const onScroll = () => update()
    window.addEventListener('pointermove', onMove)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onDragStart(e: DragStartEvent) {
    const taskId = String(e.active.id)
    const start = e.activatorEvent as PointerEvent
    pointer.current = { x: start.clientX, y: start.clientY }
    useDragUi.setState({ dragging: targetTaskIds(taskId), target: null, line: null })
    update()
  }

  function finish(drop: boolean) {
    const { dragging, target } = useDragUi.getState()
    clearExpandTimer()
    useDragUi.setState({ dragging: null, target: null, line: null })
    if (!drop || !dragging || !target) return
    projectActions.moveTasksBefore(dragging, target.phaseId, target.beforeId)
    if (useGridUi.getState().collapsed[target.phaseId]) gridUiActions.setCollapsed(target.phaseId, false)
    gridUiActions.setActive({ row: rowKeyOf.task(dragging[0]), col: 'name' }, { focus: true })
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={() => finish(true)}
      onDragCancel={() => finish(false)}
    >
      {children}
      <DropLine />
      {createPortal(
        <DragOverlay dropAnimation={null} className="pointer-events-none">
          <DragPreview />
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  )
}

function DropLine() {
  const line = useDragUi((s) => s.line)
  if (!line) return null
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-30 h-0.5 -translate-y-1/2 bg-tt-button"
      style={{ top: line.top, left: line.left, width: line.width }}
    >
      <span className="absolute top-1/2 -left-1 size-2.5 -translate-y-1/2 rounded-full border-2 border-tt-button bg-white" />
    </div>
  )
}

function DragPreview() {
  const dragging = useDragUi((s) => s.dragging)
  const first = useProjectStore((s) => (dragging ? s.doc.tasks[dragging[0]] : undefined))
  if (!dragging || !first) return null
  return (
    <div className="flex h-9 w-[420px] cursor-grabbing items-center gap-2 rounded-lg bg-white px-3 text-xs text-tt-text shadow-xl ring-1 ring-black/10">
      <span className="truncate font-medium">{first.name || 'Novi task'}</span>
      {dragging.length > 1 && (
        <span className="ml-auto shrink-0 rounded-full bg-tt-button px-2 py-0.5 text-[11px] font-bold text-white">
          +{dragging.length - 1}
        </span>
      )}
    </div>
  )
}
