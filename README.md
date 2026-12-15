# 시험지를 망쳐라!

**8 m를 날아가는 공, 답안지에는 이미 6 m를 찍었다.** 지우개 대신 사포 한 장이 있다면 어디에 붙일까?

물리학 모의고사 그림을 고쳐 내가 찍은 답을 정답으로 만드는 1인용 웹 게임입니다. 옆자리 한정석과 내기를 시작하고, 마지막에는 두 사람의 답을 한 그림에서 동시에 맞힙니다.

**[공개 버전](https://psik.mmeme.org)** · [이 브랜치 실행하기](#로컬에서-실행하기) · [조작법과 물리 모형](docs/guide.md) · [교실 장면 제작](docs/art.md)

[![자석을 옮긴 뒤 진자의 속력이 어떻게 달라졌는지 두 그래프를 겹쳐 비교하는 장면](docs/images/pendulum.png)](https://psik.mmeme.org)

## 처음이라면

- **시험 시작**을 누릅니다. 먼저 그대로 실험해 본 뒤 빨간 표시를 옮겨 보세요. 막히면 **힌트**에서 관찰할 점, 원리, 풀이 예시를 차례로 볼 수 있습니다.
- **문항표**에서 다음 문제를 고릅니다. 다섯 장을 거쳐 일곱 문제를 풀면 첫 결말을 볼 수 있습니다. **공동 답안지**를 저장하거나 **방과 후 사진부**의 추리 문제 세 개에 도전해 보세요. 본편을 열 문제 다 풀면 뒷장에 직접 **11번**을 출제할 수 있습니다.
- **받은 문제**에 `P2-6-33`을 입력하면 바로 5지선다 문제를 풉니다. 결과를 확인한 뒤에는 고무판을 바꿔 다른 보기가 정답이 되도록 해 보세요. 친구에게 바꾼 문제를 돌려줄 수 있습니다.
- 결과 화면의 **세로 영상 만들기**에서 두 실험을 비교하거나 보기 다섯 개가 있는 문제로 바꿔 보세요. [영상과 문제 코드](docs/guide.md#세로-영상과-문제-코드)는 현재 브라우저에서 만듭니다.
- **원본 10문항 자유 풀이**에서는 답과 도구를 직접 고릅니다. 정석이는 지문에 적힌 조건대로 계산합니다. 두 사람 중 실측값에 더 가까운 쪽이 이깁니다.
- **자유 실험 → 보관함 → 모래시계**에서 모래가 쌓이는 모습을 보세요. **바람에 날리는 모래**에서는 선풍기의 각도와 세기를 바꿀 수 있습니다.
- **자유 실험 → 보관함 → 지구 원궤도**를 열고 방향을 90°로 맞춰 보세요. 공은 11,000 m/s로 출발하면 돌아오고 11,200 m/s로 출발하면 탈출합니다. [지구의 중력과 탈출 속력](docs/guide.md#원궤도와-탈출-속력)은 공의 고도에 따라 바뀝니다.
- **자유 실험 → 보관함 → 블랙홀 형성**에서 **지평선 시작**과 **표면 통과**를 차례대로 눌러 보세요. 같은 질량과 크기에서 압력이 별을 지탱하면 어떻게 될까요? [별과 빛의 수축 실험](docs/guide.md#블랙홀-형성)에서는 구대칭 일반 상대론 모형을 사용합니다.
- **판·막대**에서 고정 고무판, 자유 막대, 회전 막대를 전환합니다. 공끼리 거리를 유지하려면 **연결봉**을 쓰세요.
- **자유 실험 → 보관함 → 바람개비**를 엽니다. 막대 가운데 모터를 달고 바람이 미는 반대 방향으로 돌려 보세요. 재생하면서 모터를 끄면 어떻게 될까요?
- 열 문항을 자유 실험으로 복사해 공의 질량과 속도, 실의 길이, 회전축 위치를 바꿀 수 있습니다. 기록과 저장한 배치는 해당 브라우저의 로컬 저장소에 남습니다.

| 충돌 뒤의 궤적 | 답안을 비교하는 순간 |
| --- | --- |
| ![충돌 순간을 기준으로 달라지는 두 공의 경로](docs/images/collision.png) | ![한정석이 실험을 보고 반응하는 교실 장면](docs/images/reaction.png) |

[휴대폰 세로 화면 보기](docs/images/mobile.png)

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

첫 명령은 열 문항의 이론값과 실측값, 충돌, 회전, 외력, 입력 기록과 되감기를 검사합니다. [퍼즐 검사](tests/puzzles.test.cjs)는 본편의 427가지 설정을 모두 실행해 채점, 장별 진행 조건, 문제 코드와 보기를 확인합니다. [궤도](tests/orbit.test.cjs)와 [판·막대](tests/boards.test.cjs)는 이론값과 보존 법칙을 대조합니다. [케플러 방정식 비교](tests/orbit-reference.test.cjs)는 400가지 조건에서 가벼운 공과 무거운 공의 궤적을 각각 검사합니다. [블랙홀 형성 검사](tests/collapse.test.cjs)는 압력 평형, 자유 낙하, 빛의 경로와 지평선의 변화를 확인합니다.

두 번째 명령은 고무판과 용수철의 표면을 기준으로 공이 얼마나 파고드는지 별도로 확인합니다. 세 번째 명령은 모래시계의 통과량과 누출, 송풍에 따른 이동, 회전 방향에 따른 속력 차이를 검사합니다.

[사진부 검사](tests/photo-cases.test.cjs)는 가능한 답 48개를 모두 대조합니다. 본편에서 만드는 5지선다는 각 설정에 대해 다섯 응답을 전부 고르고, 꼬리 문제의 목표마다 실제로 그 값을 만드는 배치가 있는지 확인합니다. [문항별 계산식](tests/puzzle-models.cjs)은 엔진과 독립적으로 값을 구합니다. 통과 여부와 두 버전의 정답 번호가 계산한 결과와 일치하는지도 검사합니다.

Playwright와 Chromium이 설치된 환경에서는 빌드 후 `node tests/playthrough.cjs`로 실제 버튼과 터치 조작을 확인할 수 있습니다. 시스템 브라우저를 쓰려면 `CHROMIUM_BIN`에 실행 파일 경로를 지정합니다. 이 선택 검사는 배포 사이트에 접속하지 않고 `dist/index.html`로 두 결말, 재접속, 사진부, 공동 답안지, 11번 출제와 꼬리 문제, 세로 PNG 저장, 자유 실험 복사를 확인합니다.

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

출력에는 새 폴더나 빈 폴더를 지정합니다. 특정 코드를 넣으면 해당 설정의 5지선다를 만들고, 본편 정답인 배치에는 비교 영상도 추가합니다. `--stills`는 FFmpeg 없이 PNG와 목록만 만듭니다. 파일은 모두 로컬에 저장됩니다.

## 코드 안내

| 기능 | 시작할 파일 |
| --- | --- |
| 본편 | [설정과 채점](src/puzzles.js) · [진행](src/duel.js) · [대사와 힌트](src/puzzle-script.js) · [그림](src/puzzle-ink.js) |
| 실험 결과 | [주요 순간](src/evidence.js) · [공동 답안지](src/answer-sheet.js) · [사진부](src/photo-cases.js) |
| 뒷장과 영상 | [11번 출제](src/afterword.js) · [보기와 코드](src/prediction.js) · [꼬리 문제](src/second-try.js) · [세로 영상](src/studio.js) |
| 원본 자유 풀이 | [문제](src/questions.js) · [문항 선택](src/atlas.js) · [판정](src/game.js) |
| 운동과 접촉 | [역학](src/mechanics.js) · [물리 계산](src/physics.js) · [바람과 자기력](src/fields.js) · [모래](src/granular.js) |
| 자유 실험 | [조립](src/assembly.js) · [모터](src/motors.js) · [편집](src/editor.js) · [예제](src/examples.js) |
| 시간과 시점 | [재생 기록](src/timeline.js) · [카메라](src/camera.js) · [원거리 배치](src/navigator.js) |
| 시험지와 교실 | [도판](src/diagram.js) · [명암과 그림자](src/printing.js) · [대사](src/dialogue.js) |
| 비행 | [궤도](src/orbit.js) · [장거리 비행](src/coast.js) · [천체](src/sky.js) · [광선 경로](src/horizon.js) |
| 블랙홀 형성 | [구대칭 해](src/collapse.js) · [실험 화면](src/collapse-lab.js) · [계산식과 검증](docs/collapse.md) |

## 함께 배포하는 라이브러리와 글꼴

[Planck.js 1.5.1](assets/LICENSE-planck.txt)을 사용합니다. [선형 마찰 충격량 수정](planck.cjs)을 테스트와 빌드에 동일하게 적용합니다. 그림과 본문에는 [나눔명조](assets/myeongjo.txt), [나눔손글씨 펜](assets/pen.txt), [Pretendard](assets/pretendard.txt)에서 게임에 필요한 글자만 추린 글꼴을 사용합니다. 각 링크에서 라이선스를 확인할 수 있습니다.
