import type { Mark } from './Reveal.tsx'

const W = 1080
const H = 1920
const TOP = 620
const BOTTOM = 1240
const LINE = W / 2

export type Story = { coat: string; question: string; low: string; high: string; yours: Mark; theirs: Mark; gap: number; verdict: string }

/** 1080 x 1920. Only ever made from a finished reveal about the person sharing it. */
export async function drawStory({ coat, question, low, high, yours, theirs, gap, verdict }: Story): Promise<Blob> {
  await Promise.all([document.fonts.load('800 96px "Hanken Grotesk"'), document.fonts.load('72px "Gochi Hand"')])
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const g = canvas.getContext('2d')!
  const text = (words: string, x: number, y: number, font: string, color = '#fff', align: CanvasTextAlign = 'center') => {
    Object.assign(g, { font, fillStyle: color, textAlign: align })
    g.fillText(words, x, y)
  }
  const wrap = (words: string, y: number, size: number, step: number) => {
    g.font = `800 ${size}px "Hanken Grotesk"`
    const lines = ['']
    for (const word of words.split(' ')) {
      const next = `${lines.at(-1)} ${word}`.trim()
      if (g.measureText(next).width > W - 180) lines.push(word)
      else lines[lines.length - 1] = next
    }
    lines.forEach((l, i) => text(l, LINE, y + i * step, `800 ${size}px "Hanken Grotesk"`))
  }
  g.fillStyle = coat
  g.fillRect(0, 0, W, H)
  wrap(question, 290, 76, 88)
  text(high, LINE, TOP - 34, '500 38px "Hanken Grotesk"')
  text(low, LINE, BOTTOM + 64, '500 38px "Hanken Grotesk"')

  Object.assign(g, { strokeStyle: '#fff', lineWidth: 8, lineCap: 'round' })
  const stroke = (x1: number, y1: number, x2: number, y2: number) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke() }
  stroke(LINE, TOP, LINE, BOTTOM)
  for (let i = 0; i <= 10; i++) stroke(LINE - (i % 5 ? 22 : 38), TOP + (i * (BOTTOM - TOP)) / 10, LINE + (i % 5 ? 22 : 38), TOP + (i * (BOTTOM - TOP)) / 10)

  const y = (v: number) => BOTTOM - ((BOTTOM - TOP) * v) / 100
  const mark = (m: Mark, side: -1 | 1, color: string) => {
    Object.assign(g, { strokeStyle: color, lineWidth: 16 })
    stroke(LINE - 52, y(m.value), LINE + 52, y(m.value))
    const align = side < 0 ? 'right' : 'left'
    text(m.name, LINE + side * 90, y(m.value) + 20, '72px "Gochi Hand"', color, align)
    text(String(m.value), LINE + side * 90, y(m.value) + 72, '700 44px "Hanken Grotesk"', color, align)
  }
  mark(theirs, 1, '#fff')
  mark(yours, -1, '#FFD84D')
  text(String(gap), LINE, 1530, '800 250px "Hanken Grotesk"')
  wrap(verdict, 1632, 56, 66)
  text(`Put You At · ${location.host}`, LINE, 1810, '500 38px "Hanken Grotesk"')
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no image'))), 'image/png'))
}
