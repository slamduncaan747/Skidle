// Headless Chromium for rendering. Prefers a local `playwright` install and
// falls back to a global one. WebGL runs on SwiftShader (CPU), so no GPU is
// needed on CI runners.
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../../server/dev.mjs'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {}
  try {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
    return createRequire(path.join(globalRoot, 'noop.js'))('playwright')
  } catch {
    throw new Error('Playwright not found. Run: npm install playwright && npx playwright install chromium')
  }
}

// Opens a repo page in a fresh browser. Returns { page, errors, close }.
export async function openPage(route, { width, height, scale = 2 }) {
  const server = await serve(0, ROOT, { quiet: true })
  const { chromium } = await loadPlaywright()
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(`http://127.0.0.1:${server.address().port}/${route}`)
  return {
    page,
    errors,
    async close() {
      await browser.close()
      server.close()
    },
  }
}
