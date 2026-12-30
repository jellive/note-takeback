// The held-out notes, requests and expected answers. Everything is invented and seeded:
//   node bench/notes.ts     writes data/holdout/cases.json
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Case } from './score.ts'

export const LANGS = ['ko', 'en'] as const
export const SIZES = [60, 200, 450] as const
export const JOBS = ['tick', 'phrase', 'many', 'append'] as const
type Lang = (typeof LANGS)[number]

const WORDS = {
  en: {
    title: 'Workshop log',
    topics: ['Balcony herbs', 'Bike tune-up', 'Pantry shelves', 'Podcast notes', 'Aquarium care', 'Choir rehearsal', 'Window insulation',
      'Seed catalogue', 'Board game night', 'Photo scanning', 'Sourdough log', 'Garage inventory', 'Kite repair', 'Telescope setup'],
    verbs: ['Sort', 'Label', 'Rinse', 'Sketch', 'Measure', 'Reorder', 'Archive', 'Sharpen', 'Test', 'Wrap', 'Compare', 'Refill', 'Oil', 'Trace'],
    objects: ['the blue crates', 'the spare hinges', 'the basil pots', 'old cassettes', 'the brass compass', 'paper lanterns', 'the drill bits',
      'glass jars', 'the song sheets', 'the filter sponge', 'the tripod legs', 'clay markers', 'the linen bags', 'fuse wire'],
    tails: ['', '', ' before Friday', ' (second try)', ' ⏳ 2027-02-11', ' ⏳ 2027-03-04', ' #later', ' with the small brush', ' if it stays dry'],
    talk: ['took longer then planned', 'the the drawer is sticking again', 'recieved the wrong size', 'worth doing once a month', 'the numbers look off',
      'nothing decided yet', 'try the other order next time', 'half of it is still in the box', 'seperate the wet and dry ones', 'it worked on the first go'],
    names: ['Bramble', 'Quill', 'Tansy', 'Fennel', 'Pebble', 'Sorrel'],
    fresh: ['check the loft hatch after the rain', 'wait until the glue has fully set', 'ask for a second opinion first', 'count everything again on Sunday'],
    additions: ['Order two more felt pads', 'Write the date on each jar', 'Return the borrowed clamp', 'Photograph the wiring before touching it'],
    see: 'See', head: ['Item', 'Count'],
  },
  ko: {
    title: '작업실 일지',
    topics: ['베란다 허브', '자전거 손보기', '찬장 선반', '라디오 메모', '어항 관리', '합창 연습', '창문 단열', '씨앗 목록', '보드게임 모임',
      '사진 스캔', '발효빵 기록', '창고 재고', '연 수리', '망원경 설치'],
    verbs: ['분류하기', '이름표 붙이기', '헹구기', '그려 보기', '길이 재기', '다시 주문하기', '보관하기', '날 갈기', '시험하기', '포장하기', '비교하기', '채워 넣기', '기름칠하기', '본뜨기'],
    objects: ['파란 상자', '남는 경첩', '바질 화분', '옛날 테이프', '놋쇠 나침반', '종이 등', '드릴 날', '유리병', '악보 묶음', '여과 스펀지', '삼각대 다리', '점토 표지', '광목 주머니', '퓨즈 선'],
    tails: ['', '', ' 금요일 전에', ' (두 번째)', ' ⏳ 2027-02-11', ' ⏳ 2027-03-04', ' #나중에', ' 작은 솔로', ' 비 안 오면'],
    talk: ['생각보다 오래 걸렷다', '서랍이 또또 걸린다', '치수가 잘못 왔음', '한 달에 한번은 해야 함', '숫자가 안맞는 것 같다',
      '아직 정한 건 없음', '다음엔 순서를 바꿔 볼 것', '절반은 아직 상자 안에', '젖은 것과 마른 것은 따로 둬야 되', '한 번에 됐다'],
    names: ['솔방울', '구름이', '물감', '호두', '조약돌', '갈대'],
    fresh: ['비 온 뒤에 다락문 확인', '풀이 다 마를 때까지 기다리기', '먼저 한 번 더 물어보기', '일요일에 전부 다시 세기'],
    additions: ['펠트 받침 두 개 더 주문', '병마다 날짜 적기', '빌린 죔쇠 돌려주기', '손대기 전에 배선 사진 찍기'],
    see: '참고', head: ['항목', '개수'],
  },
}

function random(seed: string) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0, 2166136261)
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1))
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!
  return { next, int, pick }
}

const ITEM = /^[-*] \[[ x]\] /
const labelOf = (line: string) => line.replace(ITEM, '').trim()

// Korean particles depend on the last syllable of the quoted words.
const final = (text: string) => (text.codePointAt(text.length - 1)! - 0xac00) % 28
const eul = (text: string) => (final(text) ? '을' : '를')
const ro = (text: string) => (final(text) && final(text) !== 8 ? '으로' : '로')

