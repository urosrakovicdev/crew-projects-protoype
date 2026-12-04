import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer'
import { create } from 'zustand'
import { initialDoc } from '../mock-data'
import { toIso } from '../parse'
import type { ProjectDoc, Task, TaskStatus } from '../types'
import type { CellRef } from './grid-ui-store'

enablePatches()

/*
 * How undo/redo works
 * -------------------
 * Every change goes through `commit()`. Immer runs the change on a draft and returns the new
 * document plus two lists of patches: what changed, and how to reverse it. We keep only the
 * patches in history (not full copies), so it's cheap.
 *
 *   undo → apply the reverse patches     redo → apply the forward patches
 *
 * One user action = one commit = one undo step (e.g. changing 20 selected rows).
 * Each change (commit, undo or redo) is also announced to `onDocChange` listeners — that's
 * where the API sync plugs in: undo is sent to the server as just another change.
 */

export interface HistoryEntry {
  label: string
  patches: Patch[]
  inversePatches: Patch[]
  /** Cell to jump to when this entry is undone/redone, so the user sees what changed. */
  focus?: CellRef
}

interface ProjectState {
  doc: ProjectDoc
  past: HistoryEntry[]
  future: HistoryEntry[]
}

const HISTORY_LIMIT = 200

export const useProjectStore = create<ProjectState>()(() => ({
  doc: initialDoc,
  past: [],
  future: [],
}))

// ── Change listeners (API sync hook) ────────────────────────────────────────

export type DocChange = { kind: 'commit' | 'undo' | 'redo'; label: string; patches: Patch[] }
type DocChangeListener = (change: DocChange) => void
const listeners = new Set<DocChangeListener>()

