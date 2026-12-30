#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { receive, takeBack, type Hint, type Receipt } from './index.ts'

const usage = `note-takeback receive <base> <mine> <theirs> [--request <text>] [--receipt <file>]
    base: the note the AI read. mine: the note now. theirs: the note the AI wrote back.
    Prints the merged note. The list of changes goes to stderr.

note-takeback undo <receipt> <number> <mine>
    Prints the note without that one change and updates the receipt.

Your note file is never written. Send the output to a new file, not to the file you read from.
Exit codes: 0 done, 1 refused (nothing printed, nothing written), 2 wrong usage or a file problem.`

const say = (text: string) => process.stderr.write(`${text}\n`)
const block = (lines: string[], indent = '   ') => lines.map(l => l.trimEnd()).join(`\n${indent}  `) || '(nothing)'

const hints: { [T in Hint['type']]: (hint: Extract<Hint, { type: T }>) => string } = {
  'nothing-changed': () => 'the AI changed nothing',
  'lines-removed': h => `the AI's note has ${h.lines} fewer line(s) here and there, ${h.blank} of them blank`,
  'request-in-note': h => `your request ended up inside the note: ${h.line}`,
}
const refusals = {
  edited: 'you edited these lines after the AI did',
  unclear: 'the same text is there more than once, so the place is not certain',
  already: 'this change was already taken back',
  'no-such-change': 'the receipt has no change with this number',
}

function read(file: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file))
  } catch (error) {
    throw error instanceof TypeError ? new Error(`${file} is not UTF-8 text`) : error
  }
}

function readReceipt(file: string): Receipt {
  const receipt = JSON.parse(read(file)) as Receipt
  if (receipt?.version !== 1 || !Array.isArray(receipt.lines) || !Array.isArray(receipt.changes)) throw new Error(`${file} is not a receipt of this version`)
  return receipt
}

/** The receipt is written once the note is out, so that a failed write can be tried again. */
function finish(text: string, file: string | undefined, receipt: Receipt) {
  process.stdout.on('error', error => {
    say(`The note could not be written: ${error.message}`)
    process.exitCode = 2
  })
  process.stdout.write(text, error => { if (!error && file) writeFileSync(file, JSON.stringify(receipt)) })
}

function main(): number {
  const { values, positionals: [command, ...args] } = parseArgs({
    allowPositionals: true,
    options: { request: { type: 'string' }, receipt: { type: 'string' } },
  })

  if (command === 'receive' && args.length === 3) {
    const [base, mine, theirs] = args.map(read) as [string, string, string]
    if (values.receipt && existsSync(values.receipt)) readReceipt(values.receipt) // only an older receipt may be replaced
    const r = receive({ base, mine, theirs, request: values.request })
    finish(r.text, values.receipt, r.receipt)
    say(`${r.receipt.changes.length} change(s)`)
    for (const c of r.receipt.changes) say(`${c.id}  ${block(c.before)}\n   → ${block(c.after)}`)
    for (const s of r.skipped) say(`Not merged: ${refusals[s.why]}\n   yours: ${block(s.yours)}\n   AI:    ${block(s.theirs)}`)
    for (const h of r.hints) say(`Note: ${(hints[h.type] as (hint: Hint) => string)(h)}`)
    return 0
  }

  if (command === 'undo' && args.length === 3) {
    const [file, id, mine] = args as [string, string, string]
    const r = takeBack({ current: read(mine), receipt: readReceipt(file), id: Number(id) })
    if (!r.ok) {
      say(`Refused: ${refusals[r.why]}\n   before the AI: ${block(r.before)}\n   in your note:  ${block(r.yours)}`)
      return 1
    }
    finish(r.text, file, r.receipt)
    return 0
  }

  say(usage)
  return 2
}

try {
  process.exitCode = main()
} catch (error) {
  say(error instanceof Error ? error.message : String(error))
  process.exitCode = 2
}
