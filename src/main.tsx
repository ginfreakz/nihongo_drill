import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { ensureSettings } from './db/repo'
import { router } from './router'

async function start() {
  await ensureSettings()
  // Ask the browser not to evict our IndexedDB data under storage pressure.
  void navigator.storage?.persist?.()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
}

void start()
