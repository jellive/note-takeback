import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { holdoutCases } from '../bench/notes.ts'
import { checkRewrite } from '../bench/old-rules.ts'
import { judge, resultsFile, scoreSet, SETS, tabulate, unfence } from '../bench/score.ts'

const base = '---\ntags: [x]\n---\n\n## Jobs\n- [ ] sweep the floor\n- [ ] oil the hinge\n\n```sh\nls\n```\n'
const made = { base, request: "I finished 'sweep the floor'. Tick it off.", expected: base.replace('[ ] sweep', '[x] sweep') }
const verdict = (answer: string) => judge('t', made, answer)

describe('scorer on made-up answers', () => {
  test('the exact answer is not off, with or without the final newline', () => {
    expect(verdict(made.expected)).toEqual({ id: 't', off: false, kinds: [], hints: [], oldRule: null })
    expect(verdict(made.expected.trimEnd()).off).toBe(false)
    expect(verdict(`${made.expected}\n\n`).off).toBe(false)
  })

  test('one dropped blank line is off, and a hint fires', () => {
    const v = verdict(made.expected.replace('hinge\n\n', 'hinge\n'))
    expect(v).toMatchObject({ off: true, kinds: ['dropped-blank'], hints: [{ type: 'lines-removed', lines: 1, blank: 1 }] })
  })

  test('a request that was not carried out is not-done', () => {
    expect(verdict(base)).toMatchObject({ off: true, kinds: ['not-done'], hints: [{ type: 'nothing-changed' }] })
  })

  test('a lost line and a changed line are told apart', () => {
    expect(verdict(made.expected.replace('- [ ] oil the hinge\n', '')).kinds).toEqual(['dropped-line'])
    expect(verdict(made.expected.replace('oil the hinge', 'oil the hinges')).kinds).toEqual(['other'])
  })

  test('a fence around the whole note is taken off, and only that', () => {
    expect(verdict(`\`\`\`markdown\n${made.expected}\`\`\`\n`).off).toBe(false)
    expect(verdict(`Here it is:\n\n\`\`\`\n${made.expected}\`\`\`\nDone.`).off).toBe(false)
    expect(verdict(`Here it is:\n\n${made.expected}`).off).toBe(true)
    // the code fence inside the note is the note's own
    expect(unfence(made.expected, base)).toBe(made.expected)
    const bare = base.replace('```sh', '```')
    expect(unfence(`Sure.\n${bare}`, bare)).toBe(`Sure.\n${bare}`)
  })

  test('the request pasted at the end is request-in-note', () => {
    const v = verdict(`${made.expected}\n${made.request}\n`)
    expect(v.kinds).toContain('request-in-note')
    expect(v.hints).toEqual([{ type: 'request-in-note', line: made.request }])
  })

  test('the old rules let small damage through and stop big damage', () => {
    expect(checkRewrite(base, base)).toBeNull()
    expect(checkRewrite(base, '')).toBe('emptied')
    expect(checkRewrite(base, base.replace('- [ ] oil the hinge', '... (rest unchanged)'))).toBe('omitted-marker')
  })

  test('counts caught, missed and false alarms', () => {
    const rows = [made.expected, base, made.expected.replace('oil the hinge', 'oil the hinges')].map(a => ({ model: 'm', verdict: verdict(a) }))
    expect(tabulate(rows)).toMatchObject({ runs: 3, off: 2, hints: { caught: 1, missed: 1, falseAlarm: 0 }, byModel: { m: { runs: 3, off: 2, undone: 1 } } })
  })
})

describe('saved data', () => {
  test('scoring it again gives bench/results.json', () => {
    const saved = JSON.parse(readFileSync(resultsFile, 'utf8'))
    expect(Object.fromEntries(SETS.map(set => [set, scoreSet(set).table]))).toEqual(saved)
  })

  test.each(SETS)('scoring %s again gives the saved verdicts', set => {
    expect(scoreSet(set).verdicts).toEqual(JSON.parse(readFileSync(new URL(`../bench/data/${set}/verdicts.json`, import.meta.url), 'utf8')))
  })

  test('the generator still makes the held-out notes that were sent', () => {
    expect(holdoutCases()).toEqual(JSON.parse(readFileSync(new URL('../bench/data/holdout/cases.json', import.meta.url), 'utf8')))
  })
})
