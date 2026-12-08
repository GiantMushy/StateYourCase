import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SAMPLE_FILES, loadSamples } from './samples'

describe('recordings', () => {
  it('every recording the deck plays is in public/, as a WAV, and credited', () => {
    const credits = readFileSync(join('public', 'sfx', 'CREDITS.md'), 'utf8')
    for (const file of Object.values(SAMPLE_FILES)) {
      const path = join('public', file)
      expect(existsSync(path), path).toBe(true)
      expect(readFileSync(path).subarray(0, 4).toString('latin1')).toBe('RIFF')
      expect(credits).toContain(file.replace(/^sfx\//, '').replace(/\.wav$/, '').split('/').pop()!)
    }
  })

  afterEach(() => void vi.unstubAllGlobals())

  /** Loads every recording through a fetch answering with `status`, into a context that decodes anything. */
  const loadWith = (status: number) => {
    vi.stubGlobal('fetch', async () => ({ ok: status >= 200 && status < 300, status, arrayBuffer: async () => new ArrayBuffer(8) }))
    return loadSamples({ decodeAudioData: async () => ({}) } as unknown as BaseAudioContext)
  }

  it('loads a recording the iOS app serves with status 0', async () => {
    expect((await loadWith(0)).size).toBe(Object.keys(SAMPLE_FILES).length)
    expect((await loadWith(200)).size).toBe(Object.keys(SAMPLE_FILES).length)
  })

  it('skips a missing recording', async () => {
    expect((await loadWith(404)).size).toBe(0)
  })
})
