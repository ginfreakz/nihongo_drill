import { ensureSettings } from '../db/repo'
import { ALL_TABLES, db as defaultDb, type NihongoDB, type TableName } from '../db/schema'

export const BACKUP_APP_ID = 'nihongo-drill'
export const BACKUP_VERSION = 1

export interface BackupFile {
  app: typeof BACKUP_APP_ID
  version: number
  exportedAt: string
  data: Record<TableName, unknown[]>
}

export async function createBackup(database: NihongoDB = defaultDb): Promise<BackupFile> {
  const data = {} as Record<TableName, unknown[]>
  await database.transaction('r', ALL_TABLES.map((t) => database.table(t)), async () => {
    for (const t of ALL_TABLES) data[t] = await database.table(t).toArray()
  })
  return { app: BACKUP_APP_ID, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data }
}

export class BackupError extends Error {}

export function parseBackup(text: string): BackupFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new BackupError('File bukan JSON yang valid.')
  }
  const file = parsed as Partial<BackupFile>
  if (!file || file.app !== BACKUP_APP_ID || typeof file.data !== 'object' || file.data === null) {
    throw new BackupError('File ini bukan backup Nihongo Drill.')
  }
  if (typeof file.version !== 'number' || file.version > BACKUP_VERSION) {
    throw new BackupError('Versi backup lebih baru dari aplikasi ini. Perbarui aplikasinya dulu.')
  }
  for (const t of ALL_TABLES) {
    const rows = (file.data as Record<string, unknown>)[t]
    if (rows !== undefined && !Array.isArray(rows)) throw new BackupError(`Data "${t}" rusak.`)
  }
  return file as BackupFile
}

/** Replaces ALL local data with the backup's contents. */
export async function restoreBackup(file: BackupFile, database: NihongoDB = defaultDb): Promise<void> {
  await database.transaction('rw', ALL_TABLES.map((t) => database.table(t)), async () => {
    for (const t of ALL_TABLES) {
      const table = database.table(t)
      await table.clear()
      const rows = file.data[t] ?? []
      if (rows.length) await table.bulkPut(rows)
    }
  })
  // Older backups may lack settings added in later versions.
  await ensureSettings(database)
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
