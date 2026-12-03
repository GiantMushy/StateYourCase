// Android emulator smoke test: the Android counterpart of scripts/ios-smoke.sh.
//
// Builds the screen-tour app (VITE_TOUR=1, see src/dev/tour.ts) as a debug APK, installs it on the
// running emulator (or USB device) and runs the tour once per screen profile (the display's size
// and density, set with `wm`; by default Samsung Galaxy phones and a tablet). For each profile it
// saves to test-results/android-smoke/<profile>/:
//   NN-<screen>-shown.png / -pressed.png   device screenshots (adb screencap: what the panel shows)
//   buttons.json                           every 3D button's box on each screenshot, in device px
//   NN-<motion>.mp4 + NN-<motion>-film.png  each animation, recorded on the device (screenrecord, at
//                                           half size) and cut into frames at 30 fps (decoded in Chrome)
//   sheet.png                               all the screens at a glance
//
//   node scripts/android-smoke.mjs                      default profiles
//   node scripts/android-smoke.mjs galaxy-a05 tab-s9    just these
//   node scripts/android-smoke.mjs --no-build           reuse the last APK
//
// Needs the Android SDK (platform-tools on PATH or in %LOCALAPPDATA%\Android\Sdk) and a booted
// emulator. It ends by putting the normal web build back into android/ and resetting the display.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { _android, chromium } from 'playwright-core'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(ROOT, 'test-results', 'android-smoke')
const PKG = 'com.angrypuffingames.stateyourcase'
const APK = join(ROOT, 'android/app/build/outputs/apk/debug/app-debug.apk')

/** name, width × height px, density (dpi): Samsung's own defaults for each display. */
const PROFILES = {
  'galaxy-s24': [1080, 2340, 450], // 384 × 832 dp at 2.8125
  'galaxy-s24-ultra-wqhd': [1440, 3120, 600], // 384 × 832 dp at 3.75
  'galaxy-a05': [720, 1600, 300], // 384 × 853 dp at 1.875
  'galaxy-z-fold6-cover': [968, 2376, 420], // 369 × 905 dp at 2.625: narrow and tall
  'tab-s9': [1600, 2560, 340], // 753 × 1205 dp at 2.125: tablet, portrait
}

