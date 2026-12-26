import { expect, test, type Page } from '@playwright/test'
import { button, start } from './help.ts'

test.beforeEach(({ page }) => page.goto('/').then(() => {}))

async function expectNoOverlap(page: Page) {
  const { width } = page.viewportSize()!
  const names = page.getByTestId('name')
  const boxes = await names.evaluateAll((els) => els.map((e) => {
    const { left, right, top, bottom } = e.getBoundingClientRect()
    return { left, right, top, bottom, cut: e.scrollWidth > e.clientWidth }
  }))
  for (const [i, a] of boxes.entries()) {
    expect(a.cut, 'name is cut off').toBe(false)
    expect(a.left).toBeGreaterThanOrEqual(0)
    expect(a.right).toBeLessThanOrEqual(width)
    for (const b of boxes.slice(i + 1)) {
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5
      expect(apart, `${JSON.stringify(a)} overlaps ${JSON.stringify(b)}`).toBe(true)
    }
  }
  return boxes.length
}

test('places 7 crowded names without a miss or an overlap', async ({ page }) => {
  const friends: [string, number][] = [
    ['Maximilianna', 50], ['Bartholomeos', 51], ['Christabelle', 49], ['Alexandrinas', 50],
    ['Montgomerysz', 52], ['Clementinaaa', 48], ['Evangelinaaa', 50],
  ]
  await start(page, friends, 50)
  expect(await expectNoOverlap(page)).toBe(8)
  for (const [name, value] of friends)
    await expect(page.getByTestId('track').getByRole('listitem').filter({ hasText: name })).toHaveText(`${name}at ${value}`)
})

test('keeps the number clear of the thumb everywhere', async ({ page }) => {
  const box = (await page.getByTestId('track').boundingBox())!
  await page.mouse.move(box.x + 5, box.y + 50)
  await page.mouse.down()
  for (let i = 0; i <= 10; i++) {
    const x = box.x + 5 + ((box.width - 10) * i) / 10
    await page.mouse.move(x, box.y + box.height / 2)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const n = (await page.getByTestId('number').boundingBox())!
    expect(n.x > x + 20 || n.x + n.width < x - 20, `thumb at ${x}, number at ${n.x}`).toBe(true)
    expect(n.x).toBeGreaterThanOrEqual(0)
    expect(n.x + n.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
  await page.mouse.up()
})

test('will not lock a mark nobody moved', async ({ page }) => {
  await page.getByRole('button', { name: 'Lock it in' }).click({ force: true })
  await expect(page.getByText('Where are you?')).toBeVisible()
})

test('works from the keyboard and speaks the value', async ({ page }) => {
  const slider = page.getByRole('slider')
  await page.keyboard.press('Tab')
  await expect(slider).toBeFocused()
  await expect(slider).toHaveAccessibleName(/^How likely are you to .+ Where are you\?$/)
  for (const key of ['PageUp', 'PageUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'PageDown']) await page.keyboard.press(key)
  await expect(slider).toHaveValue('61')
  await expect(slider).toHaveAttribute('aria-valuetext', '61 out of 100')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('live')).toHaveText('Locked. You are at 61.')
  await page.keyboard.type('Jesse')
  await page.keyboard.press('Tab')
  await page.keyboard.type('1995')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Who are you putting on the line?')).toBeFocused()
  await page.keyboard.type('Maya')
  await page.keyboard.press('Enter')
  await button(page, 'Put them on the line').press('Enter')
  await expect(slider).toBeFocused()
  await expect(slider).toHaveAccessibleName('Where would you put Maya?')
})
