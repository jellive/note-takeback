import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Verdict } from '../bench/score.ts'
import { copy, type Lang } from '../web/copy.ts'
import real from '../web/real-answers.json' with { type: 'json' }
import { SCENES } from '../web/scenes.ts'

const bench = (path: string) => readFileSync(join(import.meta.dirname, '../bench', path), 'utf8')

/** Every test also checks that nothing leaves the page's own address and that the console stays clean. */
const test = base.extend<{ quiet: void }>({
  quiet: [async ({ page, baseURL }, use) => {
    const trouble: string[] = []
    page.on('request', r => { if (!r.url().startsWith(baseURL!)) trouble.push(`request to ${r.url()}`) })
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') trouble.push(m.text()) })
    page.on('pageerror', e => trouble.push(e.message))
    await use()
    expect(trouble).toEqual([])
  }, { auto: true }],
})

const note = (page: Page) => page.locator('textarea')
const said = (page: Page) => page.getByRole('status')
const labels = (page: Page) => page.locator('.rows li[data-who] .sr').allTextContents()
const steps = (page: Page, n: 1 | 2 | 3) => page.locator('.steps button').nth(n - 1)
const change = (page: Page, id: number) => page.locator('.change').nth(id - 1)
const takeBack = (page: Page, id: number) => change(page, id).getByRole('button')
const lines = (...rows: string[]) => rows.join('\n') + '\n'

async function scene(page: Page, lang: Lang, id: (typeof SCENES)[number]) {
  await page.getByRole('button', { name: copy[lang].scenes[id], exact: true }).click()
}

/** Puts the caret at the end of a line the way a person does: with a click next to it. */
async function clickAfterLine(page: Page, line: number) {
  const row = page.locator('.rows li').nth(line - 1)
  await row.scrollIntoViewIfNeeded()
  const box = (await row.boundingBox())!
  await page.mouse.click(box.x + box.width - 6, box.y + 12)
  await expect(note(page)).toBeFocused()
}

const SHOPPING = lines('# Shopping', '', '- [ ] Milk', '- [ ] Eggs', '- [ ] Bread', '- [ ] Leeks')
const ANSWERED = lines('# Shopping', '', '- [x] Milk', '- [x] Eggs', '- [ ] Bread', '- [ ] Leeks')
const FINISHED = lines('# Shopping', '', '- [ ] Milk', '- [x] Eggs', '- [ ] Bread', '- [ ] Leeks, two bunches')

