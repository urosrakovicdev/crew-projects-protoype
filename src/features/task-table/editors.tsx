import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Combobox } from '@base-ui/react/combobox'
import { Popover } from '@base-ui/react/popover'
import type { BaseUIEvent } from '@base-ui/react/types'
import { CheckIcon } from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import { cn } from '@/lib/utils'
import { commitText, dateContext, editableDate, editorFor, editText, roleNames } from './cell-model'
import { moveAfterEdit, type MoveDirection } from './keyboard'
import { fromIso, parseDate, parseDuration, stepDuration, toIso } from './parse'
import { StatusBadge } from './status-badge'
import { gridUiActions, parseRowKey, useGridUi, type CellRef } from './store/grid-ui-store'
import { TASK_STATUSES, type TaskStatus } from './types'
import { formatDuration } from './utils'

/*
 * Keys while editing a cell:
 *   Enter / Shift+Enter   save and move down / up (Enter on the last task of a phase adds a new task)
 *   Tab / Shift+Tab       save and move right / left
 *   Esc                   cancel (closes the calendar first, if open)
 *   ← ↑ → ↓               if editing started by typing: save and move (like Excel); otherwise move the caret
 *   Alt+↑ / Alt+↓         time: ±15 min · date: Alt+↓ opens the calendar
 * Clicking elsewhere saves (text, time, date) or cancels (role, status).
 */

const ARROWS: Record<string, MoveDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

/** Shared save / cancel logic. `done` guards against saving twice (e.g. Enter, then blur on unmount). */
function useEditSession(cell: CellRef) {
  const done = useRef(false)

  /** Returns an error message, or null when saved. */
  function save(text: string, move: MoveDirection | null, { refocus = true } = {}): string | null {
    if (done.current) return null
    const result = commitText(cell, text)
    if (!result.ok) return result.error
    done.current = true
    gridUiActions.stopEdit()
    if (result.note) gridUiActions.showHint(cell, result.note)
    if (move) moveAfterEdit(cell, move)
    else if (refocus) gridUiActions.setActive(cell, { focus: true })
    return null
  }

  function cancel({ refocus = true } = {}) {
    if (done.current) return
    done.current = true
    gridUiActions.stopEdit()
    if (refocus) gridUiActions.setActive(cell, { focus: true })
  }

  return { save, cancel }
}

export function CellMessage({ tone, children }: { tone: 'info' | 'error'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-none absolute top-full left-0 z-30 mt-1 rounded-md border bg-white px-2 py-1 text-[11px] font-medium whitespace-nowrap shadow-sm',
        tone === 'error' ? 'border-red-200 text-red-700' : 'border-tt-line text-tt-text',
      )}
    >
      {children}
    </div>
  )
}

const inputBase =
  'select-text absolute inset-0 z-10 h-full w-full min-w-0 bg-white px-2.5 outline-2 -outline-offset-2 outline-solid outline-tt-button'

// ── Text, time and date ─────────────────────────────────────────────────────

