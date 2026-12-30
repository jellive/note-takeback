import { describe, expect, test } from 'vitest'
import { receive, takeBack, type Receipt } from '../src/index.ts'

const list = '# Groceries\n- [ ] milk\n- [ ] eggs\n- [ ] bread\n- [ ] leek\n'
const done = '# Groceries\n- [x] milk\n- [x] eggs\n- [ ] bread\n- [ ] leek\n'
const from = (base: string, theirs: string) => receive({ base, mine: base, theirs })
const ok = (r: ReturnType<typeof takeBack>) => {
  if (!r.ok) throw new Error(`refused: ${r.why}`)
  return r
}

test('takes back one change and leaves my later edit and the other change alone', () => {
  const { text, receipt } = from(list, done)
  const later = text.replace('leek', 'leeks, two bunches')
  expect(ok(takeBack({ current: later, receipt, id: 1 })).text).toBe('# Groceries\n- [ ] milk\n- [x] eggs\n- [ ] bread\n- [ ] leeks, two bunches\n')
})

test('works when I edited the line right next to it', () => {
  const { text, receipt } = from(list, done)
  expect(ok(takeBack({ current: text.replace('[x] eggs', '[x] eggs, a dozen'), receipt, id: 1 })).text)
    .toBe('# Groceries\n- [ ] milk\n- [x] eggs, a dozen\n- [ ] bread\n- [ ] leek\n')
})

test('neighbouring changes of one receipt can be taken back in turn', () => {
  const { text, receipt } = from(list, done)
  for (const order of [[1, 2], [2, 1]]) {
    let [note, slip]: [string, Receipt] = [text, receipt]
    for (const id of order) {
      const r = ok(takeBack({ current: note, receipt: slip, id }))
      note = r.text
      slip = r.receipt
    }
    expect(note).toBe(list)
  }
})

test('a second press says it was already taken back', () => {
  const { text, receipt } = from(list, done)
  const once = ok(takeBack({ current: text, receipt, id: 1 }))
  expect(takeBack({ current: once.text, receipt: once.receipt, id: 1 })).toMatchObject({ ok: false, why: 'already' })
  expect(takeBack({ current: text, receipt, id: 9 })).toMatchObject({ ok: false, why: 'no-such-change' })
})

test('refuses when I edited the changed line itself, and shows both texts', () => {
  const { text, receipt } = from(list, done)
  expect(takeBack({ current: text.replace('[x] milk', '[x] oat milk'), receipt, id: 1 }))
    .toEqual({ ok: false, why: 'edited', before: ['- [ ] milk\n'], yours: ['- [x] oat milk\n'] })
})

test('an old receipt cannot undo what the AI did later', () => {
  const first = from(list, done)
  const again = first.text.replace('[x] milk', '[x] milk, 2 cartons')
  const second = receive({ base: first.text, mine: first.text, theirs: again })
  expect(takeBack({ current: second.text, receipt: first.receipt, id: 1 })).toMatchObject({ ok: false, why: 'edited' })
  // Taken back once, then done again by the AI: that is the new receipt's change, not the old one's.
  const undone = ok(takeBack({ current: first.text, receipt: first.receipt, id: 1 }))
  const redo = receive({ base: undone.text, mine: undone.text, theirs: done })
  expect(takeBack({ current: redo.text, receipt: undone.receipt, id: 1 })).toMatchObject({ ok: false, why: 'already' })
  expect(ok(takeBack({ current: redo.text, receipt: redo.receipt, id: 1 })).text).toBe(undone.text)
})

describe('repeated lines', () => {
  const base = 'original\nsame\nsame\nsame\n'
  const { text, receipt } = from(base, 'same\nsame\nsame\nsame\n')

  test('refuses when it cannot tell which one I removed', () => {
    expect(takeBack({ current: 'same\nsame\nsame\n', receipt, id: 1 })).toMatchObject({ ok: false, why: 'unclear' })
  })
  test('is fine while the place is certain', () => {
    expect(ok(takeBack({ current: `${text}more\n`, receipt, id: 1 })).text).toBe(`${base}more\n`)
  })
  test('the same to-do under two headings', () => {
    const two = '## Today\n- [ ] call\n\n## Tomorrow\n- [ ] call\n'
    const r = from(two, '## Today\n- [ ] call\n\n## Tomorrow\n- [x] call\n')
    expect(ok(takeBack({ current: `intro\n${r.text}`, receipt: r.receipt, id: 1 })).text).toBe(`intro\n${two}`)
  })
})

test('refuses when I copied the changed line and rewrote the one below', () => {
  const { receipt } = from('a\np\nz\n', 'x\np\nz\n')
  expect(takeBack({ current: 'x\nx\nq\nz\n', receipt, id: 1 })).toMatchObject({ ok: false, why: 'unclear' })
})

