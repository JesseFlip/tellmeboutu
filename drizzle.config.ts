import { defineConfig } from 'drizzle-kit'

export default defineConfig({ dialect: 'sqlite', schema: './apps/worker/src/schema.ts', out: './db/migrations' })