function TextEditor({ cell, seed, mode }: { cell: CellRef; seed: string; mode: 'replace' | 'edit' }) {
  const kind = editorFor(cell)
  const isPhase = parseRowKey(cell.row).kind === 'phase'
  const [text, setText] = useState(seed)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const calendarRef = useRef<HTMLDivElement>(null)
  const calendarOpen = useGridUi((s) => s.calendarOpen)
  // Month shown in the calendar when the user pages with ‹ ›; otherwise it follows the typed date.
  const [shownMonth, setShownMonth] = useState<Date | undefined>(undefined)
  const { save, cancel } = useEditSession(cell)

  useLayoutEffect(() => {
    const el = inputRef.current!
    el.focus({ preventScroll: true })
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  function trySave(move: MoveDirection | null, value = text) {
    const err = save(value, move)
    if (err) setError(err)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    e.stopPropagation() // the grid's navigation keys don't apply while editing
    if (e.key === 'Enter') {
      e.preventDefault()
      trySave(e.shiftKey ? 'up' : 'down')
    } else if (e.key === 'Tab') {
      e.preventDefault()
      trySave(e.shiftKey ? 'left' : 'right')
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (useGridUi.getState().calendarOpen) useGridUi.setState({ calendarOpen: false })
      else cancel()
    } else if (kind === 'date' && calendarOpen && ARROWS[e.key] && !e.altKey) {
      // Calendar open: arrows move the date (←/→ one day, ↑/↓ one week); focus stays in the input.
      e.preventDefault()
      const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]!
      const next = new Date(calendarDate!)
      next.setDate(next.getDate() + days)
      setText(editableDate(toIso(next)))
      setShownMonth(undefined)
      setError(null)
    } else if (e.altKey && kind === 'duration' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      const parsed = parseDuration(text)
      const current = parsed.ok ? parsed.value : null
      setText(formatDuration(stepDuration(current, e.key === 'ArrowUp' ? 1 : -1)))
      setError(null)
    } else if (e.altKey && kind === 'date' && e.key === 'ArrowDown') {
      e.preventDefault()
      useGridUi.setState({ calendarOpen: true })
    } else if (mode === 'replace' && ARROWS[e.key] && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      trySave(ARROWS[e.key])
    }
  }

  function onBlur(e: FocusEvent<HTMLInputElement>) {
    if (calendarRef.current?.contains(e.relatedTarget as Node)) return
    // Clicked elsewhere: save; if the input is invalid, keep the old value and say why.
    const err = save(text, null, { refocus: false })
    if (err) {
      cancel({ refocus: false })
      gridUiActions.showHint(cell, `${err} — vraćena stara vrednost`, 'error')
    }
  }

  // Calendar shows the date being typed, if it parses.
  const calendarDate = (() => {
    if (kind !== 'date') return undefined
    const r = parseDate(text, dateContext(cell))
    return fromIso(r.ok ? r.value : dateContext(cell).current)
  })()

  return (
    <>
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setError(null)
        }}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-label="Izmena polja"
        spellCheck={false}
        autoComplete="off"
        className={cn(
          inputBase,
          (kind === 'duration' || kind === 'date') && 'text-right tabular-nums',
          isPhase && 'left-[30px] w-[calc(100%-30px)] px-3 text-sm',
          error && 'outline-red-600',
        )}
      />
      {error && <CellMessage tone="error">{error}</CellMessage>}
      {kind === 'date' && (
        <Popover.Root
          open={calendarOpen}
          onOpenChange={(open) => useGridUi.setState({ calendarOpen: open })}
        >
          <Popover.Portal>
            <Popover.Positioner anchor={inputRef} side="bottom" align="end" sideOffset={4} className="z-50">
              <Popover.Popup
                ref={calendarRef}
                // Keep focus in the input: typing and arrow keys keep working while the calendar is open.
                initialFocus={false}
                finalFocus={false}
                className="rounded-lg bg-white shadow-md ring-1 ring-black/10 outline-hidden"
              >
                <Calendar
                  mode="single"
                  required
                  weekStartsOn={1}
                  selected={calendarDate}
                  month={shownMonth ?? calendarDate}
                  onMonthChange={setShownMonth}
                  onSelect={(date) => {
                    useGridUi.setState({ calendarOpen: false })
                    trySave(null, toIso(date))
                  }}
                />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      )}
    </>
  )
}

// ── Role and status (autocomplete) ──────────────────────────────────────────

/** Case- and accent-insensitive "contains" (so "dobavljac" finds "Dobavljač"). */
const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'dj').replace(/Đ/g, 'Dj').toLowerCase()
const matches = (item: string, query: string) => fold(item).includes(fold(query.trim()))

