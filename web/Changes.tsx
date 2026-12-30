import type { Change, Refusal } from '../src/index.ts'
import type { Copy, Lang } from './copy.ts'
import { Stone } from './Note.tsx'
import type { State } from './state.ts'

const strip = (raw: string) => raw.replace(/\r?\n$/, '')

/** Marks the part of a line that differs from its counterpart. */
function Line({ text, other }: { text: string; other?: string }) {
  if (other === undefined) return text
  const [a, b] = [Array.from(text), Array.from(other)]
  let [head, tail] = [0, 0]
  while (head < a.length && a[head] === b[head]) head++
  while (tail < a.length - head && tail < b.length - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++
  // A ticked box reads better with its brackets.
  if (a[head - 1] === '[' && a[a.length - tail] === ']') { head--; tail-- }
  const end = a.length - tail
  return <>{a.slice(0, head).join('')}{end > head && <mark>{a.slice(head, end).join('')}</mark>}{a.slice(end).join('')}</>
}

function Text({ label, lines, against, none, lang, copy: t }: { label: string; lines: string[]; against?: string[]; none: string; lang: Lang; copy: Copy }) {
  return (
    <div className="text">
      <dt>{label}</dt>
      <dd>
        {!lines.length && <em>{none}</em>}
        {lines.map((raw, i) => {
          const line = strip(raw)
          return line.trim() ? <span key={i} lang={lang}><Line text={line} other={against?.length === lines.length ? strip(against[i]!) : undefined} /></span> : <em key={i}>{t.blank}</em>
        })}
      </dd>
    </div>
  )
}

function Item({ change: c, refusal, above, cue, lang, copy: t, onTakeBack }: { change: Change; refusal?: Refusal; above?: string; cue: boolean; lang: Lang; copy: Copy; onTakeBack: () => void }) {
  return (
    <li className={c.undone ? 'change undone' : 'change'}>
      <Stone key={String(c.undone)} who={c.undone ? 'undone' : 'ai'} id={c.id} />
      <div className="paper">
        <div className="what">
          <h3><span className="sr">{c.id}. </span>{(c.undone ? t.kindUndone : t.kind)[c.kind]}</h3>
          {/* The button stays in place after the press, so the keyboard focus stays too. */}
          <button type="button" className={cue ? 'take-back cue' : 'take-back'} aria-disabled={c.undone || undefined} aria-label={(c.undone ? t.takenBackOne : t.takeBackOne)(c.id)} onClick={onTakeBack}>
            {c.undone ? t.takenBack : t.takeBack}
          </button>
        </div>
        {above && <p className="where">{t.under(above)}</p>}
        <dl>
          <Text label={t.before} lines={c.before} against={c.after} none={t.nothingBefore} lang={lang} copy={t} />
          <Text label={t.after} lines={c.after} against={c.before} none={t.nothingAfter} lang={lang} copy={t} />
        </dl>
        {refusal && (
          <div className="refusal">
            <p>{t.refusedWhy[refusal.why]}</p>
            <dl>
              <Text label={t.nowText} lines={refusal.yours} none={t.gone} lang={lang} copy={t} />
              <Text label={t.wouldBe} lines={refusal.before} none={t.wouldGo} lang={lang} copy={t} />
            </dl>
          </div>
        )}
      </div>
    </li>
  )
}

export function Changes({ state, cue, lang, copy: t, onTakeBack }: { state: State; cue: boolean; lang: Lang; copy: Copy; onTakeBack: (id: number) => void }) {
  const { receipt, skipped, hints, refused } = state
  const next = receipt?.changes.find(c => !c.undone)?.id
  /** A removed line leaves nothing to see in the note, so the list says where it was. */
  const above = (c: Change) => (c.kind === 'delete' ? receipt!.lines.slice(0, c.at).map(l => strip(l).trim()).findLast(Boolean) : undefined)
  return (
    <section className="changes" aria-labelledby="changes-title">
      <div className="pane-head">
        <h2 id="changes-title">{receipt ? t.changes(receipt.changes.length) : t.changesWaiting}</h2>
      </div>
      {!receipt && <div className="aside"><p>{t.waiting}</p></div>}
      {hints.length > 0 && (
        <div className="aside notice">
          <h3>{t.hintsTitle}</h3>
          {hints.map(h => <p key={h.type}>{t.hint(h)}</p>)}
          <p className="small">{t.hintsNote}</p>
        </div>
      )}
      {receipt && receipt.changes.length > 0 && (
        <ol className="moves">
          {receipt.changes.map(c => (
            <Item key={c.id} change={c} refusal={refused[c.id]} above={above(c)} cue={cue && c.id === next} lang={lang} copy={t} onTakeBack={() => onTakeBack(c.id)} />
          ))}
        </ol>
      )}
      {receipt && (
        <div className="aside skipped">
          {!skipped.length && <p className="small">{t.skippedNone}</p>}
          {skipped.length > 0 && <h3>{t.skipped(skipped.length)}</h3>}
          {skipped.map((s, i) => (
            <div key={i}>
              <p>{t.skippedWhy[s.why]}</p>
              <dl>
                <Text label={t.mineText} lines={s.yours} none={t.gone} lang={lang} copy={t} />
                <Text label={t.theirText} lines={s.theirs} none={t.nothingAfter} lang={lang} copy={t} />
              </dl>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
