import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Noto_Sans, Plus_Jakarta_Sans } from 'next/font/google'
import { currentActor } from '../server/auth/actor'
import './globals.css'
import 'katex/dist/katex.min.css'
import './recall-theme.css'
import './landing.css'
export const dynamic = 'force-dynamic'

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-heading',
  display: 'swap',
})

const notoSans = Noto_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Pharmacy Study',
  description: 'Dự án web ôn thi cho 5 môn Dược.',
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode
}) {
  const showDevTools =
    process.env.NODE_ENV === 'development' &&
    (await currentActor())?.role === 'admin'
  return (
    <html
      lang="vi"
      data-scroll-behavior="smooth"
      className={`${plusJakartaSans.variable} ${notoSans.variable}`}
    >
      {/* Grammarly adds body attributes before hydration; limit the exception to this element. */}
      <body
        data-devtools={showDevTools ? 'admin' : undefined}
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  )
}
