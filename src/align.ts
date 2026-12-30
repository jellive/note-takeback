import { diffIndices } from 'node-diff3'

/** a[from, from+len) became b[to, to+size). */
export type Hunk = { from: number; len: number; to: number; size: number }

/** Lines that differ only in their checkbox or trailing spaces are the same line, edited. */
const skeleton = (key: string) => key.replace(/\[[ xX]\]/, '[]').trimEnd()

function diff(a: string[], b: string[]): Hunk[] {
  return diffIndices(a, b).map(h => ({ from: h.buffer1[0], len: h.buffer1[1], to: h.buffer2[0], size: h.buffer2[1] }))
}

/** Shared lines at both ends are matched first. `fromEnd` starts at the bottom, which matters when lines repeat. */
function align(a: string[], b: string[], fromEnd: boolean): Hunk[] {
  const most = Math.min(a.length, b.length)
  let [head, tail] = [0, 0]
  const heads = () => { while (head + tail < most && a[head] === b[head]) head++ }
  const tails = () => { while (head + tail < most && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++ }
  if (fromEnd) { tails(); heads() } else { heads(); tails() }
  const [x, y] = [a.slice(head, a.length - tail), b.slice(head, b.length - tail)]
  if (!x.length && !y.length) return []
  const found = fromEnd
    ? diff(x.toReversed(), y.toReversed()).map(h => ({ ...h, from: x.length - h.from - h.len, to: y.length - h.to - h.size })).reverse()
    : diff(x, y)
  return found.map(h => ({ ...h, from: h.from + head, to: h.to + head }))
}

/** Cuts a hunk at lines that are certainly the same line. With `guess`, equally long stretches are also paired one by one. */
function split(a: string[], b: string[], h: Hunk, fromEnd: boolean, guess: boolean): Hunk[] {
  if (!h.len || !h.size) return [h]
  const same = (list: string[], at: number, n: number) => list.slice(at, at + n).map(skeleton)
  const rest = align(same(a, h.from, h.len), same(b, h.to, h.size), fromEnd)
  const out: Hunk[] = []
  let [i, j] = [0, 0]
  const pair = (until: number) => { for (; i < until; i++, j++) out.push({ from: h.from + i, len: 1, to: h.to + j, size: 1 }) }
  for (const r of rest) {
    pair(r.from)
    if (r.len === r.size && (guess || r.len === 1)) pair(r.from + r.len)
    else {
      out.push({ from: h.from + r.from, len: r.len, to: h.to + r.to, size: r.size })
      i += r.len
      j += r.size
    }
  }
  pair(h.len)
  return out
}

/** One edited line, one hunk — so that each can be shown and taken back on its own. */
export function edits(a: string[], b: string[]): Hunk[] {
  return align(a, b, false).flatMap(h => split(a, b, h, false, true))
}

export type Place = { at: number } | { why: 'edited' | 'unclear'; from: number; to: number }

/** Answers where a stretch of `a` is in `b` now, or why that cannot be said. `put` is what would replace it. */
export function locator(a: string[], b: string[]): (from: number, len: number, put: string[]) => Place {
  // Pairing by count is good enough to show a change, not to decide where one goes.
  const [down, up] = [false, true].map(fromEnd => align(a, b, fromEnd).flatMap(h => split(a, b, h, fromEnd, false))) as [Hunk[], Hunk[]]

  const find = (all: Hunk[], from: number, len: number): Place => {
    let shift = 0
    let cut: { from: number; to: number } | undefined
    for (const h of all) {
      if (h.from + h.len <= from) shift += h.size - h.len
      else if (h.from >= from + len) break
      else cut = { from: cut?.from ?? h.to, to: h.to + h.size }
    }
    return cut ? { why: 'edited', ...cut } : { at: from + shift }
  }

  return (from, len, put) => {
    const [x, y] = [find(down, from, len), find(up, from, len)]
    if ('why' in x && 'why' in y) return x
    if ('why' in x || 'why' in y) {
      const at = 'at' in x ? x.at : 'at' in y ? y.at : 0
      return { why: 'unclear', from: at, to: at + len }
    }
    // Repeated lines can be matched from the top or from the bottom. That is fine as long as both lead to the same note.
    const [lo, hi] = [Math.min(x.at, y.at), Math.max(x.at, y.at)]
    const [first, second] = [[...put, ...b.slice(lo + len, hi + len)], [...b.slice(lo, hi), ...put]]
    return first.every((line, i) => line === second[i]) ? x : { why: 'unclear', from: lo, to: hi + len }
  }
}
