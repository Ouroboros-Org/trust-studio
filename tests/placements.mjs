import { launch } from './fixture.mjs'
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const { positions } = JSON.parse(readFileSync('src/engine/guide.json'))
const { page, browser, tap, button, errors } = await launch()
mkdirSync('test-results', { recursive: true })
try {
  await page.setViewportSize({ width: 1180, height: 840 })
  await tap('Fitting')
  for (const name of ['Classic Hoop', 'Pavé Hoop', 'Marquise Trio']) {
    const photos = []
    for (const site of Object.keys(positions)) {
      await tap('Place ' + name)
      const entry = await button('Place at ' + site).evaluate((b) => [
        Math.round(parseFloat(b.style.left) * 12),
        Math.round(parseFloat(b.style.top) * 12),
      ])
      await tap('Place at ' + site)
      await button('Adjust ' + name + ' at ' + site).waitFor()
      const photo = await page.locator('.world').evaluate((world, [x, y]) => {
        const [image, ink] = world.querySelectorAll('canvas')
        const c = document.createElement('canvas')
        c.width = c.height = 310
        const ctx = c.getContext('2d')
        const cut = (el) => ctx.drawImage(el, 155 - x, 155 - y)
        cut(ink)
        const pixels = ctx.getImageData(0, 0, 310, 310).data
        const contact = ctx.getImageData(155, 155, 1, 1).data[3]
        ctx.globalCompositeOperation = 'destination-over'
        cut(image)
        return {
          contact,
          src: c.toDataURL('image/jpeg', 0.97),
          count: pixels.reduce((sum, n, i) => sum + Number(i % 4 === 3 && n > 120), 0),
        }
      }, entry)
      assert(photo.count > 300, site)
      if (name.includes('Hoop')) assert(photo.contact > 200, site + ' missed its entry')
      photos.push({ name: site, src: photo.src })
      await tap('Undo')
    }
    const sheet = await page.evaluate(async (rows) => {
      const c = document.createElement('canvas')
      c.width = 4 * 310
      c.height = 3 * 346
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#171715'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.font = '18px system-ui'
      ctx.fillStyle = 'white'
      for (const [i, row] of rows.entries()) {
        const img = new Image()
        img.src = row.src
        await img.decode()
        const x = (i % 4) * 310,
          y = Math.floor(i / 4) * 346
        ctx.fillText(row.name, x + 10, y + 24)
        ctx.drawImage(img, x, y + 36)
      }
      return c.toDataURL('image/jpeg', 0.96).split(',')[1]
    }, photos)
    writeFileSync('test-results/' + name + '.jpg', Buffer.from(sheet, 'base64'))
    console.log(name, photos.length)
  }
  await tap('Place Classic Hoop')
  await tap('Place at Tragus')
  await tap('Left ear')
  await tap('Right ear')
  const tag = button('Adjust Classic Hoop at Tragus')
  assert(await tag.evaluate((b) => parseFloat(b.style.left) > 50))
  await tag.tap()
  await tap('Rotate jewellery')
  await tap('Done')
  const editor = await page.locator('.world').evaluate((world) => {
    const c = document.createElement('canvas')
    c.width = c.height = 1200
    const ctx = c.getContext('2d')
    for (const canvas of world.querySelectorAll('canvas')) ctx.drawImage(canvas, 0, 0)
    return c.toDataURL('image/jpeg', 0.9)
  })
  await tap('Book appointment')
  const preview = await page.getByAltText('Fitting preview').getAttribute('src')
  assert(preview === editor, 'The booking image differs from the mirrored fitting')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
