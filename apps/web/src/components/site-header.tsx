'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { getCsrfToken } from 'next-auth/react'
import { useState } from 'react'
import { ThemeToggle } from './theme-toggle'

export interface SiteHeaderProps {
  member: { name: string; role: 'admin' | 'learner' }
  canSignOut: boolean
  onBrandClick?: () => void
}

export function SiteHeader({
  member,
  canSignOut,
  onBrandClick,
}: SiteHeaderProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function logout() {
    setBusy(true)
    setError('')
    try {
      const csrfToken = await getCsrfToken()
      if (!csrfToken) throw new Error('Không thể đăng xuất. Vui lòng thử lại.')
      const response = await fetch('/api/auth/signout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          csrfToken,
          callbackUrl: '/login',
          json: 'true',
        }),
      })
      if (!response.ok)
        throw new Error('Chưa thể thu hồi phiên. Vui lòng thử đăng xuất lại.')
      const payload = await response.json()
      const target = new URL(payload.url ?? '', location.origin)
      if (
        target.origin !== location.origin ||
        target.pathname !== '/login' ||
        target.search ||
        target.hash
      )
        throw new Error('Không thể đăng xuất. Vui lòng thử lại.')
      router.replace('/login')
      router.refresh()
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const links = [
    ['/', 'Luyện tập'],
    ['/study', 'Thi thử · Thống kê · Ôn tập'],
    ['/written', 'Đề tự luận'],
    ['/active-recall', 'Active Recall VSKS'],
    ...(member.role === 'admin' ? [['/admin', 'Quản trị']] : []),
  ]
  return (
    <>
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>
      <header className="site-header">
        <Link
          className="brand"
          href="/"
          onClick={onBrandClick}
          aria-label="Pharmacy Study — trang chủ"
        >
          <span className="brand-symbol">P</span>Pharmacy<span>Study</span>
        </Link>
        <nav className="site-nav" aria-label="Điều hướng chính">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href!}
              onClick={href === '/' ? onBrandClick : undefined}
              aria-current={
                (href === '/' ? pathname === '/' : pathname.startsWith(href!))
                  ? 'page'
                  : undefined
              }
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="account">
          <ThemeToggle />
          <span title={member.name}>{member.name}</span>
          {canSignOut ? (
            <button disabled={busy} onClick={() => void logout()}>
              Đăng xuất
            </button>
          ) : (
            <span className="local-badge">Bộ luyện mẫu</span>
          )}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </header>
    </>
  )
}