export function onDocChange(listener: DocChangeListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit(change: DocChange) {
  listeners.forEach((l) => l(change))
}

// ── Core ────────────────────────────────────────────────────────────────────

function commit(label: string, recipe: (draft: Draft<ProjectDoc>) => void, focus?: CellRef) {
  const { doc, past } = useProjectStore.getState()
  const [next, patches, inversePatches] = produceWithPatches(doc, recipe)
  if (patches.length === 0) return
  useProjectStore.setState({
    doc: next,
    past: [...past, { label, patches, inversePatches, focus }].slice(-HISTORY_LIMIT),
    future: [],
  })
  emit({ kind: 'commit', label, patches })
}

/** Returns the undone entry (so the UI can move focus to it), or null if there's nothing to undo. */
export function undo(): HistoryEntry | null {
  const { doc, past, future } = useProjectStore.getState()
  const entry = past.at(-1)
  if (!entry) return null
  useProjectStore.setState({
    doc: applyPatches(doc, entry.inversePatches),
    past: past.slice(0, -1),
    future: [entry, ...future],
  })
  emit({ kind: 'undo', label: entry.label, patches: entry.inversePatches })
  return entry
}

export function redo(): HistoryEntry | null {
  const { doc, past, future } = useProjectStore.getState()
  const entry = future[0]
  if (!entry) return null
  useProjectStore.setState({
    doc: applyPatches(doc, entry.patches),
    past: [...past, entry],
    future: future.slice(1),
  })
  emit({ kind: 'redo', label: entry.label, patches: entry.patches })
  return entry
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const newId = () => crypto.randomUUID()

function findPhaseOf(doc: ProjectDoc, taskId: string): string | undefined {
  return doc.phaseOrder.find((pid) => doc.phases[pid].taskIds.includes(taskId))
}

export function phaseOfTask(taskId: string): string | undefined {
  return findPhaseOf(useProjectStore.getState().doc, taskId)
}

// ── Actions ─────────────────────────────────────────────────────────────────

export const projectActions = {
  /** Add an empty phase at `index` (default: at the end). */
  addPhase(index?: number): string {
    const id = newId()
    const { doc } = useProjectStore.getState()
    const owner = doc.phases[doc.phaseOrder[0]]?.owner ?? { name: '', avatarUrl: '' }
    commit(
      'Nova faza',
      (d) => {
        d.phases[id] = { id, name: 'Nova faza', owner, taskIds: [] }
        d.phaseOrder.splice(index ?? d.phaseOrder.length, 0, id)
      },
      { row: `p:${id}`, col: 'name' },
    )
    return id
  },

  /** Delete a phase together with its tasks (one undo step brings everything back). */
  deletePhase(phaseId: string) {
    const { doc } = useProjectStore.getState()
    const phase = doc.phases[phaseId]
    if (!phase) return
    commit(
      `Obriši fazu „${phase.name}”`,
      (d) => {
        d.phases[phaseId].taskIds.forEach((tid) => delete d.tasks[tid])
        delete d.phases[phaseId]
        d.phaseOrder.splice(d.phaseOrder.indexOf(phaseId), 1)
      },
      { row: `p:${phaseId}`, col: 'name' },
    )
  },

  /** Insert a copy of the task right below it. Returns the copy's id. */
  duplicateTask(taskId: string): string | undefined {
    const { doc } = useProjectStore.getState()
    const phaseId = findPhaseOf(doc, taskId)
    if (!phaseId) return
    const id = newId()
    commit(
      'Dupliraj task',
      (d) => {
        d.tasks[id] = { ...d.tasks[taskId], id }
        const ids = d.phases[phaseId].taskIds
        ids.splice(ids.indexOf(taskId) + 1, 0, id)
      },
      { row: `t:${id}`, col: 'name' },
    )
    return id
  },

  /** Insert an empty task at `index` in a phase. Dates are copied from the task above, if any. */
  insertTask(phaseId: string, index: number, init: Partial<Omit<Task, 'id'>> = {}): string {
    const id = newId()
    const { doc } = useProjectStore.getState()
    const taskIds = doc.phases[phaseId].taskIds
    const neighbour = doc.tasks[taskIds[Math.max(0, index - 1)]] ?? doc.tasks[taskIds[0]]
    const today = toIso(new Date()) // local date, not UTC
    const task: Task = {
      id,
      name: '',
      role: '',
      status: 'TO DO',
      estimateMinutes: null,
      date: neighbour?.date ?? today,
      deadline: neighbour?.deadline ?? today,
      ...init,
    }
    commit(
      'Novi task',
      (d) => {
        d.tasks[id] = task
        d.phases[phaseId].taskIds.splice(index, 0, id)
      },
      { row: `t:${id}`, col: 'name' },
    )
    return id
  },

  deleteTasks(taskIds: string[]) {
    if (taskIds.length === 0) return
    commit(
      taskIds.length === 1 ? 'Obriši task' : `Obriši ${taskIds.length} taskova`,
      (d) => {
        const remove = new Set(taskIds)
        for (const pid of d.phaseOrder) {
          d.phases[pid].taskIds = d.phases[pid].taskIds.filter((id) => !remove.has(id))
        }
        taskIds.forEach((id) => delete d.tasks[id])
      },
      { row: `t:${taskIds[0]}`, col: 'name' },
    )
  },

  /** Move a task to `toIndex` inside `toPhaseId` (can be a different phase). */
  moveTask(taskId: string, toPhaseId: string, toIndex: number) {
    commit(
      'Pomeri task',
      (d) => {
        const fromPhaseId = findPhaseOf(d as ProjectDoc, taskId)
        if (!fromPhaseId) return
        const from = d.phases[fromPhaseId].taskIds
        from.splice(from.indexOf(taskId), 1)
        d.phases[toPhaseId].taskIds.splice(toIndex, 0, taskId)
      },
      { row: `t:${taskId}`, col: 'name' },
    )
  },

  /** Move several tasks (kept in their current order) to the end of a phase, as one undo step. */
  moveTasksToPhase(taskIds: string[], toPhaseId: string) {
    if (taskIds.length === 0) return
    commit(
      taskIds.length === 1 ? 'Pomeri task' : `Pomeri ${taskIds.length} taskova`,
      (d) => {
        const moving = new Set(taskIds)
        const ordered = d.phaseOrder.flatMap((pid) => d.phases[pid].taskIds.filter((id) => moving.has(id)))
        for (const pid of d.phaseOrder) {
          if (pid !== toPhaseId) d.phases[pid].taskIds = d.phases[pid].taskIds.filter((id) => !moving.has(id))
        }
        const target = d.phases[toPhaseId].taskIds.filter((id) => !moving.has(id))
        d.phases[toPhaseId].taskIds = [...target, ...ordered]
      },
      { row: `t:${taskIds[0]}`, col: 'name' },
    )
  },

  /**
   * Drag & drop: put `taskIds` (kept in table order) into `toPhaseId`, just before `beforeId`
   * (null = at the end). One undo step; does nothing if the order wouldn't change.
   */
  moveTasksBefore(taskIds: string[], toPhaseId: string, beforeId: string | null) {
    const { doc } = useProjectStore.getState()
    if (taskIds.length === 0 || !doc.phases[toPhaseId]) return
    const moving = new Set(taskIds)
    const ordered = doc.phaseOrder.flatMap((pid) => doc.phases[pid].taskIds.filter((id) => moving.has(id)))
    // If the drop spot is one of the moved tasks, anchor on the next task that stays.
    const targetIds = doc.phases[toPhaseId].taskIds
    let anchor = beforeId
    if (anchor && moving.has(anchor)) {
      anchor = targetIds.slice(targetIds.indexOf(anchor)).find((id) => !moving.has(id)) ?? null
    }
    const rest = targetIds.filter((id) => !moving.has(id))
    const at = anchor ? rest.indexOf(anchor) : rest.length
    const nextTarget = [...rest.slice(0, at), ...ordered, ...rest.slice(at)]
    const sameOrder =
      nextTarget.length === targetIds.length && nextTarget.every((id, i) => id === targetIds[i])
    if (sameOrder) return

    commit(
      taskIds.length === 1 ? 'Pomeri task' : `Pomeri ${taskIds.length} taskova`,
      (d) => {
        for (const pid of d.phaseOrder) {
          if (pid !== toPhaseId && d.phases[pid].taskIds.some((id) => moving.has(id))) {
            d.phases[pid].taskIds = d.phases[pid].taskIds.filter((id) => !moving.has(id))
          }
        }
        d.phases[toPhaseId].taskIds = nextTarget
      },
      { row: `t:${ordered[0]}`, col: 'name' },
    )
  },

  /**
   * Paste / fill down: change many cells and insert new tasks into a phase, as one undo step.
   * New tasks go at `insert.index` (default: end of the phase); missing dates come from the task above.
   */
  applyTaskEdits(
    label: string,
    edits: { taskId: string; changes: Partial<Omit<Task, 'id'>> }[],
    insert: { phaseId: string; index?: number; tasks: Partial<Omit<Task, 'id'>>[] } | null,
    focus: CellRef,
  ): string[] {
    const newIds = (insert?.tasks ?? []).map(() => newId())
    const today = toIso(new Date()) // local date, not UTC
    commit(
      label,
      (d) => {
        for (const { taskId, changes } of edits) if (d.tasks[taskId]) Object.assign(d.tasks[taskId], changes)
        if (!insert) return
        const ids = d.phases[insert.phaseId].taskIds
        const at = insert.index ?? ids.length
        // Read from the draft, so dates changed by this same paste are used.
        let last: Task | undefined = d.tasks[ids[at - 1] ?? ''] ?? d.tasks[ids[0] ?? '']
        insert.tasks.forEach((init, i) => {
          const task: Task = {
            id: newIds[i],
            name: '',
            role: '',
            status: 'TO DO',
            estimateMinutes: null,
            date: last?.date ?? today,
            deadline: last?.deadline ?? today,
            ...init,
          }
          d.tasks[task.id] = task
          ids.splice(at + i, 0, task.id)
          last = task
        })
      },
      focus,
    )
    return newIds
  },

  updateTask(taskId: string, changes: Partial<Omit<Task, 'id'>>, focusCol: CellRef['col'] = 'name') {
    commit(
      'Izmena taska',
      (d) => {
        Object.assign(d.tasks[taskId], changes)
      },
      { row: `t:${taskId}`, col: focusCol },
    )
  },

  setStatus(taskIds: string[], status: TaskStatus) {
    commit(
      'Promena statusa',
      (d) => {
        taskIds.forEach((id) => (d.tasks[id].status = status))
      },
      { row: `t:${taskIds[0]}`, col: 'status' },
    )
  },

  renamePhase(phaseId: string, name: string) {
    commit(
      'Preimenuj fazu',
      (d) => {
        d.phases[phaseId].name = name
      },
      { row: `p:${phaseId}`, col: 'name' },
    )
  },
}
