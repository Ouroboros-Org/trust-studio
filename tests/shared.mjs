import { build } from 'vite'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import { launch } from './fixture.mjs'
import { handle, digest } from '../server/studio.ts'

process.env.VITE_STUDIO_MODE = 'shared'
const dir = 'test-results/shared'
await build({ logLevel: 'error', build: { outDir: dir } })
const db = await PGlite.create({ extensions: { btree_gist } })
await db.exec(readFileSync('server/schema.sql', 'utf8'))
const key = randomBytes(32).toString('hex')
const other = randomBytes(32).toString('hex')
const accounts = { [digest(key)]: 'one', [digest(other)]: 'two' }
const query = async (sql, params) => (await db.query(sql, params)).rows
const api = (req) => handle(req, query, accounts, 'Europe/Berlin')
const { browser, page, errors, tap } = await launch('chromium', dir, api)
const login = async (secret) => {
  await page.getByLabel('Staff key').fill(secret)
  await tap('Sign in')
  await page.locator('.top').waitFor()
}
try {
  await login(key)
  await tap('New fitting')
  await tap('Try sample ear')
  await tap('Book appointment')
  await tap('Next week')
  await tap('10:00')
  await page.getByLabel('Client name').fill('Studio one')
  await tap('Confirm booking')
  await page.getByRole('dialog', { name: 'Appointment booked' }).waitFor()
  await tap('Close')
  await page.reload()
  await tap('Clients')
  await page.locator('.person').first().tap()
  await page.locator('.entry').first().tap()
  await page.getByRole('img', { name: 'Booked fitting' }).waitFor()
  await tap('Close')
  await tap('Studio account')
  await tap('Sign out')
  await login(other)
  await tap('Clients')
  await page.getByText('Clients appear here after their first booking.').waitFor()
  assert.equal(await page.locator('.entry').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Shared studio login, saving a preview, session persistence, logout and studio separation passed',
  )
} catch (error) {
  console.error(errors)
  await page.screenshot({ path: 'test-results/shared-failure.jpg' })
  throw error
} finally {
  await browser.close()
  await db.close()
}
