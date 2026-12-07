# Prototype plan: task table

**Goal:** make adding, editing and managing a project's phase/task table as fast as possible for accountants: few clicks, keyboard-first, Excel-like, and forgiving (undo instead of "Are you sure?" dialogs).

Status: ✅ done · 🚧 in progress · ⬜ not started

| # | Step | Status |
|---|------|--------|
| 0 | Project setup + table from Figma with mock data | ✅ |
| 1 | Data store + undo/redo + sticky header | ✅ |
| 2 | Excel-style keyboard navigation | ✅ |
| 3 | Inline editing (type-to-edit, autocomplete, time and date input) | ✅ |
| 4 | Right-click menu + inserting rows between rows | ✅ |
| 5 | Bulk selection + floating action bar + undo toast | ✅ |
| 6 | Drag & drop (within and between phases) | ✅ |
| 7 | Extras: copy and paste (incl. from Excel), fill down | ✅ |

---

## 0. Setup ✅
- Vite + React 19 + TypeScript + Tailwind v4 + shadcn/ui (on Base UI).
- Table built from Figma node `11333-73394`: 8 phases and 136 tasks of mock data, plus design tokens (colours, Inter font).
- Phase header values (status, total hours, total price, first date, last deadline) are calculated from the tasks.

## 1. Data store + undo/redo ✅
- **Zustand** holds the project. **Immer** records every change as *patches* (a forward and a reverse list).
- One user action = one undo step (e.g. changing the status of 20 rows undoes in one go).
- Undo/redo selects the changed cell and expands its phase if it was collapsed.
- **Rate per role:** EUR/h and price aren't stored. Price = hours × role rate. Exact rates were derived from the design, so every total matches to the cent.
- **API hook:** every change, undo and redo passes through `src/features/task-table/sync.ts` (it only logs `[api] …` to the console for now).
- Sticky column header and sticky phase rows. The header is provisional; the real design (Figma `11270-55009`) comes later.

## 2. Keyboard navigation ✅
- Selected cell like in Excel; arrows, Tab, Home/End, PageUp/PageDown, Ctrl+↑/↓ between phases.
- Collapse or expand phases from the keyboard.
- Temporary shortcuts to insert, delete and move tasks (so undo can be tested before editing exists).
- See `INTERACTIONS.md` for the full key list.

## 3. Inline editing ✅
- Typing on a selected cell starts editing (replaces the value, like Excel); Enter edits the existing value.
- Enter saves and moves down, Tab saves and moves right, Esc cancels. Enter on the last task of a phase adds a new task.
- **Role and status:** autocomplete dropdown filtered as you type (Base UI Combobox). Picking a role sets EUR/h and price.
- **Time:** 15-minute steps. `2` → 02:00, `1,5` → 01:30, `1:30`/`1h30`/`90m` → 01:30, `2:13` → **02:15** (rounded), plain number = hours, empty or `-` = no estimate. Alt+↑/↓ = ±15 min.
- **Dates:** `27`, `27.10`, `27/10`, `27.10.25`, `27 okt`/`27 oct`, `+2` (relative), `d`/`danas` = today; Alt+↓ opens a calendar.
- Invalid input keeps the cell in edit mode with a red outline; nothing is lost.
- Phase names editable the same way.
- **As built:**
  - Parsers are in `parse.ts` (56 automated checks). The cell rules (which editor, how to save, what Delete clears) are in `cell-model.ts`, and the editors in `editors.tsx`.
  - Autocomplete uses Base UI Combobox with our own accent-insensitive filter. Enter/Tab pick the first match even when Base UI hasn't highlighted it, because it only auto-highlights after typing inside its own input.
  - Calendar: focus stays in the date input and the arrow keys move the date. Moving focus into the calendar conflicted with Base UI's popover focus handling.
  - In role/status, Enter with nothing typed keeps the value; Delete clears a role.
  - Typing on a calculated cell shows a note. A deadline before the start date is shown in red.

## 4. Context menu + insert between rows ✅
- Right-click a task: insert above/below, duplicate, change status ▸, move to phase ▸, move up/down, delete.
- Right-click a phase: add task at start/end, rename, insert phase above/below, collapse/expand this or all, delete phase.
- Hover the line between two rows → ➕ to insert there.
- **As built:**
  - One shared menu for the whole table (`grid-context-menu.tsx`, shadcn ContextMenu on Base UI), filled in for the row that was right-clicked. Rows carry `data-row` / `data-col` so the menu knows the target.
  - Right-click also selects that cell; when the menu closes, focus goes back to it. Ctrl+. (Cmd+. on Mac) or Shift+F10 opens it from the keyboard (the Menu key too, where there is one).
  - While editing a cell, the browser's own menu is shown (copy/paste in the input).
  - Shortcuts are shown next to menu items, so the menu also teaches the keyboard.
  - No confirmation dialog for deleting a phase: the item shows how many tasks go with it, and Ctrl+Z restores everything in one step.
  - New store actions: `addPhase(index)`, `deletePhase`, `duplicateTask` (46 automated store checks).

