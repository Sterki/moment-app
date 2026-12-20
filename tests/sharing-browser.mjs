// Uses an external Playwright installation; defaults to the existing Chrome executable.
// BROWSER=webkit optionally uses WebKit when already available.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join, extname } from 'node:path'
const { webkit, chromium, devices } = await import(
  process.env.PLAYWRIGHT_MODULE || 'playwright'
)
const browserName = process.env.BROWSER || 'chromium'
const browser = browserName === 'webkit' ? webkit : chromium
const root = await mkdtemp(join(tmpdir(), 'moment-sharing-'))
const server = createServer(async (req, res) => {
  try {
    const file = resolve(
      '.output/public',
      '.' +
        new URL(req.url, 'http://localhost').pathname.replace(
          /\/$/,
          '/index.html',
        ),
    )
    res.setHeader(
      'Content-Type',
      {
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.html': 'text/html',
        '.svg': 'image/svg+xml',
      }[extname(file)] || 'application/octet-stream',
    )
    res.end(await readFile(file))
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((r) => server.listen(0, '0.0.0.0', r))
const url = `http://127.0.0.1:${server.address().port}/`
let context
async function open(name, legacy, target = url, android = false) {
  context = await browser.launchPersistentContext(join(root, name), {
    ...devices['iPhone 13'],
    ...(android
      ? {
          userAgent:
            'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        }
      : {}),
    headless: true,
    reducedMotion: 'reduce',
    ...(browserName === 'chromium'
      ? {
          executablePath:
            process.env.CHROME_EXECUTABLE || '/usr/bin/google-chrome',
          args: ['--no-sandbox', '--disable-dev-shm-usage'],
        }
      : {}),
    ...(browserName === 'webkit' && process.env.WEBKIT_EXECUTABLE
      ? { executablePath: process.env.WEBKIT_EXECUTABLE }
      : {}),
  })
  if (legacy)
    await context.addInitScript((data) => {
      for (const [key, value] of Object.entries(data))
        localStorage.setItem(key, value)
    }, legacy)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto(target)
  return page
}
const ready = (page) =>
  page.waitForFunction(
    () =>
      document.querySelector('.intro .primary') &&
      !document.querySelector('.intro .primary').disabled,
  )
const read = (page, store) =>
  page.evaluate(
    (store) =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open('moment', 1)
        r.onsuccess = () => {
          const db = r.result
          const tx = db.transaction(store)
          const q = tx.objectStore(store).getAll()
          tx.oncomplete = () => {
            resolve(q.result)
            db.close()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
    store,
  )

async function importReady(page) {
  await ready(page)
  await page
    .getByRole('button', { name: 'Importar evento', exact: true })
    .waitFor()
  await page.waitForFunction(
    () =>
      ![...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes('Importar evento'),
      ).disabled,
  )
}
try {
  let page = await open('sender')
  await importReady(page)
  const before = await read(page, 'events')
  await page
    .locator('.event-card')
    .first()
    .getByRole('button', { name: 'Compartir evento', exact: true })
    .click()
  await page.getByRole('button', { name: 'Copiar enlace', exact: true }).click()
  const link = await page.locator('.transfer-field textarea').inputValue()
  assert.ok(link.includes('#evento='))
  assert.equal(
    JSON.parse(new URLSearchParams(new URL(link).hash.slice(1)).get('evento'))
      .note,
    '',
  )
  await page.getByLabel('Incluir la nota del evento').check()
  await page.evaluate(() => {
    window.shared = undefined
    navigator.share = async (data) => {
      window.shared = data
    }
  })
  await page
    .locator('.transfer-modal')
    .getByRole('button', { name: 'Compartir evento', exact: true })
    .click()
  await page.waitForFunction(() => !!window.shared)
  const withNote = await page.evaluate(() => window.shared.url)
  const payload = JSON.parse(
    new URLSearchParams(new URL(withNote).hash.slice(1)).get('evento'),
  )
  assert.equal(
    payload.title,
    before.find((e) => e.title === payload.title).title,
  )
  assert.equal(payload.note, before.find((e) => e.title === payload.title).note)
  await page
    .getByRole('button', { name: 'Cerrar compartir e importar' })
    .click()
  assert.deepEqual(await read(page, 'events'), before)
  await context.close()
  console.log(
    'OK browser: native share, optional note, copy fallback and sender unchanged',
  )

  page = await open('recipient', undefined, withNote)
  await importReady(page)
  await page.locator('.transfer-preview').waitFor()
  // Defaults can contain a matching sample event: remove only the recipient test data.
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open('moment', 1)
        r.onsuccess = () => {
          const db = r.result
          const tx = db.transaction('events', 'readwrite')
          tx.objectStore('events').clear()
          tx.oncomplete = () => {
            db.close()
            window.dispatchEvent(new Event('moment-data-change'))
            resolve()
          }
          tx.onabort = reject
        }
      }),
  )
  await page.waitForFunction(
    () => !document.querySelector('.transfer-preview button').disabled,
  )
  await page.evaluate(() => {
    window.originalPut = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = window.originalPut.apply(this, args)
      if (this.name === 'events')
        request.addEventListener('success', () => this.transaction.abort())
      return request
    }
  })
  await page
    .getByRole('button', { name: 'Guardar en mis eventos', exact: true })
    .click()
  await page.locator('.transfer-modal [role="alert"]').waitFor()
  assert.equal((await read(page, 'events')).length, 0)
  assert.equal(await page.locator('.transfer-modal').isVisible(), true)
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = window.originalPut
  })
  await page
    .getByRole('button', { name: 'Guardar en mis eventos', exact: true })
    .click()
  await page.locator('.transfer-modal').waitFor({ state: 'detached' })
  const imported = await read(page, 'events')
  assert.equal(imported.length, 1)
  assert.equal(imported[0].title, payload.title)
  assert.equal(imported[0].note, payload.note)
  assert.equal(imported[0].favorite, false)
  assert.notEqual(
    imported[0].id,
    before.find((e) => e.title === payload.title).id,
  )
  assert.equal(new URL(page.url()).hash, '')
  await context.close()
  page = await open('recipient')
  await importReady(page)
  assert.deepEqual(await read(page, 'events'), imported)
  await page
    .getByRole('button', { name: 'Importar evento', exact: true })
    .click()
  await page.getByLabel('Enlace del evento').fill(withNote)
  await page.getByRole('button', { name: 'Ver evento', exact: true }).click()
  assert.equal(
    await page
      .getByRole('button', { name: 'Guardar en mis eventos', exact: true })
      .isDisabled(),
    true,
  )
  await page.getByLabel('Enlace del evento').fill(url + '#evento=invalid')
  await page.getByRole('button', { name: 'Ver evento', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'no es válido' }).waitFor()
  assert.equal(
    await page
      .getByRole('button', { name: 'Guardar en mis eventos', exact: true })
      .count(),
    0,
  )
  await page
    .getByRole('button', { name: 'Cerrar compartir e importar' })
    .click()
  console.log(
    'OK browser: import, aborted transaction with retry, full browser restart, duplicate prevention and malformed link',
  )

  await page
    .getByRole('button', { name: 'Añadir a inicio', exact: true })
    .click()
  await page
    .getByRole('heading', { name: 'Tu próximo momento, más cerca.' })
    .waitFor()
  assert.ok(
    await page
      .locator('.transfer-modal')
      .textContent()
      .then((t) => t.includes('Safari')),
  )
  await page.getByRole('button', { name: 'Entendido', exact: true }).click()
  await context.close()
  page = await open('android-install', undefined, url, true)
  await importReady(page)
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = async () => {
      window.prompted = true
    }
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)
  })
  await page
    .getByRole('button', { name: 'Añadir a inicio', exact: true })
    .click()
  assert.equal(await page.evaluate(() => window.prompted), true)
  await page
    .getByRole('button', { name: 'Recordar instalación más adelante' })
    .click()
  await page.reload()
  await importReady(page)
  assert.equal(await page.locator('.install-banner').count(), 0)
  await page.setViewportSize({ width: 320, height: 700 })
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  )
  await page
    .getByRole('button', { name: 'Importar evento', exact: true })
    .click()
  assert.equal(
    await page
      .locator('.transfer-modal')
      .evaluate((e) => e.scrollWidth <= e.clientWidth),
    true,
  )
  await page
    .getByRole('button', { name: 'Cerrar compartir e importar' })
    .click()
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', {
      configurable: true,
      value: true,
    })
    localStorage.removeItem('moment.install-dismissed-until')
  })
  await page.reload()
  await importReady(page)
  assert.equal(await page.locator('.install-banner').count(), 0)
  console.log(
    'OK browser: iPhone installation instructions, mocked installation API, dismissal persists, 320px layout',
  )
} finally {
  await context?.close()
  await new Promise((r) => server.close(r))
  await rm(root, { recursive: true, force: true })
}
