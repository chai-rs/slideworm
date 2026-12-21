import { test, expect } from '@playwright/test'

test('stays on the welcome screen until the first deck is created, then resumes it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const welcome = page.getByRole('heading', { name: 'Create your first deck' })
  const create = page.getByRole('button', { name: 'New deck' })
  await expect(welcome).toBeVisible()
  await expect(page.locator('.board')).toHaveCount(0)
  await page.getByRole('button', { name: 'Import files' }).click()
  const formats = page.locator('.formats')
  await expect(formats).toContainText('PDF, PPTX, DOCX, MD, TXT, JPG, PNG, WebP')
  expect(
    await formats.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)),
    ),
  ).toBe(true)
  await page.keyboard.press('Escape')
  await create.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.reload()
  await expect(welcome).toBeVisible()
  await create.click()
  await page.getByLabel('Page title').fill('เด็คแรก')
  await page.getByRole('button', { name: 'Create deck' }).click()
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.reload()
  await expect(page.locator('.board h1')).toHaveText('เด็คแรก')
  await expect(welcome).toHaveCount(0)
  await page.getByRole('button', { name: 'My decks' }).click()
  await expect(page.locator('.entry')).toHaveText(['เด็คแรก'])
})

test('the first online reload bypasses stale offline HTML and laser icons', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open sample deck' }).click()
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith('slideworm-'))!
    const cache = await caches.open(name)
    await cache.put('/', new Response('Previous release', { headers: { 'Content-Type': 'text/html' } }))
    await cache.put('/laser-spotlight.svg', new Response('Previous cursor'))
  })
  await page.reload()
  await expect(page.locator('.board')).toBeVisible()
  expect(await page.evaluate(async () => (await fetch('/laser-spotlight.svg')).text())).toContain('<svg')
})

test('can drop a file on the welcome screen while offline without creating the sample deck', async ({
  context,
  page,
}) => {
  await page.goto('/')
  const start = page.locator('.start')
  await expect(start).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await expect(start).toBeVisible()
  await expect(start.locator('img')).not.toHaveJSProperty('naturalWidth', 0)
  const dataTransfer = await page.evaluateHandle(() => {
    const files = new DataTransfer()
    files.items.add(new File(['# One\n---\n# Two'], 'pitch.md', { type: 'text/markdown' }))
    return files
  })
  await start.dispatchEvent('dragenter', { dataTransfer })
  await start.dispatchEvent('dragover', { dataTransfer })
  await start.dispatchEvent('drop', { dataTransfer })
  await expect(page.locator('.thumb')).toHaveCount(2)
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.reload()
  await expect(page.locator('.board h1')).toHaveText('One')
  await page.getByRole('button', { name: 'My decks' }).click()
  await expect(page.locator('.entry')).toHaveText(['pitch'])
})

test('resumes an existing deck if another tab removed the last opened deck', async ({ context, page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open sample deck' }).click()
  await expect(page.locator('.status')).toHaveText('Saved')
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'My decks' }).click()
  await other.getByRole('button', { name: 'New deck' }).click()
  await other.getByLabel('Page title').fill('Temporary')
  await other.getByRole('button', { name: 'Create deck' }).click()
  await expect(other.locator('.status')).toHaveText('Saved')
  await other.close()
  await page.getByRole('button', { name: 'My decks' }).click()
  await page.getByRole('button', { name: 'Delete Temporary', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm delete Temporary' }).click()
  await expect(page.locator('.entry')).toHaveText(['Orbit — Seed Pitch'])
  await page.reload()
  await expect(page.locator('.switch')).toHaveText('Orbit — Seed Pitch')
})
