// Re-scores the saved model answers. Reads files only: node bench/score.ts
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { receive, type Hint } from '../src/index.ts'
import { checkRewrite, diffOps, type Refusal } from './old-rules.ts'

export type Case = { base: string; request: string; expected: string }
export type Run = { id: string; case: string; model: string; status: 'ok' | 'failed'; seconds?: number }
export type Kind = 'dropped-blank' | 'dropped-line' | 'not-done' | 'request-in-note' | 'other'
export type Verdict = { id: string; off: boolean; kinds: Kind[]; hints: Hint[]; oldRule: Refusal | null }
export type Table = {
  runs: number
  off: number
  oldRules: { caught: number; falseAlarm: number }
  hints: { caught: number; missed: number; falseAlarm: number }
  byModel: Record<string, { runs: number; off: number; undone: number }>
  kinds: Record<Kind, number>
}

export const SETS = ['explore', 'holdout'] as const
const dataDir = join(import.meta.dirname, 'data')
export const resultsFile = join(import.meta.dirname, 'results.json')

const FENCE = /^(`{3,}|~{3,})(.*)$/

/** Takes off a code fence that wraps the whole note, and whatever is outside it. Nothing else. */
export function unfence(answer: string, base: string): string {
  const rows = answer.split('\n')
  const open = rows.findIndex(row => FENCE.test(row))
  if (open < 0) return answer
  const [, mark, info] = FENCE.exec(rows[open]!)!
  if (!['', 'markdown', 'md'].includes(info!.trim().toLowerCase())) return answer
  const closes = (row: string) => row.trimEnd().length >= mark!.length && [...row.trimEnd()].every(c => c === mark![0])
  const close = rows.findLastIndex(closes)
  if (close <= open) return answer
  const inner = rows.slice(open + 1, close)
  const first = (list: string[]) => list.find(row => row.trim())
  const wraps = [...rows.slice(0, open), ...rows.slice(close + 1)].every(row => !row.trim())
  return wraps || first(inner) === first(base.split('\n')) ? inner.join('\n') : answer
}

function toLines(text: string): string[] {
  const rows = text.split('\n')
  while (rows.length && !rows.at(-1)!.trim()) rows.pop()
  return rows
}

/** The lines of `a` that `b` does not have, counting repeats. */
function without(a: string[], b: string[]): string[] {
  const left = new Map<string, number>()
  for (const line of b) left.set(line, (left.get(line) ?? 0) + 1)
  return a.filter(line => {
    const n = left.get(line) ?? 0
    left.set(line, n - 1)
    return n <= 0
  })
}

/** Takes one of each line in `drop` out of `lines`, as far as `budget` allows. */
function take(lines: string[], budget: string[]): string[] {
  return lines.filter(line => {
    const k = budget.indexOf(line)
    if (k < 0) return true
    budget.splice(k, 1)
    return false
  })
}

export function kindsOf({ base, request, expected }: Case, answer: string): Kind[] {
  const [b, want, got] = [toLines(base), toLines(expected), toLines(answer)]
  const ops = diffOps(want, got)
  if (!ops.length) return []
  const kinds = new Set<Kind>()

  const asked = without(want, b) // lines the request should have produced
  const missing = without(asked, got)
  if (missing.length) kinds.add('not-done')
  const stale = without(without(b, want), without(b, got)) // old versions still in the answer

  const quoted = request.split('\n').map(line => line.trim()).filter(line => line.length >= 8)
  const pasted = (line: string) => !want.includes(line) && !b.includes(line) && quoted.some(q => line.includes(q))
  if (got.some(pasted)) kinds.add('request-in-note')

  const [gone, kept] = [[...missing], [...stale]]
  const blank = (line: string) => !line.trim()
  for (const o of ops) {
    const e = take(want.slice(o.i1, o.i2), gone)
    const a = take(got.slice(o.j1, o.j2), kept).filter(line => !pasted(line))
    const [eb, ab] = [e.filter(blank).length, a.filter(blank).length]
    const [en, an] = [e.length - eb, a.length - ab]
    if (eb > ab) kinds.add('dropped-blank')
    if (en > an) kinds.add('dropped-line')
    if (an > 0 || ab > eb) kinds.add('other')
  }
  if (!kinds.size) kinds.add('other')
  return [...kinds].sort()
}

export function judge(id: string, c: Case, raw: string): Verdict {
  const answer = unfence(raw, c.base)
  const off = toLines(answer).join('\n') !== toLines(c.expected).join('\n')
  const { hints } = receive({ base: c.base, mine: c.base, theirs: answer, request: c.request })
  return { id, off, kinds: off ? kindsOf(c, answer) : [], hints, oldRule: checkRewrite(c.base, answer) }
}

export function tabulate(rows: { model: string; verdict: Verdict }[]): Table {
  const table: Table = {
    runs: rows.length,
    off: 0,
    oldRules: { caught: 0, falseAlarm: 0 },
    hints: { caught: 0, missed: 0, falseAlarm: 0 },
    byModel: {},
    kinds: { 'dropped-blank': 0, 'dropped-line': 0, 'not-done': 0, 'request-in-note': 0, other: 0 },
  }
  for (const { model, verdict } of [...rows].sort((a, b) => a.model.localeCompare(b.model))) {
    const m = (table.byModel[model] ??= { runs: 0, off: 0, undone: 0 })
    m.runs++
    if (verdict.off) {
      table.off++
      m.off++
    }
    if (verdict.kinds.includes('not-done')) m.undone++
    for (const kind of verdict.kinds) table.kinds[kind]++
    if (verdict.oldRule) table.oldRules[verdict.off ? 'caught' : 'falseAlarm']++
    if (verdict.hints.length) table.hints[verdict.off ? 'caught' : 'falseAlarm']++
    else if (verdict.off) table.hints.missed++
  }
  return table
}

export function loadRuns(set: string): Run[] {
  const dir = join(dataDir, set, 'runs')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter(name => name.endsWith('.jsonl'))
    .sort()
    .flatMap(name => readFileSync(join(dir, name), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as Run))
}

export function scoreSet(set: string) {
  const cases = JSON.parse(readFileSync(join(dataDir, set, 'cases.json'), 'utf8')) as Record<string, Case>
  const runs = loadRuns(set)
  const rows = runs
    .filter(run => run.status === 'ok')
    .map(run => ({ model: run.model, verdict: judge(run.id, cases[run.case]!, readFileSync(join(dataDir, set, 'raw', `${run.id}.md`), 'utf8')) }))
    .sort((a, b) => a.verdict.id.localeCompare(b.verdict.id))
  return { table: tabulate(rows), verdicts: rows.map(r => r.verdict), failed: runs.filter(run => run.status === 'failed').map(run => run.id) }
}

function print(set: string, { table, failed }: ReturnType<typeof scoreSet>) {
  console.log(`\n${set}: ${table.runs} runs, ${table.off} off, ${failed.length} failed calls left out`)
  console.table(table.byModel)
  console.table(table.kinds)
  console.log(`hints:     pointed at ${table.hints.caught} of ${table.off} off answers, missed ${table.hints.missed}, fired on ${table.hints.falseAlarm} correct ones`)
  console.log(`old rules: rejected ${table.oldRules.caught} of ${table.off} off answers and ${table.oldRules.falseAlarm} correct ones`)
}

if (process.argv[1] === import.meta.filename) {
  const results: Record<string, Table> = {}
  for (const set of SETS) {
    const scored = scoreSet(set)
    results[set] = scored.table
    writeFileSync(join(dataDir, set, 'verdicts.json'), `[\n${scored.verdicts.map(v => JSON.stringify(v)).join(',\n')}\n]\n`)
    print(set, scored)
  }
  writeFileSync(resultsFile, `${JSON.stringify(results, null, 2)}\n`)
}
