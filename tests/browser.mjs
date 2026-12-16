import assert from 'node:assert/strict'
import fs from 'node:fs'
import { launch } from './fixture.mjs'
fs.mkdirSync('test-results', { recursive: true })
const engine = process.env.WEBKIT ? 'webkit' : 'chromium'
const { browser, page, errors, button, tap, shot } = await launch(engine)
const label = (name) => page.getByLabel(name, { exact: true })
const expectVisible = (text) => page.getByText(text, { exact: true }).waitFor({ timeout: 45000 })
const resize = (width, height) => page.setViewportSize({ width, height })
const dialog = page.getByRole('dialog')
const ready = () => page.locator('.world').waitFor()
const capture = async (name) => shot(engine + '-' + name)
const requests = []
page.on('request', (req) => requests.push(req.url()))
async function twist(x, y) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type, ...pairs) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pairs.map(([x, y], id) => ({ x, y, id })),
    })
  await send('touchStart', [x - 50, y], [x + 50, y])
  await send('touchMove', [x - 60, y - 10], [x + 60, y + 10])
  await send('touchEnd')
  await cdp.detach()
}
try {
  await page.locator('.today').waitFor()
  await capture('home')
  await tap('Try Classic Hoop')
  await tap('Place at Tragus')
  await button('Adjust Classic Hoop at Tragus').waitFor()
  await capture('tragus')
  await page.goBack()
  await tap('Continue fitting')
  await button('Adjust Classic Hoop at Tragus').waitFor()
  await tap('New fitting')
  await tap('Try sample ear')
  await ready()
  if (engine === 'chromium') {
    await twist(170, 220)
    await tap('Reset zoom')
  }
  const panel = page.locator('.stage')
  const boxBefore = await panel.boundingBox()
  const lobe = button('Adjust Diamond Stud at Lobe')
  const marker = await lobe.locator('span').boundingBox()
  const origin = await lobe.boundingBox()
  await page.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2)
  await page.mouse.down()
  await page.mouse.move(marker.x + marker.width / 2 - 9, marker.y + marker.height / 2 + 6, { steps: 5 })
  await page.mouse.up()
  await page.waitForFunction(
    (x) =>
      Math.abs(
        document.querySelector('[aria-label="Adjust Diamond Stud at Lobe"]').getBoundingClientRect().x -
          x,
      ) < 1,
    origin.x - 9,
  )
  assert.equal(await page.evaluate(() => window.scrollY + window.scrollX), 0)
  await tap('Undo')
  await tap('Adjust Diamond Stud at Lobe')
  assert.deepEqual(await panel.boundingBox(), boxBefore)
  const handle = await button('Rotate jewellery').boundingBox()
  const pivot = await lobe.boundingBox()
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(pivot.x + pivot.width / 2 - 36, pivot.y + pivot.height / 2 + 44, { steps: 6 })
  await page.mouse.up()
  assert(Math.abs(Number(await label('Rotation').inputValue()) - 90) < 3)
  await tap('Reset fit')
  await capture('edit')
  if (engine === 'chromium') {
    await twist(180, 200)
    assert.equal(await label('Rotation').inputValue(), '9')
    assert.equal(await label('Preview scale').inputValue(), '102')
    await expectVisible('· 5 mm')
  }
  await tap('Move left')
  await tap('Silver')
  await tap('Done')
  await tap('Undo')
  await tap('Redo')
  await tap('Save Classic Hoop')
  await tap('Saved jewellery')
  assert.equal(await page.locator('.product').count(), 1)
  await tap('All')
  await tap('Place Celestial Star')
  await tap('Place at Conch')
  await button('Adjust Celestial Star at Conch').waitFor()
  await page.reload()
  await tap('2D map')
  await tap('Place at Lobe')
  await tap('Place at Conch')
  assert.equal(await page.locator('.occupied').count(), 2)
  await capture('map')
  await tap('Book appointment')
  await tap('Next week')
  await tap('60')
  await tap('10:00')
  await label('Client name').fill('Demo person')
  await label('Phone or email').fill('test@example.com')
  await label('Private notes').fill('not part of the confirmation')
  await capture('booking')
  await tap('Confirm booking')
  await dialog.waitFor()
  await capture('booked')
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }),
  )
  await tap('Share appointment & photo')
  const text = await label('Appointment message').inputValue()
  assert(text.includes('Conch') && !text.includes('not part'))
  const dl = page.waitForEvent('download')
  await tap('Add to calendar')
  const data = fs.readFileSync(await (await dl).path(), 'utf8')
  assert(data.includes('BEGIN:VEVENT') && !data.includes('Demo person'))
  await tap('Close')
  await page.locator('.entry').first().waitFor()
  await page.reload()
  await tap('Today')
  await page.locator('.visit').first().tap()
  await tap('Close')
  await tap('Clients')
  await label('Search clients').fill('test@')
  await page.locator('.person').first().tap()
  await tap('New fitting')
  await tap('Use 2D map')
  await tap('Place at Helix')
  await tap('Book appointment')
  assert.equal(await label('Client name').inputValue(), 'Demo person')
  assert.equal(await label('Phone or email').inputValue(), 'test@example.com')
  assert.equal(await label('Private notes').inputValue(), '')
  await tap('Clients')
  await page.locator('.person').first().tap()
  await page.locator('.entry').first().tap()
  await tap('Edit or reschedule')
  await tap('11:00')
  await tap('Save changes')
  await dialog.waitFor()
  await tap('Close')
  await page.locator('.entry').getByText(/11:00/).waitFor()
  await page.locator('.entry').first().tap()
  await tap('Delete appointment')
  await tap('Delete booking')
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.entry').waitFor({ state: 'detached' })
  await page.getByText('Clients appear here after their first booking.').waitFor()
  assert(!requests.some((r) => r.endsWith('ear.onnx')))
  console.log(
    'Fitting, marks, booking, local storage, share fallback, ICS, rescheduling and deletion passed',
  )
  await tap('Fitting')
  await tap('New fitting')
  await tap('Try sample ear')
  await page.evaluate(
    async (src) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1200
      const c = canvas.getContext('2d')
      window.ear = false
      window.shift = 0
      window.streams = []
      let tick = 0
      setInterval(() => {
        c.fillStyle = '#000'
        c.fillRect(0, 0, 1200, 1200)
        if (window.ear) c.drawImage(img, window.shift + Math.sin(++tick / 3) * 4, 0)
      }, 65)
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => {
            const stream = canvas.captureStream(15)
            window.streams.push(stream)
            return stream
          },
        },
      })
    },
    'data:image/webp;base64,' + fs.readFileSync('src/engine/assets/ear.webp').toString('base64'),
  )
  await tap('Scan ear')
  await expectVisible('Add more light')
  await page.waitForTimeout(1400)
  assert.equal(await page.locator('progress').getAttribute('value'), '0')
  await page.evaluate(() => {
    window.ear = true
  })
  await page.waitForFunction(() => document.querySelector('progress')?.value >= 2)
  await capture('scan')
  await button('Take photo').waitFor({ timeout: 50000 })
  await capture('ready')
  await page.evaluate(() => {
    window.shift = 55
  })
  await page.waitForTimeout(180)
  await tap('Take photo')
  await expectVisible('Scan fitted')
  assert(await page.evaluate(() => window.streams.every((s) => !s.active)))
  await capture('matched')
  await tap('Use photo')
  await button('Adjust photo').waitFor()
  assert.equal(requests.filter((r) => r.endsWith('/ear.onnx')).length, 1)
  const left = await button('Place at Lobe').evaluate((el) => parseFloat(el.style.left))
  assert(left > 43)
  await tap('Place Marquise Trio')
  await tap('Place at Lobe')
  await tap('Adjust photo')
  const box = await page.locator('.finder canvas').boundingBox()
  if (engine === 'chromium') {
    await twist(box.x + box.width / 2, box.y + box.height / 2)
    await expectVisible('9°')
  } else await tap('Zoom in')
  await capture('adjust')
  for (const [w, h] of [
    [320, 568],
    [667, 375],
    [844, 390],
    [820, 1180],
    [1024, 768],
  ]) {
    await resize(w, h)
    await page.waitForTimeout(150)
    const r = await button('Apply changes').boundingBox()
    assert(r.y + r.height <= h + 1 && r.x + r.width <= w + 1, JSON.stringify({ w, h, r }))
  }
  await resize(390, 844)
  await tap('Apply changes')
  await dialog.waitFor({ state: 'hidden', timeout: 45000 })
  await tap('Undo')
  await tap('Redo')
  await tap('Adjust photo')
  assert(Number(await label('Photo zoom').inputValue()) > 1)
  await tap('Cancel')
  await tap('Scan ear')
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0)
  await tap('Switch camera')
  await page.waitForFunction(() => window.streams.length === 3)
  await tap('Close')
  assert(await page.evaluate(() => window.streams.every((s) => !s.active)))
  assert.equal(await page.locator('input[capture]').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Camera, scan, independent photo fit, adjustments, gesture controls, history and camera cleanup passed',
  )
} catch (error) {
  console.error(errors)
  await capture('failed')
  throw error
} finally {
  await browser.close()
}
