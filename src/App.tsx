import { useEffect } from 'react'
import { startApiSync } from '@/features/task-table/sync'
import { TaskTable } from '@/features/task-table/task-table'

function App() {
  useEffect(() => startApiSync(), [])

  return (
    <main className="h-svh overflow-auto bg-tt-row">
      <TaskTable />
    </main>
  )
}

export default App
