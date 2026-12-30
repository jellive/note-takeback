# note-takeback

AI 비서는 노트를 통째로 다시 써서 돌려줍니다. 무엇이 바뀌었는지 한 건씩 보고, 그 뒤에 내가 더 고쳤어도 **그중 한 건만** 무를 수 있습니다.

**[브라우저에서 해 보기](https://jellive.github.io/note-takeback/)** · [English](README.md)

![왼쪽 노트에는 줄마다 누가 썼는지 적혀 있고, 오른쪽 목록에는 바뀐 것마다 무르기 단추가 있다](docs/demo.ko.png)

실행 취소는 시간을 되돌립니다. 그 뒤에 내가 쓴 것도 같이 사라집니다. 여기서는 AI 가 고친 것 하나를 고릅니다. 내가 나중에 고친 것과 AI 의 다른 수정은 그대로 남습니다.

## 막는 도구가 아닌 이유

처음에는 막는 도구를 만들려고 했습니다. 제가 쓰던 노트 동기화에는 망가진 글을 거절하는 규칙이 있었습니다. 글이 크게 줄었거나, 머리말이 사라졌거나, "나머지는 그대로" 같은 줄이 있으면 거절합니다. 이걸 다듬어 공개할 생각이었습니다.

그러고 나서 재 봤습니다. 모델 다섯 개에 지어낸 노트와 부탁 하나("이거 했어, 체크해 줘", "끝에 이걸 넣어 줘")를 주고 노트 전체를 돌려받았습니다. 정답은 코드가 압니다.

<!-- numbers: checked against bench/results.json by test/docs.test.ts -->
| | 첫 묶음 | 새 노트, 규칙을 고정한 뒤 |
|---|--:|--:|
| 받은 답 | 47 | 120 |
| 시킨 것과 다른 답 | 9 | 17 |
| … 예전 규칙이 막은 것 | 0 | 4 |
| … 새 알림이 짚은 것 | 9 | 9 |
| … 못 짚은 것 | 0 | 8 |
| 맞는 답인데 알림이 나온 것 | 25 | 33 |

예전 규칙이 막은 4건 중 3건은 노트가 아니라 "파일을 고칠 수 없습니다" 같은 답이었고, 1건은 프롬프트의 표시를 따라 쓴 것이었습니다. 나머지 13건은 작게 어긋났고 모두 통과했습니다.

- 여덟 개를 체크하랬는데 아홉 개를 체크함
- 부탁한 항목 대신 이름이 비슷한 다른 항목을 체크함
- `- [x] Compare the linen bags` 가 `[x] Compare the linen bags` 로 돌아옴
- 여덟 개 중 하나가 아무 말 없이 그대로 남음

글의 크기나 모양을 보는 규칙으로는 이런 것이 안 보입니다. 첫 묶음을 보고 만든 알림도 약합니다. 새 노트에서는 17건 중 8건을 놓쳤고, 맞는 답 103건 중 33건에도 알림이 나왔습니다. 33건 모두 모델이 노트 맨 끝의 빈 줄을 지웠기 때문입니다.

그래서 이 도구는 판단하지 않습니다. 바뀐 것을 모두 보여 주고, 줄마다 되돌릴 길을 줍니다. 알림은 목록 옆에 붙는 참고일 뿐 아무것도 막지 않습니다.

노트는 지어낸 것이고 경우마다 한 번씩만 돌렸습니다. 모델 순위가 아닙니다. 받은 답은 모두 [`bench/`](bench/README.md) 에 있고, `node bench/score.ts` 로 모델을 부르지 않고 다시 셀 수 있습니다.

## 규칙

글 세 개가 필요합니다. AI 가 읽은 노트, 지금 내 노트, AI 가 돌려준 노트입니다.

| 상황 | 하는 일 |
|---|---|
| AI 만 고친 줄 | 받는다 |
| 나만 고친 줄 | 내 것을 둔다 |
| 같은 줄을 둘 다 고침 | 내 것을 두고, AI 글은 "안 넣음"으로 보여 준다 |
| 맞닿은 줄을 각각 고침 | 둘 다 받는다 |
| 같은 자리에 둘 다 새 줄을 넣음 | 둘 다 두고, 내 줄이 먼저다 |
| 내가 고친 두 줄 사이에 AI 가 새 줄을 넣음 | 넣지 않고 "안 넣음"으로 보여 준다 |
| 한 건을 무름 | 원래 줄이 돌아오고 나머지는 그대로다 |
| 무르려는 줄을 그 뒤에 내가 고침 | 거절하고 두 글을 보여 준다 |
| 자리를 하나로 정할 수 없음(똑같은 줄이 여럿이거나 둘레의 줄이 바뀜) | 거절한다 |

아무도 고치지 않은 줄은 바이트까지 그대로입니다. 줄 끝 글자, 줄 뒤 공백, 자모로 풀린 한글, BOM 이 모두 남습니다.

[`git merge-file` 과 다른 점(영어)](docs/vs-git.md)

## 못 하는 것

- 고친 내용이 맞는지는 모릅니다. 날짜를 잘못 적어도 다른 수정과 똑같아 보입니다.
- AI 가 읽은 글이 있어야 합니다. 없으면 내가 고친 것과 AI 가 고친 것을 가를 수 없습니다.
- 자리는 위에서부터와 아래에서부터 두 번 맞춰 보고, 둘이 다르면 거절합니다. 증명은 아닙니다. 서로 다른 줄 세 가지로 만든 네 줄 이하의 모든 글에서, 똑같이 그럴듯한 자리 여럿 중 하나를 골라 버린 경우가 12,156건 중 12건 있었습니다.
- 같은 글자의 저장 방식(완성형·풀린 자모)만 바뀐 것은 수정으로 치지 않습니다.
- 줄 단위로 봅니다. 한 줄에서 두 곳을 고치면 한 건입니다.
- 옮긴 것은 알아보지 못합니다. AI 가 줄을 옮기면 "여기서 지움"과 "저기에 넣음" 두 건입니다. 뒤의 것만 무르면, 앞의 것도 무를 때까지 그 줄이 없습니다.
- 무르기를 다시 취소할 수는 없습니다. 도구가 노트 파일을 쓰지 않으므로 처음 글은 그대로 남아 있습니다.

## 쓰기

Node 24 이상이 필요합니다.

```sh
git clone https://github.com/jellive/note-takeback && cd note-takeback
npx pnpm@11 install

# base.md: AI 가 읽은 노트. note.md: 지금 내 노트. ai.md: AI 가 돌려준 노트.
node src/cli.ts receive examples/base.md examples/note.md examples/ai.md --receipt receipt.json > merged.md
node src/cli.ts undo receipt.json 1 merged.md --receipt receipt.json > back.md
# 하나 더 무르려면 방금 나온 글에서 이어 간다
node src/cli.ts undo receipt.json 2 back.md --receipt receipt.json > back2.md
```

`--receipt` 없이 `undo` 를 부르면 결과만 보여 주고 아무것도 기억하지 않습니다. 파일은 UTF-8 이어야 합니다.

```ts
import { receive, takeBack } from './src/index.ts'

const { text, receipt, skipped, hints } = receive({ base, mine, theirs, request })
const result = takeBack({ current, receipt, id: 1 }) // { ok: true, text, receipt } 또는 { ok: false, why, before, yours }
```

순수 함수 두 개이고, 딸린 라이브러리는 [node-diff3](https://github.com/bhousel/node-diff3) 하나입니다. npm 에는 올리지 않았습니다. 웹 화면은 브라우저 안에서만 돌고 아무것도 보내지 않습니다.

## 시험하는 법

- 줄마다 주인을 정해 둔 무작위 노트로 시험합니다. 합쳐 보지 않아도 정답을 압니다. 어떤 순서로든 모두 무르면 내 노트가 바이트까지 같게 돌아와야 합니다.
- 똑같은 줄과 빈 줄이 가득한 노트에서는 약속만 봅니다. 내가 쓴 것은 사라지지 않아야 합니다.
- 작은 글은 있을 수 있는 모든 경우를 늘어놓아 만든 정답지와 견줍니다.
- 화면은 실제 브라우저에서 키보드로, 휴대폰 폭과 데스크톱 폭에서 확인합니다.

`npx pnpm@11 test`, 그리고 `npx playwright install chromium` 뒤에 `npx pnpm@11 test:e2e`

## 비슷한 도구

설명 글만 읽었고 돌려 보지는 않았습니다.

- [oops](https://dev.to/arshadk07/how-i-built-undo-for-ai-coding-agents-4bie): 코딩 에이전트의 한 차례를 병합으로 되돌립니다. 내 컴퓨터에서 도는 에이전트에 연결해야 합니다.
- [seekstone](https://app.unpkg.com/seekstone@0.30.1/files/README.md): AI 용 Obsidian 서버입니다. 그 뒤에 파일이 바뀌지 않았으면 쓰기를 되돌릴 수 있습니다.
- [unedit](https://github.com/iselur/unedit): 작업 폴더를 저장해 두었다가 통째로 되돌립니다.
- [edit-receipt](https://github.com/serenwoon/edit-receipt): 바뀐 건수가 시킨 건수와 같을 때만 바꿉니다. "다 했다는데 안 된" 문제를 저보다 먼저 짚은 도구입니다.

## 라이선스

[MIT](LICENSE)
