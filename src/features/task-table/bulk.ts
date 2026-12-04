import { create } from 'zustand'
import { selectedTaskIds, useGridUi } from './store/grid-ui-store'
import { onDocChange, projectActions, useProjectStore } from './store/project-store'
import type { TaskStatus } from './types'

/*
 * Bulk actions + the "undo" toast.
 *
 * Deleting never asks "Are you sure?". Instead a toast says what was deleted, with a "Poništi" (undo)
 * button. The toast disappears on its own, or as soon as anything else changes, so its button
 * always undoes exactly the delete it talks about.
 */

interface Toast {
  id: number
  message: string
}

export const useToast = create<{ toast: Toast | null }>()(() => ({ toast: null }))

let toastTimer: ReturnType<typeof setTimeout> | undefined
let nextToastId = 1
const TOAST_MS = 10000

function showUndoToast(message: string) {
  clearTimeout(toastTimer)
  useToast.setState({ toast: { id: nextToastId++, message } })
  toastTimer = setTimeout(() => useToast.setState({ toast: null }), TOAST_MS)
}

/** Keep the toast open while the mouse is over it; restart the countdown when it leaves. */
export function holdToast(hold: boolean) {
  clearTimeout(toastTimer)
  if (!hold && useToast.getState().toast) toastTimer = setTimeout(() => useToast.setState({ toast: null }), TOAST_MS / 2)
}

export function dismissToast() {
  clearTimeout(toastTimer)
  useToast.setState({ toast: null })
}

// Any later change (edit, undo, redo) makes the toast stale → hide it.
onDocChange(() => {
  if (useToast.getState().toast) dismissToast()
})

const taskWord = (n: number) => (n === 1 ? 'task' : 'taskova')

/** The tasks an action on `taskId` applies to: the whole selection if the task is part of it. */
export function targetTaskIds(taskId: string): string[] {
  return useGridUi.getState().selected[taskId] ? selectedTaskIds() : [taskId]
}

export function deleteTasksWithUndo(ids: string[]) {
  if (ids.length === 0) return
  const name = ids.length === 1 ? useProjectStore.getState().doc.tasks[ids[0]]?.name : ''
  projectActions.deleteTasks(ids)
  showUndoToast(ids.length === 1 ? `Obrisan task${name ? ` „${name}”` : ''}` : `Obrisano ${ids.length} ${taskWord(ids.length)}`)
}

export function deletePhaseWithUndo(phaseId: string) {
  const phase = useProjectStore.getState().doc.phases[phaseId]
  if (!phase) return
  projectActions.deletePhase(phaseId)
  const n = phase.taskIds.length
  showUndoToast(`Obrisana faza „${phase.name}”${n ? ` i ${n} ${taskWord(n)}` : ''}`)
}

export function setStatusOf(ids: string[], status: TaskStatus) {
  if (ids.length) projectActions.setStatus(ids, status)
}