## 5. Bulk selection ✅
- Click the row number to select (it becomes a checkbox on hover); Shift+click for a range; the phase number selects the whole phase; the header checkbox selects all.
- Keyboard: Shift+Space, Shift+↑/↓, Ctrl+A (tasks of the current phase), Esc, Delete.
- Floating bar: one-click status, move to phase, delete, clear. (Later: change role, shift dates.)
- Deleting shows an "Undo" toast instead of a confirmation dialog.
- **As built:**
  - Selection lives in the UI store (not in undo history); deleted tasks drop out of it automatically.
  - Right-click on a selected row acts on the whole selection (the menu shows the count).
  - Bulk move to a phase is one undo step (`moveTasksToPhase`). 52 automated store checks.
  - The toast hides as soon as anything else changes, so its "Poništi" always undoes exactly the delete it describes.
  - Fixed: keys pressed while a popup was closing reached the table through React portals and ran twice; the table now ignores keys from outside its cells.
  - The ➕ insert strip between rows was made thinner so it doesn't steal clicks on the row-number checkbox.

## 6. Drag & drop ✅
- dnd-kit. Drag by the ≡ handle, within a phase and between phases; also works for multiple selected rows.
- Keyboard alternative already exists (Alt+Shift+↑/↓).
- **As built** (`task-dnd.tsx`):
  - dnd-kit (`@dnd-kit/core`) runs the drag: pointer tracking, the floating preview, auto-scroll near the edges.
  - The drop spot comes from the row under the pointer (upper/lower half), shown as a purple line. Rows don't shuffle while dragging, which keeps the long table calm and the sticky phase rows simple.
  - Nothing changes until the drop; the drop is one undo step (`moveTasksBefore`), and dropping in place adds nothing to history. 58 automated store checks.
  - Dragging a selected row moves the whole selection, in table order. Hovering a collapsed phase for 0.6 s opens it.
  - Phases themselves can't be dragged yet (their ≡ is inert).

## 7. Extras ✅
- Copy/paste cells and rows; paste rows from Excel (tab-separated).
- Fill down (Ctrl+D).
- **As built** (`clipboard.ts`):
  - Uses the browser's copy/paste events on the selected cell, so the normal Ctrl+C / Ctrl+V work with no clipboard permission prompt.
  - Ctrl+V overwrites like Excel (overflow rows become new tasks); Ctrl+Shift+V inserts below; on a phase row it appends. One value + selected rows fills that column in all of them (a quick "bulk change role").
  - Pasted values skip the calculated columns unless the rows have every column (rows copied from this table).
  - The cell parsers were split out (`parseTaskField`) so typing, pasting and fill down share the same rules. Status accepts Serbian words (u toku, završeno…).
  - The whole paste is one undo step (`applyTaskEdits`).
  - **Code review fixes:** an empty clipboard (e.g. an image) no longer clears cells; Ctrl+Shift+V only affects a paste right after it; one value pasted on a phase row adds a task instead of renaming the phase; Excel cells with line breaks or quotes are read correctly (and copied with Excel quoting); rows added by a paste take their dates from the row above as changed by that same paste; `+2` in Datum counts from the previous task, like typing; copy on a phase total leaves the clipboard alone; copy/paste are caught on the document so they work regardless of where the browser sends them; "today" is the local date (also for new tasks). 86 automated store checks.

---

## Decisions log
| Date | Decision |
|------|----------|
| 2026-12-04 | Custom grid logic + shadcn/Base UI for popups; no data-grid library |
| 2026-12-04 | Zustand + Immer patches for state and undo/redo |
| 2026-12-04 | Rate is per role; price = hours × rate |
| 2026-12-04 | Tasks can be dragged between phases |
| 2026-12-04 | Time in 15-min steps; typed values round to nearest 15; plain numbers are hours |
| 2026-12-04 | Free-typed dates and times, calendar only as a fallback |
| 2026-12-04 | Header design deferred; provisional header for now |
| 2026-12-04 | Calendar is driven from the date input (arrows move the date), not by focusing the calendar |
| 2026-12-04 | Role/status search ignores accents (dobavljac → Dobavljač) |
| 2026-12-04 | Deleting (even a whole phase) never asks "Are you sure?"; undo is the safety net |
| 2026-12-04 | Paste overwrites like Excel; Ctrl+Shift+V inserts; pasting on a phase row adds tasks |
| 2026-12-04 | Pasted values skip calculated columns (EUR/h, price) |

## Notes for the real API (later)
- Use client-generated IDs (UUIDs) so new rows can be referenced before the server responds.
- Send semantic operations ("insert task X at position 3"), not raw patches: inserting a row currently produces one patch per shifted row. Fractional ordering keys would make inserts and moves a single-row update.
- Undo is sent as a normal change. Requests go through an ordered queue; a rejected change is rolled back with a toast.
