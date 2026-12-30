# Compared with `git merge-file`

The idea is the same: a three-way merge. To undo one change with git, merge your note with the note as it was before that change. The same small cases, run through both:

| | `git merge-file` | note-takeback |
|---|---|---|
| Undo one change after I edited a line far away | as wanted | as wanted |
| Undo one change after I edited the line right below | conflict | as wanted |
| Undo one of two neighbouring changes, nothing else touched | as wanted | as wanted |
| Undo a change whose own line I edited | conflict, as wanted | refused, as wanted |
| Undo when the same line is there several times and I removed one | a different note | refused, as wanted |
| Merge when we both edited, on lines that touch | conflict | as wanted |
| Merge when we both added a line at the end | conflict | as wanted |
| Merge an answer with Unix line breaks into a Windows note I edited | conflict | as wanted |

`node scripts/vs-git.ts` prints this table. Git runs with its default options.

Why they differ:

- **Touching lines.** Git treats edits on neighbouring lines as a conflict. That is a sensible default for code, where neighbouring lines often depend on each other. In a list of to-dos it gets in the way.
- **The same line several times.** The note was `same` four times, the AI had changed the first of them from `old`, and I removed one. Git restores `old` at the top and says nothing. It may be right, but the text alone does not tell. This tool refuses.
- **Line breaks.** Models usually answer with Unix line breaks. For git, every line of a Windows note has then changed.

What git does better: it marks a conflict inside the file, so you can solve it there, and it has been used on far more text than this tool.
