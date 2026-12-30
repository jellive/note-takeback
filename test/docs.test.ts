import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import results from '../bench/results.json' with { type: 'json' }
import { rows, table } from '../scripts/vs-git.ts'

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')

test.each(['README.md', 'README.ko.md'])('%s shows the numbers of bench/results.json', name => {
  const cells = read(name).split('\n').filter(line => /^\| .*\| +\d+ \| +\d+ \|$/.test(line)).map(line => line.match(/\d+/g)!.slice(-2).map(Number))
  const { explore: a, holdout: b } = results
  expect(cells).toEqual([
    [a.runs, b.runs],
    [a.off, b.off],
    [a.oldRules.caught, b.oldRules.caught],
    [a.hints.caught, b.hints.caught],
    [a.hints.missed, b.hints.missed],
    [a.hints.falseAlarm, b.hints.falseAlarm],
  ])
  for (const n of [b.off - b.oldRules.caught, b.runs - b.off]) expect(read(name)).toMatch(new RegExp(`\\b${n}(\\b|건)`))
})

test('docs/vs-git.md shows what both tools do today', () => {
  expect(read('docs/vs-git.md')).toContain(table)
  for (const row of rows) expect(row.ours, row.name).toBe(row.want === 'refuse' ? 'refused' : row.want)
})
