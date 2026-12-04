import { cn } from '@/lib/utils'
import type { TaskStatus } from './types'

const STATUS_STYLES: Record<TaskStatus, string> = {
  DONE: 'bg-tt-status-done',
  'IN PROGRESS': 'bg-tt-status-in-progress',
  'TO DO': 'bg-tt-status-todo',
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      className={cn(
        'flex h-7 w-[100px] shrink-0 items-center justify-center rounded-[5px] text-xs font-medium text-tt-text',
        STATUS_STYLES[status],
      )}
    >
      {status}
    </span>
  )
}
