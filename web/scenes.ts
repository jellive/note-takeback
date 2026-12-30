import real from './real-answers.json' with { type: 'json' }
import type { Lang } from './copy.ts'

export type SceneId = 'steps' | 'asked' | 'same-line' | 'part-missing' | 'request-in-note'
export const SCENES: SceneId[] = ['steps', 'asked', 'same-line', 'part-missing', 'request-in-note']

export type Scene = {
  /** What the AI read. */
  base: string
  /** My note when the answer arrives. */
  mine: string
  theirs: string
  request: string
  /** The line step 2 edits for you: `to` starts with `from`. */
  sample?: { from: string; to: string }
  /** A saved model answer, cut down to the lines that matter. The others are written by hand as examples. */
  real?: { model: string; date: string; file: string }
}

const note = (...lines: string[]) => lines.join('\n') + '\n'

const groceries: Record<Lang, Scene> = {
  ko: {
    base: note('# 장보기', '', '- [ ] 우유', '- [ ] 달걀', '- [ ] 빵', '- [ ] 대파'),
    mine: note('# 장보기', '', '- [ ] 우유', '- [ ] 달걀', '- [ ] 빵', '- [ ] 대파'),
    theirs: note('# 장보기', '', '- [x] 우유', '- [x] 달걀', '- [ ] 빵', '- [ ] 대파'),
    request: '우유랑 달걀 샀어. 체크해 줘.',
    sample: { from: '- [ ] 대파', to: '- [ ] 대파 두 단' },
  },
  en: {
    base: note('# Shopping', '', '- [ ] Milk', '- [ ] Eggs', '- [ ] Bread', '- [ ] Leeks'),
    mine: note('# Shopping', '', '- [ ] Milk', '- [ ] Eggs', '- [ ] Bread', '- [ ] Leeks'),
    theirs: note('# Shopping', '', '- [x] Milk', '- [x] Eggs', '- [ ] Bread', '- [ ] Leeks'),
    request: 'Got the milk and the eggs. Tick them off.',
    sample: { from: '- [ ] Leeks', to: '- [ ] Leeks, two bunches' },
  },
}

const meeting: Record<Lang, Scene> = {
  ko: {
    base: note('# 수요일 모임', '', '- 시간: 오후 3시', '- 장소: 2층 큰 방', '- 가져올 것', '  - 지난달 표', '- 오는 사람: 민트, 라온'),
    mine: note('# 수요일 모임', '', '- 시간: 오후 3시', '- 장소: 2층 큰 방', '- 가져올 것', '  - 지난달 표', '- 오는 사람: 민트, 라온'),
    theirs: note('# 수요일 모임', '', '- 시간: 오후 4시', '- 장소: 2층 큰 방', '- 가져올 것', '  - 지난달 표', '  - 이름표', '- 오는 사람: 민트, 라온'),
    request: '모임이 4시로 바뀌었어. 가져올 것에 이름표도 넣어 줘.',
  },
  en: {
    base: note('# Wednesday meetup', '', '- Time: 3 pm', '- Place: big room, 2nd floor', '- Bring', '  - last month’s table', '- Coming: Mint, Robin'),
    mine: note('# Wednesday meetup', '', '- Time: 3 pm', '- Place: big room, 2nd floor', '- Bring', '  - last month’s table', '- Coming: Mint, Robin'),
    theirs: note('# Wednesday meetup', '', '- Time: 4 pm', '- Place: big room, 2nd floor', '- Bring', '  - last month’s table', '  - name tags', '- Coming: Mint, Robin'),
    request: 'The meetup moved to 4 pm. Add name tags to the things to bring.',
  },
}

export function sceneOf(id: SceneId, lang: Lang): Scene {
  if (id === 'steps') return groceries[lang]
  if (id === 'asked') return meeting[lang]
  if (id === 'same-line') {
    const g = groceries[lang]
    const [from, to] = lang === 'ko' ? ['- [ ] 우유', '- [ ] 우유 두 팩'] : ['- [ ] Milk', '- [ ] Milk, two cartons']
    return { ...g, mine: g.base.replace(from!, to!), sample: undefined }
  }
  const { answer, ...from } = id === 'part-missing' ? real.partMissing : real.requestInNote
  return { base: real.base, mine: real.base, theirs: answer, request: real.request, real: from }
}
