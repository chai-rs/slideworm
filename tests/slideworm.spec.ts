import { test, expect, type Page } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const file = (name: string, data: string | Uint8Array) => ({
  name,
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(data),
})
const upload = async (page: Page, files: ReturnType<typeof file>[]) => {
  await button(page, 'Import files').click()
  await page.locator('input[type="file"]').setInputFiles(files)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await button(page, 'Open sample deck').click()
  await expect(page.locator('.board')).toBeVisible()
})

test('reorders pages in one undo step and preserves the selected page and its notes', async ({ page }) => {
  const pages = page.locator('.thumbnails .preview')
  const selected = page.locator('.active .preview')
  await pages.nth(1).click()
  await button(page, 'Sticky note (S)').click()
  await page.locator('.board').click()
  await page.locator('.board textarea').fill('Keep this note')
  await button(page, 'Save note').click()
  const target = (await pages.nth(3).boundingBox())!
  await pages.nth(1).dragTo(pages.nth(3), { targetPosition: { x: target.width / 2, y: target.height * 0.8 } })
  await expect(selected).toHaveAccessibleName('Page 4 Work is scattered.')
  await expect(page.locator('.board .folio span')).toHaveText('04 / 08')
  await button(page, 'Undo').click()
  await expect(selected).toHaveAccessibleName('Page 2 Work is scattered.')
  await button(page, 'Redo').click()
  await expect(selected).toHaveAccessibleName('Page 4 Work is scattered.')
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.reload()
  await button(page, 'Page 4 Work is scattered.').click()
  await expect(page.locator('.board .postit')).toHaveText('Keep this note')
  await button(page, 'Speaker notes').click()
  await expect(page.getByRole('textbox', { name: 'Speaker notes' })).toHaveValue(/Describe the time lost/)
})

test('cancels or commits keyboard reordering without switching the open page', async ({ page }) => {
  const pages = page.locator('.thumbnails .preview')
  await pages.nth(1).press('Space')
  await page.keyboard.press('ArrowUp')
  await expect(pages.first()).toHaveAccessibleName('Page 1 Work is scattered.')
  await page.keyboard.press('Escape')
  await expect(pages.first()).toHaveAccessibleName('Page 1 One space. Full focus.')
  await expect(button(page, 'Undo')).toBeDisabled()
  await pages.nth(1).press('Space')
  await page.keyboard.press('Home')
  await page.keyboard.press('Space')
  await expect(page.locator('.active .preview')).toHaveAccessibleName('Page 2 One space. Full focus.')
  await expect(page.locator('.nav')).toHaveText('2 / 8')
  await pages.first().press('Enter')
  await expect(page.locator('.board h1')).toContainText('scattered')
})

