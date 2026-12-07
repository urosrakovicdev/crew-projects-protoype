import { useDraggable } from '@dnd-kit/core'
import { CheckIcon, MinusIcon } from 'lucide-react'
import { memo, useEffect, useMemo, useRef, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { useShallow } from 'zustand/react/shallow'
import chevronUrl from '@/assets/chevron.svg'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { editorFor, editText } from './cell-model'
import { COLUMN_LABELS, ROW_GRID, type ColumnKey } from './columns'
import { BulkBar, UndoToast } from './bulk-bar'
import { copyText, pasteText, takeInsertPaste } from './clipboard'
import { CellEditor, CellMessage } from './editors'
import { GridContextMenu } from './grid-context-menu'
import { handleGridKeyDown, handleUndoRedoKey } from './keyboard'
import { priceFor, rateFor } from './roles'
import {
  cellDomId,
  gridUiActions,
  rowKeyOf,
  useGridUi,
  type RowKey,
} from './store/grid-ui-store'
import { projectActions, useProjectStore } from './store/project-store'
import { StatusBadge } from './status-badge'
import { TaskDndProvider, useDragUi } from './task-dnd'
import { formatDate, formatDuration, formatMoney, summarizeTasks } from './utils'

const pad = (n: number, len: number) => String(n).padStart(len, '0')

// ── Cells ───────────────────────────────────────────────────────────────────

const cellBase = 'flex h-10 items-center border-b border-r border-tt-line'

/** A navigable cell. Only the active cell is tabbable ("roving tabindex"). */
function GridCell({
  row,
  col,
  className,
  children,
}: {
  row: RowKey
  col: ColumnKey
  className?: string
  children?: ReactNode
}) {
  const isActive = useGridUi((s) => s.active?.row === row && s.active.col === col)
  const isEditing = useGridUi((s) => s.editing?.cell.row === row && s.editing.cell.col === col)
  const hint = useGridUi((s) => (s.hint?.cell.row === row && s.hint.cell.col === col ? s.hint : null))
  // Events from portaled popups (dropdown, calendar) bubble through React, so ignore anything outside the cell.
  const fromInside = (e: MouseEvent<HTMLDivElement>) => e.currentTarget.contains(e.target as Node)

  return (
    <div
      id={cellDomId({ row, col })}
      data-col={col}
      role="gridcell"
      tabIndex={isActive && !isEditing ? 0 : -1}
      aria-selected={isActive}
      data-active={isActive || undefined}
      onMouseDown={(e) => {
        if (isEditing || !fromInside(e)) return
        gridUiActions.setActive({ row, col })
      }}
      onDoubleClick={(e) => {
        if (isEditing || !fromInside(e)) return
        const cell = { row, col }
        if (editorFor(cell)) gridUiActions.startEdit(cell, editText(cell), 'edit')
      }}
      className={cn(
        cellBase,
        'relative',
        'outline-hidden select-none data-active:outline-solid data-active:outline-2 data-active:-outline-offset-2 data-active:outline-tt-button/35 focus:outline-tt-button',
        className,
      )}
    >
      {isEditing ? <CellEditor cell={{ row, col }} /> : children}
      {hint && !isEditing && <CellMessage tone={hint.tone}>{hint.message}</CellMessage>}
    </div>
  )
}

const numeric = 'justify-end px-2.5 text-right tabular-nums'

function DragHandle({ grip }: { grip?: ReturnType<typeof useDraggable> }) {
  return (
    <div
      ref={grip?.setActivatorNodeRef}
      {...grip?.attributes}
      {...grip?.listeners}
      tabIndex={-1}
      aria-label={grip ? 'Prevuci za pomeranje (ili Alt+Shift+↑/↓)' : undefined}
      aria-hidden={grip ? undefined : true}
      title={grip ? 'Prevuci za pomeranje' : undefined}
      className={cn(
        'flex h-10 touch-none items-center justify-center border-b border-tt-line',
        grip && 'cursor-grab active:cursor-grabbing',
      )}
    >
      <div className="flex w-5 flex-col gap-[3px] pl-0.5">
        <span className="h-0.5 bg-tt-text-muted" />
        <span className="h-0.5 bg-tt-text-muted" />
        <span className="h-0.5 bg-tt-text-muted" />
      </div>
    </div>
  )
}

// ── Selection checkboxes (in the # column) ─────────────────────────────────

function Checkbox({ state, className }: { state: 'on' | 'off' | 'some'; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-4 items-center justify-center rounded-[4px] border-[1.5px]',
        state === 'off' ? 'border-tt-text-muted bg-white' : 'border-tt-button bg-tt-button text-white',
        className,
      )}
    >
      {state === 'on' && <CheckIcon className="size-3" strokeWidth={3} />}
      {state === 'some' && <MinusIcon className="size-3" strokeWidth={3} />}
    </span>
  )
}

