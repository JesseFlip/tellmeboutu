import { readdirSync, readFileSync } from 'node:fs'
import type { D1Database } from '@cloudflare/workers-types'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { seedSql } from '../../../db/seed.ts'
import { createApp } from './app.ts'

// These run against Cloudflare's own local D1, not a stand-in.
let stop: () => Promise<void>
let DB: D1Database
let now: Date
const app = createApp(() => now)
const NOON_IN_DALLAS = '2027-01-15T18:00:00Z'
const DAY = '2027-01-15'
const DALLAS = 'America/Chicago'

beforeAll(async () => {
  const platform = await getPlatformProxy<{ DB: D1Database }>({ persist: false })
  DB = platform.env.DB
  stop = platform.dispose
  const dir = new URL('../../../db/migrations/', import.meta.url)
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort())
    for (const sql of readFileSync(new URL(file, dir), 'utf8').split('--> statement-breakpoint')) await DB.prepare(sql).run()
  await DB.batch(seedSql('2027-01-10', 30, true).map((s) => DB.prepare(s)))
})
afterAll(() => stop?.())
beforeEach(() => { now = new Date(NOON_IN_DALLAS) })

type Reply = { status: number; body: any; cookie: string | null; setCookie: string | null }

/** A person with their own browser. */
class Person {
  cookie: string | null = null
  constructor(readonly name: string) {}
  async send(method: string, path: string, body?: unknown, key?: string): Promise<Reply> {
    const res = await app.request(`/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }, { DB, TOKEN_SECRET: 'test-secret' })
    const setCookie = res.headers.get('Set-Cookie')
    const cookie = setCookie?.split(';')[0] ?? null
    if (cookie) this.cookie = cookie
    return { status: res.status, body: await res.json(), cookie, setCookie }
  }
  get = (path: string) => this.send('GET', path)
  post = (path: string, body: unknown, key?: string) => this.send('POST', path, body, key)
  answerBody = (value: number, more: object = {}) =>
    ({ date: DAY, value, timeZone: DALLAS, newPlayer: { name: this.name, birthYear: 1999 }, ...more })
  answer = (value: number, more: object = {}, key?: string) => this.post('/answers', this.answerBody(value, more), key)
  async claim(code: string, name = this.name) {
    const seat = (await this.get(`/crews/${code}`)).body.others.find((o: any) => o.name === name)
    return this.post(`/crews/${code}/claim`, { seatId: seat.seatId })
  }
  async place(code: string, on: Record<string, number>, key?: string, date = DAY) {
    const { others } = (await this.get(`/crews/${code}`)).body
    return this.post(`/crews/${code}/placements`, {
      date, placements: Object.entries(on).map(([name, value]) => ({ seatId: others.find((o: any) => o.name === name).seatId, value })),
    }, key)
  }
}

async function start(friends: Record<string, number>, mine = 60) {
  const jesse = new Person('Jesse')
  await jesse.answer(mine)
  const res = await jesse.post('/crews', { date: DAY, timeZone: DALLAS, friends: Object.entries(friends).map(([name, value]) => ({ name, value })) })
  expect(res.status).toBe(201)
  return { jesse, code: res.body.code as string }
}

const newKey = () => crypto.randomUUID()
const tables = ['players', 'crews', 'seats', 'answers', 'placements', 'retry_keys']
const contents = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await DB.prepare(`select * from ${t} order by rowid`).all()).results])))
const count = async (t: string) => (await DB.prepare(`select count(*) n from ${t}`).first<{ n: number }>())!.n
const numbersIn = (x: unknown): number[] =>
  typeof x === 'number' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(numbersIn) : []

describe('a player', () => {
  it('is made by the first answer, with a private year-long cookie and only its hash stored', async () => {
    const maya = new Person('Maya')
    const res = await maya.answer(41)
    expect(res.body).toEqual({ date: DAY, you: { name: 'Maya', answer: 41 } })
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=31536000', 'Path=/']) expect(res.setCookie).toContain(part)
    const token = maya.cookie!.split('=')[1]!
    expect(JSON.stringify(await contents())).not.toContain(token)
    expect((await maya.get(`/today?tz=${DALLAS}`)).body).toMatchObject({ date: DAY, you: { name: 'Maya', answer: 41 } })
  })
  it('never exists for someone who could be under 18, and no birth year is kept', async () => {
    const before = await count('players')
    const res = await new Person('Kid').answer(41, { newPlayer: { name: 'Kid', birthYear: 2009 } })
    expect(res.status).toBe(403)
    expect(res.setCookie).toBeNull()
    expect(await count('players')).toBe(before)
    const { results } = await DB.prepare('select name from pragma_table_info(?)').bind('players').all()
    expect(JSON.stringify(results)).not.toMatch(/birth|year/)
  })
  it('keeps a locked answer', async () => {
    const p = new Person('Ana')
    await p.answer(10)
    expect((await p.answer(11)).body.error).toBe('locked')
    expect((await p.answer(10)).status).toBe(200)
  })
  it('remembers only the first crew that brought them', async () => {
    const a = await start({ Maya: 1 })
    const b = await start({ Maya: 1 })
    const maya = new Person('Maya')
    await maya.answer(41, { crew: a.code })
    await maya.answer(41, { crew: b.code })
    await maya.claim(a.code)
    await maya.claim(b.code)
    const row = await DB.prepare('select c.code from players p join crews c on c.id = p.origin_crew_id order by p.rowid desc limit 1').first()
    expect(row).toEqual({ code: a.code })
  })
})

describe('secrecy through the API', () => {
  it('never sends a hidden number, at every step and to everyone', async () => {
    // Every number is unique. After each step, each person may see exactly these.
    const { jesse, code } = await start({ Maya: 78, Dev: 23 }, 61)
    const maya = new Person('Maya'), dev = new Person('Dev'), stranger = new Person('Stranger')
    const sees = async (p: Person) => {
      const { question: _, ...rest } = (await p.get(`/crews/${code}`)).body
      return new Set(numbersIn(rest))
    }
    const expectSeen = async (j: number[], m: number[], d: number[]) => {
      expect(await sees(jesse), 'Jesse').toEqual(new Set(j))
      expect(await sees(maya), 'Maya').toEqual(new Set(m))
      expect(await sees(dev), 'Dev').toEqual(new Set(d))
      expect(await sees(stranger), 'a stranger').toEqual(new Set())
    }
    const quiet = (res: Reply, allowed: number[]) => {
      const { question: _, ...rest } = res.body
      expect(res.status).toBeLessThan(300)
      for (const n of numbersIn(rest)) expect(allowed).toContain(n)
    }
    await expectSeen([61, 78, 23], [], [])
    quiet(await maya.answer(41, { crew: code }), [41])
    await expectSeen([61, 78, 23], [], [])
    quiet(await maya.claim(code), [41, 78])
    await expectSeen([61, 78, 23, 41], [41, 78], [])
    quiet(await maya.place(code, { Dev: 34 }), [41, 78, 34])
    await expectSeen([61, 78, 23, 41], [41, 78, 34], [])
    quiet(await maya.place(code, { Jesse: 52 }), [41, 78, 34, 52, 61])
    await expectSeen([61, 78, 23, 41, 52], [41, 78, 34, 52, 61], [])
    quiet(await dev.answer(97, { crew: code }), [97])
    quiet(await dev.claim(code), [97, 23, 34])
    await expectSeen([61, 78, 23, 41, 52, 97], [41, 78, 34, 52, 61, 97], [97, 23, 34])
  })
  it('hides a guess from someone who holds a seat but has not answered today', async () => {
    const { jesse, code } = await start({ Maya: 78 })
    const maya = new Person('Maya')
    await maya.answer(41, { crew: code })
    await maya.claim(code)
    now = new Date('2027-01-16T18:00:00Z')
    await jesse.answer(12, { date: '2027-01-16' })
    await jesse.place(code, { Maya: 87 }, undefined, '2027-01-16')
    const { others, you } = (await maya.get(`/crews/${code}`)).body
    expect(you.answer).toBeNull()
    expect(others[0]).toMatchObject({ name: 'Jesse', answered: true, answer: { locked: true }, aboutYou: { locked: true } })
  })
  it('refuses to place anyone before you answer', async () => {
    const { jesse, code } = await start({ Maya: 78 })
    now = new Date('2027-01-16T18:00:00Z')
    expect((await jesse.place(code, { Maya: 5 }, undefined, '2027-01-16')).body.error).toBe('answer_first')
  })
})

describe('repeating a write with the same key', () => {
  it('changes nothing, for every write', async () => {
    const jesse = new Person('Jesse'), maya = new Person('Maya')
    const twice = async (who: Person, path: string, body: unknown) => {
      const key = newKey()
      const first = await who.post(path, body, key)
      expect(first.status, path).toBeLessThan(300)
      const before = await contents()
      expect(before.retry_keys!.length).toBeGreaterThan(0)
      now = new Date(now.getTime() + 60_000)
      const again = await who.post(path, body, key)
      expect({ status: again.status, body: again.body }, path).toEqual({ status: first.status, body: first.body })
      expect(await contents(), path).toEqual(before)
      return first.body
    }
    await twice(jesse, '/answers', jesse.answerBody(60))
    const { code, others } = await twice(jesse, '/crews', { date: DAY, timeZone: DALLAS, friends: [{ name: 'Maya', value: 78 }] })
    await twice(jesse, `/crews/${code}/seats`, { name: 'Dev' })
    await twice(maya, '/answers', maya.answerBody(41, { crew: code }))
    const view = await twice(maya, `/crews/${code}/claim`, { seatId: others[0].seatId })
    await twice(maya, `/crews/${code}/placements`, { date: DAY, placements: view.others.map((o: any) => ({ seatId: o.seatId, value: 9 })) })
  })
  it('gives a new player the same identity when the first reply was lost', async () => {
    const key = newKey()
    const lost = new Person('Maya'), retry = new Person('Maya')
    await lost.answer(41, {}, key)
    const before = await count('players')
    await retry.answer(41, {}, key)
    expect(retry.cookie).toBe(lost.cookie)
    expect(await count('players')).toBe(before)
  })
  it('makes one player from several copies sent at once', async () => {
    const key = newKey()
    const before = await count('players')
    const copies = Array.from({ length: 6 }, () => new Person('Maya'))
    const all = await Promise.all(copies.map((p) => p.answer(41, {}, key)))
    expect(all.map((r) => r.status)).toEqual(Array(6).fill(200))
    expect(new Set(copies.map((p) => p.cookie)).size).toBe(1)
    expect(await count('players')).toBe(before + 1)
  })
  it('makes one crew from several copies sent at once', async () => {
    const jesse = new Person('Jesse')
    await jesse.answer(60)
    const before = await count('crews')
    const key = newKey()
    const body = { date: DAY, timeZone: DALLAS, friends: [{ name: 'Maya', value: 78 }] }
    const all = await Promise.all(Array.from({ length: 6 }, () => jesse.post('/crews', body, key)))
    expect(new Set(all.map((r) => r.body.code)).size).toBe(1)
    expect(await count('crews')).toBe(before + 1)
  })
  it('refuses a key reused for another request or by another person', async () => {
    const { jesse, code } = await start({ Maya: 78 })
    const key = newKey()
    await jesse.post(`/crews/${code}/seats`, { name: 'Dev' }, key)
    expect((await jesse.post(`/crews/${code}/seats`, { name: 'Sam' }, key)).body.error).toBe('key_reused')
    const other = new Person('Ana')
    expect((await other.post(`/crews/${code}/seats`, { name: 'Dev' }, key)).status).toBe(401)
    await other.answer(3)
    expect((await other.post(`/crews/${code}/seats`, { name: 'Dev' }, key)).body.error).toBe('key_reused')
    expect((await jesse.post(`/crews/${code}/seats`, { name: 'Dev' }, 'short')).body.error).toBe('bad_key')
  })
})

describe('claiming a seat', () => {
  it('lets exactly one of several people in, and tells the rest', async () => {
    for (let round = 0; round < 5; round++) {
      const { code } = await start({ Maya: 78 })
      const people = ['A', 'B', 'C', 'D'].map((n) => new Person(n))
      await Promise.all(people.map((p) => p.answer(50)))
      const results = await Promise.all(people.map((p) => p.claim(code, 'Maya')))
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409])
      for (const r of results.filter((r) => r.status === 409))
        expect(r.body).toEqual({ error: 'seat_taken', message: 'That’s taken. Is it you?' })
      const winner = people[results.findIndex((r) => r.status === 200)]!
      expect((await winner.get(`/crews/${code}`)).body.you.name).toBe('Maya')
    }
  })
  it('gives one person one seat, even if they grab two at once', async () => {
    const { code } = await start({ Maya: 78, Dev: 20 })
    const p = new Person('Maya')
    await p.answer(41)
    const results = await Promise.all([p.claim(code, 'Maya'), p.claim(code, 'Dev')])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    expect(results.find((r) => r.status === 409)!.body.error).toBe('already_in')
  })
})

describe('a crew', () => {
  it('stops at 8 seats, even when friends are added at once', async () => {
    const { jesse, code } = await start({ A: 1, B: 2, C: 3, D: 4, E: 5 })
    const results = await Promise.all(['F', 'G', 'H', 'I'].map((name) => jesse.post(`/crews/${code}/seats`, { name })))
    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 409, 409])
    expect((await jesse.get(`/crews/${code}`)).body.others).toHaveLength(7)
  })
  it('keeps names unique, ignoring case in any alphabet', async () => {
    const { jesse, code } = await start({ Zoë: 1 })
    for (const name of ['ZOË', 'zoë', 'jesse']) expect((await jesse.post(`/crews/${code}/seats`, { name })).body.error).toBe('bad_name')
    const both = await Promise.all(['Élan', 'élan'].map((name) => jesse.post(`/crews/${code}/seats`, { name })))
    expect(both.map((r) => r.status >= 400).sort()).toEqual([false, true])
  })
  it('keeps the first of two different placements', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 20 })
    expect((await jesse.place(code, { Maya: 5 })).body.error).toBe('locked')
    await jesse.post(`/crews/${code}/seats`, { name: 'Sam' })
    const both = await Promise.all([jesse.place(code, { Sam: 1 }), jesse.place(code, { Sam: 2 })])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
  })
  it('opens at 6 a.m. where it was started and closes the last round for good', async () => {
    const { jesse, code } = await start({ Maya: 78 })
    now = new Date('2027-01-16T11:59:59Z')
    expect((await jesse.get(`/crews/${code}`)).body.date).toBe(DAY)
    now = new Date('2027-01-16T12:00:00Z')
    const view = (await jesse.get(`/crews/${code}`)).body
    expect(view.date).toBe('2027-01-16')
    expect(view.you.answer).toBeNull()
    expect((await jesse.place(code, { Maya: 78 })).body.error).toBe('round_closed')
    expect((await jesse.answer(60)).body.error).toBe('round_closed')
  })
  it('uses the crew’s day, and one answer counts in every crew on that date', async () => {
    now = new Date('2027-01-15T08:00:00Z') // January 15 in London, still 14 in Dallas
    const jesse = new Person('Jesse')
    await jesse.answer(60, { date: '2027-01-14' })
    await jesse.answer(33, { timeZone: 'Europe/London' })
    const make = async (date: string, timeZone: string) =>
      (await jesse.post('/crews', { date, timeZone, friends: [{ name: 'Maya', value: 1 }] })).body
    const dallas = await make('2027-01-14', DALLAS)
    const london = await make(DAY, 'Europe/London')
    expect([dallas.date, dallas.you.answer, london.date, london.you.answer]).toEqual(['2027-01-14', 60, DAY, 33])
    now = new Date('2027-01-15T12:00:00Z')
    expect((await jesse.get(`/crews/${dallas.code}`)).body).toMatchObject({ date: DAY, you: { answer: 33 } })
    // Someone in Dallas who comes from the London link plays London's date.
    now = new Date('2027-01-15T08:00:00Z')
    expect((await new Person('Maya').answer(5, { crew: london.code })).status).toBe(200)
  })
  it('uses codes without lookalikes and finds them in any case', async () => {
    const { jesse, code } = await start({ Maya: 78 })
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)
    expect((await jesse.get(`/crews/${code.toLowerCase()}`)).status).toBe(200)
    expect((await jesse.get('/crews/AAAAAA')).body.error).toBe('no_crew')
  })
})

it('refuses bad input without touching the database', async () => {
  const p = new Person('Ana')
  const before = await contents()
  for (const bad of [{ value: 101 }, { value: -1 }, { value: 4.5 }, { value: '50' }, { date: '2027-02-30' }, { timeZone: 'Mars' }, { extra: 1 }])
    expect((await p.answer(50, bad)).status, JSON.stringify(bad)).toBe(400)
  expect((await p.post('/crews', {})).status).toBe(400)
  expect((await p.answer(50, { newPlayer: undefined })).body.error).toBe('new_player')
  expect((await p.answer(50, { newPlayer: { name: '@ana', birthYear: 1990 } })).body.error).toBe('bad_name')
  expect(await contents()).toEqual(before)
})
