import { describe, expect, test } from 'vitest'
import { receive } from '../src/index.ts'

const list = '# Groceries\n- [ ] milk\n- [ ] eggs\n- [ ] bread\n- [ ] leek\n'
const swap = (text: string, a: string, b: string) => {
  if (!text.includes(a)) throw new Error(`fixture has no ${a}`)
  return text.replace(a, b)
}
const seen = (r: ReturnType<typeof receive>) => r.receipt.changes.map(c => [c.kind, c.before.join(''), c.after.join('')])

describe('merging', () => {
  test('takes the one line the AI changed', () => {
    const r = receive({ base: list, mine: list, theirs: swap(list, '[ ] milk', '[x] milk') })
    expect(r.text).toBe(swap(list, '[ ] milk', '[x] milk'))
    expect(seen(r)).toEqual([['replace', '- [ ] milk\n', '- [x] milk\n']])
    expect(r.skipped).toEqual([])
    expect(r.hints).toEqual([])
  })

  test('keeps edits on different lines, even when they touch', () => {
    const r = receive({ base: list, mine: swap(list, 'eggs', 'eggs, a dozen'), theirs: swap(list, '[ ] milk', '[x] milk') })
    expect(r.text).toBe('# Groceries\n- [x] milk\n- [ ] eggs, a dozen\n- [ ] bread\n- [ ] leek\n')
    expect(r.skipped).toEqual([])
  })

  test('on the same line my text stays and the AI text is handed back', () => {
    const r = receive({ base: list, mine: swap(list, 'milk', 'oat milk'), theirs: swap(list, '[ ] milk', '[x] milk') })
    expect(r.text).toBe(swap(list, 'milk', 'oat milk'))
    expect(r.receipt.changes).toEqual([])
    expect(r.skipped).toEqual([{ why: 'edited', before: ['- [ ] milk\n'], theirs: ['- [x] milk\n'], yours: ['- [ ] oat milk\n'] }])
  })

  test('does not bring back a line I deleted', () => {
    const r = receive({ base: list, mine: swap(list, '- [ ] eggs\n', ''), theirs: swap(list, '[ ] eggs', '[x] eggs') })
    expect(r.text).toBe(swap(list, '- [ ] eggs\n', ''))
    expect(r.skipped).toMatchObject([{ why: 'edited', yours: [] }])
  })

  test('does not guess where a new line goes when I rewrote both lines around it', () => {
    const mine = list.replace('- [ ] milk', 'buy oat milk').replace('- [ ] eggs', 'and a dozen eggs')
    const r = receive({ base: list, mine, theirs: swap(list, '- [ ] eggs\n', '- [ ] butter\n- [ ] eggs\n') })
    expect(r.text).toBe(mine)
    expect(r.skipped).toMatchObject([{ why: 'edited', theirs: ['- [ ] butter\n'] }])
  })

  test('two additions in the same place both survive, mine first', () => {
    const r = receive({ base: list, mine: `${list}- [ ] rice\n`, theirs: `${list}- [ ] tofu\n` })
    expect(r.text).toBe(`${list}- [ ] rice\n- [ ] tofu\n`)
  })

  test('the same edit on both sides is not a change', () => {
    const done = swap(list, '[ ] milk', '[x] milk')
    expect(receive({ base: list, mine: done, theirs: done })).toMatchObject({ text: done, skipped: [], receipt: { changes: [] } })
    const more = `${list}- [ ] rice\n`
    expect(receive({ base: list, mine: more, theirs: more })).toMatchObject({ text: more, skipped: [], receipt: { changes: [] } })
  })

  test('two neighbouring edits are two changes', () => {
    const r = receive({ base: list, mine: list, theirs: list.replace('[ ] milk', '[x] milk').replace('[ ] eggs', '[x] eggs') })
    expect(r.receipt.changes.map(c => c.after)).toEqual([['- [x] milk\n'], ['- [x] eggs\n']])
  })

  test('a ticked box and a new line under it are two changes', () => {
    const r = receive({ base: list, mine: list, theirs: swap(list, '- [ ] milk\n', '- [x] milk\n- [ ] butter\n') })
    expect(seen(r)).toEqual([['replace', '- [ ] milk\n', '- [x] milk\n'], ['insert', '', '- [ ] butter\n']])
  })

  test('a new line above a ticked box does not pair with the wrong line', () => {
    const r = receive({ base: list, mine: list, theirs: swap(list, '- [ ] milk\n- [ ] eggs\n', '- [ ] butter\n- [x] milk\n') })
    expect(seen(r)).toEqual([['insert', '', '- [ ] butter\n'], ['replace', '- [ ] milk\n', '- [x] milk\n'], ['delete', '- [ ] eggs\n', '']])
  })

  test('does not guess which of several identical lines was meant', () => {
    const base = 'top\nsame\nsame\nsame\nend\n'
    const r = receive({ base, mine: 'top\nsame\nsame\nend\n', theirs: 'top\nsame\nchanged\nsame\nend\n' })
    expect(r.text).toBe('top\nsame\nsame\nend\n')
    expect(r.skipped).toMatchObject([{ why: 'unclear', before: ['same\n'], theirs: ['changed\n'] }])
  })
})

