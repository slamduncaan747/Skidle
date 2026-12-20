// Captures review screenshots of every course: node tools/shots.mjs <outdir>
// Serve the repository root on port 8123 first. Needs Playwright with Chromium.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import { mkdirSync } from 'node:fs'
const out = process.argv[2] || 'shots'
mkdirSync(out, { recursive: true })
const views = [
  ['comet', 0, 1], ['comet', 150], ['comet', 490], ['comet', 650],
  ['comet', 900], ['comet', 1290],
  ['sunridge', 0, 1], ['sunridge', 200], ['sunridge', 470], ['sunridge', 640],
  ['sunridge', 800], ['sunridge', 1090],
]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.error(e.message))
for (const [course, d, intro] of views) {
  await page.goto(`http://localhost:8123/tools/shots.html?course=${course}&d=${d}&intro=${intro ? 1 : 0}`)
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 })
  await page.waitForTimeout(300)
  const file = `${out}/${course}-${String(d).padStart(4, '0')}.png`
  await page.screenshot({ path: file })
  console.log(file)
}
await browser.close()
