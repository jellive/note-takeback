import type { Change, Hint, Refusal, Skipped } from '../src/index.ts'
import type { Said } from './state.ts'
import type { SceneId } from './scenes.ts'

export type Lang = 'ko' | 'en'
export const SOURCE = 'https://github.com/jellive/note-takeback'

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const ko = {
  title: 'note-takeback: AI가 고친 노트에서 한 건만 무르기',
  description: 'AI가 노트를 통째로 다시 써서 돌려줬을 때, 바뀐 곳을 한 건씩 보고 하나만 무릅니다. 그 사이 내가 고친 글은 남습니다. 브라우저에서 바로 해 볼 수 있습니다.',
  otherLang: 'English',
  source: '소스',
  h1: 'AI가 고친 노트에서 한 건만 무르기',
  lead: 'AI 비서가 노트를 통째로 다시 써서 돌려줍니다. 바뀐 곳을 한 건씩 보고, 바둑에서 한 수 무르듯 하나만 되돌립니다. 그 사이 내가 고친 글은 그대로 남습니다.',

  demo: '직접 해 보기',
  situations: '상황 고르기',
  scenes: {
    steps: '하나씩 해 보기',
    asked: '부탁대로',
    'same-line': '같은 줄을 나도 고침',
    'part-missing': '일부 빠짐',
    'request-in-note': '부탁이 노트에 붙음',
  } satisfies Record<SceneId, string>,
  about: {
    steps: '',
    asked: '부탁한 두 가지만 바뀌었습니다. 없어진 줄이 없어서 알림도 뜨지 않았습니다.',
    'same-line': '답을 기다리는 동안 내가 우유 줄을 먼저 고쳤습니다. 내 글이 남고, AI의 글은 버리지 않고 따로 보여 줍니다.',
    'part-missing': '여덟 개를 체크해 달라고 했는데, 다 한 듯 돌아온 노트에는 다섯 개만 체크돼 있습니다. 빈 줄도 하나 없어졌습니다. 이 도구는 덜 했다는 것을 스스로 알지 못합니다. 바뀐 건수를 보고 사람이 압니다.',
    'request-in-note': '여덟 개는 다 체크했습니다. 그런데 부탁한 말까지 노트 끝에 붙어 왔습니다. 9번만 무르면 그 부분만 빠집니다.',
  } satisfies Record<SceneId, string>,
  real: (model: string, date: string) => `실제로 돌아온 답을 짧게 줄인 것입니다 (${model}, ${date}). 노트 내용은 지어낸 글입니다.`,
  realFile: '줄이기 전의 답 보기',
  translated: '',

  play: '재생해서 보기',
  stop: '멈추기',
  again: '다시 보기',
  steps: ['AI 답 받기', '내가 다른 줄 고치기', '한 건 무르기'],
  stepDone: '했음',
  reset: '처음으로',
  request: 'AI에게 한 부탁',
  requestMore: (n: number) => `그 아래에 할 일 ${n}개의 이름을 적었습니다.`,

  note: '내 노트',
  noteHelp: '글을 눌러 직접 고쳐 보세요.',
  authors: '누가 쓴 줄인지',
  who: { ai: 'AI', you: '나', undone: '무름' },
  whoLong: { ai: 'AI가 씀', you: '내가 씀', undone: '물러서 되돌아온 줄' },
  line: (n: number, who: string) => `${n}번째 줄: ${who}`,

  changes: (n: number) => `AI가 바꾼 것 ${n}건`,
  changesWaiting: 'AI가 바꾼 것',
  waiting: '아직 AI 답이 오지 않았습니다. 답이 오면 바뀐 곳이 여기에 한 건씩 나옵니다.',
  kind: { replace: '줄을 고침', insert: '줄을 넣음', delete: '줄을 지움' } satisfies Record<Change['kind'], string>,
  kindUndone: { replace: '고친 것을 무름', insert: '넣은 줄을 무름', delete: '지운 줄을 되살림' } satisfies Record<Change['kind'], string>,
  under: (line: string) => `‘${line}’ 아래`,
  before: '전',
  after: '후',
  blank: '빈 줄',
  nothingBefore: '없던 줄',
  nothingAfter: '지워짐',
  takeBack: '무르기',
  takenBack: '물렀음',
  takeBackOne: (id: number) => `${id}번 무르기`,
  takenBackOne: (id: number) => `${id}번 물렀음`,

  hintsTitle: '알림',
  hint: (h: Hint) => {
    if (h.type === 'nothing-changed') return 'AI 답에 바뀐 것이 없습니다.'
    if (h.type === 'request-in-note') return `부탁한 말이 노트에 들어가 있습니다: “${h.line}”`
    if (h.blank === h.lines) return `AI 답에서 빈 줄 ${h.lines}개가 빠졌습니다.`
    return `AI 답에서 줄 ${h.lines}개가 빠졌습니다.` + (h.blank ? ` 그중 ${h.blank}개는 빈 줄입니다.` : '')
  },
  hintsNote: '알려 주기만 하고 막지는 않습니다.',

  skipped: (n: number) => `안 넣음 ${n}건`,
  skippedNone: '안 넣은 것은 없습니다.',
  skippedWhy: { edited: '나도 고친 줄이라 내 글을 남겼습니다.', unclear: '넣을 자리를 하나로 정할 수 없어 안 넣었습니다.' } satisfies Record<Skipped['why'], string>,
  mineText: '내 글',
  theirText: 'AI 글',

  refusedWhy: {
    edited: '이 자리를 그 뒤에 직접 고쳤기 때문에 무르지 않았습니다. 노트는 그대로입니다.',
    unclear: '자리를 하나로 정할 수 없어 무르지 않았습니다. 똑같은 줄이 여럿이거나 둘레의 줄이 바뀌었습니다. 노트는 그대로입니다.',
    already: '이미 물렀습니다.',
    'no-such-change': '그런 수정이 없습니다.',
  } satisfies Record<Refusal['why'], string>,
  nowText: '지금 글',
  wouldBe: '무르면 될 글',
  gone: '지금은 없는 줄',
  wouldGo: '이 줄이 없어짐',

  said: (s: Said): string => {
    switch (s.type) {
      case 'waiting': return 'AI 답이 오기 전입니다.'
      case 'answered': return `AI 답이 들어왔습니다. 바뀐 것은 ${s.changes}건입니다.` + (s.skipped ? ` 안 넣은 것이 ${s.skipped}건 있습니다.` : '')
      case 'answered-already': return 'AI 답은 이미 들어왔습니다.'
      case 'sample': return '그 사이 내가 다른 줄을 고쳤습니다.'
      case 'sample-gone': return '대신 고쳐 드릴 줄이 이미 바뀌었습니다. 노트를 직접 고쳐 보세요.'
      case 'answer-first': return 'AI 답을 먼저 받아야 무를 것이 생깁니다.'
      case 'nothing-left': return '더 무를 것이 없습니다.'
      case 'note-kept': return '직접 고친 글이 있어 노트는 그대로 뒀습니다. ‘처음으로’를 누르면 한국어 노트로 시작합니다.'
      case 'already': return `${s.id}번은 이미 물렀습니다. 노트는 그대로입니다.`
      case 'refused': return `${s.id}번은 무르지 않았습니다. 이유는 목록의 ${s.id}번에 적었습니다.`
      case 'taken-back': {
        const left = [s.mine ? `내가 쓴 ${s.mine}줄` : '', s.ai ? `AI의 다른 수정 ${s.ai}건` : ''].filter(Boolean)
        return `${s.id}번만 물렀습니다. ` + (left.length ? `${left.join('과 ')}은 그대로 있습니다.` : 'AI가 바꾼 것이 더는 남아 있지 않습니다.')
      }
    }
  },

  measured: '정말 그렇게 자주 어긋날까',
  measuredLead: (runs: number) => `지어낸 노트를 주고 모델이 전체를 다시 쓰게 한 뒤, 코드로 만든 정답과 한 줄씩 견줬습니다. 답은 모두 ${runs}개입니다.`,
  off: (off: number, runs: number) => `${runs}개 가운데 ${off}개가 정답과 어긋났습니다.`,
  hintsAreWeak: (missed: number, off: number, alarms: number, right: number) => `알림은 약합니다. 어긋난 ${off}개 중 ${missed}개를 놓쳤고, 맞은 답 ${right}개 중 ${alarms}개에도 떴습니다. 바뀐 것을 한 건씩 보여 주는 목록이 이 도구이고, 알림은 그 옆에 붙는 참고일 뿐입니다.`,
  point: { fine: '맞음', hinted: '어긋남, 알림 있음', missed: '어긋남, 알림 없음', falseAlarm: '맞음, 알림 있음' },
  boardAlt: '답 하나가 바둑판의 점 하나입니다.',
  table: '어긋난 답을 얼마나 짚었나',
  oldRules: '예전 거절 규칙',
  hints: '지금 알림',
  caught: '짚은 것',
  missed: '놓친 것',
  falseAlarm: '맞았는데 뜬 것',
  oldRulesAre: (caught: number, rest: number) => `예전 거절 규칙은 글이 크게 줄었거나, 머리말이 사라졌거나, “나머지는 그대로” 같은 줄이 있으면 답을 통째로 거절했습니다. 거절한 ${caught}개 중 3개는 노트가 아닌 답이었고, 1개는 프롬프트의 표시를 따라 쓴 것이었습니다. 작게 어긋난 나머지 ${rest}개는 모두 통과했습니다.`,
  falseAlarmsAre: '맞은 답에 뜬 알림은 모두 노트 끝의 빈 줄 하나가 없어졌다는 것이었습니다. 정답과 견줄 때는 이 빈 줄을 따지지 않았습니다.',
  explore: (runs: number) => `알림은 첫 ${runs}개 답을 보고 만들었습니다. 그 ${runs}개는 결과가 아니라서 여기에 넣지 않았습니다.`,
  caveat: '지어낸 노트로 조합마다 한 번씩만 쟀습니다. 모델 순위가 아닙니다.',
  method: '재는 방법과 원본 답 보기',

  limits: '못 하는 것',
  limitsText: '바뀐 것이 맞는지 틀린지는 모릅니다. 날짜를 잘못 적어 와도 바뀌었다고 보여 줄 뿐이고, 판단은 사람이 합니다. 똑같은 줄이 여럿이라 자리가 두 가지로 읽히면 무르지 않습니다. 이 확인도 완전하지는 않아서, 드물게 똑같이 그럴듯한 자리 여럿 중 하나를 고르기도 합니다.',
  private: '이 페이지는 아무것도 밖으로 보내지 않습니다. 모두 브라우저 안에서 돌고, 보이는 AI 답은 미리 저장해 둔 것입니다.',
  examples: '앞의 세 상황은 예로 쓴 답이고, 뒤의 두 상황은 모델이 실제로 돌려준 답입니다.',
}

