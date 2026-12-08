import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SAMPLE_FILES } from './samples'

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
})
