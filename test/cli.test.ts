import { spawnSync } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, test } from 'vitest'

const cli = join(import.meta.dirname, '../src/cli.ts')
const base = '# List\n- [ ] milk\n- [ ] eggs\n- [ ] bread\n'
const theirs = '# List\n- [x] milk\n- [x] eggs\n- [ ] bread\n'
let dir: string
const at = (name: string) => join(dir, name)
const put = (name: string, text: string | Uint8Array) => { writeFileSync(at(name), text); return at(name) }
const read = (name: string) => readFileSync(at(name), 'utf8')
const run = (...args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })
  return { code: r.status, out: r.stdout, err: r.stderr }
}

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'takeback-')) })

test('receive, keep editing, undo one', () => {
  const mine = put('note.md', base)
  const got = run('receive', put('base.md', base), mine, put('ai.md', theirs), '--receipt', at('r.json'))
  expect(got).toMatchObject({ code: 0, out: theirs })
  expect(got.err).toContain('1  - [ ] milk\n   → - [x] milk')
  expect(read('note.md')).toBe(base)

  put('note.md', got.out.replace('bread', 'rye bread'))
  const [asked, before] = [['undo', at('r.json'), '1', mine], read('r.json')]
  const undone = run(...asked)
  expect(run(...asked), 'looking first must not use the change up').toEqual(undone)
  expect(read('r.json')).toBe(before)
  expect(run(...asked, '--receipt', at('r.json'))).toEqual(undone)
  expect(undone).toMatchObject({ code: 0, out: '# List\n- [ ] milk\n- [x] eggs\n- [ ] rye bread\n' })
  put('note.md', undone.out)
  expect(run('undo', at('r.json'), '1', mine)).toMatchObject({ code: 1, out: '' })
  expect(run('undo', at('r.json'), '2', mine).out).toBe('# List\n- [ ] milk\n- [ ] eggs\n- [ ] rye bread\n')
})

describe('a refusal', () => {
  test('prints both texts, leaves stdout empty and the receipt alone', () => {
    run('receive', put('base.md', base), put('note.md', base), put('ai.md', theirs), '--receipt', at('r.json'))
    const before = read('r.json')
    const r = run('undo', at('r.json'), '1', put('note.md', theirs.replace('[x] milk', '[x] oat milk')), '--receipt', at('r.json'))
    expect(r).toMatchObject({ code: 1, out: '' })
    expect(r.err).toContain('- [ ] milk')
    expect(r.err).toContain('- [x] oat milk')
    expect(read('r.json')).toBe(before)
  })
})

test('says what was left out and what looks odd', () => {
  const r = run('receive', put('base.md', base), put('note.md', base.replace('milk', 'oat milk')), put('ai.md', '# List\n- [x] milk\n- [ ] eggs\nPlease tick off the milk\n'), '--request', 'Please tick off the milk')
  expect(r.code).toBe(0)
  expect(r.out).toContain('- [ ] oat milk')
  expect(r.err).toMatch(/Not merged.*\n   yours: - \[ \] oat milk\n   AI:    - \[x\] milk\n/)
  expect(r.err).toContain('your request ended up inside the note')
})

test('blank lines and spaces at the end of a line can be seen in the list', () => {
  const mine = 'a  \n\nb\n'
  expect(run('receive', put('base.md', mine), put('note.md', mine), put('ai.md', 'a\nb\n')).err).toContain('1  a··\n   → a\n2  (blank line)\n   → (nothing)\n')
})

test('a receipt never lands on top of a note', () => {
  const [b, mine, ai] = [put('base.md', base), put('note.md', base), put('ai.md', theirs)]
  expect(run('receive', b, mine, ai, '--receipt', mine)).toMatchObject({ code: 2, out: '' })
  expect(read('note.md')).toBe(base)
  expect(run('receive', b, mine, ai, '--receipt', at('r.json')).code).toBe(0)
  expect(run('receive', b, mine, ai, '--receipt', at('r.json')).code).toBe(0)
})

test('when the note cannot be written out, the change can still be taken back', () => {
  run('receive', put('base.md', base), put('note.md', base), put('ai.md', theirs), '--receipt', at('r.json'))
  put('merged.md', theirs)
  const before = read('r.json')
  const closed = openSync(at('merged.md'), 'r')
  const r = spawnSync(process.execPath, [cli, 'undo', at('r.json'), '1', at('merged.md'), '--receipt', at('r.json')], { stdio: ['ignore', closed, 'pipe'], encoding: 'utf8' })
  closeSync(closed)
  expect(r.status).toBe(2)
  expect(read('r.json')).toBe(before)
})

test('a note in another encoding is refused, not garbled', () => {
  const korean = Uint8Array.from([0xc7, 0xd2, 0x20, 0xc0, 0xcf, 0x0a]) // "할 일" in EUC-KR
  const r = run('receive', put('base.md', korean), put('note.md', korean), put('ai.md', theirs))
  expect(r).toMatchObject({ code: 2, out: '' })
  expect(r.err).toContain('UTF-8')
})

test('bad usage is told apart from a refusal', () => {
  expect(run().code).toBe(2)
  expect(run('receive', at('nope'), at('nope'), at('nope'))).toMatchObject({ code: 2, out: '' })
  expect(run('undo', put('r.json', '{"version":2,"lines":[],"open":false,"changes":[]}'), '1', put('note.md', base))).toMatchObject({ code: 2, out: '' })
  expect(run('undo', put('r.json', 'not json'), '1', put('note.md', base))).toMatchObject({ code: 2, out: '' })
})
