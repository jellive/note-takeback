const BOM = '\uFEFF'
const EOL = /\r?\n$/

/** `key` is what two lines are compared by, `raw` is what is written back. */
export type Row = { key: string; raw: string }

/** Splits on \n only: characters such as U+2028 are part of a line. The byte order mark belongs to the note, not to a line. */
export function toRows(text: string): Row[] {
  const parts = text.replace(BOM, '').match(/[^\n]*\n|[^\n]+$/g) ?? []
  return parts.map(raw => ({ key: body(raw).normalize('NFC'), raw }))
}

export const body = (raw: string) => raw.replace(EOL, '')

export function eolOf(text: string) {
  const all = text.split('\n').length - 1
  return text.split('\r\n').length - 1 > all / 2 ? '\r\n' : '\n'
}

/** Joins lines into a note that ends, breaks lines and starts the way `like` does. */
export function join(raws: string[], like: string): string {
  const [eol, last, hasLines] = [eolOf(like), raws.length - 1, like.replace(BOM, '') !== '']
  const text = raws.map((raw, i) => {
    if (i < last) return EOL.test(raw) ? raw : raw + eol
    if (!hasLines) return raw
    return like.endsWith('\n') ? (EOL.test(raw) ? raw : raw + eol) : body(raw)
  }).join('')
  return like.startsWith(BOM) ? BOM + text : text
}