test('keeps tool and import buttons compact and square', async ({ page }) => {
  const upload = button(page, 'Import files')
  const tools = page.getByRole('toolbar', { name: 'Presentation tools' })
  for (const [width, height] of [
    [1366, 820],
    [861, 1035],
    [320, 640],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(tools).toBeInViewport({ ratio: 1 })
    await expect(upload).toBeInViewport({ ratio: 1 })
    const controls = tools.getByRole('button').or(upload)
    await expect(controls).toHaveCount(9)
    const square = await controls.evaluateAll((buttons) =>
      buttons.every((b) => {
        const { width, height } = b.getBoundingClientRect()
        return width === height && width >= 24 && width <= 36
      }),
    )
    expect(square).toBe(true)
  }
  await expect(upload).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(upload).toHaveCSS('border-width', '0px')
  await upload.click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('UI SDK keeps keyboard focus in the toolbar and palettes without turning pages', async ({ page }) => {
  const bar = page.getByRole('toolbar', { name: 'Presentation tools' })
  const select = button(page, 'Select (V)')
  const laser = button(page, 'Laser pointer (L)')
  const pen = button(page, 'Pen (D)')
  await expect(bar).toHaveAttribute('aria-orientation', 'horizontal')
  await expect(bar.locator('button:enabled:not([tabindex="-1"])')).toHaveCount(1)
  await select.press('ArrowRight')
  await expect(laser).toBeFocused()
  await expect(select).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(laser).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowLeft')
  await expect(select).toBeFocused()
  await page.keyboard.press('End')
  await expect(button(page, 'Eraser (E)')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(select).toBeFocused()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(bar).toHaveAttribute('aria-orientation', 'vertical')
  await laser.press('ArrowDown')
  await expect(pen).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(pen).toHaveAttribute('data-pressed')
  await page.keyboard.press('Tab')
  await expect(button(page, 'Black')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(button(page, 'Red')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.board h1')).toContainText('One space.')
})

test('SDK dialogs focus the right control, submit edits and return focus when closed', async ({ page }) => {
  const add = button(page, 'Add page')
  const dialog = page.getByRole('dialog')
  await add.click()
  await expect(dialog).toHaveAccessibleName('Add page')
  await expect(page.getByLabel('Page title')).toBeFocused()
  await expect(dialog.getByRole('button', { name: 'Add page' })).toBeDisabled()
  await button(page, 'Cancel').click()
  await expect(add).toBeFocused()
  const speaker = button(page, 'Speaker notes')
  await speaker.click()
  const notes = dialog.getByRole('textbox', { name: 'Speaker notes' })
  await expect(notes).toBeFocused()
  await notes.fill('ผู้ฟังถามอะไรบ้าง')
  await button(page, 'Save notes').click()
  await expect(speaker).toBeFocused()
  await speaker.click()
  await expect(notes).toHaveValue('ผู้ฟังถามอะไรบ้าง')
  await notes.press('Escape')
  await expect(speaker).toBeFocused()
  await button(page, 'My decks').click()
  await button(page, 'New deck').click()
  await page.getByLabel('Page title').fill('New pitch')
  await page.getByLabel('Page title').press('Enter')
  await expect(page.locator('.board h1')).toHaveText('New pitch')
  await button(page, 'My decks').click()
  await page.getByLabel('Deck title').fill('New name')
  await button(page, 'Rename').click()
  await expect(page.locator('.switch')).toHaveText('New name')
  await button(page, 'My decks').click()
  await button(page, 'Close').click()
  await expect(dialog).toHaveCount(0)
})

test('SDK picker rejects mixed batches, accepts retry and imports a page drop', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  await button(page, 'Import files').click()
  const choose = page.waitForEvent('filechooser')
  await button(page, 'Choose presentation files').click()
  await (await choose).setFiles([file('valid.md', '# Valid'), file('invalid.xyz', 'Unsupported')])
  await expect(dialog.getByRole('alert')).toContainText('invalid.xyz')
  await expect(page.locator('.thumb')).toHaveCount(8)
  await page.locator('input[type=file]').setInputFiles(file('valid.md', '# Valid'))
  await expect(page.locator('.board h1')).toHaveText('Valid')
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['# Dropped'], 'drop.md', { type: 'text/markdown' }))
    return transfer
  })
  const board = page.locator('.board')
  await board.dispatchEvent('dragenter', { dataTransfer })
  await board.dispatchEvent('dragover', { dataTransfer })
  await expect(page.locator('.drag-cover')).toBeVisible()
  await board.dispatchEvent('drop', { dataTransfer })
  await expect(page.locator('.drag-cover')).toBeHidden()
  await expect(board.locator('h1')).toHaveText('Dropped')
})

test('solid taped notes keep their color through edits, undo, reload and presentation', async ({ page }) => {
  await page.setViewportSize({ width: 861, height: 1035 })
  const note = page.locator('.board .postit')
  const thumb = page.locator('.mini .postit')
  await button(page, 'Sticky note (S)').click()
  await page.locator('.board').click()
  await expect(button(page, 'Green')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('group', { name: 'Note style' })).toHaveCount(0)
  await expect(note).toHaveCSS('background-image', 'none')
  expect(await note.evaluate((el) => getComputedStyle(el, '::before').content)).toBe('""')
  expect(await note.evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none')
  await note.locator('textarea').fill('เริ่มจากปัญหาของลูกค้า')
  await page.keyboard.press('Tab')
  await expect(button(page, 'Green')).toBeFocused()
  await button(page, 'Blue').click()
  await button(page, 'Save note').click()
  await expect(note).toHaveText('เริ่มจากปัญหาของลูกค้า')
  await expect(thumb).toHaveCSS('background-color', 'rgb(189, 229, 253)')
  await note.click()
  await expect(button(page, 'Blue')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Pink').click()
  await page.keyboard.press('Escape')
  await button(page, 'Undo').click()
  await expect(note).toHaveCSS('background-color', 'rgb(189, 229, 253)')
  await button(page, 'Redo').click()
  await expect(note).toHaveCSS('background-color', 'rgb(255, 194, 184)')
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.reload()
  await expect(thumb).toHaveCSS('background-color', 'rgb(255, 194, 184)')
  await expect(thumb).toHaveCSS('background-image', 'none')
  await button(page, 'Present (P)').click()
  await expect(note).toHaveCSS('background-color', 'rgb(255, 194, 184)')
  await expect(note).toHaveText('เริ่มจากปัญหาของลูกค้า')
})

test('editing keeps the same note bounds and text size, including at page edges', async ({ page }) => {
  const board = page.locator('.board')
  const note = board.locator('.postit')
  const editor = note.locator('textarea')
  for (const [width, height, x, y] of [
    [861, 1035, 0.45, 0.4],
    [390, 844, 0.99, 0.99],
    [320, 640, 0.01, 0.01],
    [1366, 820, 0.01, 0.99],
    [844, 390, 0.99, 0.01],
  ]) {
    await page.setViewportSize({ width, height })
    await button(page, 'Sticky note (S)').click()
    const bounds = (await board.boundingBox())!
    await board.click({ position: { x: x * bounds.width, y: y * bounds.height } })
    await expect(editor).toBeFocused()
    const created = await note.boundingBox()
    await editor.fill('ความคิดสร้างสรรค์ '.repeat(7))
    await expect(button(page, 'Save note')).toBeInViewport({ ratio: 1 })
    await button(page, 'Save note').click()
    expect(await note.boundingBox()).toEqual(created)
    await page.evaluate(() => document.fonts.ready)
    const size = await note.locator('.fit').evaluate((el) => getComputedStyle(el).fontSize)
    await note.click()
    await expect(editor).toHaveCSS('font-size', size)
    expect(await note.boundingBox()).toEqual(created)
    await editor.fill('เปิดเดโม')
    await button(page, 'Yellow').click()
    expect(await note.boundingBox()).toEqual(created)
    await editor.press('Escape')
    await expect(note).toHaveText('เปิดเดโม')
    expect(await note.boundingBox()).toEqual(created)
    await note.click()
    await button(page, 'Delete note').click()
    await expect(note).toHaveCount(0)
  }
})

test('resizes from opposite corners, preserves the draft and scales Auto text with the note', async ({
  page,
}) => {
  const board = page.locator('.board')
  const note = board.locator('.postit')
  const editor = note.locator('textarea')
  const auto = button(page, 'Auto font size')
  const font = () => editor.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const drag = async (corner: string, dx: number, dy: number) => {
    const grip = button(page, 'Resize note ' + corner)
    const b = (await grip.boundingBox())!
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
  }
  await button(page, 'Sticky note (S)').click()
  await board.click()
  await editor.fill('เดโม')
  await page.evaluate(() => document.fonts.ready)
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
  const original = (await note.boundingBox())!
  const small = await font()
  await drag('bottom-right', 94, 69)
  const large = (await note.boundingBox())!
  expect(large.x).toBe(original.x)
  expect(large.y).toBe(original.y)
  expect(large.width - original.width).toBeCloseTo(94, 0)
  expect(large.height - original.height).toBeCloseTo(69, 0)
  await expect(editor).toHaveValue('เดโม')
  expect(await font()).toBeGreaterThan(small)
  await editor.fill('ความคิดสร้างสรรค์ '.repeat(8))
  expect(await font()).toBeLessThan(small)
  await editor.fill('เดโม')
  await button(page, 'Save note').click()
  expect(await note.boundingBox()).toEqual(large)
  await note.click()
  await drag('top-left', 44, 28)
  const shrunk = (await note.boundingBox())!
  expect(shrunk.x + shrunk.width).toBeCloseTo(large.x + large.width, 0)
  expect(shrunk.y + shrunk.height).toBeCloseTo(large.y + large.height, 0)
  expect(shrunk.width).toBeCloseTo(large.width - 44, 0)
  await editor.press('Escape')
  await button(page, 'Undo').click()
  expect(await note.boundingBox()).toEqual(large)
  await button(page, 'Redo').click()
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.reload()
  await expect(note).toHaveText('เดโม')
  expect(await note.boundingBox()).toEqual(shrunk)
  const ratio = shrunk.width / (await board.boundingBox())!.width
  const thumb = page.locator('.mini .postit')
  expect(
    (await thumb.boundingBox())!.width / (await page.locator('.mini').first().boundingBox())!.width,
  ).toBeCloseTo(ratio, 3)
  await button(page, 'Present (P)').click()
  await expect(note.locator('[data-resize]')).toHaveCount(0)
  expect((await note.boundingBox())!.width / (await board.boundingBox())!.width).toBeCloseTo(ratio, 3)
  await note.click()
  await expect(page.locator('.tools-wrap')).toBeHidden()
  await button(page, 'Save note').click()
  await expect(button(page, 'Exit presentation')).toBeVisible()
})

test('sets, steps and resets the font per note without changing its bounds', async ({ page }) => {
  const board = page.locator('.board')
  const note = board.locator('.postit').first()
  const input = page.getByRole('spinbutton', { name: 'Font size' })
  const auto = button(page, 'Auto font size')
  const slideFont = () =>
    note
      .locator('.fit')
      .evaluate(
        (el) =>
          (parseFloat(getComputedStyle(el).fontSize) * 1600) /
          el.closest('.board')!.getBoundingClientRect().width,
      )
  await button(page, 'Sticky note (S)').click()
  await board.click()
  const original = await note.boundingBox()
  await note.locator('textarea').fill('Start')
  const initial = Number(await input.getAttribute('placeholder'))
  await input.press('ArrowUp')
  await expect(input).toHaveValue(String(initial + 1))
  await input.fill('32')
  await expect(auto).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Increase font size').click()
  await expect(input).toHaveValue('34')
  await button(page, 'Decrease font size').click()
  await expect(input).toHaveValue('32')
  await input.press('Enter')
  await expect(note.locator('textarea')).toBeFocused()
  await button(page, 'Save note').click()
  expect(await slideFont()).toBeCloseTo(32, 1)
  expect(await note.boundingBox()).toEqual(original)
  await expect(page.locator('.status')).toHaveText('Saved')
  await page.reload()
  await button(page, 'Zoom in').click()
  await note.click()
  await expect(input).toHaveValue('32')
  const grip = button(page, 'Resize note top-right')
  const start = (await note.boundingBox())!
  await grip.press('ArrowRight')
  expect((await note.boundingBox())!.width).toBeGreaterThan(start.width)
  expect(await slideFont()).toBeCloseTo(32, 1)
  await input.fill('999')
  await input.press('Enter')
  await expect(input).toHaveValue('120')
  await note.locator('textarea').fill('Long text '.repeat(14))
  expect(await slideFont()).toBeLessThan(32)
  await note.locator('textarea').fill('Go')
  expect(await slideFont()).toBeCloseTo(120, 1)
  await auto.click()
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Save note').click()
  expect(await slideFont()).toBeLessThan(120)
  await note.click()
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
})

test('commits a pending font size on save, Escape and blur while allowing two-digit entry', async ({
  page,
}) => {
  const board = page.locator('.board')
  const note = board.locator('.postit')
  const size = page.getByRole('spinbutton', { name: 'Font size' })
  await button(page, 'Sticky note (S)').click()
  await board.click()
  await size.pressSequentially('17')
  await expect(size).toHaveValue('17')
  await size.fill('123')
  await button(page, 'Save note').click()
  await note.click()
  await expect(size).toHaveValue('120')
  await size.fill('1')
  await size.press('Escape')
  await note.click()
  await expect(size).toHaveValue('8')
  await size.fill('123')
  await board.click({ position: { x: 20, y: 20 } })
  await note.click()
  await expect(size).toHaveValue('120')
})

test('laser uses the mouse cursor on hover and fades a short trail without leaving ink', async ({ page }) => {
  const board = page.locator('.board')
  await page.keyboard.press('l')
  await expect(board).toHaveCSS('cursor', /laser\.svg.*crosshair/)
  const box = (await board.boundingBox())!
  const alpha = (x: number) =>
    board
      .locator('.laser-beam')
      .evaluate((el: HTMLCanvasElement, x) => el.getContext('2d')!.getImageData(x, 450, 1, 1).data[3], x)

  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2)
  expect(await alpha(400)).toBe(0)
  await page.mouse.down()
  await page.clock.runFor(250)
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2)
  await page.clock.runFor(32)
  expect(await alpha(800)).toBeGreaterThan(0)
  await page.mouse.up()
  await page.clock.runFor(95)
  expect(await alpha(800)).toBe(0)
  expect(await alpha(1100)).toBeGreaterThan(0)
  await page.clock.runFor(105)
  expect(await alpha(1100)).toBe(0)
  await expect(button(page, 'Undo')).toBeDisabled()
})

test('laser rounds a fast turn while the head stays at the latest pointer position', async ({ page }) => {
  await page.keyboard.press('l')
  const board = page.locator('.board')
  const box = (await board.boundingBox())!
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  const move = (x: number, y: number) => page.mouse.move(box.x + box.width * x, box.y + box.height * y)
  await move(0.3, 0.7)
  await page.mouse.down()
  await move(0.5, 0.4)
  await move(0.7, 0.7)
  await page.clock.runFor(16)
  const stroke = await board.locator('.laser-beam').evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!
    const center = ctx.getImageData(800, 0, 1, 900).data
    const peak = Math.floor(center.findIndex((v, i) => i % 4 === 3 && v > 0) / 4)
    return { peak, head: ctx.getImageData(1120, 630, 1, 1).data[3] }
  })
  // A straight polyline would have a sharp point at y = 360.
  expect(stroke.peak).toBeGreaterThan(365)
  expect(stroke.peak).toBeLessThan(495)
  expect(stroke.head).toBeGreaterThan(0)
  await page.mouse.up()
})