const args = process.argv.slice(2)
const filmsOnly = args.includes('--films-only')
const build = !args.includes('--no-build') && !filmsOnly
const picked = args.filter((a) => !a.startsWith('--'))
const profiles = picked.length ? picked.filter((p) => PROFILES[p] || console.log(`Unknown profile ${p}`)) : Object.keys(PROFILES)

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk')
const adbPath = existsSync(join(sdk, 'platform-tools')) ? join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb'
const adb = (...a) => execFileSync(adbPath, a, { encoding: 'utf8' }).trim()
const adbBuffer = (...a) => execFileSync(adbPath, a, { maxBuffer: 64 << 20 })
const npm = (cmd, env = {}) => {
  const r = spawnSync(cmd, { cwd: ROOT, shell: true, stdio: 'ignore', env: { ...process.env, ...env } })
  if (r.status) throw new Error(`failed: ${cmd}`)
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** The app process whose web view the last profile used. */
let lastPid = -1
/** Local recordings decoded in Chrome: file pages may read their own videos' pixels. */
const CHROME = { channel: 'chrome', args: ['--allow-file-access-from-files'] }

// --films-only: cut the recordings already made into frames and film strips again.
if (filmsOnly) {
  for (const name of profiles) {
    const dir = join(OUT, name)
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.mp4'))) console.log(name, f, await filmStrip(dir, f.slice(0, -4)), 'frames')
  }
  process.exit(0)
}

if (build) {
  console.log('Building the tour app ...')
  npm('npm run build', { VITE_TOUR: '1' })
  npm('npx cap copy android')
  npm('node scripts/gradle.mjs assembleDebug -q')
}

try {
  console.log('Installing ...')
  adb('install', '-r', APK)
  const [device] = await _android.devices()
  if (!device) throw new Error('No emulator or device: start one first')
  const summary = []
  for (const name of profiles) summary.push(await runProfile(device, name, PROFILES[name]))
  writeFileSync(join(OUT, 'summary.txt'), summary.join('\n') + '\n')
  console.log(summary.join('\n'))
  await device.close()
} finally {
  adb('shell', 'wm', 'size', 'reset')
  adb('shell', 'wm', 'density', 'reset')
  if (build) {
    console.log('Restoring the normal web build in android/ ...')
    npm('npm run build')
    npm('npx cap copy android')
  }
}

async function runProfile(device, name, [w, h, dpi]) {
  const dir = join(OUT, name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  adb('shell', 'wm', 'size', `${w}x${h}`)
  adb('shell', 'wm', 'density', String(dpi))
  adb('shell', 'am', 'force-stop', PKG)
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
  // The new launch's web view: the previous profile's (a dead process) can still be listed, and
  // talking to it would hang.
  const fresh = (v) => v.pkg() === PKG && v.pid() !== lastPid
  const webview = device.webViews().find(fresh) ?? (await device.waitForEvent('webview', { predicate: fresh, timeout: 60000 }))
  lastPid = webview.pid()
  const page = await webview.page()

  const shots = []
  const buttons = {}
  const films = []
  let recorder = null
  // Half the panel size, even numbers: the encoder can't take the larger panels whole.
  const half = (v) => Math.round(v / 4) * 2

  // Markers are handled one at a time: a screenshot takes ~0.5 s, and the tour waits 0.9 s.
  let queue = Promise.resolve()
  let done
  const finished = new Promise((r) => (done = r))
  page.on('console', (msg) => {
    const m = msg.text().match(/\[tour\] (\d+) ([a-z-]+) (shown|pressed|ready|moving|moved)/)
    if (msg.text().includes('[tour] done')) queue = queue.then(done)
    if (!m) return
    const [, step, screen, what] = m
    const tag = `${step.padStart(2, '0')}-${screen}`
    queue = queue.then(async () => {
      if (what === 'shown' || what === 'pressed') {
        const file = `${tag}-${what}.png`
        writeFileSync(join(dir, file), adbBuffer('exec-out', 'screencap', '-p'))
        shots.push(file)
        buttons[file] = await page.evaluate(() => {
          const dpr = devicePixelRatio
          return [...document.querySelectorAll('[data-button3d]')].map((b) => {
            const r = b.getBoundingClientRect()
            return { label: b.textContent?.trim(), x: r.x * dpr, y: r.y * dpr, w: r.width * dpr, h: r.height * dpr }
          })
        })
      } else if (what === 'ready') {
        // The tour waits 1.5 s before the animation: time for the recorder to start.
        const proc = spawn(adbPath, ['shell', 'screenrecord', '--bit-rate', '12000000', '--size', `${half(w)}x${half(h)}`, '/sdcard/tour-motion.mp4'])
        recorder = { tag, exited: new Promise((r) => proc.on('exit', r)) }
      } else if (what === 'moved' && recorder) {
        await wait(400)
        adb('shell', 'pkill', '-INT', 'screenrecord')
        await recorder.exited
        await wait(500)
        adb('pull', '/sdcard/tour-motion.mp4', join(dir, `${recorder.tag}.mp4`))
        films.push(recorder.tag)
        recorder = null
      }
    })
  })

  // Start the tour again from its first step, now that everything is listening.
  await page.evaluate(() => {
    sessionStorage.removeItem('tourStep')
    location.reload()
  })
  const ok = await Promise.race([finished.then(() => true), wait(10 * 60 * 1000).then(() => false)])
  await queue
  adb('shell', 'am', 'force-stop', PKG)

  writeFileSync(join(dir, 'buttons.json'), JSON.stringify(buttons, null, 1))
  let frameCount = 0
  for (const tag of films) frameCount += await filmStrip(dir, tag)
  const stills = shots.filter((f) => f.endsWith('-shown.png'))
  await sheet(join(dir, 'sheet.png'), stills.map((f) => ({ src: `data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}`, label: f.replace('.png', '') })), 240, 8)
  return `${name} (${w}x${h} @${dpi}dpi): ${shots.length} screenshots, ${films.length} animations (${frameCount} frames)${ok ? '' : ', TIMED OUT'}`
}

/**
 * Cuts a recording into frames at 30 fps (Chrome decodes the video), trims the still lead-in and
 * tail (only the backdrop's slow spin changes there), saves the frames and a film strip.
 */
async function filmStrip(dir, tag) {
  const html = join(dir, `${tag}.html`)
  writeFileSync(html, `<video src="${tag}.mp4" muted preload="auto"></video>`)
  const browser = await chromium.launch(CHROME)
  const page = await browser.newPage()
  await page.goto(pathToFileURL(html).href)
  const frames = await page.evaluate(async ({ fps, width }) => {
    const v = document.querySelector('video')
    if (v.readyState < 1) await new Promise((r) => (v.onloadedmetadata = r))
    const c = Object.assign(document.createElement('canvas'), { width, height: Math.round((v.videoHeight * width) / v.videoWidth) })
    const g = c.getContext('2d')
    const small = Object.assign(document.createElement('canvas'), { width: 40, height: Math.round((v.videoHeight * 40) / v.videoWidth) })
    const sg = small.getContext('2d', { willReadFrequently: true })
    const out = []
    let prev = null
    for (let t = 0; t < v.duration; t += 1 / fps) {
      v.currentTime = t
      await new Promise((r) => (v.onseeked = r))
      g.drawImage(v, 0, 0, c.width, c.height)
      sg.drawImage(v, 0, 0, small.width, small.height)
      const px = sg.getImageData(0, 0, small.width, small.height).data
      let diff = 0
      if (prev) for (let i = 0; i < px.length; i += 4) diff += Math.abs(px[i] - prev[i]) + Math.abs(px[i + 1] - prev[i + 1]) + Math.abs(px[i + 2] - prev[i + 2])
      prev = px
      out.push({ t, change: diff / (px.length * 0.75), data: c.toDataURL('image/jpeg', 0.85) })
    }
    return out
  }, { fps: 30, width: 270 })
  await browser.close()
  rmSync(html)
  const moving = frames.map((f, i) => (f.change > 1.2 ? i : -1)).filter((i) => i >= 0)
  const from = Math.max(0, (moving[0] ?? 0) - 2)
  const to = Math.min(frames.length, (moving.at(-1) ?? frames.length) + 3)
  const kept = frames.slice(from, to)
  mkdirSync(join(dir, tag), { recursive: true })
  kept.forEach((f, i) => writeFileSync(join(dir, tag, `${String(i).padStart(3, '0')}.jpg`), Buffer.from(f.data.split(',')[1], 'base64')))
  await sheet(join(dir, `${tag}-film.png`), kept.map((f) => ({ src: f.data, label: `${Math.round((f.t - kept[0].t) * 1000)} ms` })), 150, 10, 60)
  return kept.length
}

/** Lays images out in a grid with captions; `limit` keeps an even selection of at most that many. */
async function sheet(file, items, width, cols, limit = Infinity) {
  if (!items.length) return
  const pick = items.length <= limit ? items : Array.from({ length: limit }, (_, i) => items[Math.round((i * (items.length - 1)) / (limit - 1))])
  const browser = await chromium.launch(CHROME)
  const page = await browser.newPage({ viewport: { width: cols * (width + 8) + 8, height: 400 } })
  await page.setContent(
    `<body style="margin:0;padding:4px;background:#222;font:12px sans-serif;color:#ddd;display:flex;flex-wrap:wrap">${pick
      .map((it) => `<div style="margin:4px;width:${width}px"><img src="${it.src}" style="width:${width}px;display:block"><div>${it.label}</div></div>`)
      .join('')}</body>`,
  )
  await page.waitForTimeout(300)
  await page.screenshot({ path: file, fullPage: true })
  await browser.close()
}