test('does not rewrite the bytes of a last line it only passes by', () => {
  const [composed, decomposed] = ['끝'.normalize('NFC'), '끝'.normalize('NFD')]
  const { receipt } = from(`a\n${composed}`, `b\n${composed}`)
  expect(ok(takeBack({ current: `b\n${decomposed}`, receipt, id: 1 })).text).toBe(`a\n${decomposed}`)
})

describe('deleted and added lines', () => {
  const { text, receipt } = from(list, list.replace('- [ ] eggs\n', ''))
  test('brings a deleted line back next to a line I have edited since', () => {
    expect(ok(takeBack({ current: text.replace('milk', 'oat milk'), receipt, id: 1 })).text)
      .toBe('# Groceries\n- [ ] oat milk\n- [ ] eggs\n- [ ] bread\n- [ ] leek\n')
  })
  test('also between two lines I have only ticked', () => {
    expect(ok(takeBack({ current: text.replace('[ ] milk', '[x] milk').replace('[ ] bread', '[x] bread'), receipt, id: 1 })).text)
      .toBe('# Groceries\n- [x] milk\n- [ ] eggs\n- [x] bread\n- [ ] leek\n')
  })
  test('goes below a line I have written into the same gap', () => {
    expect(ok(takeBack({ current: text.replace('- [ ] bread', 'my line\n- [ ] bread'), receipt, id: 1 })).text)
      .toBe('# Groceries\n- [ ] milk\nmy line\n- [ ] eggs\n- [ ] bread\n- [ ] leek\n')
  })
  test('refuses when nothing next to the gap is left to go by', () => {
    expect(takeBack({ current: text.replace('milk', 'oat milk').replace('bread', 'rye bread'), receipt, id: 1 })).toMatchObject({ ok: false, why: 'edited' })
    expect(takeBack({ current: '# Groceries\nall done\n- [ ] leek\n', receipt, id: 1 })).toMatchObject({ ok: false, why: 'edited' })
  })
  test('refuses to remove an added block I wrote into', () => {
    const { text, receipt } = from(list, `${list}\n## Notes\nring the bell\n`)
    expect(takeBack({ current: text.replace('## Notes\n', '## Notes\nnot after nine\n'), receipt, id: 1 })).toMatchObject({ ok: false, why: 'edited' })
  })
})

test('an answer that wiped the note is fully reversible, byte for byte', () => {
  for (const mine of ['\uFEFFa\r\n\r\nb  \r\n', 'a\n\nb', 'a\n\n\r\nb', '할 일\n'.normalize('NFD'), '\n\n']) {
    for (const theirs of ['', 'Sorry, I cannot find it.', 'a']) {
      const r = receive({ base: mine, mine, theirs })
      let [note, slip]: [string, Receipt] = [r.text, r.receipt]
      for (const { id } of r.receipt.changes) ({ text: note, receipt: slip } = ok(takeBack({ current: note, receipt: slip, id })))
      expect(note).toBe(mine)
    }
  }
})

test('a wiped note without a final line break comes back without one', () => {
  const { text, receipt } = receive({ base: 'a\nb\nc', mine: 'a\nc', theirs: 'b' })
  expect(text).toBe('')
  const first = ok(takeBack({ current: text, receipt, id: 1 }))
  expect(ok(takeBack({ current: first.text, receipt: first.receipt, id: 2 })).text).toBe('a\nc')
})

test('a line that starts with a byte order mark, as in joined files, can be taken back', () => {
  const { text, receipt } = from('head\nmiddle\n', 'head\n\uFEFFchanged\n')
  expect(ok(takeBack({ current: text, receipt, id: 1 })).text).toBe('head\nmiddle\n')
})

test('a refusal is not sticky and does not touch the receipt', () => {
  const { text, receipt } = from(list, done)
  const copy = structuredClone(receipt)
  takeBack({ current: text.replace('[x] milk', 'gone'), receipt, id: 1 })
  expect(receipt).toEqual(copy)
  expect(ok(takeBack({ current: text, receipt, id: 1 })).text).toBe(done.replace('[x] milk', '[ ] milk'))
})

test('a note of ten thousand lines answers well within a second', () => {
  const base = Array.from({ length: 10_000 }, (_, i) => (i % 3 ? `line ${i % 700}` : '')).join('\n')
  const lines = base.split('\n')
  const theirs = lines.map((x, i) => (i % 97 === 1 ? `${x} (ai)` : x)).join('\n')
  const mine = lines.map((x, i) => (i % 89 === 2 ? `${x} (me)` : x)).join('\n')
  let t = performance.now()
  const r = receive({ base, mine, theirs })
  expect(performance.now() - t).toBeLessThan(1000)
  expect(r.receipt.changes.length).toBeGreaterThan(90)
  t = performance.now()
  ok(takeBack({ current: `${r.text}\nmore`, receipt: r.receipt, id: 40 }))
  expect(performance.now() - t).toBeLessThan(1000)
})
