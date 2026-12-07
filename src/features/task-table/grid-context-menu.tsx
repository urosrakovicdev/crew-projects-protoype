import { useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import type { BaseUIEvent } from '@base-ui/react/types'
import { CheckIcon } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { cn } from '@/lib/utils'
import { deletePhaseWithUndo, deleteTasksWithUndo, setStatusOf, targetTaskIds } from './bulk'
import { editText } from './cell-model'
import type { ColumnKey } from './columns'
import { moveTaskBy } from './keyboard'
import { StatusBadge } from './status-badge'
import {
  gridUiActions,
  parseRowKey,
  rowKeyOf,
  useGridUi,
  type CellRef,
  type RowKey,
} from './store/grid-ui-store'
import { phaseOfTask, projectActions, useProjectStore } from './store/project-store'
import { TASK_STATUSES } from './types'

/*
 * Right-click menu for the whole table: one menu instance, filled in for the row that was clicked.
 * Also opens from the keyboard on the selected cell: Ctrl+. / Cmd+. or Shift+F10 (see keyboard.ts),
 * or the Menu key where the keyboard has one.
 * While a cell is being edited the browser's own menu is shown (copy / paste).
 */

// shadcn's menu parts, restyled to the table's design tokens.
const contentClass = 'min-w-60 bg-white p-1 text-xs text-tt-text ring-black/10'
const itemClass = 'gap-2 px-2 py-1.5 text-xs focus:bg-tt-phase focus:text-tt-text'

function Item({ className, ...props }: ComponentProps<typeof ContextMenuItem>) {
  return <ContextMenuItem className={cn(itemClass, className)} {...props} />
}

function SubTrigger({ className, ...props }: ComponentProps<typeof ContextMenuSubTrigger>) {
  return (
    <ContextMenuSubTrigger
      className={cn(itemClass, 'data-open:bg-tt-phase data-open:text-tt-text', className)}
      {...props}
    />
  )
}

function Shortcut({ children }: { children: ReactNode }) {
  return <ContextMenuShortcut className="tracking-normal text-tt-text-muted">{children}</ContextMenuShortcut>
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Select the new task's name cell so the user can type straight away. */
function selectNewTask(taskId: string | undefined) {
  if (taskId) gridUiActions.setActive({ row: rowKeyOf.task(taskId), col: 'name' }, { focus: true })
}

function insertTaskAt(phaseId: string, index: number) {
  if (useGridUi.getState().collapsed[phaseId]) gridUiActions.setCollapsed(phaseId, false)
  selectNewTask(projectActions.insertTask(phaseId, index))
}

function TaskMenu({ taskId }: { taskId: string }) {
  const doc = useProjectStore((s) => s.doc)
  const inSelection = useGridUi((s) => !!s.selected[taskId])
  const selectedCount = useGridUi((s) => Object.keys(s.selected).length)
  const task = doc.tasks[taskId]
  const phaseId = phaseOfTask(taskId)
  if (!task || !phaseId) return null
  // On a selected row, status / move / delete apply to the whole selection.
  const many = inSelection && selectedCount > 1
  const suffix = many ? ` (${selectedCount})` : ''
  const ids = doc.phases[phaseId].taskIds
  const index = ids.indexOf(taskId)
  const isFirstOverall = index === 0 && doc.phaseOrder[0] === phaseId
  const isLastOverall = index === ids.length - 1 && doc.phaseOrder.at(-1) === phaseId

  return (
    <>
      <Item onClick={() => insertTaskAt(phaseId, index)}>Ubaci task iznad</Item>
      <Item onClick={() => insertTaskAt(phaseId, index + 1)}>
        Ubaci task ispod <Shortcut>Ctrl+Shift+=</Shortcut>
      </Item>
      <Item onClick={() => selectNewTask(projectActions.duplicateTask(taskId))}>Dupliraj task</Item>
      <ContextMenuSeparator />
      <ContextMenuSub>
        <SubTrigger>Status{suffix}</SubTrigger>
        <ContextMenuSubContent className={contentClass}>
          {TASK_STATUSES.map((status) => (
            <Item key={status} onClick={() => setStatusOf(targetTaskIds(taskId), status)}>
              <StatusBadge status={status} />
              {!many && task.status === status && <CheckIcon className="ml-auto size-3.5 text-tt-button" />}
            </Item>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <SubTrigger>Premesti u fazu{suffix}</SubTrigger>
        <ContextMenuSubContent className={cn(contentClass, 'max-w-80')}>
          {doc.phaseOrder.map((pid, i) => (
            <Item
              key={pid}
              disabled={!many && pid === phaseId}
              onClick={() => {
                projectActions.moveTasksToPhase(targetTaskIds(taskId), pid)
                if (useGridUi.getState().collapsed[pid]) gridUiActions.setCollapsed(pid, false)
                gridUiActions.setActive({ row: rowKeyOf.task(taskId), col: 'name' }, { focus: true })
              }}
            >
              <span className="w-5 shrink-0 font-bold">{pad2(i + 1)}</span>
              <span className="truncate">{doc.phases[pid].name}</span>
            </Item>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <Item disabled={isFirstOverall} onClick={() => moveTaskBy(taskId, -1)}>
        Pomeri gore <Shortcut>Alt+Shift+↑</Shortcut>
      </Item>
      <Item disabled={isLastOverall} onClick={() => moveTaskBy(taskId, 1)}>
        Pomeri dole <Shortcut>Alt+Shift+↓</Shortcut>
      </Item>
      <ContextMenuSeparator />
      <Item variant="destructive" onClick={() => deleteTasksWithUndo(targetTaskIds(taskId))}>
        {many ? `Obriši ${selectedCount} taskova` : 'Obriši task'} <Shortcut>{many ? 'Delete' : 'Ctrl+−'}</Shortcut>
      </Item>
    </>
  )
}

function PhaseMenu({ phaseId }: { phaseId: string }) {
  const doc = useProjectStore((s) => s.doc)
  const collapsed = useGridUi((s) => s.collapsed)
  const phase = doc.phases[phaseId]
  if (!phase) return null
  const phaseIndex = doc.phaseOrder.indexOf(phaseId)
  const taskCount = phase.taskIds.length
  const anyOpen = doc.phaseOrder.some((pid) => !collapsed[pid])
  const anyClosed = doc.phaseOrder.some((pid) => collapsed[pid])
  const cell: CellRef = { row: rowKeyOf.phase(phaseId), col: 'name' }

  return (
    <>
      <Item onClick={() => insertTaskAt(phaseId, 0)}>
        Dodaj task na početak <Shortcut>Ctrl+Shift+=</Shortcut>
      </Item>
      <Item onClick={() => insertTaskAt(phaseId, taskCount)}>Dodaj task na kraj</Item>
      <Item onClick={() => gridUiActions.startEdit(cell, editText(cell), 'edit')}>
        Preimenuj fazu <Shortcut>Enter</Shortcut>
      </Item>
      <ContextMenuSeparator />
      <Item
        onClick={() =>
          gridUiActions.setActive({ row: rowKeyOf.phase(projectActions.addPhase(phaseIndex)), col: 'name' }, { focus: true })
        }
      >
        Ubaci fazu iznad
      </Item>
      <Item
        onClick={() =>
          gridUiActions.setActive({ row: rowKeyOf.phase(projectActions.addPhase(phaseIndex + 1)), col: 'name' }, { focus: true })
        }
      >
        Ubaci fazu ispod
      </Item>
      <ContextMenuSeparator />
      <Item onClick={() => gridUiActions.setCollapsed(phaseId, !collapsed[phaseId])}>
        {collapsed[phaseId] ? 'Proširi fazu' : 'Skupi fazu'} <Shortcut>{collapsed[phaseId] ? '→' : '←'}</Shortcut>
      </Item>
      <Item disabled={!anyOpen} onClick={() => gridUiActions.setAllCollapsed(true)}>
        Skupi sve faze
      </Item>
      <Item disabled={!anyClosed} onClick={() => gridUiActions.setAllCollapsed(false)}>
        Proširi sve faze
      </Item>
      <ContextMenuSeparator />
      <Item variant="destructive" onClick={() => deletePhaseWithUndo(phaseId)}>
        Obriši fazu
        <span className="text-[11px] opacity-70">
          ({taskCount} {taskCount === 1 ? 'task' : 'taskova'})
        </span>
      </Item>
    </>
  )
}

/** Which row / cell a right-click landed on. */
function targetFromEvent(e: MouseEvent): CellRef | null {
  const el = e.target as HTMLElement
  const rowEl = el.closest<HTMLElement>('[data-row]')
  if (!rowEl) return null
  const row = rowEl.dataset.row as RowKey
  const col = (el.closest<HTMLElement>('[data-col]')?.dataset.col as ColumnKey | undefined) ?? 'name'
  return { row, col }
}

export function GridContextMenu({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<CellRef | null>(null)

  function onContextMenu(e: BaseUIEvent<MouseEvent<HTMLDivElement>>) {
    const cell = targetFromEvent(e)
    if (!cell || useGridUi.getState().editing) {
      e.preventBaseUIHandler() // header, or editing a cell: let the browser show its own menu
      return
    }
    gridUiActions.setActive(cell)
    setTarget(cell)
  }

  const parsed = target ? parseRowKey(target.row) : null

  return (
    <ContextMenu
      onOpenChangeComplete={(open) => {
        // Give focus back to the selected cell once the closing animation is done
        // (unless the chosen action started editing).
        if (!open) gridUiActions.refocusActive()
      }}
    >
      <ContextMenuTrigger onContextMenu={onContextMenu} className="select-auto">
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className={contentClass} finalFocus={false}>
        {parsed?.kind === 'task' && <TaskMenu taskId={parsed.id} />}
        {parsed?.kind === 'phase' && <PhaseMenu phaseId={parsed.id} />}
      </ContextMenuContent>
    </ContextMenu>
  )
}
