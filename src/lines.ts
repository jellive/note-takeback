const BOM = '\uFEFF'
const EOL = /\r?\n$/

/** `key` is what two lines are compared by, `raw` is what is written back. */
export type Row = { key: string; raw: string }

/** Splits on \n only: characters such as U+2028 are part of a line. The byte order mark belongs to the note, not to a line. */
export function toRows(text: string): Row[] {
  const parts = unmark(text).match(/[^\n]*\n|[^\n]+$/g) ?? []
  return parts.map(raw => ({ key: keyOf(raw), raw }))
}

export const body = (raw: string) => raw.replace(EOL, '')
export const keyOf = (raw: string) => body(raw).normalize('NFC')
export const ending = (raw: string) => raw.slice(body(raw).length)
const unmark = (text: string) => (text.startsWith(BOM) ? text.slice(1) : text)

/** True when the last line has no line break after it. */
export const isOpen = (text: string) => unmark(text) !== '' && !text.endsWith('\n')

export function eolOf(text: string) {
  const all = text.split('\n').length - 1
  return text.split('\r\n').length - 1 > all / 2 ? '\r\n' : '\n'
}

/** Joins lines into a note that starts and breaks lines the way `like` does. `open` leaves the last line without a line break. */
export function join(raws: string[], like: string, open = isOpen(like)): string {
  const [eol, last] = [eolOf(like), raws.length - 1]
  const text = raws.map((raw, i) => {
    // A blank last line exists only through its line break.
    if (i === last && open && body(raw)) return body(raw)
    return ending(raw) ? raw : raw + eol
  }).join('')
  return like.startsWith(BOM) ? BOM + text : text
}