test('Trace keeps a red line until release, then fades without adding ink', async ({ page }) => {
  await page.keyboard.press('l')
  await expect(button(page, 'Trail')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Trace').click()
  await button(page, 'Present (P)').click()
  await expect(button(page, 'Trace')).toBeHidden()
  const board = page.locator('.board')
  await expect(board).toHaveCSS('cursor', /laser\.svg/)
  const rect = (await board.boundingBox())!
  const pixel = () =>
    board
      .locator('.laser-beam')
      .evaluate((el: HTMLCanvasElement) => Array.from(el.getContext('2d')!.getImageData(800, 450, 1, 1).data))
  await page.mouse.move(rect.x + rect.width * 0.25, rect.y + rect.height / 2)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.75, rect.y + rect.height / 2, { steps: 8 })
  await expect.poll(pixel).toEqual([255, 35, 71, 255])
  await page.mouse.up()
  expect(await pixel()).toEqual([255, 35, 71, 255])
  await expect.poll(pixel).toEqual([0, 0, 0, 0])
  await button(page, 'Show toolbar').click()
  await expect(button(page, 'Trace')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Undo')).toBeDisabled()
})

test('Spotlight only takes over scrolling while held on a zoomed page', async ({ page }) => {
  for (let i = 0; i < 6; i++) await button(page, 'Zoom in').click()
  await page.keyboard.press('l')
  await button(page, 'Spotlight').click()
  const view = page.locator('.viewport')
  const scrollTop = () => view.evaluate((el) => el.scrollTop)
  const top = await scrollTop()
  const tip = page.locator('.board .laser-tip')
  await view.hover()
  await page.mouse.down()
  const initial = (await tip.boundingBox())!.width
  await page.mouse.wheel(0, 80)
  await expect.poll(async () => (await tip.boundingBox())!.width).toBeLessThan(initial)
  expect(await scrollTop()).toBe(top)
  await page.mouse.up()
  await page.mouse.wheel(0, 80)
  await expect.poll(scrollTop).toBeGreaterThan(top)
  await expect(button(page, 'Reset zoom')).toHaveText('160%')
})

test('Spotlight resizes around the pointer and resets on each press or tool change', async ({ page }) => {
  await button(page, 'Laser pointer (L)').click()
  await button(page, 'Spotlight').click()
  await button(page, 'Present (P)').click()
  const board = page.locator('.board')
  const tip = board.locator('.laser-tip')
  const diameter = async () => (await tip.boundingBox())!.width
  const box = (await board.boundingBox())!
  const x = box.x + 0.7 * box.width
  const y = box.y + 0.6 * box.height
  await page.mouse.move(box.x + box.width / 2, y)
  await expect(tip).toBeHidden()
  await expect(board).toHaveCSS('cursor', /laser-spotlight\.svg/)
  await page.mouse.down()
  const initial = await diameter()
  expect(initial).toBeCloseTo(box.width * 0.22, 0)
  await page.mouse.wheel(0, -100)
  await expect.poll(diameter).toBeGreaterThan(initial)
  await page.mouse.move(x, y)
  await expect(board).toHaveCSS('cursor', 'none')
  const ring = (await tip.boundingBox())!
  expect(ring.width).toBeGreaterThan(initial)
  expect(ring.height).toBeCloseTo(ring.width, 0)
  expect(ring.x + ring.width / 2).toBeCloseTo(x, 0)
  expect(ring.y + ring.height / 2).toBeCloseTo(y, 0)
  await expect(tip).toHaveCSS('box-shadow', /rgb\(255, 35, 71\)/)
  await page.mouse.wheel(0, 200)
  await expect.poll(diameter).toBeLessThan(initial)
  await page.mouse.up()
  await expect(tip).toBeHidden()
  await expect(board).toHaveCSS('cursor', /laser-spotlight\.svg/)
  await page.mouse.down()
  expect(await diameter()).toBeCloseTo(initial, 2)
  await page.keyboard.press('v')
  await expect(tip).toBeHidden()
  await page.mouse.up()
  await page.keyboard.press('l')
  await expect(page.locator('.nav')).toHaveText('1 / 8')
  await button(page, 'Show toolbar').click()
  await expect(button(page, 'Spotlight')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Undo')).toBeDisabled()
})

test('annotations, undo, redo and local persistence', async ({ page }) => {
  const board = page.locator('.board')
  await button(page, 'Sticky note (S)').click()
  await board.click()
  const text = board.locator('textarea')
  await expect(text).toBeFocused()
  await expect(board.locator('.postit')).toHaveCSS('background-color', 'rgb(189, 234, 191)')
  await text.fill('เน้นตัวเลขนี้')
  await button(page, 'Pink').click()
  await text.press('Escape')
  const note = board.locator('.postit')
  await expect(note).toHaveText('เน้นตัวเลขนี้')
  await expect(note).toHaveCSS('background-color', 'rgb(255, 194, 184)')
  const start = (await note.boundingBox())!
  await page.mouse.move(start.x + 20, start.y + 20)
  await page.mouse.down()
  await page.mouse.move(start.x + 180, start.y + 40, { steps: 10 })
  await page.mouse.up()
  expect((await note.boundingBox())!.x).toBeGreaterThan(start.x + 140)
  await page.keyboard.press('ArrowRight')
  await expect(note).toHaveCount(0)
  await page.keyboard.press('ArrowLeft')
  await expect(note).toHaveText('เน้นตัวเลขนี้')
  const box = (await board.boundingBox())!
  await page.keyboard.press('d')
  await page.mouse.move(box.x + 50, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 220, box.y + 200, { steps: 10 })
  await page.mouse.up()
  await expect(board.locator('path[data-stroke]')).toHaveCount(1)
  await button(page, 'Undo').click()
  await expect(board.locator('path[data-stroke]')).toHaveCount(0)
  await button(page, 'Redo').click()
  await expect(board.locator('path[data-stroke]')).toHaveCount(1)
  await expect(page.locator('.saved')).toBeVisible()
  await page.reload()
  await expect(note).toHaveText('เน้นตัวเลขนี้')
  await expect(board.locator('path[data-stroke]')).toHaveCount(1)
  await page.keyboard.press('e')
  await note.click()
  await expect(note).toHaveCount(0)
})

test('each presentation starts with tools collapsed and keeps the chosen tool across toggles', async ({
  page,
}) => {
  const bar = page.getByRole('toolbar', { name: 'Presentation tools' })
  const show = button(page, 'Show toolbar')
  const hide = button(page, 'Hide toolbar')
  await page.keyboard.press('p')
  await expect(bar).toBeHidden()
  await expect(show).toHaveAttribute('aria-expanded', 'false')
  await show.press('Space')
  await expect(hide).toHaveAttribute('aria-expanded', 'true')
  await button(page, 'Pen (D)').click()
  await button(page, 'Blue').click()
  await hide.click()
  await page.mouse.move(540, 60)
  await expect(bar).toBeHidden()
  await expect(button(page, 'Blue')).toBeHidden()
  await expect(page.locator('.nav')).toHaveText('1 / 8')
  await page.keyboard.press('Space')
  await expect(page.locator('.nav')).toHaveText('2 / 8')
  await expect(bar).toBeHidden()
  await show.click()
  await expect(button(page, 'Pen (D)')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Blue')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Undo')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(bar).toBeVisible()
  await expect(hide).toBeHidden()
  await button(page, 'Present (P)').click()
  await expect(bar).toBeHidden()
  await page.keyboard.press('l')
  await expect(page.locator('.board.laser')).toBeVisible()
  await expect(bar).toBeHidden()
  await expect(page.locator('.nav')).toHaveText('2 / 8')
})

test('the first toolbar click after idle switches tools without interacting with the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install()
  await button(page, 'Laser pointer (L)').click()
  await button(page, 'Present (P)').click()
  await button(page, 'Show toolbar').click()
  const bar = page.locator('.present .tools-wrap')
  const clickAfterIdle = async (name: string) => {
    const target = button(page, name)
    const box = (await target.boundingBox())!
    await page.mouse.move(240, 360)
    await page.clock.fastForward(3000)
    await expect(bar).toHaveCSS('opacity', '0')
    // Locator clicks wait for the controls to wake, masking a fast first click.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(target).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 })
  }
  await clickAfterIdle('Pen (D)')
  await clickAfterIdle('Select (V)')
  await clickAfterIdle('Laser pointer (L)')
  await expect(button(page, 'Undo')).toBeDisabled()
  await expect(page.locator('.board h1')).toContainText('One space.')
})

test('presentation navigation and return', async ({ page }) => {
  await button(page, 'Present (P)').click()
  await expect(page.locator('aside')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.board h1')).toContainText('scattered')
  await page.keyboard.press('End')
  await expect(page.locator('.board h1')).toContainText('talk')
  await page.keyboard.press('Escape')
  await expect(page.locator('aside')).toBeVisible()
  await expect(page.locator('.active')).toContainText('talk')
})

test('Rust imports Thai Markdown and text, declines invalid input and reopens the deck', async ({ page }) => {
  await upload(page, [
    file('Pitch.md', '# แผนงาน\n- ทดสอบระบบ\n## Next\n**Launch**'),
    file('more.txt', 'Ideas\nMore'),
  ])
  await expect(page.locator('.thumb')).toHaveCount(3)
  await expect(page.locator('.board h1')).toHaveText('แผนงาน')
  await expect(page.locator('.board p')).toHaveText('• ทดสอบระบบ')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.board p')).toHaveText('Launch')
  await upload(page, [file('broken.pdf', 'not a PDF')])
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Could not read')
  await page.keyboard.press('Escape')
  await expect(page.locator('.board p')).toHaveText('Launch')
  await button(page, 'My decks').click()
  await button(page, 'Orbit — Seed Pitch').click()
  await expect(page.locator('.thumb')).toHaveCount(8)
  await button(page, 'My decks').click()
  await button(page, 'Pitch').click()
  await expect(page.locator('.thumb')).toHaveCount(3)
})

test('imports two PDF pages and a picture, then adds and edits a page', async ({ page }) => {
  const source = await page.context().newPage()
  await source.setContent('<p style="page-break-after:always">A</p><p>B</p>')
  const pdf = await source.pdf()
  const png = await source.screenshot()
  await source.close()
  await upload(page, [file('brief.pdf', pdf), file('picture.png', png)])
  await expect(page.locator('.thumb')).toHaveCount(3)
  await expect(page.locator('.board .content.photo')).toBeVisible()
  await expect
    .poll(() => page.locator('.board img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(500)
  await expect(page.locator('.saved')).toBeVisible()
  await page.reload()
  await expect(page.locator('.board .content.photo img')).toBeVisible()
  await button(page, 'Add page').click()
  await page.getByLabel('Page title').fill('Summary')
  await button(page, 'Add page').last().click()
  await expect(page.locator('.board h1')).toHaveText('Summary')
  await button(page, 'Edit page').click()
  await page.getByLabel('Body').fill('A short pitch')
  await button(page, 'Save').click()
  await expect(page.locator('.board p')).toHaveText('A short pitch')
  await button(page, 'Delete page').click()
  await button(page, 'Delete page').last().click()
  await expect(page.locator('.thumb')).toHaveCount(3)
})

test('reads DOCX headings and PPTX relationship order', async ({ page }) => {
  const doc = zipSync({
    'word/document.xml': strToU8(
      '<w:document xmlns:w="urn:w"><w:p><w:t>First</w:t></w:p><w:p><w:pStyle w:val="Heading2"/><w:t>Second</w:t></w:p></w:document>',
    ),
  })
  const ppt = zipSync({
    'ppt/presentation.xml': strToU8('<p xmlns:r="urn:r"><sldId r:id="b"/><sldId r:id="a"/></p>'),
    'ppt/_rels/presentation.xml.rels': strToU8(
      '<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>',
    ),
    'ppt/slides/slide1.xml': strToU8('<p><t>Last</t></p>'),
    'ppt/slides/slide2.xml': strToU8('<p><t>Third</t></p>'),
  })
  await upload(page, [file('one.docx', doc), file('two.pptx', ppt)])
  await expect(page.locator('.thumb h1')).toHaveText(['First', 'Second', 'Third', 'Last'])
})

test('reopens and imports with the network offline', async ({ context, page }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const source = await context.newPage()
  await source.setContent('<main>Offline sample</main>')
  const pdf = await source.pdf()
  await source.close()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.board')).toBeVisible()
  await upload(page, [file('demo.txt', 'Offline\n---\nReady')])
  await expect(page.locator('.thumb')).toHaveCount(2)
  await upload(page, [file('offline.pdf', pdf)])
  await expect(page.locator('.board .photo img')).toBeVisible()
})

test.describe('touch controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('reorders pages horizontally by the number grip and handles touch cancellation', async ({ page }) => {
    const strip = page.locator('.thumbnails')
    const grip = strip.locator('.page-number').first()
    const box = (await grip.boundingBox())!
    const start = {
      pointerType: 'touch',
      pointerId: 7,
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
    }
    const end = { ...start, clientX: start.clientX + 174 }
    for (const event of ['pointercancel', 'pointerup']) {
      await grip.dispatchEvent('pointerdown', start)
      await strip.dispatchEvent('pointermove', end)
      await expect(strip.locator('[data-moving]')).toHaveAccessibleName('Page 2 One space. Full focus.')
      await strip.dispatchEvent(event, { ...end, buttons: 0 })
      await expect(strip.locator('[data-moving]')).toHaveCount(0)
      const position = event === 'pointercancel' ? 1 : 2
      await expect(strip.locator('.active .preview')).toHaveAccessibleName(
        `Page ${position} One space. Full focus.`,
      )
    }
  })

  test('tapping a waking toolbar never draws on the page underneath', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.clock.install()
    await button(page, 'Pen (D)').tap()
    await button(page, 'Present (P)').tap()
    const show = button(page, 'Show toolbar')
    const toggle = (await show.boundingBox())!
    await page.clock.fastForward(3000)
    await expect(page.locator('.show-controls')).toHaveCSS('opacity', '0')
    await page.touchscreen.tap(toggle.x + toggle.width / 2, toggle.y + toggle.height / 2)
    const laser = button(page, 'Laser pointer (L)')
    await expect(laser).toBeVisible()
    const box = (await laser.boundingBox())!
    await page.clock.fastForward(3000)
    await expect(page.locator('.tools-wrap')).toHaveCSS('opacity', '0')
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(laser).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Undo')).toBeDisabled()
  })

  test('keeps the laser dot under the pen and hides it when switching tools', async ({ page }) => {
    await button(page, 'Laser pointer (L)').tap()
    const board = page.locator('.board')
    const box = (await board.boundingBox())!
    const clientX = box.x + box.width * 0.7
    const clientY = box.y + box.height * 0.3
    await board.dispatchEvent('pointermove', { pointerType: 'pen', isPrimary: true, clientX, clientY })
    const tip = board.locator('.laser-tip')
    const bounds = (await tip.boundingBox())!
    expect(Math.abs(bounds.x + bounds.width / 2 - clientX)).toBeLessThan(1)
    expect(Math.abs(bounds.y + bounds.height / 2 - clientY)).toBeLessThan(1)
    await button(page, 'Select (V)').tap()
    await expect(tip).toBeHidden()
  })

  test('keeps notes and controls in view when tapping next to zoom at 200%', async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 })
    for (let i = 0; i < 10; i++) await button(page, 'Zoom in').click()
    await button(page, 'Sticky note (S)').tap()
    const view = (await page.locator('.viewport').boundingBox())!
    await page.touchscreen.tap(view.x + view.width - 11, view.y + view.height - 7)
    const note = page.locator('.board .postit')
    await expect(note).toBeInViewport({ ratio: 0.999 })
    await expect(button(page, 'Save note')).toBeInViewport({ ratio: 1 })
    const size = await note.boundingBox()
    await button(page, 'Save note').tap()
    expect(await note.boundingBox()).toEqual(size)
    await expect(button(page, 'Reset zoom')).toHaveText('200%')
  })

  test('mobile tools and presenter fit the viewport', async ({ page }) => {
    await button(page, 'Sticky note (S)').tap()
    await page.locator('.board').tap()
    const note = page.locator('.board textarea')
    await note.fill('ลองใช้')
    await button(page, 'Lime').tap()
    await note.press('Escape')
    await expect(page.locator('.board .postit')).toHaveCSS('background-color', 'rgb(243, 250, 137)')
    await button(page, 'Next page').tap()
    await expect(page.locator('.board h1')).toContainText('scattered')
    await page.setViewportSize({ width: 844, height: 390 })
    await button(page, 'Present (P)').tap()
    await button(page, 'Exit presentation').tap()
    const box = (await page.locator('.board').boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(844)
    expect(box.y + box.height).toBeLessThanOrEqual(390)
  })
})

