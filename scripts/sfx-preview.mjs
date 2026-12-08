// Renders the game's sounds to WAV files for listening (node scripts/sfx-preview.mjs [names…]):
// starts a Vite dev server, opens it in Chrome (Playwright) and renders each scene of
// src/audio/previews.ts offline with the game's own synth code. Output: test-results/sfx/<name>.wav,
// plus all.wav (every scene in a row). Names filter the scenes (substring match).
//
// `--log [file]` instead renders a log of sounds played (default test-results/sfx-log.json, which
// `npm run test:e2e` writes): the soundtrack of that playthrough, exactly as it sounded, in
// test-results/sfx/playthrough.wav (at most its first two minutes).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'test-results', 'sfx')
const args = process.argv.slice(2)
const logAt = args.indexOf('--log')
const logFile = logAt >= 0 ? (args[logAt + 1] ?? join(root, 'test-results', 'sfx-log.json')) : null
const only = logAt >= 0 ? [] : args

const server = await createServer({ root, server: { port: 5296, strictPort: false, host: '127.0.0.1' }, logLevel: 'warn' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.__sfx?.PREVIEWS, null, { timeout: 30000 })
  mkdirSync(out, { recursive: true })
  if (logFile) await renderLog(page, logFile)
  else await renderScenes(page)
  console.log(`\nWritten to ${out}`)
} finally {
  await browser.close()
  await server.close()
}

/** A playthrough's sounds (the dev build's sound log) at the times and with the seeds they played. */
async function renderLog(page, file) {
  const log = JSON.parse(readFileSync(file, 'utf8'))
  const t0 = log[0]?.at ?? 0
  const events = log.map((e) => ({ name: e.name, params: e.params, seed: e.seed, at: 0.2 + (e.at - t0) / 1000 })).filter((e) => e.at < 120)
  const seconds = Math.min(122, Math.max(...events.map((e) => e.at)) + 2.5)
  const wav = await page.evaluate(([ev, s]) => window.__sfx.renderWavBase64(ev, s), [events, seconds])
  writeFileSync(join(out, 'playthrough.wav'), Buffer.from(wav, 'base64'))
  console.log(`playthrough.wav  ${seconds.toFixed(1)}s  ${events.length} sounds`)
}

/** Every listening scene (or those named), and all of them in a row. */
async function renderScenes(page) {
  const names = (await page.evaluate(() => Object.keys(window.__sfx.PREVIEWS))).filter((n) => !only.length || only.some((o) => n.includes(o)))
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
  if (only.length) return
  const wav = await page.evaluate((list) => {
    const events = list.flatMap(({ name, t }) => window.__sfx.PREVIEWS[name].events.map((e) => ({ ...e, at: e.at + t })))
    return window.__sfx.renderWavBase64(events, list.at(-1).t + window.__sfx.PREVIEWS[list.at(-1).name].seconds)
  }, all)
  writeFileSync(join(out, 'all.wav'), Buffer.from(wav, 'base64'))
  console.log(`all.wav  ${t.toFixed(1)}s`)
}
