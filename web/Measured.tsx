import type { Table } from '../bench/score.ts'
import { SOURCE, type Copy } from './copy.ts'
import measured from './measured.ts'

/** One answer is one point on the board. */
function Board({ table: { runs, off, hints } }: { table: Table }) {
  const points = [
    ...Array<string>(hints.caught).fill('hinted'),
    ...Array<string>(hints.missed).fill('missed'),
    ...Array<string>(hints.falseAlarm).fill('false-alarm'),
    ...Array<string>(runs - off - hints.falseAlarm).fill('fine'),
  ]
  return <div className="points" aria-hidden="true">{points.map((kind, i) => <i key={i} className={kind} />)}</div>
}

export function Measured({ copy: t }: { copy: Copy }) {
  const { holdout, explore } = measured
  const { runs, off, oldRules, hints } = holdout
  return (
    <section className="measured" aria-labelledby="measured-title">
      <h2 id="measured-title">{t.measured}</h2>
      <p>{t.measuredLead(runs)} <strong>{t.off(off, runs)}</strong></p>
      <p>{t.hintsAreWeak(hints.missed, off, hints.falseAlarm, runs - off)}</p>
      <div className="figures">
        <figure>
          <Board table={holdout} />
          <figcaption>
            {t.boardAlt}
            <ul>
              <li><i className="hinted" aria-hidden="true" />{t.point.hinted}</li>
              <li><i className="missed" aria-hidden="true" />{t.point.missed}</li>
              <li><i className="false-alarm" aria-hidden="true" />{t.point.falseAlarm}</li>
              <li><i className="fine" aria-hidden="true" />{t.point.fine}</li>
            </ul>
          </figcaption>
        </figure>
        <div>
          <table>
            <caption>{t.table}</caption>
            <thead>
              <tr><td /><th scope="col">{t.oldRules}</th><th scope="col">{t.hints}</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">{t.caught}</th><td>{oldRules.caught}</td><td>{hints.caught}</td></tr>
              <tr><th scope="row">{t.missed}</th><td>{off - oldRules.caught}</td><td>{hints.missed}</td></tr>
              <tr><th scope="row">{t.falseAlarm}</th><td>{oldRules.falseAlarm}</td><td>{hints.falseAlarm}</td></tr>
            </tbody>
          </table>
          <p>{t.oldRulesAre(oldRules.caught, off - oldRules.caught)}</p>
          {hints.falseAlarm > 0 && <p>{t.falseAlarmsAre}</p>}
          <p>{t.caveat}</p>
          <p>{t.explore(explore.runs)}</p>
          <p><a href={`${SOURCE}/tree/main/bench`}>{t.method}</a></p>
        </div>
      </div>
    </section>
  )
}
