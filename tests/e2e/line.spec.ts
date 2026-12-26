import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 28, 12)) // Monday
  await page.goto('/')
})

const lock = (page: Page) => page.getByRole('button', { name: 'Lock it in' }).click()

/** Drags to a value with real pointer events, starting from somewhere else. */
async function drag(page: Page, value: number, x = 0.8) {
  const box = (await page.getByTestId('track').boundingBox())!
  const at = (v: number) => box.y + box.height * (1 - v / 100)
  await page.mouse.move(box.x + box.width * x, at(100 - value))
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * x, at(value), { steps: 6 })
  await page.mouse.up()
  await expect(page.getByTestId('number')).toHaveText(String(value))
}

async function putUp(page: Page, friends: [string, number][], mine = 60) {
  await drag(page, mine)
  await lock(page)
  await page.getByLabel('Who are you?').fill('Jesse')
  await page.getByRole('button', { name: 'That’s me' }).click()
  for (const [name] of friends) {
    await page.getByLabel('Who are you putting on the line?').fill(name)
    await page.keyboard.press('Enter')
  }
  await page.getByRole('button', { name: 'Put them on the line' }).click()
  for (const [name, value] of friends) {
    await expect(page.getByText(`Where would you put ${name}?`)).toBeVisible()
    await drag(page, value)
    await lock(page)
  }
}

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

test('passes the phone through a real reveal', async ({ page }) => {
  await putUp(page, [['Maya', 78], ['Dev', 20]])
  await page.getByRole('button', { name: 'Pass the phone' }).click()
  await expect(page.getByRole('heading')).toHaveText('Jesse put you on the line. Which one are you?')
  await expect(page.locator('#root')).not.toContainText('78')
  await page.getByRole('button', { name: /^Maya/ }).click()
  await expect(page.getByText('Jesse’s guess is locked until you answer.')).toBeVisible()
  await expect(page.locator('#root')).not.toContainText('78')
  await expect(page.getByTestId('name')).toHaveCount(0)
  await drag(page, 41)
  await lock(page)
  await expect(page.getByTestId('verdict')).toBeVisible()
  await expect(page.getByTestId('verdict')).toContainText('37 off. Jesse has never met you.')
  await expect(page.getByTestId('gap')).toContainText('37')
  await expect(page.getByTestId('live')).toHaveText('You said 41. Jesse put you at 78. 37 off. Jesse has never met you.')
  await page.getByRole('button', { name: 'Pass it on' }).click()
  await expect(page.getByText('🔴 Way off')).toBeVisible()
  await page.reload()
  await expect(page.getByText('🔴 Way off')).toBeVisible()
  await page.getByRole('button', { name: /^Dev/ }).click()
  await drag(page, 20)
  await lock(page)
  await expect(page.getByTestId('verdict')).toBeVisible()
  await expect(page.getByTestId('verdict')).toContainText('0 off. Slightly creepy.')
  await page.getByRole('button', { name: 'Pass it on' }).click()
  await expect(page.getByRole('heading')).toHaveText('That’s everyone.')
})

test('places 7 crowded names without a miss or an overlap', async ({ page }) => {
  const friends: [string, number][] = [
    ['Maximilianna', 50], ['Bartholomeos', 51], ['Christabelle', 49], ['Alexandrinas', 50],
    ['Montgomerysz', 52], ['Clementinaaa', 48], ['Evangelinaaa', 50],
  ]
  await putUp(page, friends, 50)
  expect(await expectNoOverlap(page)).toBe(8)
  for (const [name, value] of friends)
    await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveText(`${name}at ${value}`)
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
  await page.keyboard.press('Enter')
  await page.keyboard.type('Maya')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Put them on the line' }).press('Enter')
  await expect(slider).toBeFocused()
  await expect(slider).toHaveAccessibleName('Where would you put Maya?')
})

test('nudges without the guess, and copies when it cannot share', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { (window as any).sent = d } })
  })
  await putUp(page, [['Maya', 78]])
  await page.getByRole('button', { name: 'Nudge someone who isn’t here' }).click()
  await page.getByRole('button', { name: 'Nudge Maya', exact: true }).click()
  const sent = await page.evaluate(() => (window as any).sent)
  expect(Object.keys(sent)).toEqual(['text'])
  expect(sent.text).toContain('Maya, I put you on the line')
  expect(sent.text).not.toMatch(/\d/)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })
  })
  await page.getByRole('button', { name: 'Nudge Maya', exact: true }).click()
  await expect(page.getByText('Copied. Paste it to Maya.')).toBeVisible()
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }))
  await page.getByRole('button', { name: 'Copy a nudge for Maya' }).click()
  await expect(page.getByText('Maya, I put you on the line')).toBeVisible()
})

test('hides the next question until the tester brings it out', async ({ page }) => {
  await putUp(page, [['Maya', 78]])
  await page.getByRole('button', { name: 'Pass the phone' }).click()
  const next = page.getByRole('button', { name: 'Next question' })
  await expect(next).toHaveCount(0)
  await page.getByText('How likely are you to').click({ clickCount: 3 })
  await next.click()
  await drag(page, 30)
  await lock(page)
  await expect(page.getByText('Where would you put Maya?')).toBeVisible()
})
