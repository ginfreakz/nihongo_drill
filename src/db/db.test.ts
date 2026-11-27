import { describe, expect, it } from 'vitest'
import { BackupError, createBackup, parseBackup, restoreBackup } from '../lib/backup'
import { addToDaily, ensureSettings, updateSettings } from './repo'
import { NihongoDB } from './schema'

let n = 0
const freshDb = () => new NihongoDB(`test-${Date.now()}-${n++}`)

describe('repo', () => {
  it('creates default settings once and keeps user changes', async () => {
    const db = freshDb()
    const s = await ensureSettings(db)
    expect(s.kanaUnlocked).toBe(1)
    await updateSettings({ kanaUnlocked: 4 }, db)
    expect((await ensureSettings(db)).kanaUnlocked).toBe(4)
  })

  it('accumulates daily log values and clamps at zero', async () => {
    const db = freshDb()
    await addToDaily({ kanaSeconds: 30, grammarVideos: 1 }, '2026-11-27', db)
    await addToDaily({ kanaSeconds: 15, grammarVideos: -3 }, '2026-11-27', db)
    const log = await db.daily.get('2026-11-27')
    expect(log?.kanaSeconds).toBe(45)
    expect(log?.grammarVideos).toBe(0)
  })
})

describe('backup', () => {
  it('round-trips all data through JSON', async () => {
    const source = freshDb()
    await ensureSettings(source)
    await updateSettings({ kanaUnlocked: 7, lastBackupAt: 123 }, source)
    await addToDaily({ kanaSeconds: 600 }, '2026-11-27', source)
    await source.kanaStats.put({ id: 'あ', typing: [{ ok: true, ms: 700, t: 1 }], listen: [], typingTotal: 1, typingCorrect: 1, listenTotal: 0, listenCorrect: 0, lastSeen: 1 })

    const json = JSON.stringify(await createBackup(source))

    const target = freshDb()
    await ensureSettings(target)
    await addToDaily({ immersionMinutes: 99 }, '2020-01-01', target)
    await restoreBackup(parseBackup(json), target)

    expect((await target.settings.get('app'))?.kanaUnlocked).toBe(7)
    expect((await target.daily.get('2026-11-27'))?.kanaSeconds).toBe(600)
    expect(await target.daily.get('2020-01-01')).toBeUndefined()
    expect((await target.kanaStats.get('あ'))?.typingCorrect).toBe(1)
  })

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"other","version":1,"data":{}}')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"nihongo-drill","version":99,"data":{}}')).toThrow(BackupError)
  })
})
