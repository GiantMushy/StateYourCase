// Crops each SVG's viewBox to its ink (rendered at 40 px per unit, so to 1/40 unit, rounded outward).
// Usage: node crop.mjs <dir of chamber-*.svg>

import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { chromium } from '@playwright/test'
const dir = process.argv[2]
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const f of readdirSync(dir).filter((f) => f.endsWith('.svg'))) {
  // (any width/height on the root are replaced: the crop sets them to the new viewBox's size)
  const svg = readFileSync(`${dir}/${f}`, 'utf8').replace(/^(<svg[^>]*?) width="[^"]*" height="[^"]*"/, '$1')
  const [x, y, w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)
  const S = 40
  const box = await page.evaluate(async ({ svg, w, h, S }) => {
    const W = Math.ceil(w * S), H = Math.ceil(h * S)
    const src = svg.replace('<svg ', `<svg width="${W}" height="${H}" `)
    const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(src)))
    await img.decode()
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, W, H)
    const a = ctx.getImageData(0, 0, W, H).data
    let x0 = W, y0 = H, x1 = -1, y1 = -1
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (a[(yy * W + xx) * 4 + 3] > 8) {
      if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy
    }
    return [x0, y0, x1 + 1, y1 + 1].map((v, i) => v * (i % 2 ? h / H : w / W))
  }, { svg, w, h, S })
  const r = (v) => +v.toFixed(3)
  const nb = [r(x + box[0]), r(y + box[1]), r(box[2] - box[0]), r(box[3] - box[1])]
  writeFileSync(`${dir}/${f}`, svg.replace(/viewBox="[^"]+"/, `viewBox="${nb.join(' ')}" width="${nb[2]}" height="${nb[3]}"`))
  console.log(f.padEnd(28), nb.join(' '))
}
await browser.close()
