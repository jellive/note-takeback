// The reject rules this project started from, ported from a private Python script
// (only the check itself), plus the line matcher they rely on.

export type Op = { tag: 'replace' | 'delete' | 'insert'; i1: number; i2: number; j1: number; j2: number }

/** The non-equal opcodes of Python's difflib.SequenceMatcher(None, a, b, autojunk=False). */
export function diffOps(a: string[], b: string[]): Op[] {
  const b2j = new Map<string, number[]>()
  b.forEach((line, j) => {
    const seen = b2j.get(line)
    if (seen) seen.push(j)
    else b2j.set(line, [j])
  })
  const blocks: [number, number, number][] = []
  const queue: [number, number, number, number][] = [[0, a.length, 0, b.length]]
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop()!
    let [besti, bestj, size] = [alo, blo, 0]
    let lengths = new Map<number, number>()
    for (let i = alo; i < ahi; i++) {
      const next = new Map<number, number>()
      for (const j of b2j.get(a[i]!) ?? []) {
        if (j < blo) continue
        if (j >= bhi) break
        const k = (lengths.get(j - 1) ?? 0) + 1
        next.set(j, k)
        if (k > size) [besti, bestj, size] = [i - k + 1, j - k + 1, k]
      }
      lengths = next
    }
    if (!size) continue
    blocks.push([besti, bestj, size])
    if (alo < besti && blo < bestj) queue.push([alo, besti, blo, bestj])
    if (besti + size < ahi && bestj + size < bhi) queue.push([besti + size, ahi, bestj + size, bhi])
  }
  blocks.sort((x, y) => x[0] - y[0] || x[1] - y[1])
  blocks.push([a.length, b.length, 0])
  const ops: Op[] = []
  let [i, j] = [0, 0]
  for (const [ai, bj, size] of blocks) {
    if (i < ai || j < bj) ops.push({ tag: i < ai && j < bj ? 'replace' : i < ai ? 'delete' : 'insert', i1: i, i2: ai, j1: j, j2: bj })
    ;[i, j] = [ai + size, bj + size]
  }
  return ops
}

// Python's str.splitlines(), which splits on more than "\n".
function splitLines(text: string): string[] {
  const rows = text.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/)
  if (rows.at(-1) === '') rows.pop()
  return rows
}

// "...", "(rest unchanged)" and the Korean ways of saying the same.
const OMITTED = /^[^\p{L}\p{N}_]*(?:\.\.\.|…|(?:이하|중간|나머지)(?: 내용)?(?:은|는)? ?(?:생략|동일|그대로)|중략|기존 내용(?:은|과)? ?(?:생략|동일|유지|그대로)|rest of the )/u

export type Refusal = 'emptied' | 'shrunk' | 'half-changed' | 'omitted-marker' | 'frontmatter-gone'

/** Why the old rules would have rejected this rewrite, or null if they let it through. */
export function checkRewrite(base: string, theirs: string): Refusal | null {
  if (base.trim() && !theirs.trim()) return 'emptied'
  const [old, next] = [splitLines(base), splitLines(theirs)]
  const ops = diffOps(old, next)
  const gone = ops.reduce((n, o) => n + o.i2 - o.i1, 0)
  const lost = gone - ops.reduce((n, o) => n + o.j2 - o.j1, 0)
  if (lost > Math.max(10, Math.floor(old.length / 10))) return 'shrunk'
  if (gone > Math.max(10, Math.floor(old.length / 2))) return 'half-changed'
  if (ops.some(o => next.slice(o.j1, o.j2).some(line => OMITTED.test(line)))) return 'omitted-marker'
  if (old[0] === '---' && next[0] !== '---') return 'frontmatter-gone'
  return null
}
