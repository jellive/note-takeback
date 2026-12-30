import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { locator } from '../src/align.ts'

/** Every best way to match the lines of `a` to lines of `b`, listed by brute force. Per way: the index in `b`, or -1. */
function everyBestMatching(a: string[], b: string[]) {
  let [most, all]: [number, number[][]] = [-1, []]
  const go = (i: number, from: number, way: number[], matched: number) => {
    if (i === a.length) {
      if (matched > most) [most, all] = [matched, []]
      if (matched === most) all.push(way)
      return
    }
    go(i + 1, from, [...way, -1], matched)
    for (let j = from; j < b.length; j++) if (a[i] === b[j]) go(i + 1, j + 1, [...way, j], matched + 1)
  }
  go(0, 0, [], 0)
  return all
}

const lists = (n: number): string[][] => (n ? lists(n - 1).flatMap(l => ['x', 'y', 'z'].map(w => [...l, w])) : [[]])

test('against every small note there is: no place out of thin air, no refusal when the place is certain', () => {
  let [placed, wrong] = [0, 0]
  for (const a of [1, 2, 3, 4].flatMap(lists)) for (const b of [0, 1, 2, 3, 4].flatMap(lists)) {
    const ways = everyBestMatching(a, b)
    const locate = locator(a, b)
    a.forEach((_, line) => {
      const put = (at: number) => b.toSpliced(at, 1, 'new').join()
      const results = new Set(ways.map(way => (way[line]! < 0 ? 'gone' : put(way[line]!))))
      const place = locate(line, 1, ['new'])
      if ('why' in place) return expect(results.size > 1 || results.has('gone'), `${a} -> ${b}, line ${line}`).toBe(true)
      expect(results.has(put(place.at)), `${a} -> ${b}, line ${line}`).toBe(true)
      placed++
      if (results.size - Number(results.has('gone')) > 1) wrong++
    })
  }
  // Reading from the top and from the bottom is not a proof. Notes made of three different lines are the worst case for it.
  // Both READMEs give these numbers.
  expect({ placed, wrong }).toEqual({ placed: 12_156, wrong: 12 })
  for (const name of ['README.md', 'README.ko.md']) expect(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')).toMatch(/12 of 12,156 cases|12,156건 중 12건/)
})
