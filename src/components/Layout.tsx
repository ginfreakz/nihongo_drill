import { NavLink, Outlet } from 'react-router-dom'
import { cx } from './ui'

const NAV = [
  { to: '/', label: 'Hari Ini', icon: '今' },
  { to: '/kana', label: 'Kana', icon: 'あ' },
  { to: '/deck', label: 'Kosakata', icon: '語' },
  { to: '/kanji', label: 'Kanji', icon: '漢' },
  { to: '/grammar', label: 'Grammar', icon: '文' },
  { to: '/songs', label: 'Lagu', icon: '♪' },
  { to: '/stats', label: 'Statistik', icon: '📈' },
  { to: '/settings', label: 'Pengaturan', icon: '⚙' },
]

export function Layout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <header className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-baseline gap-2">
          <span className="font-jp text-xl font-bold text-shu-600">日本語ドリル</span>
          <span className="hidden text-xs text-stone-500 lg:inline">Nihongo Drill</span>
        </div>
        <nav className="hidden flex-wrap justify-end gap-0.5 sm:flex">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                cx(
                  'rounded-lg px-2.5 py-1.5 text-sm font-medium',
                  isActive
                    ? 'bg-stone-200 text-stone-900 dark:bg-stone-800 dark:text-white'
                    : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-900',
                )
              }
            >
              {n.to === '/settings' ? <span title="Pengaturan">⚙</span> : n.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="flex-1 px-4 pb-24 sm:pb-8">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-stone-800 dark:bg-stone-950/95">
        <div className="mx-auto flex max-w-3xl">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px]',
                  isActive ? 'text-shu-600' : 'text-stone-500',
                )
              }
            >
              <span className="font-jp text-lg leading-none">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
