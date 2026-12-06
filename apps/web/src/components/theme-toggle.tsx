'use client'

import { useEffect, useState } from 'react'

export function ThemeToggle() {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    let next = window.matchMedia('(prefers-color-scheme: dark)').matches
    try {
      const saved = localStorage.getItem('pharmacy-theme')
      if (saved) next = saved === 'dark'
    } catch {}
    const timer = setTimeout(() => setDark(next), 0)
    document.documentElement.dataset.theme = next ? 'dark' : 'light'
    return () => clearTimeout(timer)
  }, [])
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-pressed={dark}
      onClick={() => {
        const next = !dark
        setDark(next)
        document.documentElement.dataset.theme = next ? 'dark' : 'light'
        try {
          localStorage.setItem('pharmacy-theme', next ? 'dark' : 'light')
        } catch {}
      }}
    >
      {dark ? 'Chế độ sáng' : 'Chế độ tối'}
    </button>
  )
}
