import { onDocChange } from './store/project-store'

/*
 * API sync stand-in. Every change (edit, undo, redo) arrives here as patches, e.g.
 *   { op: 'replace', path: ['tasks', '<id>', 'status'], value: 'DONE' }
 * The real implementation will turn these into API calls, send them in order through a queue,
 * and roll back a change (with a toast) if the server rejects it. Undo is just another change.
 */
export function startApiSync() {
  return onDocChange(({ kind, label, patches }) => {
    console.info(`[api] ${kind}: ${label}`, patches)
  })
}
