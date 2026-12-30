import { expect, test } from '@playwright/test'
import { receive, takeBack } from '../src/index.ts'
import { authors } from '../web/authors.ts'

const note = (...lines: string[]) => lines.join('\n') + '\n'
const BASE = note('milk', 'eggs', 'bread', 'leeks')

function labels(theirs: string, { mine = BASE, undo = [], edit = (text: string) => text }: { mine?: string; undo?: number[]; edit?: (text: string) => string }) {
  let { text, receipt } = receive({ base: BASE, mine, theirs })
  for (const id of undo) {
    const result = takeBack({ current: text, receipt, id })
    if (!result.ok) throw new Error(result.why)
    ;({ text, receipt } = result)
  }
  const current = edit(text)
  const by = authors({ base: BASE, sent: mine, receipt }, current)
  return current.split('\n').slice(0, -1).map((line, i) => {
    const a = by[i]
    return a ? `${line}: ${a.who}${'id' in a ? a.id : ''}` : line
  })
}

test('before the answer, only what I typed is labelled', () => {
  expect(authors({ base: BASE, sent: BASE, receipt: null }, BASE)).toEqual([undefined, undefined, undefined, undefined])
  expect(authors({ base: BASE, sent: BASE, receipt: null }, note('milk', 'eggs', 'butter', 'bread', 'leeks'))[2]).toEqual({ who: 'you' })
})

test('AI, me and taken back at the same time', () => {
  expect(labels(note('MILK', 'EGGS', 'bread', 'leeks'), { undo: [1], edit: t => t.replace('leeks', 'two leeks') }))
    .toEqual(['milk: undone1', 'EGGS: ai2', 'bread', 'two leeks: you'])
})

test('what I wrote before the answer came is mine, also after a take-back above it', () => {
  expect(labels(note('milk', 'jam', 'eggs', 'bread', 'leeks'), { mine: note('milk', 'eggs', 'bread', 'two leeks'), undo: [] })).toEqual(['milk', 'jam: ai1', 'eggs', 'bread', 'two leeks: you'])
  expect(labels(note('milk', 'jam', 'eggs', 'bread', 'leeks'), { mine: note('milk', 'eggs', 'bread', 'two leeks'), undo: [1] })).toEqual(['milk', 'eggs', 'bread', 'two leeks: you'])
})

test('a line the AI removed is labelled once it is back', () => {
  expect(labels(note('milk', 'bread', 'leeks'), { undo: [1] })).toEqual(['milk', 'eggs: undone1', 'bread', 'leeks'])
})

test('an AI line I edit becomes mine, and is nobody’s once I type the old text back', () => {
  const theirs = note('milk', 'EGGS', 'bread', 'leeks')
  expect(labels(theirs, { edit: t => t.replace('EGGS', 'six eggs') })[1]).toBe('six eggs: you')
  expect(labels(theirs, { edit: t => t.replace('EGGS', 'eggs') })[1]).toBe('eggs')
})

test('it stays nobody’s when I add a line below it', () => {
  const theirs = note('milk', 'EGGS', 'bread', 'leeks')
  expect(labels(theirs, { edit: t => t.replace('EGGS', 'eggs\njam') })).toEqual(['milk', 'eggs', 'jam: you', 'bread', 'leeks'])
  expect(labels(theirs, { edit: t => t.replace('EGGS', 'jam\neggs') })).toEqual(['milk', 'jam: you', 'eggs', 'bread', 'leeks'])
})

test('labels follow their lines when I add and remove lines above', () => {
  const theirs = note('milk', 'eggs', 'BREAD', 'leeks')
  expect(labels(theirs, { edit: t => 'a\nb\n' + t })).toEqual(['a: you', 'b: you', 'milk', 'eggs', 'BREAD: ai1', 'leeks'])
  expect(labels(theirs, { edit: t => t.replace('milk\neggs\n', '') })).toEqual(['BREAD: ai1', 'leeks'])
})
