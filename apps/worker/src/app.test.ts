import { readdirSync, readFileSync } from 'node:fs'
import type { D1Database, R2Bucket } from '@cloudflare/workers-types'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { seedSql } from '../../../db/seed.ts'
import { createApp } from './app.ts'
import { forgetUnclaimed } from './crews.ts'
import { network } from './limits.ts'
import { previewText, type Preview } from './preview.ts'

// These run against Cloudflare's own local D1, not a stand-in.
let stop: () => Promise<void>
let DB: D1Database
let PREVIEWS: R2Bucket
let limited = false
const drawn: Preview[] = []
let now: Date
const app = createApp(async (p) => { drawn.push(p); return new TextEncoder().encode(previewText(p)) }, () => now)
const NOON_IN_DALLAS = '2027-01-15T18:00:00Z'
const DAY = '2027-01-15'
const DALLAS = 'America/Chicago'

beforeAll(async () => {
  const platform = await getPlatformProxy<{ DB: D1Database; PREVIEWS: R2Bucket }>({ persist: false })
  DB = platform.env.DB
  PREVIEWS = platform.env.PREVIEWS
  stop = platform.dispose
  const dir = new URL('../../../db/migrations/', import.meta.url)
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort())
    for (const sql of readFileSync(new URL(file, dir), 'utf8').split('--> statement-breakpoint')) await DB.prepare(sql).run()
  await DB.batch(seedSql('2027-01-10', 30, true).map((s) => DB.prepare(s)))
})
afterAll(() => stop?.())
beforeEach(() => { now = new Date(NOON_IN_DALLAS); limited = false })

type Reply = { status: number; body: any; cookie: string | null; setCookie: string | null }

