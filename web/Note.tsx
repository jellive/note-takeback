import type { CSSProperties } from 'react'
import type { Author } from './authors.ts'
import type { Copy, Lang } from './copy.ts'

/** A Go stone: light for the AI, dark for you, only an outline where a move was taken back. The word next to it says the same. */
export const Stone = ({ who, id }: { who: Author['who']; id?: number }) => <span className={`stone ${who}`} aria-hidden="true">{id}</span>

/**
 * The note is a plain textarea. Behind it lies the same text, line by line, invisible but wrapped the same way,
 * so each label sits next to its line and the sheet grows with the text.
 */
export function Note({ text, by, lang, copy: t, onTouch, onType, onReset }: { text: string; by: (Author | undefined)[]; lang: Lang; copy: Copy; onTouch: () => void; onType: (text: string) => void; onReset: () => void }) {
  return (
    <section className="note" aria-labelledby="note-title" style={{ '--rows': text.split('\n').length } as CSSProperties}>
      <div className="pane-head">
        <h2 id="note-title">{t.note}</h2>
        <p id="note-help">{t.noteHelp}</p>
        <button type="button" className="reset" onClick={onReset}>{t.reset}</button>
      </div>
      <div className="sheet">
        <ol className="rows" aria-label={t.authors} hidden={!text}>
          {text.split('\n').map((line, i) => {
            const author = by[i]
            return (
              <li key={i} aria-hidden={author ? undefined : true} data-who={author?.who}>
                {author && (
                  <span className="by">
                    <span className="sr">{t.line(i + 1, t.whoLong[author.who])}</span>
                    <span className="who" aria-hidden="true">{t.who[author.who]}</span>
                    <Stone key={author.who} who={author.who} id={'id' in author ? author.id : undefined} />
                  </span>
                )}
                <span className="ghost" aria-hidden="true">{line || '\u200B'}</span>
              </li>
            )
          })}
        </ol>
        <textarea
          aria-labelledby="note-title"
          aria-describedby="note-help"
          lang={lang}
          value={text}
          onFocus={onTouch}
          onPointerDown={onTouch}
          onChange={e => onType(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
        />
      </div>
    </section>
  )
}
