#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { receive, takeBack, type Hint, type Receipt } from './index.ts'
import { body } from './lines.ts'

const usage = `note-takeback receive <base> <mine> <theirs> [--request <text>] [--receipt <file>]
    base: the note the AI read. mine: the note now. theirs: the note the AI wrote back.
    Prints the merged note. The list of changes goes to stderr.

note-takeback undo <receipt> <number> <mine> [--receipt <file>]
    Prints the note without that one change. With --receipt, saves the receipt to go on with; it may be the same file.

--receipt only writes to a new file or over an older receipt. Your note file is never written. Send the output to a new file, not to the file you read from.
Exit codes: 0 done, 1 refused (nothing printed, nothing written), 2 wrong usage or a file problem.`

const say = (text: string) => process.stderr.write(`${text}\n`)
const line = (raw: string) => body(raw).replace(/[ \t]+$/, spaces => '·'.repeat(spaces.length))
const block = (lines: string[]) => lines.map(l => (l.trim() ? line(l) : '(blank line)')).join('\n     ') || '(nothing)'

const hints: { [T in Hint['type']]: (hint: Extract<Hint, { type: T }>) => string } = {
  'nothing-changed': () => 'the AI changed nothing',
  'lines-removed': h => `the AI took out ${h.lines} line(s), ${h.blank} of them blank`,
  'request-in-note': h => `your request ended up inside the note: ${h.line}`,
}
const refusals = {
  edited: 'you edited this spot too',
  unclear: 'its place is not certain: the same line is there more than once, or the lines around it have changed',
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

  // Only an older receipt may be replaced.
  if (values.receipt && existsSync(values.receipt)) readReceipt(values.receipt)

  if (command === 'receive' && args.length === 3) {
    const [base, mine, theirs] = args.map(read) as [string, string, string]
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
    finish(r.text, values.receipt, r.receipt)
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
