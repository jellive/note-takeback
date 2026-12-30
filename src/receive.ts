import { edits, locator, type Hunk } from './align.ts'
import { body, eolOf, isOpen, join, toRows } from './lines.ts'

/** One edit by the AI. `at` counts lines of the receipt, `before` and `after` keep their line endings. */
export type Change = { id: number; kind: 'replace' | 'insert' | 'delete'; before: string[]; after: string[]; at: number; undone: boolean }
/** An edit that was left out because I had changed the same lines, or because its place could not be told. */
export type Skipped = { why: 'edited' | 'unclear'; before: string[]; theirs: string[]; yours: string[] }
/** The note right after the AI's edits went in, and what they were. `open`: its last line had no line break. */
export type Receipt = { version: 1; lines: string[]; open: boolean; changes: Change[] }
export type Hint =
  | { type: 'nothing-changed' }
  | { type: 'lines-removed'; lines: number; blank: number }
  | { type: 'request-in-note'; line: string }

/** base: what the AI read. mine: my note now. theirs: the whole note as the AI wrote it back. */
export function receive({ base, mine, theirs, request }: { base: string; mine: string; theirs: string; request?: string }) {
  const [b, m, t] = [toRows(base), toRows(mine), toRows(theirs)]
  const [bk, mk, tk] = [b, m, t].map(rows => rows.map(r => r.key)) as [string[], string[], string[]]
  const eol = eolOf(mine || theirs)
  const theirEdits = edits(bk, tk)
  const myEdits = edits(bk, mk)
  const locate = locator(bk, mk)

  const skipped: Skipped[] = []
  const lines: string[] = []
  const changes: Change[] = []
  let used = 0
  for (const h of theirEdits) {
    const put = tk.slice(h.to, h.to + h.size)
    const twin = myEdits.some(o => o.from === h.from && o.len === h.len && o.size === h.size && put.every((line, i) => line === mk[o.to + i]))
    if (twin) continue
    const after = t.slice(h.to, h.to + h.size).map(r => body(r.raw) + eol)
    const place = locate(h.from, h.len, put)
    if ('why' in place) {
      const raw = (from: number, to: number) => m.slice(from, to).map(r => r.raw)
      skipped.push({ why: place.why, before: b.slice(h.from, h.from + h.len).map(r => r.raw), theirs: after, yours: raw(place.from, place.to) })
      continue
    }
    lines.push(...m.slice(used, place.at).map(r => r.raw))
    changes.push({
      id: changes.length + 1,
      kind: !h.len ? 'insert' : !h.size ? 'delete' : 'replace',
      before: m.slice(place.at, place.at + h.len).map(r => r.raw),
      after,
      at: lines.length,
      undone: false,
    })
    lines.push(...after)
    used = place.at + h.len
  }
  lines.push(...m.slice(used).map(r => r.raw))

  const like = mine || theirs
  const receipt: Receipt = { version: 1, lines, open: isOpen(like), changes }
  return { text: join(lines, like), receipt, skipped, hints: hintsFor(bk, tk, theirEdits, request) }
}

function hintsFor(base: string[], theirs: string[], changed: Hunk[], request = ''): Hint[] {
  if (!changed.length) return [{ type: 'nothing-changed' }]
  const out: Hint[] = []
  const blanks = (rows: string[]) => rows.filter(x => !x.trim()).length
  let [gone, blank] = [0, 0]
  for (const h of changed) {
    if (h.len <= h.size) continue
    gone += h.len - h.size
    blank += Math.max(0, blanks(base.slice(h.from, h.from + h.len)) - blanks(theirs.slice(h.to, h.to + h.size)))
  }
  if (gone) out.push({ type: 'lines-removed', lines: gone, blank })

  const asked = toRows(request).map(r => r.key.trim()).find(Boolean) ?? ''
  if (asked.length >= 8 && !base.some(line => line.includes(asked))) {
    const line = changed.flatMap(h => theirs.slice(h.to, h.to + h.size)).find(x => x.includes(asked))
    if (line) out.push({ type: 'request-in-note', line: line.trim() })
  }
  return out
}
