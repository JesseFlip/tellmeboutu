import type { ExportedHandler } from '@cloudflare/workers-types'
import { createApp } from './app.ts'
import { connect, type Bindings } from './context.ts'
import { forgetOldKeys } from './retry.ts'

const app = createApp()

export default {
  fetch: app.fetch as never,
  async scheduled(_event, env) {
    await forgetOldKeys(connect(env.DB), new Date())
  },
} satisfies ExportedHandler<Bindings>
