import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { copy, SOURCE, type Lang } from './copy.ts'
import { Changes } from './Changes.tsx'
import { Measured } from './Measured.tsx'
import { Note } from './Note.tsx'
import { open, step, whoWrote, type Action } from './state.ts'
import { SCENES, sceneOf } from './scenes.ts'

const REMEMBER = 'note-takeback:lang'

function firstLang(): Lang {
  try {
    const kept = localStorage.getItem(REMEMBER)
    if (kept === 'ko' || kept === 'en') return kept
  } catch { /* Storage can be blocked. Then the language is simply not remembered. */ }
  return navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

const Check = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>

export function App() {
  const [lang, setLang] = useState(firstLang)
  const [state, dispatch] = useReducer(step, lang, l => open('steps', l))
  const [playing, setPlaying] = useState(false)
  const [played, setPlayed] = useState(false)
  const [cue, setCue] = useState(false)
  const run = useRef(0)
  const controls = useRef<HTMLDivElement>(null)
  const panes = useRef<HTMLDivElement>(null)

  const t = copy[lang]
  const scene = sceneOf(state.scene, state.lang)
  const noteLang = scene.real ? 'ko' : state.lang
  const by = useMemo(() => whoWrote(state), [state])

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = t.title
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.description)
  }, [lang, t])

  const stop = () => {
    run.current++
    setPlaying(false)
    setCue(false)
  }
  /** Anything done by hand ends the playback and keeps the note as it is. */
  const act = (action: Action) => {
    stop()
    dispatch(action)
  }

  const play = async () => {
    const me = ++run.current
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const smooth = calm ? 'auto' : 'smooth'
    /** Waits, and says whether this playback is still the one running. */
    const after = (ms: number) => new Promise<boolean>(done => setTimeout(() => done(run.current === me), ms))

    setPlaying(true)
    setPlayed(true)
    dispatch({ type: 'open', scene: 'steps', lang })
    if (panes.current!.getBoundingClientRect().bottom > innerHeight) controls.current!.scrollIntoView({ block: 'start', behavior: smooth })

    if (!(await after(1800))) return
    dispatch({ type: 'answer' })

    if (!(await after(6000))) return
    const { from, to } = sceneOf('steps', lang).sample!
    for (let n = calm ? to.length - from.length : 1; n <= to.length - from.length; n++) {
      dispatch({ type: 'sample', length: n })
      if (!(await after(110))) return
    }

    if (!(await after(4000))) return
    // On a phone the list lies below the note, so the page goes there for the last step and back for the result.
    const button = panes.current!.querySelector('.take-back')!.getBoundingClientRect()
    const away = button.top < 0 || button.bottom > innerHeight
    if (away) {
      panes.current!.querySelector('.changes')!.scrollIntoView({ block: 'start', behavior: smooth })
      if (!(await after(1200))) return
    }
    setCue(true)
    if (!(await after(900))) return
    setCue(false)
    dispatch({ type: 'take-back' })
    setPlaying(false)
    if (!away || !(await after(1800))) return
    controls.current!.scrollIntoView({ block: 'start', behavior: smooth })
  }

  const switchLang = () => {
    const next = lang === 'ko' ? 'en' : 'ko'
    stop()
    setLang(next)
    dispatch({ type: 'lang', lang: next })
    try { localStorage.setItem(REMEMBER, next) } catch { /* see firstLang */ }
  }

  const steps: { done: boolean; action: Action }[] = [
    { done: state.receipt !== null, action: { type: 'answer' } },
    { done: by.some(a => a?.who === 'you'), action: { type: 'sample' } },
    { done: state.receipt?.changes.some(c => c.undone) ?? false, action: { type: 'take-back' } },
  ]
  const nextStep = steps.findIndex(s => !s.done)
  const [asked, ...askedMore] = scene.request.split('\n')

  return (
    <>
      <header>
        <p className="mark">
          <svg viewBox="0 0 44 20" width="44" height="20" aria-hidden="true">
            <path d="M0 10H44" stroke="currentColor" />
            <circle className="shell" cx="10" cy="10" r="8" /><circle className="slate" cx="22" cy="10" r="8" /><circle className="lifted" cx="34" cy="10" r="8" />
          </svg>
          note-takeback
        </p>
        <a href={SOURCE}>{t.source}</a>
        <button type="button" className="lang" lang={lang === 'ko' ? 'en' : 'ko'} onClick={switchLang}>{t.otherLang}</button>
      </header>

      <main>
        <div className="intro">
          <h1>{t.h1}</h1>
          <p>{t.lead}</p>
        </div>

        <section className="board" aria-label={t.demo}>
          <div className="inner">
            <div className="scenes" role="group" aria-label={t.situations}>
              {SCENES.map(id => (
                <button key={id} type="button" aria-pressed={state.scene === id} onClick={() => { if (id !== state.scene) act({ type: 'open', scene: id, lang }) }}>{t.scenes[id]}</button>
              ))}
            </div>

            <div className="controls" ref={controls}>
              <button type="button" className="play" onClick={playing ? stop : play}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={playing ? 'M3 3h10v10H3z' : 'M4 2v12l10-6z'} fill="currentColor" /></svg>
                {playing ? t.stop : played ? t.again : t.play}
              </button>
              {state.scene === 'steps' && (
                <ol className="steps">
                  {t.steps.map((label, i) => (
                    <li key={i}>
                      <button type="button" className={steps[i]!.done ? 'done' : undefined} aria-current={i === nextStep ? 'step' : undefined} onClick={() => act(steps[i]!.action)}>
                        <b>{i + 1}</b> {label} {steps[i]!.done && <><Check /><span className="sr">{t.stepDone}</span></>}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="context">
              <p className="request">
                <span>{t.request}</span>
                <q lang={noteLang}>{asked}</q>
                {scene.real && lang === 'en' && <> ({t.translated})</>}
                {askedMore.length > 0 && <> {t.requestMore(askedMore.length)}</>}
              </p>
              {t.about[state.scene] && <p>{t.about[state.scene]}</p>}
              {scene.real && <p className="small">{t.real(scene.real.model, scene.real.date)} <a href={`${SOURCE}/blob/main/bench/data/explore/raw/${scene.real.file}`}>{t.realFile}</a></p>}
            </div>

            <p className="said" role="status">{t.said(state.said)}</p>

            <div className="panes" ref={panes}>
              <Note text={state.text} by={by} lang={noteLang} copy={t} onTouch={stop} onType={text => act({ type: 'type', text })} onReset={() => act({ type: 'open', scene: state.scene, lang })} />
              <Changes state={state} cue={cue} lang={noteLang} copy={t} onTakeBack={id => act({ type: 'take-back', id })} />
            </div>
          </div>
        </section>

        <Measured copy={t} />

        <section className="limits" aria-labelledby="limits-title">
          <h2 id="limits-title">{t.limits}</h2>
          <p>{t.limitsText}</p>
        </section>
      </main>

      <footer>
        <p>{t.private}</p>
        <p>{t.examples}</p>
      </footer>
    </>
  )
}
