import * as fc from 'fast-check'

/** A note where every line and every gap has a known owner, so the right answer is known without merging anything. */
export type Slot = { line: 'keep' | 'mine' | 'ai' | 'mine-gone' | 'ai-gone'; gapMine: number; gapAi: number; later: 'no' | 'edit' | 'gone'; gapLater: number }

const slot: fc.Arbitrary<Slot> = fc.record({
  line: fc.constantFrom('keep', 'keep', 'keep', 'mine', 'ai', 'ai', 'mine-gone', 'ai-gone'),
  gapMine: fc.constantFrom(0, 0, 0, 1, 2),
  gapAi: fc.constantFrom(0, 0, 0, 1, 2),
  later: fc.constantFrom('no', 'no', 'edit', 'gone'),
  gapLater: fc.constantFrom(0, 0, 0, 1),
})

const byMine = (s?: Slot) => !!s?.line.startsWith('mine')
const byAi = (s?: Slot) => !!s?.line.startsWith('ai')

/** Slot i owns line i and the gap above it. The last slot only has a gap. */
export const slots = fc.array(slot, { minLength: 1, maxLength: 14 }).map(all => {
  for (let i = 0; i < all.length; i++) {
    const [up, here] = [all[i - 1], i === all.length - 1 ? undefined : all[i]]
    // A line put between two lines the other side rewrote has no single right answer — that is the "edited" case, tested elsewhere.
    if (byAi(up) && byAi(here)) all[i]!.gapMine = 0
    if (byMine(up) && byMine(here)) all[i]!.gapAi = 0
    if (all[i]!.gapMine && all[i]!.gapAi && (byMine(up) || byMine(here) || byAi(up) || byAi(here))) all[i]!.gapAi = 0
  }
  return all
})

const names = (tag: string, i: number, n: number) => Array.from({ length: n }, (_, k) => `${tag} ${i}.${k}`)

export function build(all: Slot[]) {
  const [base, mine, theirs, merged]: string[][] = [[], [], [], []]
  all.forEach((s, i) => {
    const [m, a] = [names('my new line', i, s.gapMine), names('ai new line', i, s.gapAi)]
    mine.push(...m); theirs.push(...a); merged.push(...m, ...a)
    if (i === all.length - 1) return
    const line = `line ${i}`
    base.push(line)
    if (s.line !== 'mine-gone') mine.push(s.line === 'mine' ? `${line} (me)` : line)
    if (s.line !== 'ai-gone') theirs.push(s.line === 'ai' ? `${line} (ai)` : line)
    if (s.line === 'mine') merged.push(`${line} (me)`)
    else if (s.line === 'ai') merged.push(`${line} (ai)`)
    else if (s.line === 'keep') merged.push(line)
  })
  return { base, mine, theirs, merged }
}

export const style = fc.record({ eol: fc.constantFrom('\n', '\r\n'), end: fc.boolean(), bom: fc.boolean(), aiEol: fc.constantFrom('\n', '\r\n'), aiEnd: fc.boolean() })
export type Style = typeof style extends fc.Arbitrary<infer T> ? T : never
export const write = (lines: string[], s: Style) => (s.bom ? '\uFEFF' : '') + lines.join(s.eol) + (s.end && lines.length ? s.eol : '')
export const writeAi = (lines: string[], s: Style) => lines.join(s.aiEol) + (s.aiEnd && lines.length ? s.aiEol : '')

/** Notes full of repeats and blank lines, edited blindly by both sides — nothing is guaranteed except what the tests demand. */
const word = fc.constantFrom('', '', '- [ ] a', '- [x] a', '- [ ] b', 'text', '---')
export const messy = fc.record({
  base: fc.array(word, { maxLength: 12 }),
  mine: fc.array(fc.tuple(fc.constantFrom('edit', 'add', 'drop'), fc.nat(), fc.nat()), { maxLength: 4 }),
  theirs: fc.array(fc.tuple(fc.constantFrom('edit', 'add', 'drop'), fc.nat(), fc.nat(), word), { maxLength: 4 }),
})
export function mess(lines: string[], ops: [string, number, number, string?][], tag: string) {
  const out = lines.slice()
  ops.forEach(([op, at, , text], n) => {
    const i = at % (out.length + 1)
    const line = text ?? `${tag} ${n}`
    if (op === 'add' || i === out.length) out.splice(i, 0, line)
    else if (op === 'edit') out[i] = line
    else out.splice(i, 1)
  })
  return out
}