test.describe('in English', () => {
  test.use({ locale: 'en-US' })
  const t = copy.en

  test('starts before the answer', async ({ page }) => {
    await page.goto('')
    await expect(note(page)).toHaveValue(SHOPPING)
    await expect(page.getByText(t.waiting)).toBeVisible()
    await expect(page.locator('.change')).toHaveCount(0)
    expect(await labels(page)).toEqual([])
  })

  test('the playback shows three steps and ends with my edit and the other change in place', async ({ page }) => {
    await page.clock.install()
    await page.goto('')
    await page.getByRole('button', { name: t.play }).click()
    await expect(note(page)).toHaveValue(SHOPPING)
    await page.clock.runFor(3_000)
    await expect(note(page)).toHaveValue(ANSWERED)
    expect(await labels(page)).toEqual(['Line 3: written by the AI', 'Line 4: written by the AI'])
    await page.clock.runFor(8_000)
    await expect(note(page)).toHaveValue(ANSWERED.replace('Leeks', 'Leeks, two bunches'))
    await page.clock.runFor(19_000)
    await expect(note(page)).toHaveValue(FINISHED)
    expect(await labels(page)).toEqual(['Line 3: taken back', 'Line 4: written by the AI', 'Line 6: written by you'])
    await expect(said(page)).toHaveText('Change 1 is taken back. Still there: your line and the AI’s other change.')
    await expect(page.getByRole('button', { name: t.again })).toBeFocused()

    // It stays live afterwards.
    await takeBack(page, 2).click()
    await expect(note(page)).toHaveValue(FINISHED.replace('[x] Eggs', '[ ] Eggs'))
  })

  test('on a phone the playback shows the list when it takes a change back, then the result', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.clock.install()
    await page.goto('')
    await page.getByRole('button', { name: t.play }).click()
    await page.clock.runFor(13_500)
    await expect(takeBack(page, 1)).toBeInViewport({ ratio: 1 })
    await expect(takeBack(page, 1)).toHaveText(t.takeBack)
    await page.clock.runFor(2_200)
    await expect(takeBack(page, 1)).toHaveText(t.takenBack)
    await expect(takeBack(page, 1)).toBeInViewport({ ratio: 1 })
    await page.clock.runFor(2_000)
    await expect(said(page)).toBeInViewport({ ratio: 1 })
    await expect(note(page)).toHaveValue(FINISHED)
  })

  test('with larger text in the browser settings nothing overflows and labels keep to their lines', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('')
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px' })
    await steps(page, 1).click()
    await steps(page, 2).click()
    await steps(page, 3).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    const boxes = await page.locator('.who').evaluateAll(all => all.map(e => e.getBoundingClientRect()).map(b => [b.top, b.bottom]))
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]![0]).toBeGreaterThanOrEqual(boxes[i - 1]![1]! - 0.5)
  })

  test('typing during the playback stops it and nothing typed is lost', async ({ page }) => {
    await page.clock.install()
    await page.goto('')
    await page.getByRole('button', { name: t.play }).click()
    await page.clock.runFor(3_000)
    await clickAfterLine(page, 5)
    await page.keyboard.type(' and butter')
    await page.clock.runFor(30_000)
    await expect(note(page)).toHaveValue(ANSWERED.replace('Bread', 'Bread and butter'))
    await expect(page.getByRole('button', { name: t.again })).toBeVisible()
  })

  test('selecting text during the playback stops it and keeps the selection', async ({ page }) => {
    await page.goto('')
    await page.getByRole('button', { name: t.play }).click()
    await expect(note(page)).toHaveValue(ANSWERED)
    await page.locator('.rows li').first().scrollIntoViewIfNeeded()
    const box = (await page.locator('.rows li .ghost').first().boundingBox())!
    await page.mouse.dblclick(box.x + 40, box.y + 12)
    await expect(page.getByRole('button', { name: t.again })).toBeVisible()
    await page.keyboard.type('Errands')
    await expect(note(page)).toHaveValue(ANSWERED.replace('Shopping', 'Errands'))
  })

  test('pressing the situation I am already in keeps what I typed', async ({ page }) => {
    await page.goto('')
    await steps(page, 1).click()
    await clickAfterLine(page, 5)
    await page.keyboard.type(' rolls')
    await scene(page, 'en', 'steps')
    await expect(note(page)).toHaveValue(ANSWERED.replace('Bread', 'Bread rolls'))
  })

  test('the playback can be stopped', async ({ page }) => {
    await page.clock.install()
    await page.goto('')
    await page.getByRole('button', { name: t.play }).click()
    await page.clock.runFor(3_000)
    await page.getByRole('button', { name: t.stop }).click()
    await page.clock.runFor(30_000)
    await expect(note(page)).toHaveValue(ANSWERED)
  })

  test('with reduced motion the steps switch at once and nothing is animated', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.clock.install()
    await page.goto('')
    await page.getByRole('button', { name: t.play }).click()
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) {
      await page.clock.runFor(100)
      seen.add(await note(page).inputValue())
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    }
    expect([...seen]).toEqual([SHOPPING, ANSWERED, ANSWERED.replace('Leeks', 'Leeks, two bunches'), FINISHED])
  })

  test('each step works by hand, also in the wrong order', async ({ page }) => {
    await page.goto('')
    await steps(page, 3).click()
    await expect(said(page)).toHaveText(t.said({ type: 'answer-first' }))
    await steps(page, 2).click()
    await steps(page, 1).click()
    await expect(said(page)).toHaveText('The AI’s answer is in, with 2 changes.')
    await steps(page, 3).click()
    await expect(note(page)).toHaveValue(FINISHED)
    await page.getByRole('button', { name: t.reset }).click()
    await expect(note(page)).toHaveValue(SHOPPING)
  })

  test('two neighbours can be taken back in turn, in both orders', async ({ page }) => {
    for (const order of [[1, 2], [2, 1]]) {
      await page.goto('')
      await steps(page, 1).click()
      for (const id of order) await takeBack(page, id).click()
      await expect(note(page)).toHaveValue(SHOPPING)
      await expect(said(page)).toContainText('Nothing by the AI is left in the note.')
    }
  })

  test('text typed after the answer survives a take-back', async ({ page }) => {
    await page.goto('')
    await steps(page, 1).click()
    await clickAfterLine(page, 5)
    await page.keyboard.type(', sliced')
    await page.keyboard.press('Enter')
    await page.keyboard.type('- [ ] Jam')
    await clickAfterLine(page, 1)
    await page.keyboard.type(' for Friday')
    await takeBack(page, 1).click()
    await expect(note(page)).toHaveValue(lines('# Shopping for Friday', '', '- [ ] Milk', '- [x] Eggs', '- [ ] Bread, sliced', '- [ ] Jam', '- [ ] Leeks'))
    expect(await labels(page)).toEqual(['Line 1: written by you', 'Line 3: taken back', 'Line 4: written by the AI', 'Line 5: written by you', 'Line 6: written by you'])
  })

  test('refuses when the changed line itself was edited, says why and shows both texts', async ({ page }) => {
    await page.goto('')
    await steps(page, 1).click()
    await clickAfterLine(page, 3)
    await page.keyboard.type(', two cartons')
    const before = await note(page).inputValue()
    await takeBack(page, 1).click()

    await expect(note(page)).toHaveValue(before)
    await expect(takeBack(page, 1)).toBeFocused()
    const refusal = change(page, 1).locator('.refusal')
    await expect(refusal).toContainText('because you edited this spot yourself')
    await expect(refusal).toContainText('- [x] Milk, two cartons')
    await expect(refusal).toContainText('- [ ] Milk')
    await expect(said(page)).toContainText('Change 1 was not taken back.')

    // The neighbour is not affected, and removing my edit makes change 1 possible again.
    await clickAfterLine(page, 3)
    for (const _ of ', two cartons') await page.keyboard.press('Backspace')
    await expect(refusal).toHaveCount(0)
    await takeBack(page, 1).click()
    await expect(note(page)).toHaveValue(ANSWERED.replace('[x] Milk', '[ ] Milk'))
  })

  test('refuses when the changed line was deleted', async ({ page }) => {
    await page.goto('')
    await steps(page, 1).click()
    await clickAfterLine(page, 3)
    for (const _ of '\n- [x] Milk') await page.keyboard.press('Backspace')
    const before = await note(page).inputValue()
    await takeBack(page, 1).click()
    await expect(note(page)).toHaveValue(before)
    await expect(change(page, 1).locator('.refusal')).toContainText(t.gone)
  })

  test('a second press changes nothing and says so', async ({ page }) => {
    await page.goto('')
    await steps(page, 1).click()
    await takeBack(page, 1).click()
    await expect(takeBack(page, 1)).toHaveAccessibleName('Taken back: change 1')
    await expect(takeBack(page, 1)).toBeFocused()
    const before = await note(page).inputValue()
    await takeBack(page, 1).click({ force: true })
    await expect(said(page)).toHaveText(t.said({ type: 'already', id: 1 }))
    await expect(note(page)).toHaveValue(before)
  })

  test('situation: done as asked', async ({ page }) => {
    await page.goto('')
    await scene(page, 'en', 'asked')
    await expect(page.locator('.change')).toHaveCount(2)
    await expect(note(page)).toHaveValue(/Time: 4 pm[^]*name tags/)
    await expect(page.locator('.notice')).toHaveCount(0)
    await expect(page.getByText(t.skippedNone)).toBeVisible()
    await takeBack(page, 2).click()
    await expect(note(page)).toHaveValue(/Time: 4 pm/)
    await expect(note(page)).not.toHaveValue(/name tags/)
  })

  test('situation: I edited the same line', async ({ page }) => {
    await page.goto('')
    await scene(page, 'en', 'same-line')
    await expect(note(page)).toHaveValue(lines('# Shopping', '', '- [ ] Milk, two cartons', '- [x] Eggs', '- [ ] Bread', '- [ ] Leeks'))
    expect(await labels(page)).toEqual(['Line 3: written by you', 'Line 4: written by the AI'])
    const skipped = page.locator('.skipped')
    await expect(skipped).toContainText('1 not merged')
    await expect(skipped).toContainText(t.skippedWhy.edited)
    await expect(skipped).toContainText('- [ ] Milk, two cartons')
    await expect(skipped).toContainText('- [x] Milk')
  })

  test('the numbers on the page are the ones in bench/results.json', async ({ page }) => {
    const { holdout, explore } = JSON.parse(bench('results.json'))
    const { off, runs, hints, oldRules } = holdout
    await page.goto('')
    const measured = page.locator('.measured')
    await expect(measured).toContainText(`${off} of ${runs} answers were off.`)
    await expect(measured.getByText(`The hints are weak: they missed ${hints.missed} of those ${off}, and they came up on ${hints.falseAlarm} of the ${runs - off} right answers.`)).toBeVisible()
    await expect(measured.getByText(`Of the ${oldRules.caught} they rejected, three were not a note at all and one repeated a marker from the prompt. The other ${off - oldRules.caught} had small damage`)).toBeVisible()
    const cells = (await measured.locator('tbody td').allTextContents()).map(Number)
    expect(cells).toEqual([
      holdout.oldRules.caught, holdout.hints.caught,
      holdout.off - holdout.oldRules.caught, holdout.hints.missed,
      holdout.oldRules.falseAlarm, holdout.hints.falseAlarm,
    ])
    await expect(measured).toContainText(`looking at the first ${explore.runs} answers`)
    await expect(measured.locator('.points i')).toHaveCount(holdout.runs)
    await expect(measured.locator('.points .hinted')).toHaveCount(holdout.hints.caught)
    await expect(measured.locator('.points .missed')).toHaveCount(holdout.hints.missed)
    await expect(measured.locator('.points .false-alarm')).toHaveCount(holdout.hints.falseAlarm)
  })
})