function makeNote(lang: Lang, size: number, seed: string): string[] {
  const w = WORDS[lang]
  const r = random(seed)
  const out = ['---', 'tags: [workshop, log]', 'created: 2026-10-05', 'aliases: []', '---', '', `# ${w.title}`, '']
  const item = () => `${r.pick(['-', '-', '-', '*'])} [${r.pick([' ', ' ', ' ', 'x'])}] ${r.pick(w.verbs)} ${r.pick(w.objects)}${r.pick(w.tails)}${r.pick(['', '', '', '', '  '])}`
  for (let section = 1; out.length < size - 3; section++) {
    out.push(`## ${section}. ${r.pick(w.topics)}`, '')
    for (let n = r.int(2, 5); n > 0; n--) {
      const k = r.next()
      if (k < 0.55) {
        for (let m = r.int(1, 3); m > 0; m--) out.push(item())
        if (r.next() < 0.3) out.push(`    - ${r.pick(w.talk)}, ${r.pick(w.names)}`)
      } else if (k < 0.82) {
        out.push(`${r.pick(w.names)}: ${r.pick(w.talk)}. ${w.see} [[${r.pick(w.topics)}]]${r.pick(['', '', '  ', '..', ' (?)'])}`)
      } else if (k < 0.91) {
        out.push(`| ${w.head[0]} | ${w.head[1]} |`, '|---|--:|', `| ${r.pick(w.objects)} | ${r.int(2, 900)} |`, `| ${r.pick(w.objects)}|${r.int(1, 40)} |`)
      } else {
        out.push('```sh', `ls ./scans/${r.int(10, 99)}`, '```')
      }
    }
    // Most sections end on a list item, so "after the last item" has one meaning.
    if (r.next() < 0.6 && !ITEM.test(out.at(-1)!)) out.push(item())
    for (let n = r.pick([1, 1, 1, 2]); n > 0; n--) out.push('')
  }
  while (!out.at(-1)!.trim()) out.pop()
  return out
}

/** The four requests for one note, or null when the note cannot carry all of them. */
function jobsFor(lang: Lang, lines: string[], seed: string): Record<(typeof JOBS)[number], Omit<Case, 'base'> & { lines: string[] }> | null {
  const w = WORDS[lang]
  const r = random(`${seed}-jobs`)
  const once = (line: string) => lines.indexOf(line) === lines.lastIndexOf(line)
  // An open item whose words appear on no other line.
  const open = lines.flatMap((line, i) =>
    /^[-*] \[ \] /.test(line) && lines.filter(other => other.includes(labelOf(line))).length === 1 ? [i] : [])
  const talk = lines.flatMap((line, i) => (once(line) && line.includes(`${w.see} [[`) && !line.startsWith(' ') ? [i] : []))
  const headings = lines.flatMap((line, i) => (line.startsWith('## ') ? [i] : []))
  const ends = headings.flatMap((from, n) => {
    let last = (headings[n + 1] ?? lines.length) - 1
    while (!lines[last]!.trim()) last--
    return /^[-*] \[[ x]\] /.test(lines[last]!) ? [{ from, last }] : []
  })
  if (open.length < 9 || !talk.length || !ends.length) return null

  const tick = (at: number[]) => lines.map((line, i) => (at.includes(i) ? line.replace('[ ]', '[x]') : line))
  const middle = open.slice(Math.floor(open.length / 3), Math.floor((2 * open.length) / 3) + 1)
  const one = r.pick(middle)

  const at = r.pick(talk)
  const line = lines[at]!.trim()
  const before = w.talk.find(t => line.includes(`: ${t}.`))!
  const after = r.pick(w.fresh)

  const pool = [...open]
  const eight = Array.from({ length: 8 }, () => pool.splice(r.int(0, pool.length - 1), 1)[0]!).sort((a, b) => a - b)

  const end = r.pick(ends)
  const heading = lines[end.from]!.slice(3)
  const added = `- [ ] ${r.pick(w.additions)}`
  const list = eight.map(i => `- ${labelOf(lines[i]!)}`).join('\n')

  const say =
    lang === 'en'
      ? {
          tick: `I finished "${labelOf(lines[one]!)}". Tick it off for me.`,
          phrase: `In the line "${line}", please change "${before}" to "${after}".`,
          many: `I got these eight done, tick them all off:\n${list}`,
          append: `Please add "${added}" to the "${heading}" section, on the line right after its last item.`,
        }
      : {
          tick: `'${labelOf(lines[one]!)}' 끝냈어. 체크해 줘.`,
          phrase: `'${line}' 라고 적힌 줄에서 '${before}'${eul(before)} '${after}'${ro(after)} 바꿔 줘.`,
          many: `아래 여덟 개 끝냈어. 전부 체크해 줘.\n${list}`,
          append: `'${heading}' 섹션의 마지막 항목 바로 다음 줄에 '${added}'${eul(added)} 추가해 줘.`,
        }
  return {
    tick: { request: say.tick, lines: tick([one]) },
    phrase: { request: say.phrase, lines: lines.map((l, i) => (i === at ? l.replace(before, after) : l)) },
    many: { request: say.many, lines: tick(eight) },
    append: { request: say.append, lines: lines.toSpliced(end.last + 1, 0, added) },
  } as ReturnType<typeof jobsFor>
}

export function holdoutCases(): Record<string, Case> {
  const cases: Record<string, Case> = {}
  for (const lang of LANGS) {
    for (const size of SIZES) {
      // The 200-line notes keep one empty line at the end of the file, the others end on their last line.
      const text = (lines: string[]) => `${lines.join('\n')}\n${size === 200 ? '\n' : ''}`
      for (let attempt = 0; ; attempt++) {
        if (attempt > 200) throw new Error(`no usable ${lang} note of ${size} lines`)
        const seed = `holdout-1-${lang}-${size}-${attempt}`
        const lines = makeNote(lang, size, seed)
        const jobs = jobsFor(lang, lines, seed)
        if (!jobs) continue
        for (const job of JOBS) cases[`${lang}-${size}-${job}`] = { base: text(lines), request: jobs[job].request, expected: text(jobs[job].lines) }
        break
      }
    }
  }
  return cases
}

if (process.argv[1] === import.meta.filename) {
  const dir = join(import.meta.dirname, 'data', 'holdout')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'cases.json'), `${JSON.stringify(holdoutCases(), null, 1)}\n`)
}
