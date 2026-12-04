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
| Rename a phase | Type on the phase name | 🔜 |
| Phase menu (add task, rename, collapse all, delete) | Right-click the phase | 🔜 |

## Tasks

| Action | How | Status |
|---|---|---|
| Insert a task below | Ctrl+Shift+= (or Ctrl+Alt+=) | ✅ |
| Insert a task as first in a phase | Same shortcut on the phase row | ✅ |
| Delete a task | Ctrl+− | ✅ |
| Move a task up / down | Alt+Shift+↑ / ↓ (continues into the next phase at the edges) | ✅ |
| Insert between two rows with the mouse | Hover the line between rows → ➕ | 🔜 |
| Task menu (insert above/below, duplicate, status, move to phase, delete) | Right-click the task | 🔜 |
| Reorder by dragging (also between phases) | Drag the ≡ handle | 🔜 |
| Add a task at the end of a phase | Enter on the last task | 🔜 |

## Editing cells 🔜

| Action | How |
|---|---|
| Start editing, replacing the value | Just start typing on a selected cell |
| Edit the existing value | Enter or F2 (or double-click) |
| Save and move down / right | Enter / Tab |
| Cancel | Esc |
| Clear a cell | Delete |
| Pick a role or status | Start typing, the list filters; ↑ ↓ and Enter to pick |
| Role sets the rate | Picking a role fills EUR/h and price automatically |

**Estimated time** (always in 15-minute steps):

| You type | You get |
|---|---|
| `2` | 02:00 |
| `1,5` or `1.5` | 01:30 |
| `1:30`, `1h30`, `90m` | 01:30 |
| `2:13` | 02:15 (rounded to the nearest 15 min) |
| empty or `-` | — (no estimate) |
| Alt+↑ / Alt+↓ | +15 / −15 minutes |

**Dates:**

| You type | You get |
|---|---|
| `27` | 27th of the same month |
| `27.10`, `27/10`, `27-10` | 27 Oct, year from the project |
| `27.10.25`, `27.10.2025` | 27 Oct 2025 |
| `27 okt`, `27 oct` | 27 Oct |
| `+2` in Deadline | 2 days after the task's start date |
| `d` or `danas` | today |
| Alt+↓ | open calendar |

Invalid input (e.g. `32.13`) stays in the cell with a red outline, so nothing is lost.

## Selecting many tasks 🔜

| Action | How |
|---|---|
| Select a task | Click its row number, or Space |
| Select a range | Shift+click |
| Add / remove one | Ctrl+click |
| Change status of all selected | Floating action bar |
| Delete all selected | Floating action bar or Ctrl+− |

## Undo & safety

| Action | How | Status |
|---|---|---|
| Undo | Ctrl+Z | ✅ |
| Redo | Ctrl+Y or Ctrl+Shift+Z | ✅ |
| Undo jumps to what changed | Automatic (also expands the phase) | ✅ |
| One action = one undo (e.g. 20 rows changed together) | Automatic | ✅ |
| "Undo" button after deleting | Toast message | 🔜 |

## Copy & paste 🔜

| Action | How |
|---|---|
| Copy / paste cells or rows | Ctrl+C / Ctrl+V |
| Paste rows from Excel | Copy in Excel, Ctrl+V in a phase |
| Fill down from the cell above | Ctrl+D |
