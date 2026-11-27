import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { gunzipSync } from 'node:zlib'

const UA = { 'User-Agent': 'nihongo-drill-build' }

/** Downloads (once, cached) and parses the latest jmdict-simplified English JSON. */
export async function loadJmdictSource(cacheDir) {
  mkdirSync(cacheDir, { recursive: true })
  const release = await (await fetch('https://api.github.com/repos/scriptin/jmdict-simplified/releases/latest', { headers: UA })).json()
  const asset = release.assets?.find((a) => /^jmdict-eng-\d.*\.json\.tgz$/.test(a.name))
  if (!asset) throw new Error('jmdict-eng asset not found in latest release')
  const tgzPath = join(cacheDir, asset.name)
  if (!existsSync(tgzPath)) {
    console.log(`[jmdict] downloading ${asset.name} (${(asset.size / 1e6).toFixed(1)} MB)…`)
    const res = await fetch(asset.browser_download_url, { headers: UA })
    if (!res.ok) throw new Error(`download failed: ${res.status}`)
    await pipeline(Readable.fromWeb(res.body), createWriteStream(tgzPath))
  }
  return JSON.parse(readSingleJsonFromTgz(tgzPath))
}

/** Minimal tar reader: returns the first .json file in a .tgz archive. */
function readSingleJsonFromTgz(path) {
  const tar = gunzipSync(readFileSync(path))
  let offset = 0
  while (offset + 512 <= tar.length) {
    const field = (a, b) => tar.subarray(offset + a, offset + b).toString('utf8').replace(/\0.*$/s, '')
    const name = field(0, 100)
    if (!name) break
    const size = parseInt(field(124, 136).trim(), 8)
    const start = offset + 512
    if (name.endsWith('.json')) return tar.subarray(start, start + size).toString('utf8')
    offset = start + Math.ceil(size / 512) * 512
  }
  throw new Error('JSON not found in archive')
}
