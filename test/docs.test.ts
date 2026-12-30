import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
  const say = name === 'README.md'
    ? [`The other ${b.off - b.oldRules.caught} had`, `missed ${b.hints.missed} of ${b.off}`, `on ${b.hints.falseAlarm} of ${b.runs - b.off} right answers`]
    : [`나머지 ${b.off - b.oldRules.caught}건`, `${b.off}건 중 ${b.hints.missed}건을 놓쳤고`, `맞는 답 ${b.runs - b.off}건 중 ${b.hints.falseAlarm}건`]
  for (const part of say) expect(read(name)).toContain(part)
})

test.each(['README.md', 'README.ko.md'])('the commands in %s work as they stand', name => {
  const here = (path: string) => new URL(`../${path}`, import.meta.url).pathname
  const cwd = mkdtempSync(join(tmpdir(), 'readme-'))
  const commands = read(name).split('\n').filter(line => line.startsWith('node src/cli.ts'))
  expect(commands).toHaveLength(3)
  for (const line of commands) execFileSync('sh', ['-c', line.replaceAll('src/cli.ts', here('src/cli.ts')).replaceAll('examples/', here('examples/'))], { cwd, stdio: 'pipe' })
  const file = (path: string) => readFileSync(join(cwd, path), 'utf8')
  expect(file('merged.md')).toBe(read('examples/ai.md').replace('Leeks', 'Leeks, two bunches'))
  expect(file('back.md')).toBe(file('merged.md').replace('[x] Milk', '[ ] Milk'))
  expect(file('back2.md')).toBe(read('examples/note.md'))
})

test('docs/vs-git.md shows what both tools do today', () => {
  expect(read('docs/vs-git.md')).toContain(table)
  for (const row of rows) expect(row.ours, row.name).toBe(row.want === 'refuse' ? 'refused' : row.want)
})
