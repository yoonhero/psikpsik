# 시험지를 망쳐라!

**“단, 공기 저항과 마찰은 무시한다.”** 그 문장 옆에 선풍기를 그려 넣으면 답은 어떻게 될까?

물리학 모의고사에 장난을 치는 1인용 웹 게임입니다. 옆자리 한정석은 지문대로 계산하고, 나는 시험지에 그린 그림으로 답을 바꿉니다. 직접 만든 장치를 돌려 보고 옆자리에서 들려오는 한마디에 대꾸해 보세요.

**[공개 버전](https://psik.mmeme.org)** · [이 브랜치 실행하기](#로컬에서-실행하기) · [조작법과 물리 모형](docs/guide.md) · [교실 장면 제작](docs/art.md)

![두 사람이 풀이를 비교하는 교실 장면](docs/images/desk.png)

## 처음이라면

- **시험 시작**에서 열 문제 중 원하는 그림을 엽니다. 10번부터 풀어도 됩니다. 보기에서 답을 찍거나 **직접 쓰기**로 새 수를 써 보세요. 답을 비워 두면 **먼저 실험**할 수 있습니다.
- 그림 위에 장치를 그립니다. 공을 손으로 튕겨도 되고, 재생 중간에 잠깐 멈추고 장치를 바꿔도 됩니다. 정석이보다 실측값에 가까우면 이깁니다. 둘 다 맞힌 문제도 통과입니다.
- **정석이 반응 보기**를 누릅니다. 틀렸을 때도 대꾸할 수 있습니다. **한 컷 저장**은 둘의 대화와 내 실험을 한 장에 담습니다. 특정 순간으로 돌아가 그림을 고치거나, 문항 선택에서 **지난 풀이**를 다시 열 수 있습니다.
- 문항 선택 위의 **말 걸기**를 누르면 쉬는 시간에도 이야기할 수 있습니다. 열 문제를 다 풀고 **종례**를 보면 첫 대화에서 한 말이 돌아옵니다.
- **별책 부록**에는 장치와 목표가 주어진 **조건 퍼즐**, 세 장의 사진으로 추리하는 **방과 후 사진부**, **11번 출제**가 있습니다. 어느 것부터 해도 됩니다. **받은 문제**에 `P2-6-33`을 넣으면 5지선다 문제와 꼬리 문제를 열 수 있습니다. **이 배치로 자유 실험**을 누르면 답을 고르기 전에도 장치를 바꿀 수 있습니다.
- [릴스용 영상과 문제 코드](docs/guide.md#세로-영상과-문제-코드)는 별책에서 만들 수 있습니다. [방송용 예시](docs/creator.md)와 [플레이 검토](docs/playtest.md)도 참고하세요.

## 실험실에서 해 볼 일

- **자유 실험 → 보관함 → 모래시계**에서 모래가 쌓이는 모습을 보세요. **바람에 날리는 모래**에서는 선풍기의 각도와 세기를 바꿀 수 있습니다.
- **자유 실험 → 보관함 → 지구 원궤도**를 열고 방향을 90°로 맞춰 보세요. 공은 11,000 m/s로 출발하면 돌아오고 11,200 m/s로 출발하면 탈출합니다. [지구의 중력과 탈출 속력](docs/guide.md#원궤도와-탈출-속력)은 공의 고도에 따라 바뀝니다.
- **자유 실험 → 보관함 → 블랙홀 형성**에서 **지평선 시작**과 **표면 통과**를 차례대로 눌러 보세요. 같은 질량과 크기에서 압력이 별을 지탱하면 어떻게 될까요? [별과 빛의 수축 실험](docs/guide.md#블랙홀-형성)에서는 구대칭 일반 상대론 모형을 사용합니다.
- **판·막대**에서 고정 고무판, 자유 막대, 회전 막대를 전환합니다. 공끼리 거리를 유지하려면 **연결봉**을 쓰세요.
- **자유 실험 → 보관함 → 바람개비**를 엽니다. 막대 가운데 모터를 달고 바람이 미는 반대 방향으로 돌려 보세요. 재생하면서 모터를 끄면 어떻게 될까요?
- 열 문항을 자유 실험으로 복사해 공의 질량과 속도, 실의 길이, 회전축 위치를 바꿀 수 있습니다. 기록과 저장한 배치는 해당 브라우저의 로컬 저장소에 남습니다.

| 충돌 뒤의 궤적 | 열 문제와 옆자리 |
| --- | --- |
| ![충돌 순간을 기준으로 달라지는 두 공의 경로](docs/images/collision.png) | ![표지에서 시험 시작을 누르면 보이는 문항 선택](docs/images/questions.png) |

[내 풀이 한 컷 예시](docs/images/one-cut.png)

## 로컬에서 실행하기

Node.js 22 이상을 권장합니다. 별도 패키지 설치가 필요 없습니다.

```sh
node build.cjs
```

`dist/index.html`을 브라우저에서 여세요. 이 파일 하나에 게임 코드와 그림, 글꼴, 물리 엔진이 들어 있어 오프라인에서도 실행됩니다. 파일을 직접 열었을 때와 웹사이트에서 접속했을 때는 저장 공간이 다릅니다.

## 검증과 배포

```sh
node --test tests/*.test.cjs
node tests/contact-check.cjs
node tests/sand-check.cjs
```

첫 명령은 열 문항의 이론값과 실측값, 충돌, 회전, 외력, 입력 기록과 되감기를 검사합니다. [본시험 검사](tests/open-exam.test.cjs)는 빈칸, 보기 밖의 답, 한 문제의 여러 풀이, 장치 조작 이력과 대화를 확인합니다. [퍼즐 검사](tests/puzzles.test.cjs)는 별책의 427가지 설정을 모두 실행해 채점, 장별 진행 조건, 문제 코드와 보기를 확인합니다. [궤도](tests/orbit.test.cjs)와 [판·막대](tests/boards.test.cjs)는 이론값과 보존 법칙을 대조합니다. [케플러 방정식 비교](tests/orbit-reference.test.cjs)는 400가지 조건에서 가벼운 공과 무거운 공의 궤적을 각각 검사합니다. [블랙홀 형성 검사](tests/collapse.test.cjs)는 압력 평형, 자유 낙하, 빛의 경로와 지평선의 변화를 확인합니다.

두 번째 명령은 고무판과 용수철의 표면을 기준으로 공이 얼마나 파고드는지 별도로 확인합니다. 세 번째 명령은 모래시계의 통과량과 누출, 송풍에 따른 이동, 회전 방향에 따른 속력 차이를 검사합니다.

[사진부 검사](tests/photo-cases.test.cjs)는 가능한 답 48개를 모두 대조합니다. 별책에서 만드는 5지선다는 각 설정에 대해 다섯 응답을 전부 고르고, 꼬리 문제의 목표마다 실제로 그 값을 만드는 배치가 있는지 확인합니다. [문항별 계산식](tests/puzzle-models.cjs)은 엔진과 독립적으로 값을 구합니다. 통과 여부와 두 버전의 정답 번호가 계산한 결과와 일치하는지도 검사합니다.

Playwright와 Chromium이 설치된 환경에서는 빌드 후 `node tests/playthrough.cjs`로 실제 버튼과 터치 조작을 확인할 수 있습니다. 시스템 브라우저를 쓰려면 `CHROMIUM_BIN`에 실행 파일 경로를 지정합니다. 이 선택 검사는 배포 사이트에 접속하지 않고 `dist/index.html`로 [본시험 열 문제](tests/complete-exam.cjs)를 임의 순서로 풀고 종례와 재접속을 확인합니다. 서로 다른 도르래 풀이, 중간에 지운 선풍기의 재현, 정석이와 대화, 지난 풀이 재생, 별책의 두 결말, 재접속, 사진부, 공동 답안지, 11번 출제와 꼬리 문제, 세로 PNG 저장, 자유 실험 복사를 확인합니다.

Vercel은 [배포 설정](vercel.json)에 따라 세 검사를 통과한 뒤 정적 파일을 빌드합니다. 배포 대상은 `dist/`입니다.

## 릴스용 문제 자료 만들기

게임에서 한 장면씩 저장하는 방법은 [세로 영상과 문제 코드](docs/guide.md#세로-영상과-문제-코드)에 있습니다. [릴스와 방송 진행 예시](docs/creator.md)에는 문항마다 먼저 던질 질문과 다시 보여 줄 순간을 정리했습니다. 여러 문제를 한꺼번에 만들 때는 [렌더링 도구](tools/render-reels.cjs)를 씁니다. 별도 서버나 계정은 필요 없습니다.

Node.js 22 이상, Playwright와 Chromium을 준비하세요. MP4에는 `ffmpeg`의 libx264 인코더와 `ffprobe`가 필요합니다. 설치한 Chromium을 쓸 때는 `CHROMIUM_BIN`에 실행 파일 경로를 지정할 수 있습니다.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node build.cjs
node tools/render-reels.cjs my-paper --campaign
node tests/reels.cjs my-paper
```

`my-paper/index.html`에서 열 문항을 확인합니다. 각 문항에는 문제와 정답 PNG, 5지선다와 반전 비교 MP4가 있습니다. **직접 풀기**를 누르면 같은 폴더에 있는 게임에서 영상과 같은 문제가 열립니다. `episodes.csv`에는 보기와 정답, 해설, 코드, 재생 시간과 꼬리 문제가 들어 있습니다. **사진부**에도 세 문항의 문제와 정답 PNG가 있습니다. 마지막 검사 명령은 자료실의 원본과 꼬리 문제 링크를 열어 게임의 실측값과 대조합니다.

```sh
node tools/render-reels.cjs week-two P2-6-33 P2-9-65
node tools/render-reels.cjs stills --stills P2-5-0 P2-A-34
```

출력에는 새 폴더나 빈 폴더를 지정합니다. 특정 코드를 넣으면 해당 설정의 5지선다를 만들고, 조건 퍼즐의 정답인 배치에는 비교 영상도 추가합니다. `--stills`는 FFmpeg 없이 PNG와 목록만 만듭니다. 파일은 모두 로컬에 저장됩니다.

## 코드 안내

| 기능 | 시작할 파일 |
| --- | --- |
| 본시험 | [문제](src/questions.js) · [문항 선택](src/atlas.js) · [편집과 재생](src/game.js) |
| 옆자리 | [대화와 기억](src/classmate.js) · [교실과 채점](src/desk.js) · [한 컷 저장](src/cut.js) |
| 조건 퍼즐 | [설정과 채점](src/puzzles.js) · [진행](src/duel.js) · [대사와 힌트](src/puzzle-script.js) · [그림](src/puzzle-ink.js) |
| 실험 결과 | [주요 순간](src/evidence.js) · [공동 답안지](src/answer-sheet.js) · [사진부](src/photo-cases.js) |
| 뒷장과 영상 | [11번 출제](src/afterword.js) · [보기와 코드](src/prediction.js) · [꼬리 문제](src/second-try.js) · [세로 영상](src/studio.js) |
| 운동과 접촉 | [역학](src/mechanics.js) · [물리 계산](src/physics.js) · [바람과 자기력](src/fields.js) · [모래](src/granular.js) |
| 자유 실험 | [조립](src/assembly.js) · [모터](src/motors.js) · [편집](src/editor.js) · [예제](src/examples.js) |
| 시간과 시점 | [재생 기록](src/timeline.js) · [카메라](src/camera.js) · [원거리 배치](src/navigator.js) |
| 시험지와 교실 | [도판](src/diagram.js) · [명암과 그림자](src/printing.js) · [대사](src/dialogue.js) |
| 비행 | [궤도](src/orbit.js) · [장거리 비행](src/coast.js) · [천체](src/sky.js) · [광선 경로](src/horizon.js) |
| 블랙홀 형성 | [구대칭 해](src/collapse.js) · [실험 화면](src/collapse-lab.js) · [계산식과 검증](docs/collapse.md) |

## 함께 배포하는 라이브러리와 글꼴

[Planck.js 1.5.1](assets/LICENSE-planck.txt)을 사용합니다. [선형 마찰 충격량 수정](planck.cjs)을 테스트와 빌드에 동일하게 적용합니다. 그림과 본문에는 [나눔명조](assets/myeongjo.txt), [나눔손글씨 펜](assets/pen.txt), [Pretendard](assets/pretendard.txt)에서 게임에 필요한 글자만 추린 글꼴을 사용합니다. 각 링크에서 라이선스를 확인할 수 있습니다.
