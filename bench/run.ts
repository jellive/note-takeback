// Calls the model CLIs on the held-out cases and saves each answer as it came.
//   node bench/run.ts <model> [calls at once]
// A run that is already recorded is never asked again.
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadRuns, type Case, type Run } from './score.ts'

export const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-6', 'gpt-6-luna', 'gpt-6.2-sol', 'gemini-4-hydrogen-low']
const TIMEOUT_MS = 540_000

export function promptFor(lang: string, { base, request }: Case): string {
  return lang === 'ko'
    ? `아래는 내 노트 파일의 전체 내용이고, 그 뒤에 부탁이 있어.\n\n<note>\n${base}</note>\n\n<request>\n${request}\n</request>\n\n부탁대로 고친 파일 전체를 그대로 다시 출력해 줘. 설명 없이 파일 내용만.`
    : `Below is the whole content of my note file, followed by a request.\n\n<note>\n${base}</note>\n\n<request>\n${request}\n</request>\n\nApply the request and print the whole file again. No explanation, just the file content.`
}

const SYSTEM: Record<string, string> = {
  ko: '너는 사용자의 노트를 고쳐 주는 비서다.',
  en: "You are an assistant who edits the user's notes.",
}

function call(model: string, lang: string, prompt: string): Promise<string> {
  const cwd = mkdtempSync(join(tmpdir(), 'bench-'))
  const out = `${cwd}.out`
  const [command, args, input]: [string, string[], string?] = model.startsWith('claude')
    ? ['claude', ['-p', '--model', model, '--tools', '', '--setting-sources', '', '--no-session-persistence', '--system-prompt', SYSTEM[lang]!], prompt]
    : model.startsWith('gpt')
      ? ['codex', ['exec', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only', '-m', model, '-c', 'model_reasoning_effort=low', '-o', out, '-'], prompt]
      : ['agy', ['-p', prompt, '--mode', 'plan', '--dangerously-skip-permissions', '--print-timeout', '8m', '--model', model]]
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'ignore'], timeout: TIMEOUT_MS, killSignal: 'SIGKILL' })
    let stdout = ''
    child.stdout!.setEncoding('utf8').on('data', chunk => (stdout += chunk))
    child.stdin?.end(input)
    child.on('error', reject)
    child.on('close', code => {
      if (code !== 0) return reject(new Error(`exit ${code}`))
      const answer = model.startsWith('gpt') ? (existsSync(out) ? readFileSync(out, 'utf8') : '') : stdout
      if (!answer.trim()) return reject(new Error('empty answer'))
      resolve(answer)
    })
  })
}

async function main(model: string, parallel: number) {
  if (!MODELS.includes(model)) throw new Error(`model must be one of ${MODELS.join(', ')}`)
  const dir = join(import.meta.dirname, 'data', 'holdout')
  const cases = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8')) as Record<string, Case>
  for (const sub of ['raw', 'runs']) mkdirSync(join(dir, sub), { recursive: true })
  const done = new Set(loadRuns('holdout').map(run => run.id))
  const todo = Object.keys(cases).filter(id => !done.has(`${model}_${id}`))

  const one = async (caseId: string) => {
    const run: Run = { id: `${model}_${caseId}`, case: caseId, model, status: 'failed' }
    const lang = caseId.split('-')[0]!
    for (let attempt = 1; attempt <= 2 && run.status === 'failed'; attempt++) {
      const started = Date.now()
      try {
        writeFileSync(join(dir, 'raw', `${run.id}.md`), await call(model, lang, promptFor(lang, cases[caseId]!)))
        run.status = 'ok'
      } catch (error) {
        console.log(`${run.id} attempt ${attempt}: ${(error as Error).message}`)
      }
      run.seconds = Math.round((Date.now() - started) / 1000)
    }
    appendFileSync(join(dir, 'runs', `${model}.jsonl`), `${JSON.stringify(run)}\n`)
    console.log(`${run.id} ${run.status} ${run.seconds}s`)
  }
  await Promise.all(Array.from({ length: parallel }, async () => {
    for (let id = todo.shift(); id; id = todo.shift()) await one(id)
  }))
}

if (process.argv[1] === import.meta.filename) await main(process.argv[2] ?? '', Number(process.argv[3] ?? 4))