/**
 * The # cell: shows the row number; a checkbox while the mouse is over this cell (or while anything is selected).
 * Click toggles, Shift+click selects the range from the last clicked row.
 */
function SelectCell({
  label,
  state,
  showBox,
  onSelect,
  className,
  title,
}: {
  label: ReactNode
  state: 'on' | 'off' | 'some'
  showBox: boolean
  onSelect: (e: MouseEvent) => void
  className?: string
  title: string
}) {
  return (
    <div
      role="gridcell"
      aria-selected={state === 'on'}
      title={title}
      // Keep keyboard focus on the active cell and avoid text selection on Shift+click.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onSelect}
      className={cn(cellBase, 'group/select cursor-pointer justify-center', className)}
    >
      <span className={cn(showBox ? 'hidden' : 'group-hover/select:hidden')}>{label}</span>
      <Checkbox state={state} className={showBox ? 'flex' : 'hidden group-hover/select:flex'} />
    </div>
  )
}

const anySelected = (s: { selected: Record<string, true> }) => Object.keys(s.selected).length > 0

// ── Rows ────────────────────────────────────────────────────────────────────

// Provisional: the header design (Figma node 11270:55009) couldn't be fetched yet.
function HeaderSelectCell() {
  const selectedCount = useGridUi((s) => Object.keys(s.selected).length)
  const total = useProjectStore((s) => Object.keys(s.doc.tasks).length)
  const state = selectedCount === 0 ? 'off' : selectedCount === total ? 'on' : 'some'
  return (
    <SelectCell
      label="#"
      state={state}
      showBox={selectedCount > 0}
      title={selectedCount ? 'Poništi izbor (Esc)' : 'Izaberi sve (Ctrl+A)'}
      onSelect={() => (selectedCount ? gridUiActions.clearSelection() : gridUiActions.selectAll())}
    />
  )
}

function HeaderRow() {
  const label = (col: ColumnKey, className?: string) => (
    <div role="columnheader" className={cn(cellBase, 'px-2.5 whitespace-nowrap', className)}>
      {COLUMN_LABELS[col]}
    </div>
  )
  return (
    <div
      role="row"
      className={cn(
        ROW_GRID,
        'group/row sticky top-0 z-20 bg-tt-row text-xs font-bold text-tt-text-muted shadow-[0_1px_0_var(--color-tt-line)]',
      )}
    >
      <div className={cn(cellBase, 'border-r-0')} />
      <HeaderSelectCell />
      {label('name')}
      {label('role')}
      {label('status', 'justify-center')}
      {label('estimate', 'justify-end text-right')}
      {label('rate', 'justify-end text-right')}
      {label('price', 'justify-end text-right')}
      {label('date', 'justify-end text-right')}
      {label('deadline', 'justify-end text-right')}
    </div>
  )
}

const NO_TASKS: string[] = []

/**
 * Hover the line between two rows in the left gutter → a ➕ appears; click to insert a task there.
 * Sits on the bottom edge of a row: on a phase row it inserts at the top of the phase.
 */
