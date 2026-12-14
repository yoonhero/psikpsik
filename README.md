# 시험지를 망쳐라!

**“단, 공기 저항과 마찰은 무시한다.”** 그 문장 옆에 선풍기를 그려 넣으면 답은 어떻게 될까?

물리학 모의고사에 직접 장난을 치는 1인용 웹 게임입니다. 옆자리 한정석은 지문에 적힌 조건대로 계산합니다. 나는 보기를 고른 뒤 시험지 위에 장치를 놓고, 실제로 나온 값이 누구 답에 더 가까운지 겨룹니다.

**[바로 플레이](https://psik.mmeme.org)** · [조작법과 물리 모형](docs/guide.md) · [교실 장면 제작](docs/art.md)

[![자유 실험에서 선풍기와 모터가 달린 막대가 공의 경로를 바꾸는 모습](docs/images/motor.png)](https://psik.mmeme.org)

## 처음이라면

- **시험 시작**에서 2번을 고릅니다. 두 공이 부딪히기 직전과 직후에 B를 똑같이 튕겨 보세요. 빨간 화살표 끝으로 방향과 세기를, 시간 막대의 ◆로 시점을 바꿀 수 있습니다.
- **자유 실험 → 보관함 → 모래시계**에서 모래가 쌓이는 모습을 보세요. **바람에 날리는 모래**에서는 선풍기의 각도와 세기를 바꿀 수 있습니다.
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

첫 명령은 열 문항의 이론값과 실측값, 충돌, 회전, 외력, 입력 기록과 되감기 등을 검사합니다. 두 번째 명령은 고무판과 용수철의 표면을 기준으로 공이 얼마나 파고드는지 별도로 확인합니다. 세 번째 명령은 모래시계의 통과량과 누출, 송풍에 따른 이동, 회전 방향에 따른 속력 차이를 검사합니다.

Vercel은 [배포 설정](vercel.json)에 따라 세 검사를 통과한 뒤 정적 파일을 빌드합니다. 배포 대상은 `dist/`입니다.

## 코드 안내

| 기능 | 시작할 파일 |
| --- | --- |
| 문항과 진행 | [문제](src/questions.js) · [문항 선택](src/atlas.js) · [판정](src/game.js) |
| 운동과 접촉 | [역학](src/mechanics.js) · [물리 계산](src/physics.js) · [바람과 자기력](src/fields.js) · [모래](src/granular.js) |
| 자유 실험 | [조립](src/assembly.js) · [모터](src/motors.js) · [편집](src/editor.js) · [예제](src/examples.js) |
| 시간과 시점 | [재생 기록](src/timeline.js) · [카메라](src/camera.js) · [원거리 배치](src/navigator.js) |
| 시험지와 교실 | [도판](src/diagram.js) · [명암과 그림자](src/printing.js) · [대사](src/dialogue.js) |
| 비행 | [궤도](src/orbit.js) · [천체](src/sky.js) · [광선 경로](src/horizon.js) |

## 함께 배포하는 라이브러리와 글꼴

[Planck.js 1.5.1](assets/LICENSE-planck.txt)을 사용합니다. 그림과 본문에는 [나눔명조](assets/myeongjo.txt), [나눔손글씨 펜](assets/pen.txt), [Pretendard](assets/pretendard.txt)에서 게임에 필요한 글자만 추린 글꼴을 사용합니다. 각 링크에서 라이선스를 확인할 수 있습니다.