test.describe('in Korean', () => {
  test.use({ locale: 'ko-KR' })

  test('situation: part is missing', async ({ page }) => {
    await page.goto('')
    await scene(page, 'ko', 'part-missing')
    // The words on the page say eight asked, five ticked and one blank line gone.
    expect(real.request.split('\n- ')).toHaveLength(1 + 8)
    await expect(page.locator('.change')).toHaveCount(6)
    expect((await note(page).inputValue()).match(/\[x\]/g)).toHaveLength(5)
    await expect(page.locator('.notice')).toContainText('빈 줄 1개가 빠졌습니다.')
    await expect(change(page, 4).locator('.where')).toContainText('독서 메모 정리하기 📅 2026-04-04')
    await expect(page.getByText('gpt-6-luna, 2026-12-30')).toBeVisible()
    for (let id = 1; id <= 6; id++) await takeBack(page, id).click()
    await expect(note(page)).toHaveValue(real.base)
  })

  test('situation: the request ended up in the note', async ({ page }) => {
    await page.goto('')
    await scene(page, 'ko', 'request-in-note')
    await expect(page.locator('.notice')).toContainText('부탁: 아래 여덟 개를 끝냈어. 모두 체크해 줘.')
    await expect(page.getByText('claude-haiku-5-5, 2026-12-30')).toBeVisible()
    await expect(page.locator('.change')).toHaveCount(9)
    await takeBack(page, 9).click()
    await expect(note(page)).toHaveValue(real.base.replaceAll('[ ]', '[x]'))
  })

  test('typing Korean with an input method keeps the text and the labels', async ({ page }) => {
    await page.goto('')
    await steps(page, 1).click()
    await clickAfterLine(page, 6)
    const keys = await page.context().newCDPSession(page)
    await page.keyboard.type(' ')
    for (const text of ['ㄷ', '두', '둗', '두 ㄷ', '두 단']) await keys.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
    await expect(note(page)).toHaveValue(/대파 두 단\n$/)
    expect(await labels(page)).toEqual(['3번째 줄: AI가 씀', '4번째 줄: AI가 씀', '6번째 줄: 내가 씀'])
    await keys.send('Input.insertText', { text: '두 단' })
    await takeBack(page, 1).click()
    await expect(note(page)).toHaveValue(lines('# 장보기', '', '- [ ] 우유', '- [x] 달걀', '- [ ] 빵', '- [ ] 대파 두 단'))
    await expect(said(page)).toHaveText('1번만 물렀습니다. 내가 쓴 1줄과 AI의 다른 수정 1건은 그대로 있습니다.')
  })
})