function InsertGap({ phaseId, index }: { phaseId: string; index: number }) {
  function insert() {
    if (useGridUi.getState().collapsed[phaseId]) gridUiActions.setCollapsed(phaseId, false)
    const id = projectActions.insertTask(phaseId, index)
    gridUiActions.setActive({ row: rowKeyOf.task(id), col: 'name' }, { focus: true })
  }
  return (
    <div className="group/gap absolute -bottom-1 left-0 z-[5] h-2 w-[90px] cursor-pointer" onClick={insert}>
      <div className="pointer-events-none absolute top-1/2 left-0 h-0.5 w-[1260px] -translate-y-1/2 bg-tt-button opacity-0 transition-opacity group-hover/gap:opacity-100" />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Ubaci task ovde"
        title="Ubaci task ovde"
        className="absolute top-1/2 left-[36px] flex size-[18px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-tt-button text-sm leading-none text-white opacity-0 transition-opacity group-hover/gap:opacity-100"
      >
        +
      </button>
    </div>
  )
}

function PhaseRow({ phaseId, phaseNo }: { phaseId: string; phaseNo: string }) {
  const phase = useProjectStore((s) => s.doc.phases[phaseId])
  // Guarded: right after a phase is deleted, selectors can run once before the row unmounts.
  const tasks = useProjectStore(
    useShallow((s) => (s.doc.phases[phaseId]?.taskIds ?? []).map((id) => s.doc.tasks[id]).filter(Boolean)),
  )
  const summary = useMemo(() => summarizeTasks(tasks), [tasks])
  const selectedInPhase = useGridUi((s) => tasks.filter((t) => s.selected[t.id]).length)
  const showBox = useGridUi(anySelected)
  if (!phase) return null
  const selectState = selectedInPhase === 0 ? 'off' : selectedInPhase === tasks.length ? 'on' : 'some'
  const row = rowKeyOf.phase(phaseId)
  const cell = (col: ColumnKey, className: string, children: ReactNode) => (
    <GridCell row={row} col={col} className={cn('scroll-mt-10', className)}>
      {children}
    </GridCell>
  )

  return (
    <div
      className={cn(ROW_GRID, 'group/row sticky top-10 z-10 bg-tt-phase text-xs font-bold')}
      role="row"
      data-row={row}
    >
      <InsertGap phaseId={phaseId} index={0} />
      <DragHandle />
      <SelectCell
        label={phaseNo}
        state={selectState}
        showBox={showBox}
        className="text-sm"
        title="Izaberi sve taskove faze (Shift+Space)"
        onSelect={() => gridUiActions.togglePhaseSelected(phaseId)}
      />
      {cell(
        'name',
        '',
        <>
          <CollapsibleTrigger
            tabIndex={-1}
            className="group flex h-full w-[30px] shrink-0 cursor-pointer items-center justify-center"
            aria-label={`Prikaži/sakrij taskove faze ${phase.name}`}
          >
            <img
              src={chevronUrl}
              alt=""
              width={20}
              height={20}
              className="-rotate-90 transition-transform duration-200 group-data-[panel-open]:rotate-0"
            />
          </CollapsibleTrigger>
          <span className="truncate px-3 text-sm">{phase.name}</span>
        </>,
      )}
      {cell(
        'role',
        'gap-[5px] px-2.5',
        <>
          <img src={phase.owner.avatarUrl} alt="" width={20} height={20} className="size-5 rounded-full" />
          <span className="truncate">{phase.owner.name}</span>
        </>,
      )}
      {cell('status', 'justify-center', <StatusBadge status={summary.status} />)}
      {cell('estimate', numeric, formatDuration(summary.estimateMinutes))}
      {cell('rate', numeric, '—')}
      {cell('price', numeric, formatMoney(summary.price))}
      {cell('date', numeric, formatDate(summary.date))}
      {cell('deadline', numeric, formatDate(summary.deadline))}
    </div>
  )
}

