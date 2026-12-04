export type TaskStatus = 'DONE' | 'IN PROGRESS' | 'TO DO'

export const TASK_STATUSES: TaskStatus[] = ['TO DO', 'IN PROGRESS', 'DONE']

export interface Task {
  /** Generated on the client (UUID), so new rows can be referenced before the server confirms them. */
  id: string
  name: string
  /** Role name from the role catalog (roles.ts). Empty string = not set yet. */
  role: string
  status: TaskStatus
  /** Estimated time in minutes, always a multiple of 15. `null` = no estimate (supplier, client…). */
  estimateMinutes: number | null
  /** ISO date, e.g. "2025-10-27". */
  date: string
  deadline: string
}

export interface Phase {
  id: string
  name: string
  owner: { name: string; avatarUrl: string }
  /** Order of tasks inside the phase. */
  taskIds: string[]
}

/** The whole project, normalized: everything undo/redo and the API sync work on. */
export interface ProjectDoc {
  phaseOrder: string[]
  phases: Record<string, Phase>
  tasks: Record<string, Task>
}
