import type { HTMLRewriter as Rewriter, R2Bucket, Response as CfResponse } from '@cloudflare/workers-types'
import { coatFor, gameDate } from '@putyouat/shared'
import type { Hono } from 'hono'
import { Refusal, type App, type Ctx } from './context.ts'
import { findCrewFor, previewOf } from './crews.ts'
import { sha256 } from './crypto.ts'
import { previewText, type Preview } from './preview.ts'

declare const HTMLRewriter: typeof Rewriter

export type Draw = (p: Preview) => Promise<Uint8Array>

const KEEP = 2 * 86_400_000

/** The link page and its preview image. Both only read: a chat app fetching them changes nothing. */
export function addPages(app: Hono<App>, draw: Draw) {
  app.get('/c/:code', async (c) => {
    const page = await c.env.ASSETS.fetch(new URL('/', c.req.url).href) as unknown as Response
    const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' }
    let crew
    try {
      crew = await findCrewFor(c)
    } catch (e) {
      if (!(e instanceof Refusal)) throw e
      return new Response(page.body, { status: e.status, headers })
    }
    const text = previewText(await previewOf(c.get('db'), crew))
    const date = gameDate(c.get('now'), crew.timezone)
    const { origin } = new URL(c.req.url)
    const tags: Record<string, string> = {
      'og:title': text,
      'og:description': 'Answer first. Then see.',
      'og:url': `${origin}/c/${crew.code}`,
      'og:image': `${origin}/og/c/${crew.code}/${date}.png`,
      'og:image:alt': text,
      description: 'Answer first. Then see.',
    }
    const rewriter = new HTMLRewriter().on('title', { element: (el) => { el.setInnerContent(text) } })
    for (const [name, value] of Object.entries(tags))
      rewriter.on(`meta[property="${name}"], meta[name="${name}"]`, { element: (el) => { el.setAttribute('content', value) } })
    const out = rewriter.transform(page as unknown as CfResponse) as unknown as Response
    return new Response(out.body, { headers })
  })

  app.get('/og/c/:code/:file', async (c) => {
    const headers = { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300', 'X-Robots-Tag': 'noindex' }
    const crew = await findCrewFor(c)
    try {
      return new Response(await image(c, crew, draw) as BodyInit, { headers })
    } catch (e) {
      console.error('Preview image failed:', e instanceof Error ? e.message : 'unknown')
      const plain = await c.env.ASSETS.fetch(new URL('/og.png', c.req.url).href) as unknown as Response
      return new Response(plain.body, { headers })
    }
  })
}

/** Always the crew's current day, whatever date the link carries, so no future day can be asked for. */
async function image(c: Ctx, crew: Awaited<ReturnType<typeof findCrewFor>>, draw: Draw) {
  const date = gameDate(c.get('now'), crew.timezone)
  const preview = { ...await previewOf(c.get('db'), crew), coat: coatFor(date).hex }
  // The names are part of the key, so taking a name off makes a new image.
  const key = `${folder(crew.id)}${date}-${(await sha256(JSON.stringify(preview))).slice(0, 16)}.png`
  const saved = await c.env.PREVIEWS.get(key)
  if (saved) return await saved.arrayBuffer()
  const png = await draw(preview)
  await c.env.PREVIEWS.put(key, png)
  return png
}

const folder = (crewId: string) => `og/${crewId}/`

async function clear(bucket: R2Bucket, prefix: string, old: (uploaded: Date) => boolean) {
  let cursor: string | undefined
  do {
    const page = await bucket.list({ prefix, cursor })
    const keys = page.objects.filter((o) => old(o.uploaded)).map((o) => o.key)
    if (keys.length) await bucket.delete(keys)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
}

/** Drops saved images that still show a removed name. */
export const clearImages = (bucket: R2Bucket, crewId: string) => clear(bucket, folder(crewId), () => true)
export const clearOldImages = (bucket: R2Bucket, now: Date) => clear(bucket, 'og/', (d) => now.getTime() - d.getTime() > KEEP)