const TaskRow = memo(function TaskRow({
  taskId,
  phaseId,
  phaseNo,
  index,
}: {
  taskId: string
  phaseId: string
  phaseNo: string
  index: number
}) {
  const task = useProjectStore((s) => s.doc.tasks[taskId])
  const selected = useGridUi((s) => !!s.selected[taskId])
  const showBox = useGridUi(anySelected)
  const grip = useDraggable({ id: taskId })
  const isDragged = useDragUi((s) => !!s.dragging?.includes(taskId))
  if (!task) return null
  const row = rowKeyOf.task(taskId)
  const cell = (col: ColumnKey, className: string, children: ReactNode) => (
    <GridCell row={row} col={col} className={cn('scroll-mt-20', className)}>
      {children}
    </GridCell>
  )

  return (
    <div
      ref={grip.setNodeRef}
      className={cn(
        ROW_GRID,
        'group/row relative text-xs',
        selected ? 'bg-tt-button/8' : 'bg-tt-row',
        isDragged && 'opacity-40',
      )}
      role="row"
      aria-selected={selected}
      data-row={row}
    >
      <InsertGap phaseId={phaseId} index={index + 1} />
      <DragHandle grip={grip} />
      <SelectCell
        label={
          <>
            <span className="font-bold">{phaseNo}</span> {pad(index + 1, 3)}
          </>
        }
        state={selected ? 'on' : 'off'}
        showBox={showBox || selected}
        title="Izaberi (Shift+klik za opseg, Shift+Space)"
        onSelect={(e) => {
          if (e.shiftKey) gridUiActions.selectRangeTo(taskId, { additive: true })
          else gridUiActions.toggleSelected(taskId)
          // Move the selected cell to this row too, so Ctrl+C / Ctrl+D act on the selection.
          gridUiActions.setActive({ row, col: useGridUi.getState().active?.col ?? 'name' })
        }}
      />
      {cell(
        'name',
        'px-2.5',
        task.name ? (
          <span className="truncate">{task.name}</span>
        ) : (
          <span className="text-tt-text-muted">Novi task</span>
        ),
      )}
      {cell('role', 'px-2.5', <span className="truncate">{task.role}</span>)}
      {cell('status', 'justify-center', <StatusBadge status={task.status} />)}
      {cell('estimate', numeric, formatDuration(task.estimateMinutes))}
      {cell('rate', numeric, formatMoney(rateFor(task.role)))}
      {cell('price', numeric, formatMoney(priceFor(task.role, task.estimateMinutes)))}
      {cell('date', numeric, formatDate(task.date))}
      {cell(
        'deadline',
        cn(numeric, task.deadline < task.date && 'font-medium text-red-700'),
        <span title={task.deadline < task.date ? 'Deadline je pre datuma početka' : undefined}>
          {formatDate(task.deadline)}
        </span>,
      )}
    </div>
  )
})

