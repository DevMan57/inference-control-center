import { useEffect } from 'react'
import { useRuntimeStore } from '../store/runtime'

/** Subscribe to runtime push events from main process */
export function useRuntimeEvents(): void {
  const setState = useRuntimeStore((s) => s.setState)
  const appendLog = useRuntimeStore((s) => s.appendLog)

  useEffect(() => {
    const unsubState = window.api.onRuntimeStateChanged((state) => {
      setState(state)
    })
    const unsubLog = window.api.onLogLine((line) => {
      appendLog(line)
    })
    return () => {
      unsubState()
      unsubLog()
    }
  }, [setState, appendLog])
}

/** Poll metrics every N ms while engine is running */
export function useMetricsPoll(intervalMs = 5000): void {
  const status = useRuntimeStore((s) => s.state.status)
  const loadMetrics = useRuntimeStore((s) => s.loadMetrics)

  useEffect(() => {
    if (status !== 'running') return
    loadMetrics()
    const id = setInterval(loadMetrics, intervalMs)
    return () => clearInterval(id)
  }, [status, loadMetrics, intervalMs])
}
