'use client'
import { useEffect, useState } from 'react'
import {
  createEmptyProgress,
  loadProgress,
  saveProgress,
  type ActiveRecallProgressState,
} from './storage'

export function useProgress() {
  const [progress, setProgress] = useState(createEmptyProgress)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      setProgress(loadProgress())
      setReady(true)
    }, 0)
    return () => clearTimeout(timer)
  }, [])
  function update(next: ActiveRecallProgressState) {
    if (!ready) return
    setProgress(next)
    setError(
      saveProgress(next)
        ? ''
        : 'Không lưu được tiến độ trên thiết bị này. Hãy xuất JSON để giữ bản sao.',
    )
  }
  return { progress, update, ready, error }
}