function ComboEditor({
  cell,
  seed,
  mode,
  items,
  renderItem,
}: {
  cell: CellRef
  seed: string
  mode: 'replace' | 'edit'
  items: string[]
  renderItem?: (item: string) => ReactNode
}) {
  const current = editText(cell)
  // Typing starts filtering right away; Enter/F2 shows the whole list.
  const [query, setQuery] = useState(mode === 'replace' ? seed : '')
  const [open, setOpen] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const highlighted = useRef<string | undefined>(undefined)
  const lastKey = useRef('')
  const inputRef = useRef<HTMLInputElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const { save, cancel } = useEditSession(cell)

  useLayoutEffect(() => {
    const el = inputRef.current!
    el.focus({ preventScroll: true })
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  function choose(item: string, move: MoveDirection | null) {
    const err = save(item, move)
    if (err) setError(err)
  }

  function onKeyDown(e: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) {
    e.stopPropagation()
    lastKey.current = e.key
    const empty = query.trim() === ''
    // Base UI only auto-highlights after typing inside its input, not for the first letter that
    // started editing, so fall back to the first match (styled as highlighted in the list).
    const target = highlighted.current ?? (empty ? undefined : items.find((i) => matches(i, query)))

    if (e.key === 'Escape') {
      e.preventDefault()
      e.preventBaseUIHandler()
      cancel()
    } else if (e.key === 'Tab' || (mode === 'replace' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
      e.preventDefault()
      e.preventBaseUIHandler()
      const move: MoveDirection = e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey) ? 'left' : 'right'
      if (target) choose(target, move)
      else if (empty) choose(current, move) // nothing typed: keep the value
      else setError('Izaberite sa liste')
    } else if (e.key === 'Enter' && !highlighted.current) {
      // Enter with a highlighted item is handled by the combobox (→ onValueChange).
      e.preventDefault()
      e.preventBaseUIHandler()
      if (target) choose(target, 'down')
      else if (empty) choose(current, 'down') // nothing typed: keep the value (Delete clears a role)
      else setError('Izaberite sa liste')
    }
  }

  function onBlur(e: FocusEvent<HTMLInputElement>) {
    if (popupRef.current?.contains(e.relatedTarget as Node)) return
    cancel({ refocus: false })
  }

  return (
    <Combobox.Root
      items={items}
      filter={(item: string, q: string) => matches(item, q)}
      value={null}
      onValueChange={(item: string | null) => {
        if (item) choose(item, lastKey.current === 'Enter' ? 'down' : null)
      }}
      inputValue={query}
      onInputValueChange={(value) => {
        setQuery(value)
        setOpen(true)
        setError(null)
      }}
      open={open}
      onOpenChange={setOpen}
      onItemHighlighted={(item: string | undefined) => {
        highlighted.current = item
      }}
      autoHighlight
    >
      <Combobox.Input
        ref={inputRef}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        placeholder={current}
        aria-label="Izmena polja"
        spellCheck={false}
        className={cn(inputBase, 'placeholder:text-tt-text-muted', error && 'outline-red-600')}
      />
      {error && <CellMessage tone="error">{error}</CellMessage>}
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={2} align="start" className="z-50">
          <Combobox.Popup
            ref={popupRef}
            className="max-h-72 w-(--anchor-width) min-w-52 overflow-y-auto rounded-md bg-white py-1 text-xs text-tt-text shadow-md ring-1 ring-black/10"
          >
            <Combobox.Empty className="px-2.5 py-1.5 text-tt-text-muted empty:hidden">Nema rezultata</Combobox.Empty>
            <Combobox.List
              className={cn(
                query.trim() !== '' &&
                  '[&:not(:has([data-highlighted]))>[role=option]:first-child]:bg-tt-phase',
              )}
            >
              {(item: string) => (
                <Combobox.Item
                  key={item}
                  value={item}
                  className="flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 data-highlighted:bg-tt-phase"
                >
                  {renderItem ? renderItem(item) : item}
                  {item === current && <CheckIcon className="size-3.5 text-tt-button" aria-label="trenutno" />}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

// ── Entry point ─────────────────────────────────────────────────────────────

export function CellEditor({ cell }: { cell: CellRef }) {
  const editing = useGridUi((s) => s.editing)
  if (!editing) return null
  const { seed, mode } = editing
  switch (editorFor(cell)) {
    case 'role':
      return <ComboEditor cell={cell} seed={seed} mode={mode} items={roleNames} />
    case 'status':
      return (
        <ComboEditor
          cell={cell}
          seed={seed}
          mode={mode}
          items={TASK_STATUSES}
          renderItem={(s) => <StatusBadge status={s as TaskStatus} />}
        />
      )
    case 'text':
    case 'duration':
    case 'date':
      return <TextEditor cell={cell} seed={seed} mode={mode} />
    default:
      return null
  }
}
