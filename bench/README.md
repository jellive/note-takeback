# Bench

A model gets a whole synthetic note and one request, and has to return the whole note. The answer is compared with
an answer computed by code. Four questions: how often is it off, would the older reject rules (`old-rules.ts`) have
caught it, do the hints of `receive()` fire on it, and do they fire on correct answers.

- **off**: some line differs from the expected note, ignoring the final newline and trailing blank lines. A code fence
  around the whole note is removed first; nothing else is.
- **hints caught / missed**: an off answer with at least one hint, or none. A hint may be about a different problem
  than the one that made the answer off.
- **kinds**: an off answer can have several. `byModel.undone` counts answers that lack a line the request should have produced.

## Sets

- `data/explore/` 47 earlier runs. **The hints were designed after looking at these, so they are not a result.**
- `data/holdout/` 120 runs made after the hint rules were committed: Korean and English, notes of about 60, 200 and
  450 lines, four jobs, five models. **Only this set is a result.**

Numbers are in `results.json`; each row can be checked in `data/<set>/verdicts.json` against `data/<set>/raw/<id>.md`.

The merge core was fixed at commit f115b12 (placement and line endings, found in review, not from bench data) before
the saved scores; both sets are scored with it. The hint rules did not change.

## Use

    node bench/score.ts                    # re-score the saved answers, no network
    node bench/notes.ts                    # rewrite the held-out notes, requests and expected answers
    node bench/run.ts <model> [parallel]   # ask a model the runs it has no record of yet (calls its CLI)

To add a model, add it to `MODELS` in `run.ts`. A recorded run is never asked again. A call that errors, times out or
returns nothing is retried once, then recorded as `failed` and left out (none were in the saved data). If the hint rules
change after looking at `holdout`, it becomes exploration data and a new set is needed.

## Excluded

One run of the earlier batch is not in `explore` (gpt-6-luna, about 1000 lines, tick one item): the harness let the
model take its own answer file for the note, so it answered about the wrong text.

## Reading the holdout numbers

- All hints on correct answers come from one thing: the 200-line notes end with an empty line, models drop it,
  and `receive()` reports a removed blank line although the scorer ignores trailing blank lines. This ending was put in
  the generator on purpose, after `explore` had shown the same pattern.
- Three gpt-6-luna answers are not notes at all: they say the file cannot be edited or found. That probably comes from
  running the model through a coding-agent CLI. They are counted as off.
- One claude-haiku-5-5 answer is off only because it repeated the `<note>` marker of the prompt. It is counted as off.
- Those four answers are the only ones the older rules rejected.

## Limits

- One repetition per case, so differences of a few runs mean nothing. **This is not a model ranking.**
- Synthetic notes from one generator. Only whole-file rewrites are measured, not patch or search-and-replace editing.
- Models were run through their command line tools on 2026-12-30: claude-haiku-5-5 and claude-sonnet-5-6 (Claude Code
  2.1.358, no tools, a one-line system prompt), gpt-6-luna and gpt-6.2-sol (codex-cli 0.180.0, reasoning effort low),
  gemini-4-hydrogen-low (agy 1.6.6, plan mode). The tools add their own instructions and may apply local settings.
- The `explore` prompts marked the note off less clearly than the `holdout` prompts.