test.describe('language', () => {
  test.use({ locale: 'ko-KR' })

  test('follows the browser, switches with the button and is remembered', async ({ page }) => {
    await page.goto('')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
    await expect(page).toHaveTitle(copy.ko.title)
    await steps(page, 1).click()
    await steps(page, 2).click()
    await steps(page, 3).click()

    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page).toHaveTitle(copy.en.title)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.en.h1)
    // The steps already played are shown on the English note.
    await expect(note(page)).toHaveValue(FINISHED)
    await expect(said(page)).toContainText('Change 1 is taken back.')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(note(page)).toHaveValue(SHOPPING)
  })

  test('a note I typed in is not replaced by the switch', async ({ page }) => {
    await page.goto('')
    await clickAfterLine(page, 5)
    await page.keyboard.type(' 두 개')
    const mine = await note(page).inputValue()
    await page.getByRole('button', { name: 'English' }).click()
    await expect(note(page)).toHaveValue(mine)
    await expect(said(page)).toHaveText(copy.en.said({ type: 'note-kept' }))
  })
})

for (const lang of ['ko', 'en'] as const) {
  test.describe(`layout, ${lang}`, () => {
    test.use({ locale: lang === 'ko' ? 'ko-KR' : 'en-US' })

    for (const width of [360, 393, 768, 1440]) {
      test(`${width}px: nothing overflows, targets are large enough, labels sit on their lines`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        await page.goto('')
        const check = async (where: string) => {
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `overflow, ${where}`).toBeLessThanOrEqual(0)
          const small = await page.locator('button:visible, a:visible').evaluateAll(all => all.map(e => ({ what: e.textContent, box: e.getBoundingClientRect() })).filter(e => e.box.height < 43.5 || e.box.width < 43.5).map(e => `${e.what} ${e.box.width}x${e.box.height}`))
          expect(small, `targets, ${where}`).toEqual([])
          expect(await misplaced(page), `labels, ${where}`).toEqual([])
        }
        await check('start')
        for (const id of SCENES) {
          await scene(page, lang, id)
          await check(id)
        }
        await scene(page, lang, 'steps')
        await steps(page, 1).click()
        await clickAfterLine(page, 3)
        await page.keyboard.type(' long enough to wrap on every width, 아주 긴 줄을 적어서 어느 폭에서도 줄이 넘어가게 합니다'.repeat(3))
        await page.keyboard.type('   ' + 'x'.repeat(90))
        await takeBack(page, 1).click()
        await expect(page.locator('.refusal')).toBeVisible()
        await check('refusal with a long line')
      })
    }
  })
}

