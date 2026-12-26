import { initWasm, Resvg } from '@resvg/resvg-wasm'
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm'
import satori, { init } from 'satori/standalone'
import layoutWasm from 'satori/layout.wasm'
import gochi from './fonts/gochi-hand.ttf'
import hanken from './fonts/hanken-grotesk-700.ttf'
import { previewText, type Preview } from './preview.ts'

const WIDTH = 1200
const HEIGHT = 630
const LINE = 990
const INK = '#14171A'
const YELLOW = '#FFD84D'

let ready: Promise<unknown> | undefined
const box = (style: object, children?: unknown) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } })

/** 1200 x 630. The covers sit at fixed heights that have nothing to do with anyone's placement. */
export async function draw(p: Preview & { coat?: string }): Promise<Uint8Array> {
  const letters = /^[ -~\u00A0-\u017F’]*$/
  if (![p.from, ...p.names].every((n) => letters.test(n))) throw new Error('a name uses letters outside our fonts')
  ready ??= Promise.all([init(layoutWasm), initWasm(resvgWasm)])
  await ready

  const covers = p.names.slice(0, 5)
  const ticks = Array.from({ length: 11 }, (_, i) =>
    box({ position: 'absolute', left: LINE - (i % 5 ? 14 : 24), top: 58 + i * 51, width: i % 5 ? 28 : 48, height: 4, borderRadius: 2, background: '#fff' }))
  const tree = box({ width: WIDTH, height: HEIGHT, background: p.coat ?? '#3A3F47', color: '#fff', position: 'relative', fontFamily: 'Hanken' }, [
    box({ position: 'absolute', left: 72, top: 72, width: 690, height: 400, alignItems: 'flex-start', fontSize: 68, lineHeight: 1.1, letterSpacing: -1 }, previewText(p)),
    box({ position: 'absolute', left: 72, bottom: 64, fontSize: 34 }, 'Put You At'),
    box({ position: 'absolute', left: LINE - 3, top: 60, width: 6, height: 510, borderRadius: 3, background: '#fff' }),
    ...ticks,
    ...covers.map((name, i) => {
      const top = 60 + (510 * (i + 1)) / (covers.length + 1) - 29
      return box({ position: 'absolute', left: LINE - 130, top, width: 260, height: 58, borderRadius: 6, background: YELLOW, color: INK,
        alignItems: 'center', justifyContent: 'center', fontFamily: 'Gochi', fontSize: name.length > 9 ? 36 : 42 }, `${name}: ?`)
    }),
  ])
  const svg = await satori(tree as never, {
    width: WIDTH, height: HEIGHT,
    fonts: [{ name: 'Hanken', data: hanken, weight: 700 }, { name: 'Gochi', data: gochi, weight: 400 }],
  })
  const image = new Resvg(svg)
  const rendered = image.render()
  const png = rendered.asPng()
  rendered.free()
  image.free()
  return png
}