describe('bytes I did not touch stay as they were', () => {
  test('line endings: an LF answer to a CRLF note is not a rewrite', () => {
    const mine = 'a\r\nb  \r\nc\r\n'
    const r = receive({ base: mine, mine, theirs: 'a\nb  \nC\n' })
    expect(r.text).toBe('a\r\nb  \r\nC\r\n')
    expect(r.receipt.changes).toHaveLength(1)
  })

  test('mixed line endings are left mixed', () => {
    const mine = 'a\r\nb\nc\r\n'
    expect(receive({ base: mine, mine, theirs: 'a\nB\nc\n' }).text).toBe('a\r\nB\r\nc\r\n')
  })

  test('decomposed Hangul is the same text', () => {
    const mine = '할 일\n우유\n'.normalize('NFD')
    const r = receive({ base: mine, mine, theirs: '할 일\n우유 두 개\n' })
    expect(r.text).toBe(`${'할 일\n'.normalize('NFD')}우유 두 개\n`)
    expect(r.receipt.changes).toHaveLength(1)
  })

  test('byte order mark stays at the front, also when the first line changes', () => {
    const mine = '\uFEFFa\nb\n'
    expect(receive({ base: mine, mine, theirs: 'a\nB\n' }).text).toBe('\uFEFFa\nB\n')
    expect(receive({ base: mine, mine, theirs: 'new\nA\nb\n' }).text).toBe('\uFEFFnew\nA\nb\n')
  })

  test('a byte order mark inside a line is part of the line', () => {
    const mine = 'a\uFEFFb\nc\n'
    expect(receive({ base: mine, mine, theirs: 'a\uFEFFb\nC\n' }).text).toBe('a\uFEFFb\nC\n')
  })

  test('my blank line survives when the AI deletes the last line under it', () => {
    expect(receive({ base: 'a\nb', mine: 'a\n\nb', theirs: 'a' }).text).toBe('a\n\n')
  })

  test('a missing or extra newline at the very end is not a change', () => {
    expect(receive({ base: 'a\nb', mine: 'a\nb', theirs: 'a\nb\n' })).toMatchObject({ text: 'a\nb', receipt: { changes: [] } })
    expect(receive({ base: 'a\nb\n', mine: 'a\nb\n', theirs: 'a\nb' })).toMatchObject({ text: 'a\nb\n', receipt: { changes: [] } })
    expect(receive({ base: 'a\nb', mine: 'a\nb', theirs: 'a\nb\nc\n' }).text).toBe('a\nb\nc')
  })

  test('empty notes and odd separators', () => {
    expect(receive({ base: '', mine: '', theirs: 'a\n' }).text).toBe('a\n')
    expect(receive({ base: '', mine: '', theirs: '' }).text).toBe('')
    const odd = 'one\u2028still one\ntwo\n'
    expect(receive({ base: odd, mine: odd, theirs: 'one\u2028still one\nTWO\n' }).receipt.changes).toHaveLength(1)
  })
})

describe('hints inform, they never block', () => {
  test('says so when nothing changed', () => {
    expect(receive({ base: list, mine: list, theirs: list }).hints).toEqual([{ type: 'nothing-changed' }])
  })

  test('counts lines that went missing, blank ones too', () => {
    const base = 'a\n\nb\nc\n'
    expect(receive({ base, mine: base, theirs: 'a\nb\n' }).hints).toEqual([{ type: 'lines-removed', lines: 2, blank: 1 }])
  })

  test('notices my own request pasted into the note', () => {
    const request = 'I bought milk, tick it off.\nKeep the rest.'
    const theirs = `${swap(list, '[ ] milk', '[x] milk')}\nRequest: I bought milk, tick it off.\n`
    expect(receive({ base: list, mine: list, theirs, request }).hints).toEqual([{ type: 'request-in-note', line: 'Request: I bought milk, tick it off.' }])
  })

  test('stays quiet when the note merely gains what was asked for', () => {
    const request = 'Add tofu to the end.\n- [ ] tofu for Friday'
    expect(receive({ base: list, mine: list, theirs: `${list}- [ ] tofu for Friday\n`, request }).hints).toEqual([])
    const already = `${list}Add tofu to the end.\n`
    expect(receive({ base: already, mine: already, theirs: swap(already, '[ ] milk', '[x] milk'), request }).hints).toEqual([])
    // The sentence was in the note before; the AI only edited that line.
    expect(receive({ base: already, mine: already, theirs: swap(already, 'Add tofu to the end.', 'Add tofu to the end. (done)'), request }).hints).toEqual([])
  })

  test('an apology instead of the note shows up as the whole note going away', () => {
    const r = receive({ base: list, mine: list, theirs: 'Sorry, I could not find that item.' })
    expect(r.hints).toEqual([{ type: 'lines-removed', lines: 4, blank: 0 }])
    expect(receive({ base: list, mine: list, theirs: '' }).hints).toEqual([{ type: 'lines-removed', lines: 5, blank: 0 }])
  })
})
