import { receive, takeBack, type Hint, type Receipt, type Refusal, type Skipped } from '../src/index.ts'
import { authors } from './authors.ts'
import type { Lang } from './copy.ts'
import { sceneOf, type SceneId } from './scenes.ts'

/** What just happened, in a form that both languages can say. */
export type Said =
  | { type: 'waiting' | 'answered-already' | 'sample' | 'sample-gone' | 'answer-first' | 'nothing-left' | 'note-kept' }
  | { type: 'answered'; changes: number; skipped: number }
  | { type: 'taken-back'; id: number; ai: number; mine: number }
  | { type: 'refused' | 'already'; id: number }

export type State = {
  scene: SceneId
  /** Language of the sample note, which can differ from the page after you typed in it. */
  lang: Lang
  text: string
  /** My note at the moment the answer arrived. */
  sent: string
  receipt: Receipt | null
  skipped: Skipped[]
  hints: Hint[]
  refused: Record<number, Refusal>
  said: Said
  typed: boolean
}

export type Action =
  | { type: 'open'; scene: SceneId; lang: Lang }
  | { type: 'answer' }
  | { type: 'sample'; length?: number }
  | { type: 'take-back'; id?: number }
  | { type: 'type'; text: string }
  | { type: 'lang'; lang: Lang }

export function open(scene: SceneId, lang: Lang): State {
  const { mine } = sceneOf(scene, lang)
  const waiting: State = { scene, lang, text: mine, sent: mine, receipt: null, skipped: [], hints: [], refused: {}, said: { type: 'waiting' }, typed: false }
  return scene === 'steps' ? waiting : step(waiting, { type: 'answer' })
}

export function step(state: State, action: Action): State {
  const scene = sceneOf(state.scene, state.lang)
  switch (action.type) {
    case 'open':
      return open(action.scene, action.lang)

    case 'answer': {
      if (state.receipt) return { ...state, said: { type: 'answered-already' } }
      const { text, receipt, skipped, hints } = receive({ base: scene.base, mine: state.text, theirs: scene.theirs, request: scene.request })
      return { ...state, sent: state.text, text, receipt, skipped, hints, said: { type: 'answered', changes: receipt.changes.length, skipped: skipped.length } }
    }

    case 'sample': {
      const { from, to } = scene.sample ?? { from: '', to: '' }
      const lines = state.text.split('\n')
      const at = lines.findIndex(line => line !== to && line.startsWith(from) && to.startsWith(line))
      if (!to || at < 0) return { ...state, said: { type: 'sample-gone' } }
      return { ...state, text: lines.with(at, to.slice(0, from.length + (action.length ?? to.length))).join('\n'), refused: {}, said: { type: 'sample' } }
    }

    case 'take-back': {
      if (!state.receipt) return { ...state, said: { type: 'answer-first' } }
      const id = action.id ?? state.receipt.changes.find(c => !c.undone)?.id
      if (id === undefined) return { ...state, said: { type: 'nothing-left' } }
      const result = takeBack({ current: state.text, receipt: state.receipt, id })
      if (!result.ok) {
        if (result.why === 'already') return { ...state, said: { type: 'already', id } }
        return { ...state, refused: { ...state.refused, [id]: result }, said: { type: 'refused', id } }
      }
      const next = { ...state, text: result.text, receipt: result.receipt, refused: {} }
      const by = whoWrote(next)
      const ai = result.receipt.changes.filter(c => !c.undone && (c.kind === 'delete' || by.some(a => a?.who === 'ai' && a.id === c.id)))
      return { ...next, said: { type: 'taken-back', id, ai: ai.length, mine: by.filter(a => a?.who === 'you').length } }
    }

    case 'type':
      return { ...state, text: action.text, refused: {}, typed: true }

    case 'lang': {
      if (scene.real || action.lang === state.lang) return state
      if (state.typed) return { ...state, said: { type: 'note-kept' } }
      // Nothing was typed by hand, so the same steps can be played again on the note in the other language.
      let next = open(state.scene, action.lang)
      if (state.receipt && !next.receipt) next = step(next, { type: 'answer' })
      if (scene.sample && !state.text.split('\n').includes(scene.sample.from)) next = step(next, { type: 'sample' })
      for (const c of state.receipt?.changes ?? []) if (c.undone) next = step(next, { type: 'take-back', id: c.id })
      return { ...next, said: state.said }
    }
  }
}

export const whoWrote = (state: State) => authors({ base: sceneOf(state.scene, state.lang).base, sent: state.sent, receipt: state.receipt }, state.text)
