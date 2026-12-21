import { test, expect } from '@playwright/test'
import type { createAgent } from '@ui-sdk/react/agent'
import { createServer } from 'vite'

declare global {
  interface Window {
    agent: ReturnType<typeof createAgent>
    approve: boolean
  }
}

test('UI SDK exposes named controls, updates React state and guards destructive actions', async ({
  page,
}) => {
  // Mount the test bridge with the same SDK instance as the app, outside the production build.
  const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  try {
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0] + 'tests/sdk.html')
    await page.getByRole('button', { name: 'Open sample deck' }).click()
    await page.locator('.board').waitFor()
    const snapshot = () => page.evaluate(() => window.agent.snapshot().filter((c) => !c.offPage))
    const deck = await snapshot()
    expect(deck.every((c) => !!c.label)).toBe(true)
    expect(deck.map((c) => c.label)).toEqual(
      expect.arrayContaining([
        'Presentation tools',
        'Presentation files',
        'My decks',
        'Pages',
        'Sticky note (S)',
      ]),
    )
    const select = await page.evaluate(() =>
      window.agent.act({ steps: [{ ref: 'Sticky note (S)', action: 'setPressed', args: [true] }] }),
    )
    expect(select.ok, select.error?.message).toBe(true)
    await page.locator('.board').click()
    const note = await snapshot()
    const ref = (label: string) => note.find((c) => c.label === label)!.ref
    expect(note.every((c) => !!c.label)).toBe(true)
    const edit = await page.evaluate(
      (steps) => window.agent.act({ steps }),
      [
        { ref: ref('Sticky note'), action: 'setValue', args: ['เริ่มเดโม'] },
        { ref: ref('Font size'), action: 'setValue', args: [34] },
      ],
    )
    expect(edit.ok, edit.error?.message).toBe(true)
    await expect(page.getByRole('textbox', { name: 'Sticky note' })).toHaveValue('เริ่มเดโม')
    await expect(page.getByRole('spinbutton', { name: 'Font size' })).toHaveValue('34')
    await expect(page.getByRole('button', { name: 'Auto font size' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    const remove = (approve: boolean) =>
      page.evaluate((answer) => {
        window.approve = answer
        return window.agent.act({ steps: [{ ref: 'Delete note', action: 'press' }] })
      }, approve)
    expect((await remove(false)).ok).toBe(false)
    await expect(page.locator('.board .postit')).toHaveCount(1)
    expect((await remove(true)).ok).toBe(true)
    await expect(page.locator('.board .postit')).toHaveCount(0)
  } finally {
    await server.close()
  }
})
