'use client'

import { LogOut } from 'lucide-react'
import Link from 'next/link'
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { NotificationBell } from '@/components/spectrumui/notification-bell'
import { Button } from '@/components/ui/button'
import { logOut } from '@/app/login/actions'
import { Brand } from './brand'
import { ThemeToggle } from './theme-toggle'

const LINKS = [['/admin', 'Students'], ['/admin/questions', 'Questions'], ['/admin/settings', 'Settings'], ['/admin/demo', 'Demo']] as const

export function AdminNav({ problems, now }: { problems: number; now: string }) {
  const path = usePathname()
  const router = useRouter()
  // Payments and form answers arrive from other tabs and devices, so show fresh data whenever staff come back to this tab.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh() }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [router])
  return (
    <header className="sticky top-0 z-20 border-b bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
        <Link href="/admin" className="flex h-16 items-center rounded-lg" aria-label="Alcovia, all students"><Brand /></Link>
        <nav aria-label="Main" className="order-last -mx-1 flex w-full gap-1 overflow-x-auto p-1 md:order-none md:w-auto">
          {LINKS.map(([href, label]) => {
            const here = href === '/admin' ? path === href || path.startsWith('/admin/students') : path.startsWith(href)
            return (
              <Link key={href} href={href} aria-current={here ? 'page' : undefined}
                className="flex h-10 items-center rounded-full px-4 text-sm font-medium text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground">
                {label}
              </Link>
            )
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 hidden text-xs text-muted-foreground tabular-nums sm:inline">{now} IST</span>
          <NotificationBell size="sm" count={problems} onClick={() => router.push('/admin#attention')} />
          <ThemeToggle />
          <form action={logOut}><Button type="submit" variant="ghost" size="icon" aria-label="Log out"><LogOut /></Button></form>
        </div>
      </div>
    </header>
  )
}