/** A person with their own browser. */
class Person {
  cookie: string | null = null
  constructor(readonly name: string, readonly ip = '203.0.113.1') {}
  async send(method: string, path: string, body?: unknown, key?: string): Promise<Reply> {
    const res = await app.request(`/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
        'CF-Connecting-IP': this.ip,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }, { DB, PREVIEWS, TOKEN_SECRET: 'test-secret', RATE_LIMITS: limited ? undefined : 'off' })
    const setCookie = res.headers.get('Set-Cookie')
    const cookie = setCookie?.startsWith('player=') ? setCookie.split(';')[0]! : null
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
const tables = ['players', 'crews', 'seats', 'answers', 'placements', 'retry_keys', 'world_guesses', 'reports']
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
    expect(res.cookie).toBeNull()
    expect(res.setCookie).toMatch(/^later=1; Max-Age=86400/)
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
    await expectSeen([61, 78, 23], [41], []) // Her own answer, which she can always see.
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

describe('taking a name off', () => {
  const seatOf = async (p: Person, code: string, name: string) => (await p.get(`/crews/${code}`)).body.others.find((o: any) => o.name === name).seatId
  it('needs no sign-in for an open name, and removes every placement on it', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 23 })
    const stranger = new Person('Nobody')
    const seat = await seatOf(stranger, code, 'Maya')
    const res = await stranger.send('DELETE', `/crews/${code}/seats/${seat}`)
    expect(res.status).toBe(200)
    expect(res.body.others.map((o: any) => o.name)).toEqual(['Jesse', 'Dev'])
    expect(JSON.stringify(await contents())).not.toContain(seat)
    expect((await stranger.send('DELETE', `/crews/${code}/seats/${seat}`)).status).toBe(200)
    expect((await jesse.get(`/crews/${code}`)).body.others).toHaveLength(1)
  })
  it('protects a claimed name from everyone but its owner and the creator', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 23 })
    const maya = new Person('Maya'), dev = new Person('Dev')
    for (const p of [maya, dev]) { await p.answer(41); await p.claim(code) }
    const mayaSeat = await seatOf(jesse, code, 'Maya'), devSeat = await seatOf(jesse, code, 'Dev')
    for (const p of [new Person('Nobody'), dev]) expect((await p.send('DELETE', `/crews/${code}/seats/${mayaSeat}`)).body.error).toBe('not_yours')
    expect((await maya.send('DELETE', `/crews/${code}/seats/${mayaSeat}`)).body.you).toBeNull()
    expect((await jesse.send('DELETE', `/crews/${code}/seats/${devSeat}`)).status).toBe(200)
  })
  it('works only through that crew’s own link', async () => {
    const a = await start({ Maya: 78 }), b = await start({ Dev: 23 })
    await b.jesse.send('DELETE', `/crews/${b.code}/seats/${await seatOf(a.jesse, a.code, 'Maya')}`)
    expect((await a.jesse.get(`/crews/${a.code}`)).body.others).toHaveLength(1)
  })
  it('happens by itself after 7 days if nobody claims it', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 23 })
    const maya = new Person('Maya')
    await maya.answer(41)
    await maya.claim(code)
    const names = async () => (await jesse.get(`/crews/${code}`)).body.others.map((o: any) => o.name)
    await forgetUnclaimed(DB, new Date(now.getTime() + 7 * 86_400_000))
    expect(await names()).toEqual(['Maya', 'Dev'])
    await forgetUnclaimed(DB, new Date(now.getTime() + 7 * 86_400_000 + 1))
    expect(await names()).toEqual(['Maya'])
  })
})

describe('reopening a seat', () => {
  it('is for the creator, and hides the day’s guesses from whoever claims it next', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 23 })
    const maya = new Person('Maya'), dev = new Person('Dev'), other = new Person('Other')
    await maya.answer(41); await maya.claim(code)
    await dev.answer(97); await dev.claim(code); await dev.place(code, { Maya: 34 })
    const seatId = (await maya.get(`/crews/${code}`)).body.you.seatId
    expect((await dev.post(`/crews/${code}/seats/${seatId}/reopen`, {})).body.error).toBe('not_yours')
    expect((await jesse.post(`/crews/${code}/seats/${seatId}/reopen`, {})).status).toBe(200)
    expect((await maya.get(`/crews/${code}`)).body.you).toBeNull()
    await other.answer(5)
    const { others } = (await other.claim(code, 'Maya')).body
    expect(others.map((o: any) => o.aboutYou)).toEqual([null, null])
  })
})

describe('deleting a player', () => {
  it('removes every row that refers to them, and leaves their friends playing', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 23 })
    const alone = (await jesse.post('/crews', { date: DAY, timeZone: DALLAS, friends: [{ name: 'Solo', value: 7 }] })).body.code
    const maya = new Person('Maya')
    await maya.answer(41, { crew: code }, newKey())
    await maya.claim(code)
    await maya.place(code, { Jesse: 52, Dev: 34 })
    await maya.post(`/crews/${code}/seats`, { name: 'Sam' })
    const jesseId = (await DB.prepare('select creator_id id from crews where code = ?').bind(code).first<{ id: string }>())!.id
    await DB.prepare('insert into world_guesses values (?, ?, 5)').bind(jesseId, DAY).run()
    const visitor = new Person('Visitor')
    await visitor.answer(12, { crew: alone })

    const res = await jesse.send('DELETE', '/me')
    expect(res.setCookie).toMatch(/^player=;.*Max-Age=0/)
    expect(JSON.stringify(await contents())).not.toContain(jesseId)
    expect((await jesse.get(`/today?tz=${DALLAS}`)).body.you).toBeNull()
    expect((await maya.get(`/crews/${alone}`)).status).toBe(404)
    const view = (await maya.get(`/crews/${code}`)).body
    expect(view).toMatchObject({ isCreator: true, startedBy: 'Maya', you: { answer: 41 } })
    expect(view.others.map((o: any) => o.name)).toEqual(['Sam'])
    expect((await visitor.get(`/today?tz=${DALLAS}`)).body.you.answer).toBe(12)
    expect((await jesse.send('DELETE', '/me')).status).toBe(200)
  })
})

describe('limits', () => {
  it('allows 10 crews a day, by player and by address', async () => {
    limited = true
    const p = new Person('Ana', '198.51.100.1')
    await p.answer(5)
    const make = (who: Person) => who.post('/crews', { date: DAY, timeZone: DALLAS, friends: [{ name: 'Maya', value: 1 }] })
    for (let i = 0; i < 10; i++) expect((await make(p)).status).toBe(201)
    expect((await make(p)).body.error).toBe('slow_down')
    const housemate = new Person('Bo', '198.51.100.1')
    await housemate.answer(5)
    expect((await make(housemate)).status).toBe(429)
    const neighbour = new Person('Cy', '198.51.100.2')
    await neighbour.answer(5)
    expect((await make(neighbour)).status).toBe(201)
  })
  it('stops someone guessing codes, but not people with working links', async () => {
    const { code } = await start({ Maya: 1 })
    limited = true
    const guesser = new Person('Eve', '198.51.100.9')
    for (let i = 0; i < 30; i++) expect((await guesser.get('/crews/AAAAAA')).status).toBe(404)
    expect((await guesser.get('/crews/AAAAAA')).status).toBe(429)
    expect((await guesser.get(`/crews/${code}`)).status).toBe(429)
    expect((await new Person('Dev', '198.51.100.10').get(`/crews/${code}`)).status).toBe(200)
    now = new Date(now.getTime() + 3_600_001)
    expect((await guesser.get(`/crews/${code}`)).status).toBe(200)
  })
  it('stores no address, and counts a whole IPv6 network as one', async () => {
    const { results } = await DB.prepare('select * from limits').all()
    expect(results.length).toBeGreaterThan(0)
    expect(JSON.stringify(results)).not.toContain('198.51')
    expect(network('2001:db8:1:2:aaaa::1')).toBe(network('2001:0db8:0001:0002::9'))
    expect(network('2001:db8:1:2::1')).not.toBe(network('2001:db8:1:3::1'))
    expect(network('2001:db8::1')).toBe('2001:db8:0:0')
  })
  it('makes someone who fails the age check wait, even with a new year', async () => {
    const send = (birthYear: number, cookie = '') => app.request('/api/answers', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(new Person('Kid').answerBody(5, { newPlayer: { name: 'Kid', birthYear } })),
    }, { DB, PREVIEWS, TOKEN_SECRET: 'test-secret' })
    expect((await send(2012)).status).toBe(403)
    expect((await send(1990, 'later=1')).status).toBe(403)
  })
})

describe('the preview image', () => {
  const image = (code: string, date = DAY) => app.request(`/og/c/${code}/${date}.png`, {}, { DB, PREVIEWS, TOKEN_SECRET: 'test-secret', RATE_LIMITS: 'off' })
  it('names the friends, holds no number, and is drawn once', async () => {
    const { code } = await start({ Maya: 78, Dev: 23, Sam: 9, Zoë: 4 })
    drawn.length = 0
    const before = await contents()
    const res = await image(code)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(await res.text()).toBe('Maya, Dev, Sam +1: where did Jesse put you?')
    await image(code, '2027-12-31')
    expect(drawn).toEqual([{ from: 'Jesse', names: ['Maya', 'Dev', 'Sam', 'Zoë'], coat: '#A32F1A' }])
    expect(await contents()).toEqual(before)
  })
  it('forgets a name once it is taken off', async () => {
    const { jesse, code } = await start({ Maya: 78, Dev: 23 })
    await image(code)
    const seat = (await jesse.get(`/crews/${code}`)).body.others[0].seatId
    const { id } = (await DB.prepare('select id from crews where code = ?').bind(code).first<{ id: string }>())!
    expect((await PREVIEWS.list({ prefix: `og/${id}/` })).objects).toHaveLength(1)
    await jesse.send('DELETE', `/crews/${code}/seats/${seat}`)
    expect((await PREVIEWS.list({ prefix: `og/${id}/` })).objects).toHaveLength(0)
    expect(await (await image(code)).text()).not.toContain('Maya')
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
