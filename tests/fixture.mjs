import { chromium, webkit } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
export async function launch(engine = 'chromium', directory = 'dist', api) {
  const browser =
    engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ channel: process.env.CHROME ? 'chrome' : undefined })
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  })
  const headers = Object.fromEntries(
    JSON.parse(fs.readFileSync('vercel.json')).headers[0].headers.map(({ key, value }) => [key, value]),
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !(api && m.text().includes('401'))) errors.push(m.text().slice(0, 200))
  })
  const base = 'https://studio.test/'
  await page.route('**/*', async (r) => {
    if (!r.request().url().startsWith(base)) {
      errors.push('Unexpected request')
      return r.abort()
    }
    if (api && r.request().url() === base + 'api/studio') {
      const req = r.request()
      const response = await api(
        new Request(req.url(), {
          method: req.method(),
          headers: await req.allHeaders(),
          body: req.postData(),
        }),
      )
      return r.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      })
    }
    const file = path.resolve(directory, new URL(r.request().url()).pathname.slice(1) || 'index.html')
    if (!file.startsWith(path.resolve(directory) + path.sep)) return r.abort()
    return r.fulfill({ path: file, headers })
  })
  await page.goto(base)
  page.setDefaultTimeout(7500)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const tap = async (name) => button(name).tap()
  const shot = async (label) => {
    await page.waitForTimeout(170)
    await page.screenshot({ path: 'test-results/' + label + '.jpg', quality: 92 })
  }
  return { browser, page, errors, button, tap, shot }
}
if (path.basename(process.argv[1]) === 'fixture.mjs') {
  fs.mkdirSync('test-results', { recursive: true })
  const { browser, page, errors, shot } = await launch()
  try {
    for (const [width, height] of [
      [390, 844],
      [820, 1180],
      [1024, 768],
      [1440, 900],
      [320, 568],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      await shot('studio-' + width)
    }
    console.log(errors)
  } finally {
    await browser.close()
  }
}