test('keeps long notes and text within the page on small screens', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await button(page, 'Sticky note (S)').click()
  const board = page.locator('.board')
  const bounds = (await board.boundingBox())!
  await board.click({ position: { x: bounds.width - 4, y: bounds.height - 4 } })
  const save = button(page, 'Save note')
  await expect(save).toBeInViewport({ ratio: 1 })
  await board.locator('textarea').fill('ความคิดสร้างสรรค์ '.repeat(8))
  await save.click()
  const checkFit = async () =>
    await expect
      .poll(() =>
        board.locator('.fit').evaluate((el) => {
          const box = el.parentElement!.getBoundingClientRect()
          const text = el.getBoundingClientRect()
          return text.bottom <= box.bottom + 1 && text.top >= box.top - 1
        }),
      )
      .toBe(true)
  await checkFit()
  await upload(page, [file('long.md', '# ' + 'W'.repeat(80) + '\n' + 'W'.repeat(300))])
  await expect(board.locator('p')).toContainText('W'.repeat(300))
  await checkFit()
})

test('prints each page at 16:9', async ({ page }) => {
  await button(page, 'Hide pages').click()
  await button(page, 'My decks').click()
  await page.evaluate(() => document.fonts.ready)
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
  await page.keyboard.press('Escape')
  await button(page, 'Show pages').click()
  await upload(page, [file('copy.pdf', pdf)])
  await expect(page.locator('.switch')).toHaveText('copy', { timeout: 15000 })
  await expect(page.locator('.thumb')).toHaveCount(8)
  await expect
    .poll(() =>
      page.locator('.board img').evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight),
    )
    .toBeCloseTo(16 / 9, 2)
})

test('serves the App Router shell and PWA metadata before hydration', async ({ page, request }) => {
  const html = await (await request.get('/')).text()
  expect(html).toContain('Opening Slideworm')
  expect(html).toContain('/_next/static/')
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)
  await expect(page).toHaveTitle(/Slideworm/)
})
