import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { receive } from '../src/index.ts'
import { build, mess, messy, slots, style, write, writeAi } from './model.ts'

const runs = { numRuns: Number(process.env.RUNS ?? 5000) }
const text = (lines: string[]) => lines.map(line => `${line}\n`).join('')

test('when nobody touched the same line, both sides are in the result exactly', () => {
  return fc.assert(fc.property(slots, style, (all, s) => {
    const n = build(all)
    if (!n.mine.length) s = { ...s, bom: false }
    const mine = write(n.mine, s)
    const r = receive({ base: write(n.base, s), mine, theirs: writeAi(n.theirs, s) })
    expect(r.skipped).toEqual([])
    // An empty note takes the AI's line endings; a note without a single line break has none to copy.
    const want = write(n.merged, !n.mine.length ? { ...s, eol: writeAi(n.theirs, s).includes('\n') ? s.aiEol : '\n', end: s.aiEnd } : mine.includes('\n') ? s : { ...s, eol: '\n' })
    expect(r.text).toBe(want)
  }), runs)
})

test('nothing I wrote ever disappears, whatever the AI returns', () => {
  return fc.assert(fc.property(messy, ({ base, mine, theirs }) => {
    const m = mess(base, mine, 'mine')
    const r = receive({ base: text(base), mine: text(m), theirs: text(mess(base, theirs, 'ai')) })
    const left = r.text.split('\n')
    let at = 0
    for (const line of m.filter(x => x.startsWith('mine '))) {
      at = left.indexOf(line, at) + 1
      expect(at, `lost "${line}"`).toBeGreaterThan(0)
    }
  }), runs)
})

test('what was not taken is handed back, not dropped', () => {
  return fc.assert(fc.property(messy, ({ base, mine, theirs }) => {
    const [m, t] = [mess(base, mine, 'mine'), mess(base, theirs, 'ai')]
    const r = receive({ base: text(base), mine: text(m), theirs: text(t) })
    const shown = new Set([...r.text.split('\n'), ...r.skipped.flatMap(x => x.theirs.map(y => y.replace(/\n$/, ''))), ...m, ...base])
    for (const line of t) expect(shown.has(line)).toBe(true)
  }), runs)
})
