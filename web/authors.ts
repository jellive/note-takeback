import { edits } from '../src/align.ts'
import type { Receipt } from '../src/index.ts'
import { toRows } from '../src/lines.ts'

export type Author = { who: 'ai' | 'undone'; id: number } | { who: 'you' }
/** `was` is what stood in that place before; typing it back makes the line original again. */
type Origin = { key: string; author?: Author; was?: string }

const keys = (text: string) => toRows(text).map(r => r.key)
const key = (raw: string) => toRows(raw)[0]?.key ?? ''

/** The lines the note had right after the AI's edits went in, minus what was taken back, each with its author. */
function origins(base: string, sent: string, receipt: Receipt): Origin[] {
  const [was, mine] = [keys(base), keys(sent)]
  const yours = new Map<number, string | undefined>()
  for (const h of edits(was, mine)) {
    for (let i = 0; i < h.size; i++) yours.set(h.to + i, h.len === h.size ? was[h.from + i] : undefined)
  }
  const out: Origin[] = []
  let m = 0
  const untouchedByAi = (until: number) => {
    for (; out.length < until; m++) out.push(yours.has(m) ? { key: mine[m]!, author: { who: 'you' }, was: yours.get(m) } : { key: mine[m]! })
  }
  for (const c of receipt.changes) {
    untouchedByAi(c.at)
    const paired = !c.undone && c.before.length === c.after.length
    const rows = c.undone ? c.before : c.after
    rows.forEach((raw, i) => out.push({ key: key(raw), author: { who: c.undone ? 'undone' : 'ai', id: c.id }, was: paired ? key(c.before[i]!) : undefined }))
    m += c.before.length
  }
  untouchedByAi(receipt.lines.length)
  return out
}

/** Who wrote each line of the note as it is now. `undefined` is a line nobody changed. */
export function authors(note: { base: string; sent: string; receipt: Receipt | null }, current: string): (Author | undefined)[] {
  const from: Origin[] = note.receipt ? origins(note.base, note.sent, note.receipt) : keys(note.base).map(k => ({ key: k }))
  const now = keys(current)
  const out: (Author | undefined)[] = []
  let r = 0
  const same = (until: number) => { for (; r < until; r++) out.push(from[r]!.author) }
  for (const h of edits(from.map(o => o.key), now)) {
    same(h.from)
    for (let i = 0; i < h.size; i++) {
      const typedBack = h.len === h.size && from[h.from + i]!.was === now[h.to + i]
      out.push(typedBack ? undefined : { who: 'you' })
    }
    r = h.from + h.len
  }
  same(from.length)
  return out
}
