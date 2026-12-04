import { Menu } from '@base-ui/react/menu'
import { ChevronDownIcon, Trash2Icon, Undo2Icon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { deleteTasksWithUndo, dismissToast, holdToast, setStatusOf, useToast } from './bulk'
import { focusHistoryEntry } from './keyboard'
import { StatusBadge } from './status-badge'
import { gridUiActions, selectedTaskIds, useGridUi } from './store/grid-ui-store'
import { projectActions, undo, useProjectStore } from './store/project-store'
import { TASK_STATUSES } from './types'

/** Floating bar shown while tasks are bulk-selected. */
export function BulkBar() {
  const count = useGridUi((s) => Object.keys(s.selected).length)
  const phaseOrder = useProjectStore((s) => s.doc.phaseOrder)
  const phases = useProjectStore((s) => s.doc.phases)
  if (count === 0) return null

  const button =
    'flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/60'
  const popup = 'max-h-80 min-w-56 overflow-y-auto rounded-lg bg-white p-1 text-xs text-tt-text shadow-lg ring-1 ring-black/10'
  const menuItem = 'flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 outline-hidden data-highlighted:bg-tt-phase'

  return (
    <div
      role="toolbar"
      aria-label="Akcije za izabrane taskove"
      className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-xl bg-tt-text p-1.5 pl-4 shadow-xl"
    >
      <span className="mr-2 text-xs font-bold text-white tabular-nums">
        {count} {count === 1 ? 'izabran' : 'izabrano'}
      </span>
      <span className="h-5 w-px bg-white/20" />

      {/* One click per status: the most common bulk change. */}
      {TASK_STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          className={cn(button, 'px-1.5')}
          title={`Postavi status: ${status}`}
          onClick={() => setStatusOf(selectedTaskIds(), status)}
        >
          <StatusBadge status={status} />
        </button>
      ))}
      <span className="h-5 w-px bg-white/20" />

      <Menu.Root>
        <Menu.Trigger className={button}>
          Premesti u fazu <ChevronDownIcon className="size-3.5" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="top" sideOffset={8} className="z-50">
            <Menu.Popup className={popup}>
              {phaseOrder.map((pid, i) => (
                <Menu.Item
                  key={pid}
                  className={menuItem}
                  onClick={() => projectActions.moveTasksToPhase(selectedTaskIds(), pid)}
                >
                  <span className="w-5 shrink-0 font-bold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="truncate">{phases[pid].name}</span>
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      <button
        type="button"
        className={cn(button, 'text-red-300 hover:text-red-200')}
        onClick={() => deleteTasksWithUndo(selectedTaskIds())}
        title="Obriši izabrane (Delete)"
      >
        <Trash2Icon className="size-3.5" /> Obriši
      </button>
      <span className="h-5 w-px bg-white/20" />
      <button
        type="button"
        className={cn(button, 'px-2')}
        onClick={() => {
          gridUiActions.clearSelection()
          gridUiActions.refocusActive()
        }}
        title="Poništi izbor (Esc)"
        aria-label="Poništi izbor"
      >
        <XIcon className="size-4" />
      </button>
    </div>
  )
}

/** "Deleted … · Undo" message after a delete. */
export function UndoToast() {
  const toast = useToast((s) => s.toast)
  if (!toast) return null
  return (
    <div
      role="status"
      onMouseEnter={() => holdToast(true)}
      onMouseLeave={() => holdToast(false)}
      className="fixed bottom-6 left-6 z-50 flex max-w-md items-center gap-3 rounded-xl bg-tt-text py-2 pr-2 pl-4 text-xs text-white shadow-xl"
    >
      <span className="truncate">{toast.message}</span>
      <button
        type="button"
        className="flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 font-bold text-[#c9c0ff] hover:bg-white/10"
        onClick={() => {
          dismissToast()
          focusHistoryEntry(undo())
          gridUiActions.refocusActive()
        }}
      >
        <Undo2Icon className="size-3.5" /> Poništi <span className="font-normal text-white/50">Ctrl+Z</span>
      </button>
      <button
        type="button"
        aria-label="Zatvori"
        className="flex size-7 cursor-pointer items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
        onClick={dismissToast}
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  )
}