const en: typeof ko = {
  title: 'note-takeback: take back one change from an AI’s rewrite of your note',
  description: 'When an AI hands your whole note back rewritten, see each change on its own and take back just one. What you wrote in the meantime stays. Try it in the browser.',
  otherLang: '한국어',
  source: 'Source',
  h1: 'Take back one change from an AI’s rewrite',
  lead: 'An AI assistant hands your whole note back, rewritten. See each change on its own and take back just one, the way you take back a move in chess or Go. What you wrote in the meantime stays.',

  demo: 'Try it',
  situations: 'Pick a situation',
  scenes: {
    steps: 'Step by step',
    asked: 'As asked',
    'same-line': 'Same line edited',
    'part-missing': 'Part missing',
    'request-in-note': 'My request in the note',
  },
  about: {
    steps: '',
    asked: 'Only the two things you asked for changed. No line went missing, so there is no hint.',
    'same-line': 'While you waited, you edited the milk line yourself. Your text stays. The AI’s version is not thrown away, it is listed below.',
    'part-missing': 'The request was to tick eight to-dos. The note came back as if all was done, with only five ticked and one blank line gone. This tool cannot tell that part is missing. You notice it from the number of changes.',
    'request-in-note': 'All eight to-dos are ticked, but the request itself was pasted at the end of the note. Take back change 9 and only that part goes away.',
  },
  real: (model, date) => `A real answer, shortened (${model}, ${date}). The note itself is made up, and it is in Korean.`,
  realFile: 'See the whole answer',
  translated: 'I finished the eight below. Tick them all.',

  play: 'Watch it play',
  stop: 'Stop',
  again: 'Watch again',
  steps: ['Get the AI’s answer', 'Edit another line myself', 'Take back one change'],
  stepDone: 'done',
  reset: 'Start over',
  request: 'What you asked the AI',
  requestMore: n => `The names of ${n} to-dos followed.`,

  note: 'My note',
  noteHelp: 'Click into the text and edit it.',
  authors: 'Who wrote which line',
  who: { ai: 'AI', you: 'You', undone: 'Taken back' },
  whoLong: { ai: 'written by the AI', you: 'written by you', undone: 'taken back' },
  line: (n, who) => `Line ${n}: ${who}`,

  changes: n => some(n, 'change') + ' by the AI',
  changesWaiting: 'Changes by the AI',
  waiting: 'The AI’s answer has not arrived yet. When it does, each change is listed here on its own.',
  kind: { replace: 'Line changed', insert: 'Added', delete: 'Removed' },
  kindUndone: { replace: 'Change taken back', insert: 'Addition taken back', delete: 'Brought back' },
  under: line => `Under “${line}”`,
  before: 'Before',
  after: 'After',
  blank: 'blank line',
  nothingBefore: 'nothing here',
  nothingAfter: 'removed',
  takeBack: 'Take back',
  takenBack: 'Taken back',
  takeBackOne: id => `Take back change ${id}`,
  takenBackOne: id => `Taken back: change ${id}`,

  hintsTitle: 'Hint',
  hint: h => {
    if (h.type === 'nothing-changed') return 'The AI’s answer changed nothing.'
    if (h.type === 'request-in-note') return `Your request ended up inside the note: “${h.line}”`
    if (h.blank === h.lines) return `The AI took out ${some(h.lines, 'blank line')}.`
    return `The AI took out ${some(h.lines, 'line')}.` + (h.blank ? ` ${h.blank} of them blank.` : '')
  },
  hintsNote: 'Hints only tell you. They never block an answer.',

  skipped: n => `${n} not merged`,
  skippedNone: 'Everything was merged.',
  skippedWhy: { edited: 'You had edited this line too, so your text stays.', unclear: 'There was no single place where this belongs, so it was left out.' },
  mineText: 'Yours',
  theirText: 'AI’s',

  refusedWhy: {
    edited: 'Not taken back, because you edited this spot yourself afterwards. The note has not changed.',
    unclear: 'Not taken back, because its place is not certain: the same line is there more than once, or the lines around it have changed. The note has not changed.',
    already: 'Already taken back.',
    'no-such-change': 'There is no such change.',
  },
  nowText: 'Now',
  wouldBe: 'Would be',
  gone: 'line is gone',
  wouldGo: 'line removed',

  said: s => {
    switch (s.type) {
      case 'waiting': return 'The AI’s answer has not arrived yet.'
      case 'answered': return `The AI’s answer is in, with ${some(s.changes, 'change')}.` + (s.skipped ? ` ${s.skipped} more was not merged.` : '')
      case 'answered-already': return 'The AI’s answer is already in.'
      case 'sample': return 'Meanwhile you edited another line yourself.'
      case 'sample-gone': return 'The line this step edits has already changed. Edit the note yourself.'
      case 'answer-first': return 'Get the AI’s answer first. Then there is something to take back.'
      case 'nothing-left': return 'There is nothing left to take back.'
      case 'note-kept': return 'You typed in the note, so it stays as it is. Press “Start over” for an English note.'
      case 'already': return `Change ${s.id} was already taken back. The note stays as it is.`
      case 'refused': return `Change ${s.id} was not taken back. The reason is next to change ${s.id} in the list.`
      case 'taken-back': {
        const left = [s.mine ? (s.mine === 1 ? 'your line' : `your ${s.mine} lines`) : '', s.ai ? (s.ai === 1 ? 'the AI’s other change' : `the AI’s ${s.ai} other changes`) : ''].filter(Boolean)
        return `Change ${s.id} is taken back. ` + (left.length ? `Still there: ${left.join(' and ')}.` : 'Nothing by the AI is left in the note.')
      }
    }
  },

  measured: 'Does it really go wrong that often?',
  measuredLead: runs => `We gave models made-up notes, had them write the whole note back, and compared every line with an answer made by code. There were ${runs} answers.`,
  off: (off, runs) => `${off} of ${runs} answers were off.`,
  hintsAreWeak: (missed, off, alarms, right) => `The hints are weak: they missed ${missed} of those ${off}, and they came up on ${alarms} of the ${right} right answers. The tool is the list of changes. Hints are only side notes in it.`,
  point: { fine: 'Right', hinted: 'Off, with a hint', missed: 'Off, no hint', falseAlarm: 'Right, with a hint' },
  boardAlt: 'Each point on the board is one answer.',
  table: 'How many off answers were pointed out',
  oldRules: 'Old reject rules',
  hints: 'Hints now',
  caught: 'Pointed out',
  missed: 'Missed',
  falseAlarm: 'False alarms',
  oldRulesAre: (caught, rest) => `The old rules rejected a whole answer when the note shrank a lot, its front matter was gone, or a line said something like “rest unchanged”. Of the ${caught} they rejected, three were not a note at all and one repeated a marker from the prompt. The other ${rest} had small damage, and all of them passed.`,
  falseAlarmsAre: 'Every false alarm was about one blank line gone from the end of the note. The comparison with the right answer ignores that line.',
  explore: runs => `The hints were written after looking at the first ${runs} answers. Those are not a result, so they are left out here.`,
  caveat: 'The notes are made up and each combination ran once. This is not a ranking of models.',
  method: 'How it was measured, with the raw answers',

  limits: 'What it cannot do',
  limitsText: 'It does not know whether a change is right. If the AI writes down a wrong date, it only shows you that the date changed, and you decide. When the same line is there several times and the place reads two ways, it refuses. That check is not a proof: in rare cases it picks one of several equally good places.',
  private: 'This page sends nothing anywhere. Everything runs in your browser, and the AI answers you see were saved beforehand.',
  examples: 'The answers in the first three situations were written as examples. The last two are what models really returned.',
}

export const copy = { ko, en }
export type Copy = typeof ko
