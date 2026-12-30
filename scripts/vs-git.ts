/** Runs the same small cases through `git merge-file` and through this tool, and prints the table in docs/vs-git.md. */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { receive, takeBack } from '../src/index.ts'

const dir = mkdtempSync(join(tmpdir(), 'vs-git-'))

function git(mine: string, base: string, theirs: string) {
  const files = Object.entries({ mine, base, theirs }).map(([name, text]) => { writeFileSync(join(dir, name), text); return join(dir, name) })
  const r = spawnSync('git', ['merge-file', '-p', '-q', ...files], { encoding: 'utf8' })
  if (r.status === null || r.status > 127) throw new Error(r.stderr || 'git merge-file did not run')
  return r.status ? 'conflict' : r.stdout
}

const list = '# List\n- [ ] milk\n- [ ] eggs\n- [ ] bread\n- [ ] leek\n'
const done = '# List\n- [x] milk\n- [x] eggs\n- [ ] bread\n- [ ] leek\n'

/** Undo change 1 after I edited `current`. For git: merge my edits with the note as it was before that change. */
function undo(name: string, base: string, theirs: string, edit: (text: string) => string, want: string | 'refuse') {
  const { text, receipt } = receive({ base, mine: base, theirs })
  const plain = takeBack({ current: text, receipt, id: 1 })
  if (!plain.ok) throw new Error(name)
  const current = edit(text)
  const r = takeBack({ current, receipt, id: 1 })
  return { name, want, git: git(current, text, plain.text), ours: r.ok ? r.text : 'refused' }
}

function merge(name: string, base: string, mine: string, theirs: string, want: string) {
  const r = receive({ base, mine, theirs })
  return { name, want, git: git(mine, base, theirs), ours: r.skipped.length ? 'refused' : r.text }
}

export const rows = [
  undo('Undo one change after I edited a line far away', list, done, t => t.replace('leek', 'leeks'), '# List\n- [ ] milk\n- [x] eggs\n- [ ] bread\n- [ ] leeks\n'),
  undo('Undo one change after I edited the line right below', list, list.replace('[ ] milk', '[x] milk'), t => t.replace('eggs', 'a dozen eggs'), list.replace('eggs', 'a dozen eggs')),
  undo('Undo one of two neighbouring changes, nothing else touched', list, done, t => t, list.replace('[ ] eggs', '[x] eggs')),
  undo('Undo a change whose own line I edited', list, done, t => t.replace('[x] milk', '[x] oat milk'), 'refuse'),
  undo('Undo when the same line is there several times and I removed one', 'old\nsame\nsame\nsame\n', 'same\nsame\nsame\nsame\n', () => 'same\nsame\nsame\n', 'refuse'),
  merge('Merge when we both edited, on lines that touch', list, list.replace('eggs', 'a dozen eggs'), list.replace('[ ] milk', '[x] milk'), list.replace('eggs', 'a dozen eggs').replace('[ ] milk', '[x] milk')),
  merge('Merge when we both added a line at the end', list, `${list}- [ ] rice\n`, `${list}- [ ] tofu\n`, `${list}- [ ] rice\n- [ ] tofu\n`),
  merge('Merge an answer with Unix line breaks into a Windows note I edited', list.replaceAll('\n', '\r\n'), list.replace('leek', 'leeks').replaceAll('\n', '\r\n'), list.replace('[ ] milk', '[x] milk'), list.replace('leek', 'leeks').replace('[ ] milk', '[x] milk').replaceAll('\n', '\r\n')),
]

const verdict = (got: string, want: string) =>
  got === want ? 'as wanted' : got === 'conflict' || got === 'refused' ? (want === 'refuse' ? `${got}, as wanted` : got) : 'a different note'

export const table = ['| | `git merge-file` | note-takeback |', '|---|---|---|', ...rows.map(r => `| ${r.name} | ${verdict(r.git, r.want)} | ${verdict(r.ours, r.want)} |`)].join('\n')

if (process.argv[1] === import.meta.filename) console.log(table)
