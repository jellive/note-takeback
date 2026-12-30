# note-takeback

An AI assistant hands your whole note back. See every change it made, and take back just one of them, even after you kept editing.

**[Try it in the browser](https://jellive.github.io/note-takeback/)** · [한국어](README.ko.md)

![The note on the left with each line marked by who wrote it, the list of changes on the right with a button to take each one back](docs/demo.png)

Undo goes back in time: everything you wrote since goes too. Here you pick one change by the AI. Your later edits and its other changes stay.

## What I got wrong first

I wanted to build a guard. My own note sync had rules that reject a damaged rewrite: the note shrank a lot, the front matter is gone, there is a line like "rest unchanged". The plan was to clean them up and publish them.

Then I measured. Five models got made-up notes and one request each ("tick this off", "add this at the end"), and had to return the whole note. Code knew the right answer.

<!-- numbers: checked against bench/results.json by test/docs.test.ts -->
| | first set | new notes, rules frozen |
|---|--:|--:|
| answers | 47 | 120 |
| not what was asked for | 9 | 17 |
| … stopped by my old rules | 0 | 4 |
| … pointed at by the new hints | 9 | 9 |
| … not pointed at | 0 | 8 |
| right answers with a hint anyway | 25 | 33 |

The four that my rules stopped were three replies that were not a note at all ("I can't edit this file") and one that repeated a marker from the prompt. The other 13 had small damage, and all of them passed:

- eight items to tick, and a ninth was ticked too
- an item with a similar name ticked instead of the one I asked for
- `- [x] Compare the linen bags` came back as `[x] Compare the linen bags`
- one of the eight left open, without a word about it

No rule about the size or shape of a note sees that. The hints I wrote after the first set are weak too: on new notes they missed 8 of 17, and they spoke up on 33 of 103 right answers, every time because the model had dropped the empty line at the end of the note.

So this tool does not judge. It lists what changed, and gives you a way back for each line. Hints are side notes in that list and never block anything.

The notes are synthetic, each case ran once, and this is not a ranking of models. All answers are in [`bench/`](bench/README.md), and `node bench/score.ts` recounts them without calling a model.

## Rules

The tool needs three texts: the note the AI read, your note now, and the note the AI wrote back.

| What happened | What it does |
|---|---|
| Only the AI changed a line | takes the change |
| Only you changed a line | keeps yours |
| Both changed the same line | keeps yours, lists the AI's version as not merged |
| Both changed, on lines that touch | takes both |
| Both added lines in the same place | keeps both, yours first |
| You take a change back | the old lines return, everything else stays |
| You take back a line that you edited since | refuses and shows both texts |
| The line is there several times and the place reads two ways | refuses |

Lines nobody changed keep their bytes: line endings, trailing spaces, decomposed Hangul, byte order mark.

[How this differs from `git merge-file`](docs/vs-git.md)

## What it cannot do

- It does not know whether a change is right. A wrong date looks like any other change.
- It needs the text the AI read. Without it, your edits and the AI's cannot be told apart.
- To place a change it matches lines from the top and from the bottom, and refuses when the two disagree. That is not a proof. Among all notes of up to four lines made of three different lines, it picked one of several equally good places in 12 of 12,156 cases.
- Changing only how a letter is encoded (composed or decomposed) does not count as an edit.
- It works on lines. Two changes in one line are one change.

## Use

Needs Node 24 or newer.

```sh
git clone https://github.com/jellive/note-takeback && cd note-takeback
corepack enable && pnpm install

node src/cli.ts receive base.md note.md ai.md --receipt receipt.json > merged.md
node src/cli.ts undo receipt.json 1 merged.md > back.md
```

```ts
import { receive, takeBack } from './src/index.ts'

const { text, receipt, skipped, hints } = receive({ base, mine, theirs, request })
const result = takeBack({ current, receipt, id: 1 }) // { ok: true, text, receipt } or { ok: false, why, before, yours }
```

Two pure functions, one dependency ([node-diff3](https://github.com/bhousel/node-diff3)). It is not on npm. The page runs in your browser and sends nothing anywhere.

## How it is tested

- Random notes where every line has a known owner, so the right result is known without merging anything. Taking everything back, in any order, has to return your note byte for byte.
- Notes full of repeated and blank lines, where only the promises are checked: nothing you wrote disappears.
- Every small note there is, compared with an answer key made by brute force.
- The page itself in a real browser, by keyboard, at phone and desktop widths.

`pnpm test`, `pnpm test:e2e`

## Related work

I read about these but did not run them.

- [oops](https://dev.to/arshadk07/how-i-built-undo-for-ai-coding-agents-4bie) takes back one turn of a coding agent by merging. It hooks into an agent on your machine.
- [seekstone](https://app.unpkg.com/seekstone@0.30.1/files/README.md) is an Obsidian server for AI clients that can undo its writes, as long as the file has not changed since.
- [unedit](https://github.com/iselur/unedit) saves a working folder and restores it as a whole.
- [edit-receipt](https://github.com/serenwoon/edit-receipt) replaces text only when the number of replacements is the one you asked for. It named the "said done, was not" problem before I did.

## License

[MIT](LICENSE)
