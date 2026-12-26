import type { ExportedHandler } from '@cloudflare/workers-types'
import { createApp } from './app.ts'
import { connect, type Bindings } from './context.ts'
import { forgetUnclaimed } from './crews.ts'
import { draw } from './draw.ts'
import { forgetOldLimits } from './limits.ts'
import { clearOldImages } from './pages.ts'
import { forgetOldKeys } from './retry.ts'

const app = createApp(draw)

export default {
  fetch: app.fetch as never,
  async scheduled(_event, env) {
    const now = new Date()
    await forgetOldKeys(connect(env.DB), now)
    await forgetOldLimits(env.DB, now)
    await forgetUnclaimed(env.DB, now)
    await clearOldImages(env.PREVIEWS, now)
  },
} satisfies ExportedHandler<Bindings>