/** Compares each row behind the text with where the browser really puts that line inside a textarea. */
const misplaced = (page: Page) => page.evaluate(() => {
  const field = document.querySelector('textarea')!
  const copy = field.cloneNode() as HTMLTextAreaElement
  copy.style.height = '0'
  field.after(copy)
  copy.style.width = `${field.offsetWidth}px`
  const padding = parseFloat(getComputedStyle(field).paddingTop) * 2
  const rows = [...document.querySelectorAll('.rows li')]
  const all = field.value.split('\n')
  const wrong: string[] = []
  const top = rows[0]!.getBoundingClientRect().top
  all.forEach((line, i) => {
    copy.value = all.slice(0, i + 1).join('\n')
    const [real, shown] = [copy.scrollHeight - padding, rows[i]!.getBoundingClientRect().bottom - top]
    if (Math.abs(real - shown) > 1) wrong.push(`line ${i + 1} (${line.slice(0, 20)}) ends at ${real}, its row at ${shown}`)
  })
  copy.remove()
  if (field.scrollHeight > field.clientHeight) wrong.push('the text is cut off')
  return wrong
})

test.describe('keyboard only', () => {
  test.use({ locale: 'en-US' })

  test('from the first Tab to a refused and a second take-back', async ({ page }) => {
    await page.goto('')
    const tabTo = async (name: string | RegExp) => {
      const target = page.getByRole('button', { name, exact: typeof name === 'string' })
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press('Tab')
        if (await target.evaluate(e => e === document.activeElement)) return
      }
      throw new Error(`Tab never reached ${name}`)
    }
    await tabTo(copy.en.scenes['same-line'])
    await page.keyboard.press('Space')
    await expect(page.locator('.skipped')).toContainText('1 not merged')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(note(page)).toHaveValue(SHOPPING)

    await tabTo(/Get the AI’s answer/)
    await page.keyboard.press('Enter')
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
    await expect(note(page)).toBeFocused()
    await page.keyboard.type('Today: ')
    await tabTo('Take back change 1')
    await page.keyboard.press('Enter')
    await expect(takeBack(page, 1)).toBeFocused()
    await expect(takeBack(page, 1)).toHaveText(copy.en.takenBack)
    await page.keyboard.press('Tab')
    await expect(takeBack(page, 2)).toBeFocused()
    await page.keyboard.press('Space')
    await expect(takeBack(page, 2)).toBeFocused()
    expect((await note(page).inputValue()).replace('Today: ', '')).toBe(SHOPPING)
  })
})

