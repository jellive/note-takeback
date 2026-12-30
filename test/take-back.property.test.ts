import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { receive, takeBack } from '../src/index.ts'
import { build, mess, messy, slots, style, write, writeAi } from './model.ts'

const runs = { numRuns: Number(process.env.RUNS ?? 5000) }
const text = (lines: string[]) => lines.map(line => `${line}\n`).join('')

/** Shuffles by a list of random numbers so that a failing order can be replayed. */
const shuffle = <T>(list: T[], keys: number[]) => list.map((x, i) => [keys[i % keys.length]! * (i + 1) % 101, x] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])

test('taking everything back, in any order, returns my note byte for byte', () => {
  return fc.assert(fc.property(slots, style, fc.array(fc.nat(100), { minLength: 5, maxLength: 5 }), (all, s, keys) => {
    const n = build(all)
    const mine = write(n.mine, s)
    let { text: note, receipt } = receive({ base: write(n.base, s), mine, theirs: writeAi(n.theirs, s) })
    for (const { id } of shuffle(receipt.changes, keys)) {
      const r = takeBack({ current: note, receipt, id })
      if (!r.ok) throw new Error(`refused ${id}: ${r.why}`)
      note = r.text
      receipt = r.receipt
    }
    expect(note).toBe(mine)
  }), runs)
})

test('also when the note is full of repeated and blank lines', () => {
  return fc.assert(fc.property(messy, style, fc.array(fc.nat(100), { minLength: 5, maxLength: 5 }), ({ base, mine, theirs }, s, keys) => {
    const m = write(mess(base, mine, 'mine'), s)
    let { text: note, receipt } = receive({ base: write(base, s), mine: m, theirs: writeAi(mess(base, theirs, 'ai'), s) })
    for (const { id } of shuffle(receipt.changes, keys)) {
      const r = takeBack({ current: note, receipt, id })
      if (!r.ok) throw new Error(`refused ${id}: ${r.why}`)
      note = r.text
      receipt = r.receipt
    }
    expect(note).toBe(m)
  }), runs)
})

test('after more edits elsewhere, exactly that one change is gone', () => {
  return fc.assert(fc.property(slots, fc.nat(), (all, pick) => {
    const n = build(all)
    const { text: note, receipt } = receive({ base: text(n.base), mine: text(n.mine), theirs: text(n.theirs) })
    fc.pre(receipt.changes.length > 0)
    const c = receipt.changes[pick % receipt.changes.length]!

    // Every line of the note, and who wrote it. I then keep editing lines and gaps that this change does not own.
    const lines = note.split('\n').slice(0, -1)
    const end = c.at + c.after.length
    const [current, want]: string[][] = [[], []]
    const add = (line: string) => { current.push(line); want.push(line) }
    lines.forEach((line, i) => {
      const own = i >= c.at && i < end
      const s = all[i % all.length]!
      if (i === c.at) c.before.forEach(b => want.push(b.trimEnd()))
      if (own) { current.push(line); return }
      // Gaps at the edge of the change have two equally good answers, so they are left alone here.
      if (s.gapLater && i !== c.at && i !== end) add(`later ${i}`)
      if (s.later === 'no') add(line)
      else if (s.later === 'edit') add(`${line} (later)`)
      else if (i === c.at - 1 || i === end) add(line)
    })
    if (c.at === lines.length) c.before.forEach(b => want.push(b.trimEnd()))

    const r = takeBack({ current: text(current), receipt, id: c.id })
    if (!r.ok) {
      // Bringing back a deleted line takes at least one neighbour that is still the same.
      expect(c.kind).toBe('delete')
      return
    }
    expect(r.text).toBe(text(want))
  }), runs)
})

test('a refusal never comes with a changed note, and a success only touches its own lines', () => {
  return fc.assert(fc.property(messy, messy, fc.nat(), (one, two, pick) => {
    const { text: note, receipt } = receive({ base: text(one.base), mine: text(mess(one.base, one.mine, 'mine')), theirs: text(mess(one.base, one.theirs, 'ai')) })
    fc.pre(receipt.changes.length > 0)
    const c = receipt.changes[pick % receipt.changes.length]!
    const current = mess(note.split('\n').slice(0, -1), two.mine, 'later')
    const r = takeBack({ current: text(current), receipt, id: c.id })
    if (!r.ok) {
      expect(r).not.toHaveProperty('text')
      return
    }
    const left = r.text.split('\n').slice(0, -1)
    let at = 0
    for (const line of current.filter(x => x.startsWith('later '))) {
      at = left.indexOf(line, at) + 1
      expect(at, `lost "${line}"`).toBeGreaterThan(0)
    }
    expect(left.length).toBe(current.length + c.before.length - c.after.length)
  }), runs)
})
