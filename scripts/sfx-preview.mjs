// Renders the game's sounds to WAV files for listening (node scripts/sfx-preview.mjs [names…]):
// starts a Vite dev server, opens it in Chrome (Playwright) and renders each scene of
// src/audio/previews.ts offline with the game's own synth code. Output: test-results/sfx/<name>.wav,
// plus all.wav (every scene in a row). Names filter the scenes (substring match).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'test-results', 'sfx')
const only = process.argv.slice(2)

const server = await createServer({ root, server: { port: 5296, strictPort: false, host: '127.0.0.1' }, logLevel: 'warn' })
await server.listen()
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto(url)
  await page.waitForFunction(() => window.__sfx?.PREVIEWS, null, { timeout: 30000 })
  const names = (await page.evaluate(() => Object.keys(window.__sfx.PREVIEWS))).filter((n) => !only.length || only.some((o) => n.includes(o)))
  mkdirSync(out, { recursive: true })
  const all = []
  let t = 0
  for (const name of names) {
    const { title, seconds } = await page.evaluate((n) => window.__sfx.PREVIEWS[n], name)
    const wav = await page.evaluate((n) => {
      const p = window.__sfx.PREVIEWS[n]
      return window.__sfx.renderWavBase64(p.events, p.seconds)
    }, name)
    writeFileSync(join(out, `${name}.wav`), Buffer.from(wav, 'base64'))
    console.log(`${name}.wav  ${seconds}s  ${title}`)
    all.push({ name, t })
    t += seconds + 0.6
  }
  if (!only.length) {
    const wav = await page.evaluate((list) => {
      const events = list.flatMap(({ name, t }) => window.__sfx.PREVIEWS[name].events.map((e) => ({ ...e, at: e.at + t })))
      return window.__sfx.renderWavBase64(events, list.at(-1).t + window.__sfx.PREVIEWS[list.at(-1).name].seconds)
    }, all)
    writeFileSync(join(out, 'all.wav'), Buffer.from(wav, 'base64'))
    console.log(`all.wav  ${t.toFixed(1)}s`)
  }
  console.log(`\nWritten to ${out}`)
} finally {
  await browser.close()
  await server.close()
}
