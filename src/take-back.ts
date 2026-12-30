import { locator } from './align.ts'
import { ending, isOpen, join, toRows } from './lines.ts'
import type { Receipt } from './receive.ts'

export type Refusal = { ok: false; why: 'edited' | 'unclear' | 'already' | 'no-such-change'; before: string[]; yours: string[] }

const key = (raw: string) => toRows(raw)[0]?.key ?? ''

/** Undoes one change in the note as it is now. Refuses, and changes nothing, when that change's own lines were edited since. */
export function takeBack({ current, receipt, id }: { current: string; receipt: Receipt; id: number }): { ok: true; text: string; receipt: Receipt } | Refusal {
  const n = receipt.changes.findIndex(c => c.id === id)
  const change = receipt.changes[n]
  if (!change) return { ok: false, why: 'no-such-change', before: [], yours: [] }
  const { before, after, at } = change
  if (change.undone) return { ok: false, why: 'already', before, yours: [] }

  const now = toRows(current)
  const place = locator(receipt.lines.map(key), now.map(r => r.key))(at, after.length, before.map(key))
  if ('why' in place) return { ok: false, why: place.why, before, yours: now.slice(place.from, place.to).map(r => r.raw) }

  const raws = now.map(r => r.raw)
  // The last line of a note may have lost its line ending only for being last. The receipt still knows it.
  const [end, was] = [now.length - 1, receipt.lines.at(-1)]
  if (was && end >= 0 && key(was) === now[end]!.key && !ending(raws[end]!)) raws[end] += ending(was)

  // An empty note, or one that ends in a blank line, does not show how it used to end. The receipt does.
  const open = isOpen(current) || (receipt.open && !now[end]?.key)
  const grown = before.length - after.length
  return {
    ok: true,
    text: join(raws.toSpliced(place.at, after.length, ...before), current, open),
    receipt: {
      ...receipt,
      lines: receipt.lines.toSpliced(at, after.length, ...before),
      changes: receipt.changes.map((c, i) => (i === n ? { ...c, undone: true } : i > n ? { ...c, at: c.at + grown } : c)),
    },
  }
}
