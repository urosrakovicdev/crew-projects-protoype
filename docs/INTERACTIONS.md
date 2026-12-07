# Task table: interactions

Everything you can do in the project table, and how to try it.
✅ = ready to test · 🔜 = planned

> On macOS, use **Cmd** wherever this says **Ctrl**.

## Moving around the table

The table works like a spreadsheet: one cell is always selected (purple outline) and the keyboard moves the selection.

| Action | How | Status |
|---|---|---|
| Select a cell | Click it | ✅ |
| Move one cell | ← ↑ → ↓ | ✅ |
| Move right / left (wraps to next / previous row) | Tab / Shift+Tab | ✅ |
| First / last cell in the row | Home / End | ✅ |
| First / last cell in the table | Ctrl+Home / Ctrl+End | ✅ |
| Jump 10 rows | PageUp / PageDown | ✅ |
| Jump to previous / next phase | Ctrl+↑ / Ctrl+↓ | ✅ |
| Jump from a task to its phase | ← on the first column (Task) | ✅ |
| Header and current phase stay visible while scrolling | Scroll | ✅ |

## Phases

| Action | How | Status |
|---|---|---|
| Collapse / expand a phase | Click the ⌄ arrow, or ← / → on the phase name | ✅ |
| Add a phase | "+ Nova faza" button | ✅ |
| Phase totals update automatically | Status, hours, price, dates are calculated from tasks | ✅ |
| Rename a phase | Type on the phase name, or Enter | ✅ |
| Phase menu: add task at start/end, rename, insert phase above/below, collapse/expand this or all phases, delete phase (with its tasks) | Right-click the phase, or Ctrl+. / Shift+F10 on it | ✅ |
| Undo deleting a whole phase | Ctrl+Z brings back the phase and all its tasks | ✅ |

## Tasks

