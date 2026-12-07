# CREW Projects: task table prototype

A clickable prototype of the project phase/task table, built so accountants can add, edit and manage a project's tasks as fast as possible. It works like a spreadsheet: keyboard first, few clicks, Excel-style editing and copy/paste, and undo in place of "Are you sure?" dialogs.

The table is built from the Figma design and filled with mock data (8 phases, 136 tasks). Phase totals (status, hours, price, dates) are calculated from the tasks. Changes stay in the browser for now; nothing is saved to a server.

## Running it

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev      # opens on http://localhost:5173
```

Other scripts: `npm run build` (type-check and production build), `npm run lint`.

Built with Vite, React 19, TypeScript, Tailwind CSS v4, shadcn/ui on Base UI, Zustand + Immer (state and undo/redo) and dnd-kit (drag and drop).

## How to use the table

> **Mac:** use **Cmd** wherever this says **Ctrl**.

### Moving around

One cell is always selected (purple outline), and the keyboard moves the selection.

| Action | How |
|---|---|
| Select a cell | Click it |
| Move one cell | ← ↑ → ↓ |
| Move right / left (wraps to the next / previous row) | Tab / Shift+Tab |
| First / last cell in the row | Home / End |
| First / last cell in the table | Ctrl+Home / Ctrl+End |
| Jump 10 rows | PageUp / PageDown |
| Jump to the previous / next phase | Ctrl+↑ / Ctrl+↓ |
| Jump from a task to its phase | ← on the first column (Task) |

The header and the current phase stay visible while you scroll.

### Phases

| Action | How |
|---|---|
| Collapse / expand a phase | Click the ⌄ arrow, or ← / → on the phase name |
| Add a phase | "+ Nova faza" button |
| Rename a phase | Start typing on the phase name, or press Enter |
| Phase menu (add task at start/end, rename, insert phase above/below, collapse/expand all, delete phase with its tasks) | Right-click the phase, or Ctrl+. (period) / Shift+F10 |
| Undo deleting a whole phase | Ctrl+Z brings back the phase and all its tasks |

### Tasks

| Action | How |
|---|---|
| Insert a task below | Ctrl+Shift+= (or Ctrl+Alt+=); on a phase row it becomes the phase's first task |
| Add a task at the end of a phase | Enter while editing the last task, then keep typing |
| Insert between two rows with the mouse | Hover the line between rows in the left gutter until ➕ appears, then click |
| Delete a task | Ctrl+− |
| Move a task up / down | Alt+Shift+↑ / ↓ (continues into the next phase at the edges) |
| Task menu (insert above/below, duplicate, status, move to phase, move up/down, delete) | Right-click the task, or Ctrl+. (period) / Shift+F10 on the selected cell |
| Use a menu from the keyboard | ↑ ↓ to choose, → opens a submenu, Enter runs it, Esc closes it |
| Reorder by dragging (also between phases) | Drag the ≡ handle; a purple line shows where the task will land |
| Drag several tasks at once | Select them, then drag the ≡ handle of any selected row |
| Drop into a collapsed phase | Drop on the phase row (goes to the end), or hover over it to open it |
| Cancel a drag | Esc |

### Editing cells

| Action | How |
|---|---|
| Replace the value | Just start typing on a selected cell |
| Edit the existing value | Enter or double-click |
| Start with an empty cell | Backspace |
| Save and move down / up | Enter / Shift+Enter |
| Save and move right / left | Tab / Shift+Tab |
| Save and move with the arrow keys | If you started editing by typing, the arrow keys save and move to the next cell (as in Excel). If you opened the cell with Enter or double-click, they move inside the text instead |
| Cancel | Esc |
| Save by clicking elsewhere | Click another cell (an invalid value is reverted, with a message) |
| Clear a cell | Delete (task name, role, estimate) |

EUR/h, price and the phase totals are calculated; typing on them shows "Ovo polje se računa automatski".

**Role and status** have autocomplete:

- Start typing to filter the list, e.g. `gra` → Graphic Designer, `i` → IN PROGRESS. Accents are optional: `dobavljac` finds Dobavljač.
- Enter (saves, moves down) or Tab (saves, moves right) picks the first match; ↑ ↓ or a click picks another.
- Enter or double-click shows the whole list, with ✓ on the current value.
- Picking a role fills in EUR/h and price. External roles (Dobavljač, Klijent…) have no rate.

**Estimated time** is always rounded to 15-minute steps:

| You type | You get |
|---|---|
| `2` | 02:00 (a plain number means hours) |
| `1,5` or `1.5` | 01:30 |
| `1:30`, `1h30`, `1h 30m`, `90m` | 01:30 |
| `2:13` | 02:15, with a "Zaokruženo na 02:15" note |
| empty or `-` | no estimate |
| Alt+↑ / Alt+↓ | +15 / −15 minutes (with or without editing) |

**Dates:**

| You type | You get |
|---|---|
| `27` | the 27th of the same month |
| `27.10`, `27/10`, `27-10` | 27 Oct, same year |
| `27.10.25`, `27.10.2025` | 27 Oct 2025 |
| `27 okt`, `27 oct` (year optional) | 27 Oct |
| `+2` / `-1` in Deadline | 2 days after / 1 day before the task's start date |
| `+2` in Datum | 2 days after the previous task's date |
| `d` or `danas` | today |
| Alt+↓ | opens the calendar: ← → one day, ↑ ↓ one week, Enter saves, Esc closes |

Invalid input (e.g. `32`, `31.11`) stays in the cell with a red outline and a message, so nothing is lost. A deadline earlier than the start date is shown in red.

### Selecting many tasks

The selection is separate from the selected cell: you can keep moving and editing while rows stay selected.

| Action | How |
|---|---|
| Select / unselect a task | Click its row number (it turns into a checkbox on hover), or Shift+Space |
| Select a range | Shift+click another row number, or Shift+↑ / Shift+↓ |
| Select all tasks of a phase | Click the phase number, Shift+Space on the phase row, or Ctrl+A on any row of the phase |
| Select all tasks / clear | Checkbox in the header / Esc |
| Change the status of all selected | One click on a status in the floating bar, or right-click → Status |
| Move all selected to another phase | Floating bar → "Premesti u fazu", or right-click → Premesti u fazu |
| Delete all selected | Delete, the floating bar, or right-click → Obriši |

### Undo

| Action | How |
|---|---|
| Undo / redo | Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) |
| See what changed | Undo selects the changed cell and opens its phase |
| Undo after deleting | Click "Poništi" in the message at the bottom left (stays 10 s, longer while hovered) |

One action is one undo step, even when it changed 20 rows. Deleting is instant, with no confirmation dialogs; undo is the safety net.

### Copy and paste

Works both ways with Excel and Google Sheets.

| Action | How |
|---|---|
| Copy a cell / selected rows | Ctrl+C |
| Paste a value | Ctrl+V on a cell; the same rules as typing apply (`2:13` → 02:15) |
| Paste a block | Ctrl+V fills cells to the right and rows below, like Excel; extra rows become new tasks at the end of the phase |
| Paste rows as new tasks | Ctrl+V on a phase row (added at the end of the phase) |
| Insert pasted rows below, without overwriting | Ctrl+Shift+V |
| Same value into many rows | Select rows, then Ctrl+V on one of them |
| Fill down from the task above | Ctrl+D |
| Fill selected rows from the first one | Select rows, then Ctrl+D in the column |

- EUR/h and price are calculated, so a paste skips them: a sheet with *Task, Rola, Status, Procena, Datum, Deadline* pastes straight in.
- Roles and statuses ignore case and accents; statuses also accept *u toku*, *u radu*, *završeno*, *gotovo*, *za uraditi*, *todo*.
- Values that can't be read are skipped, with a message saying how many. A whole paste is one Ctrl+Z.

## More docs

- [docs/INTERACTIONS.md](docs/INTERACTIONS.md): the same interactions, with test status per item.
- [docs/STEPS.md](docs/STEPS.md): the build plan and the technical notes for each step.