for (const lang of ['ko', 'en'] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`axe, ${lang}, ${colorScheme}`, () => {
      test.use({ locale: lang === 'ko' ? 'ko-KR' : 'en-US', colorScheme, contextOptions: { reducedMotion: 'reduce' } })

      test('no violations in any state', async ({ page }) => {
        await page.goto('')
        const check = async (where: string) => {
          const { violations } = await new AxeBuilder({ page }).analyze()
          expect(violations.map(v => `${where}: ${v.id} ${v.nodes.map(n => n.target).join(' ')}`)).toEqual([])
        }
        await check('start')
        for (const id of SCENES.slice(1)) {
          await scene(page, lang, id)
          await check(id)
        }
        await scene(page, lang, 'steps')
        await steps(page, 1).click()
        await takeBack(page, 1).click()
        await clickAfterLine(page, 4)
        await page.keyboard.type(' 12')
        await takeBack(page, 2).click()
        await expect(page.locator('.refusal')).toBeVisible()
        await check('taken back and refused')
      })
    })
  }
}

base('the built page is not allowed to connect anywhere', async ({ page }) => {
  await page.goto('')
  expect(await page.evaluate(() => fetch(location.href).then(() => 'sent', () => 'blocked'))).toBe('blocked')
})

base.describe('claims about the saved data', () => {
  const inOrder = (part: string, whole: string) => {
    const all = whole.split('\n')
    let from = 0
    return part.split('\n').slice(0, -1).filter(line => {
      const at = all.indexOf(line, from)
      if (at >= 0) from = at + 1
      return at < 0
    })
  }

  for (const key of ['partMissing', 'requestInNote'] as const) {
    base(`the ${key} example is cut from the saved answer, not written by hand`, () => {
      const { file, answer } = real[key]
      expect(inOrder(answer, bench(`data/explore/raw/${file}`))).toEqual([])
      const cases = Object.values(JSON.parse(bench('data/explore/cases.json')) as Record<string, { base: string; request: string }>)
      const origin = cases.find(c => c.request === real.request)!
      expect(inOrder(real.base, origin.base)).toEqual([])
    })
  }

  base('every false alarm was about one blank line', () => {
    const verdicts: Verdict[] = JSON.parse(bench('data/holdout/verdicts.json'))
    const kinds = new Set(verdicts.filter(v => !v.off && v.hints.length).map(v => JSON.stringify(v.hints)))
    expect([...kinds]).toEqual([JSON.stringify([{ type: 'lines-removed', lines: 1, blank: 1 }])])
  })

  base('the old rules rejected three answers that are not a note and one with a marker from the prompt', () => {
    const verdicts: Verdict[] = JSON.parse(bench('data/holdout/verdicts.json'))
    const rejected = verdicts.filter(v => v.oldRule).map(v => bench(`data/holdout/raw/${v.id}.md`))
    expect(rejected.filter(answer => !/^# /m.test(answer))).toHaveLength(3)
    expect(rejected.filter(answer => /^# /m.test(answer) && answer.startsWith('<note>\n'))).toHaveLength(1)
    expect(rejected).toHaveLength(4)
  })
})
