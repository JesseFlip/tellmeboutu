import { expect, type Browser, type Page } from '@playwright/test'

export const lock = (page: Page) => page.getByRole('button', { name: 'Lock it in' }).click()
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })

/** Drags to a value with real pointer events, starting from somewhere else. */
export async function drag(page: Page, value: number, x = 0.8) {
  const box = (await page.getByTestId('track').boundingBox())!
  const at = (v: number) => box.y + box.height * (1 - v / 100)
  await page.mouse.move(box.x + box.width * x, at(100 - value))
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * x, at(value), { steps: 6 })
  await page.mouse.up()
  await expect(page.getByTestId('number')).toHaveText(String(value))
}

/** Answers as someone new and puts friends up. Ends on the crew page. */
export async function start(page: Page, friends: [string, number][], mine = 60, me = 'Jesse') {
  await page.goto('/')
  await drag(page, mine)
  await lock(page)
  await page.getByLabel('First name').fill(me)
  await page.getByLabel('What year were you born?').selectOption('1995')
  await button(page, 'That’s me').click()
  for (const [name] of friends) {
    await page.getByLabel('Who are you putting on the line?').fill(name)
    await page.keyboard.press('Enter')
  }
  await button(page, 'Put them on the line').click()
  for (const [name, value] of friends) await place(page, name, value)
  await expect(page).toHaveURL(/\/c\/[A-Z0-9]{6}$/)
  await expect(button(page, 'Send it to them')).toBeVisible()
  return page.url()
}

export async function place(page: Page, name: string, value: number) {
  await expect(page.getByText(`Where would you put ${name}?`)).toBeVisible()
  await drag(page, value)
  await lock(page)
}

/** Another person, on another phone. */
export async function phone(browser: Browser, like: Page) {
  const reduced = await like.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const context = await browser.newContext({ viewport: like.viewportSize(), hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  return context.newPage()
}

/** Opens a friend's link, answers, and stops at the first reveal. */
export async function join(page: Page, link: string, name: string, mine: number) {
  await page.goto(link)
  await button(page, new RegExp(`^${name}`)).click()
  await expect(page.getByText('guess is locked until you answer.')).toBeVisible()
  await drag(page, mine)
  await lock(page)
  await page.getByLabel('What year were you born?').selectOption('1990')
  await button(page, 'That’s me').click()
}