const PhaseGroup = memo(function PhaseGroup({ phaseId, number }: { phaseId: string; number: number }) {
  const taskIds = useProjectStore((s) => s.doc.phases[phaseId]?.taskIds ?? NO_TASKS)
  const collapsed = useGridUi((s) => !!s.collapsed[phaseId])
  const phaseNo = pad(number, 2)

  return (
    <Collapsible
      open={!collapsed}
      onOpenChange={(open) => gridUiActions.setCollapsed(phaseId, !open)}
      role="rowgroup"
    >
      <PhaseRow phaseId={phaseId} phaseNo={phaseNo} />
      <CollapsibleContent>
        {taskIds.map((id, i) => (
          <TaskRow key={id} taskId={id} phaseId={phaseId} phaseNo={phaseNo} index={i} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
})

function AddPhaseRow() {
  function addPhase() {
    const id = projectActions.addPhase()
    gridUiActions.setActive({ row: rowKeyOf.phase(id), col: 'name' }, { focus: true })
  }
  return (
    <div className="flex h-10 items-center justify-between bg-tt-phase px-5">
      <button
        type="button"
        onClick={addPhase}
        className="h-[30px] w-[120px] cursor-pointer rounded-lg bg-tt-button text-sm text-tt-row transition-opacity hover:opacity-90"
      >
        + Nova faza
      </button>
      <div className="flex items-center gap-6 text-sm font-bold text-tt-button">
        <button type="button" className="cursor-pointer underline">
          Pronađi template
        </button>
        <button type="button" className="cursor-pointer underline">
          Isplaniraj projekat uz pomoć AI agenta
        </button>
      </div>
    </div>
  )
}

// ── Focus management ────────────────────────────────────────────────────────

/** Moves DOM focus to the active cell whenever it changes (if the user is working in the table). */
function ActiveCellFocus({ gridRef }: { gridRef: RefObject<HTMLDivElement | null> }) {
  const active = useGridUi((s) => s.active)
  const forceFocus = useGridUi((s) => s.forceFocus)
  const editing = useGridUi((s) => s.editing)

  useEffect(() => {
    if (!active || editing) return // the editor manages focus while editing
    const grid = gridRef.current
    const el = document.getElementById(cellDomId(active))
    if (!grid || !el) return
    const working = grid.contains(document.activeElement) || document.activeElement === document.body
    if (!working && !forceFocus) return
    if (document.activeElement !== el) el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, forceFocus, editing, gridRef])

  return null
}

/**
 * Ctrl+C / Ctrl+V on the selected cell. Listened for on the document: when the focused element
 * isn't editable, browsers may send copy/paste to the body or to an old text selection rather
 * than to the focused cell. We act whenever focus is on one of our cells (not while editing:
 * the input then copies and pastes its own text).
 */
function useGridClipboard(gridRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const ours = () => {
      const focused = document.activeElement
      return (
        !useGridUi.getState().editing &&
        focused instanceof HTMLElement &&
        focused.getAttribute('role') === 'gridcell' &&
        !!gridRef.current?.contains(focused)
      )
    }
    function onCopy(e: ClipboardEvent) {
      if (!ours() || !e.clipboardData) return
      const copied = copyText()
      if (!copied) return
      e.preventDefault()
      e.clipboardData.setData('text/plain', copied.text)
      const { active } = useGridUi.getState()
      if (active) gridUiActions.showHint(active, copied.message)
    }
    function onPaste(e: ClipboardEvent) {
      const insert = takeInsertPaste()
      if (!ours() || !e.clipboardData) return
      e.preventDefault()
      pasteText(e.clipboardData.getData('text/plain'), { insert })
    }
    document.addEventListener('copy', onCopy)
    document.addEventListener('paste', onPaste)
    return () => {
      document.removeEventListener('copy', onCopy)
      document.removeEventListener('paste', onPaste)
    }
  }, [gridRef])
}

/** Undo/redo also work when focus is outside the table (e.g. after clicking a button). */
function useGlobalUndoRedo(gridRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (gridRef.current?.contains(target)) return // the grid handles its own keys
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return
      handleUndoRedoKey(e)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [gridRef])
}

// ── Table ───────────────────────────────────────────────────────────────────

export function TaskTable() {
  const phaseOrder = useProjectStore((s) => s.doc.phaseOrder)
  const gridRef = useRef<HTMLDivElement>(null)
  useGlobalUndoRedo(gridRef)
  useGridClipboard(gridRef)

  return (
    <div className="w-[1260px] text-tt-text">
      <div
        ref={gridRef}
        role="treegrid"
        aria-label="Tabela zadataka"
        onKeyDown={handleGridKeyDown}
      >
        <HeaderRow />
        <TaskDndProvider gridRef={gridRef}>
          <GridContextMenu>
            {phaseOrder.map((id, i) => (
              <PhaseGroup key={id} phaseId={id} number={i + 1} />
            ))}
          </GridContextMenu>
        </TaskDndProvider>
      </div>
      <AddPhaseRow />
      <ActiveCellFocus gridRef={gridRef} />
      <BulkBar />
      <UndoToast />
    </div>
  )
}