| Action | How | Status |
|---|---|---|
| Insert a task below | Ctrl+Shift+= (or Ctrl+Alt+=) | ✅ |
| Insert a task as first in a phase | Same shortcut on the phase row | ✅ |
| Delete a task | Ctrl+− | ✅ |
| Move a task up / down | Alt+Shift+↑ / ↓ (continues into the next phase at the edges) | ✅ |
| Insert between two rows with the mouse | Hover the line between rows in the left gutter (≡ / # columns) → ➕, click | ✅ |
| Task menu: insert above/below, duplicate, status ▸, move to phase ▸, move up/down, delete | Right-click the task, or Ctrl+. / Shift+F10 on the selected cell | ✅ |
| Use the menu from the keyboard | ↑ ↓ to choose, → opens a submenu, Enter runs it, Esc closes (focus returns to the cell) | ✅ |
| Reorder by dragging (also between phases) | Drag the ≡ handle; a purple line shows where it will land | ✅ |
| Drag several tasks at once | Select them, then drag any selected row's ≡ | ✅ |
| Drop into a collapsed phase | Drop on the phase row (goes to the end), or hover it for a moment to open it | ✅ |
| Drop at the start of a phase / end of the previous one | Lower / upper half of the phase row | ✅ |
| Cancel a drag | Esc while dragging | ✅ (built in, not tested by hand yet) |
| Add a task at the end of a phase | Enter while editing the last task (keep typing rows) | ✅ |

## Editing cells

| Action | How | Status |
|---|---|---|
| Start editing, replacing the value | Just start typing on a selected cell | ✅ |
| Edit the existing value | Enter or double-click | ✅ |
| Start editing with an empty cell | Backspace | ✅ |
| Save and move down / up | Enter / Shift+Enter | ✅ |
| Save and move right / left | Tab / Shift+Tab | ✅ |
| Save and move with arrows | If you started editing by typing, the arrow keys save and move to the next cell (as in Excel). If you opened the cell with Enter or double-click, the arrow keys move inside the text instead | ✅ |
| Cancel | Esc | ✅ |
| Save by clicking elsewhere | Click another cell (an invalid value is reverted, with a message) | ✅ |
| Clear a cell | Delete (task name, role, estimate) | ✅ |
| Rename a phase | Type on the phase name | ✅ |
| Calculated cells (EUR/h, price, phase totals) | Typing shows "Ovo polje se računa automatski" | ✅ |

**Role and status (autocomplete):**

| Action | How | Status |
|---|---|---|
| Open the filtered list | Start typing, e.g. `gra` → Graphic Designer, `i` → IN PROGRESS | ✅ |
| Pick the first match | Enter (saves, moves down) or Tab (saves, moves right) | ✅ |
| Choose another match | ↑ ↓, then Enter, or click | ✅ |
| See the whole list | Enter or double-click (current value has a ✓) | ✅ |
| Type without accents | `dobavljac` finds Dobavljač | ✅ |
| Rate follows the role | Picking a role fills EUR/h and price; external roles (Dobavljač, Klijent…) have none | ✅ |

**Estimated time** (always in 15-minute steps): ✅

| You type | You get |
|---|---|
| `2` | 02:00 (a plain number is hours) |
| `1,5` or `1.5` | 01:30 |
| `1:30`, `1h30`, `1h 30m`, `90m` | 01:30 |
| `2:13` | 02:15, with a short "Zaokruženo na 02:15" note |
| empty or `-` | — (no estimate) |
| Alt+↑ / Alt+↓ | +15 / −15 minutes (with or without editing) |

**Dates:** ✅

| You type | You get |
|---|---|
| `27` | 27th of the same month |
| `27.10`, `27/10`, `27-10` | 27 Oct, same year |
| `27.10.25`, `27.10.2025` | 27 Oct 2025 |
| `27 okt`, `27 oct` (+ optional year) | 27 Oct |
| `+2` / `-1` in Deadline | 2 days after / 1 day before the task's start date |
| `+2` in Datum | 2 days after the previous task's date |
| `d` or `danas` | today |
| Alt+↓ | Open the calendar: ← → move a day, ↑ ↓ a week, Enter saves, Esc closes it. Clicking a day saves it |

Invalid input (e.g. `32`, `31.11`) stays in the cell with a red outline and a message, so nothing is lost.
A deadline earlier than the start date is shown in red, with a note.

## Selecting many tasks

The selection is separate from the selected cell: you can keep moving around and editing while rows stay selected.

| Action | How | Status |
|---|---|---|
| Select / unselect a task | Click its row number (it turns into a checkbox on hover), or Shift+Space | ✅ |
| Select a range | Shift+click another row number, or Shift+↑ / Shift+↓ | ✅ |
| Select all tasks of a phase | Click the phase number, Shift+Space on the phase row, or Ctrl+A on any row of the phase | ✅ |
| Select all tasks / clear | Checkbox in the header / Esc | ✅ |
| Change status of all selected | One click on a status in the floating bar, or right-click a selected row → Status | ✅ |
| Move all selected to another phase | Floating bar → "Premesti u fazu", or right-click → Premesti u fazu | ✅ |
| Delete all selected | Delete, the floating bar, or right-click → Obriši | ✅ |

## Undo & safety

| Action | How | Status |
|---|---|---|
| Undo | Ctrl+Z | ✅ |
| Redo | Ctrl+Y or Ctrl+Shift+Z | ✅ |
| Undo jumps to what changed | Automatic (also expands the phase) | ✅ |
| One action = one undo (e.g. 20 rows changed together) | Automatic | ✅ |
| "Undo" button after deleting | A message at the bottom left with "Poništi" (stays 10 s, longer while the mouse is over it) | ✅ |
| No "Are you sure?" dialogs | Deleting is instant; undo is the safety net | ✅ |

## Copy & paste

Works both ways with Excel and Google Sheets (tab-separated text).

| Action | How | Status |
|---|---|---|
| Copy a cell | Ctrl+C | ✅ |
| Copy rows (all columns) | Select rows, then Ctrl+C | ✅ |
| Paste a value | Ctrl+V on a cell: same rules as typing (e.g. `2:13` → 02:15, `graphic designer` → Graphic Designer) | ✅ |
| Paste a block | Ctrl+V: fills cells to the right and rows below, like Excel. Rows that don't fit become new tasks at the end of the phase | ✅ |
| Paste rows from Excel as new tasks | Ctrl+V on a phase row (added at the end of the phase; a single value becomes one new task) | ✅ |
| Insert pasted rows below, without overwriting | Ctrl+Shift+V | ✅ |
| Same value into many rows | Select rows, then Ctrl+V on one of them (fills that column, e.g. set one role on 10 tasks) | ✅ |
| Fill down from the task above | Ctrl+D | ✅ |
| Fill selected rows from the first one | Select rows, then Ctrl+D in the column | ✅ |

Notes:
- EUR/h and price are calculated, so pasted values skip them: a sheet with *Task, Rola, Status, Procena, Datum, Deadline* pastes straight in. Rows copied from this table (all columns) also paste back correctly.
- Roles and statuses are recognised without caring about case or accents; statuses also accept *u toku*, *u radu*, *završeno*, *gotovo*, *za uraditi*, *todo*.
- Values that can't be read are skipped, and a short message says how many. A whole paste is one Ctrl+Z.
- Excel cells with line breaks paste as one cell (the line break becomes a space). Pasting with no text on the clipboard (e.g. an image) does nothing.
