import { createHashRouter } from 'react-router-dom'
import { Layout } from './components/Layout'
import { KanaDrillPage } from './features/kana/KanaDrillPage'
import { KanaPage } from './features/kana/KanaPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { TodayPage } from './features/today/TodayPage'

// Songs and the SRS pages are loaded on demand to keep the first load small.
const songs = () => import('./features/songs')
const review = () => import('./features/review')

// Hash routing keeps deep links working on static hosting (GitHub Pages / Netlify) without rewrites.
export const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <TodayPage /> },
      { path: '/kana', element: <KanaPage /> },
      { path: '/deck', lazy: () => review().then((m) => ({ Component: m.DeckPage })) },
      { path: '/kanji', lazy: () => review().then((m) => ({ Component: m.KanjiPage })) },
      { path: '/grammar', lazy: () => import('./features/grammar/GrammarPage').then((m) => ({ Component: m.GrammarPage })) },
      { path: '/stats', lazy: () => import('./features/stats/StatsPage').then((m) => ({ Component: m.StatsPage })) },
      { path: '/songs', lazy: () => songs().then((m) => ({ Component: m.SongsPage })) },
      { path: '/songs/new', lazy: () => songs().then((m) => ({ Component: m.SongEditPage })) },
      { path: '/songs/:id', lazy: () => songs().then((m) => ({ Component: m.SongDetailPage })) },
      { path: '/songs/:id/edit', lazy: () => songs().then((m) => ({ Component: m.SongEditPage })) },
      { path: '/settings', element: <SettingsPage /> },
    ],
  },
  // Full-screen practice sessions (no navigation bar)
  { path: '/kana/drill', element: <KanaDrillPage /> },
  { path: '/review', lazy: () => review().then((m) => ({ Component: m.ReviewPage })) },
  { path: '/deck/listen', lazy: () => review().then((m) => ({ Component: m.ListenDrillPage })) },
  { path: '/songs/:id/drill', lazy: () => songs().then((m) => ({ Component: m.SongDrillPage })) },
])
