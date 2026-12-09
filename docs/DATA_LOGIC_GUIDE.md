# 데이터 로직 작업 안내

> 담당: 윤서 (2026-11-24 팀원2 White-GR에게서 인수)
> 기준 코드: main `08ae336` (2026-11-24)
> 서비스 기준은 [SERVICE_SPEC.md](SERVICE_SPEC.md)를 따른다. 이 문서는 `logic.js`·`state-machine.js`·저장 코드를 **고칠 때 먼저 읽는 안내서**다.

---

## 1. 파일별 역할

| 파일 | 하는 일 |
| --- | --- |
| [`dist/js/logic.js`](../dist/js/logic.js) | **앱의 기억 장치이자 판단 기준.** 차 데이터를 보고 "지금 주행 중인지, 화면을 막아야 하는지, 몇 km 같이 달렸는지, 몇 단계인지"를 계산한다(`derive`). 토토 정보를 휴대폰에 저장하고(`save`) 다시 읽어 온다(`load`) |
| [`dist/js/state-machine.js`](../dist/js/state-machine.js) | **일이 일어나는 순서 관리자.** 주유하면 회복 장면, 거리가 차면 성장 장면을 예약해 뒀다가 주차했을 때 하나씩 꺼내 보여준다(`advance`, `takeEvent`, `completeEvent`). 배지와 보상(밥그릇·목도리)도 여기서 준다 |
| [`dist/js/demo-session.js`](../dist/js/demo-session.js) | **시연 칸막이.** 시연 패널로 무엇을 눌러도 진짜 저장된 토토가 바뀌지 않게 막는다. 같은 내용은 다시 저장하지 않는다 (팀원1 작성) |
| [`dist/js/vehicle.js`](../dist/js/vehicle.js) | 가짜 차 데이터를 만들고, 범위 밖 숫자나 모르는 기어 같은 이상한 값을 걸러 낸다. 기준값 상수 `FUEL_THRESHOLDS`, `TEMP_THRESHOLDS`가 여기 있다 |

### 저장 구조
- 모든 정보는 휴대폰 저장소의 **`bungbung-v1` 이름표 하나**에 저장된다. 이름, 단계, 배지, 소품, 함께 달린 거리, 기다리는 장면, 마지막 차 데이터가 다 들어 있다.
- 쓰기: 화면 코드가 `session.checkpoint(s)`를 부르고, 시연 중이 아닐 때만 `save`가 실제로 저장한다.
- 읽기: `load`가 저장값을 항목마다 검사하고, 옛 버전 형식이면 지금 형식으로 바꿔서 돌려준다.

---

## 2. 고칠 때 조심할 곳

| 위치 | 하는 일 | 잘못 고치면 |
| --- | --- | --- |
| **저장 이름표 `bungbung-v1`** (`logic.js`의 `load`·`save`) | 저장 상자의 이름 | **모든 사용자의 토토가 사라진 것처럼 보인다.** 이름·단계·배지가 처음으로 돌아가고 첫 만남부터 다시 시작한다. 예전 데이터는 남지만 아무도 읽지 못한다 |
| **옛 저장 데이터 변환** (`logic.js`의 `load`) | 예전 버전 저장 내용을 지금 형식으로 바꿔 읽는다. 예: 첫 만남 기능이 생기기 전 사용자는 "이미 만난 것"으로 처리, 대기 중이던 성장 장면 유지 | 이 부분을 지우거나 바꾸면 **기존 사용자에게 첫 만남 화면이 다시 뜨거나**, 진행 중이던 성장 장면이 사라진다 |
| **허용 목록** (`logic.js`의 `badgeIds`, `itemIds`, 착용 목록 `hatIds`) | 저장값을 읽을 때 목록에 있는 것만 받아들인다. 배지 15개는 `DAY_BADGES`·`DISTANCE_BADGES`에서 만들어 넣는다(2026-12) | **새 배지·소품을 만들고 목록에 안 넣으면, 받은 배지가 앱을 다시 열 때 사라진다.** `tests/badges.mjs`가 15개 모두 저장 → 다시 읽기를 검사한다 |
| **새 저장 항목 추가** (`logic.js`의 `initial`과 `load`) | 저장할 값의 기본값과 읽기 규칙 | `initial`에만 넣고 `load`에 안 넣으면 저장은 되지만 **앱을 다시 열 때마다 기본값으로 돌아간다** |
| **성장 계산** (`logic.js`의 `derive`, `stageForDistance`) | 함께 달린 거리 = 지금 ODO − 부화 기준 ODO. 가장 컸던 값(`maxDistanceKm`)을 기억해 줄지 않게 한다. **멈춤(`distanceHold`)은 두 경우뿐**: 주행 제한 신호 없음·오래됨(진짜 값 15초), 빨간 경고 중. 풀리면 그동안 거리를 반영한다. 주행 제한 `true`(실제 주행 내내)·노란·타이어 경고·경고 값 이상은 멈추지 않는다(기준서 6.2). 거리 → 단계는 `stageForDistance`가 단계 목록(`stages`)의 거리만 보고 **지나온 마지막 단계**를 돌려준다(0km·모르는 거리는 1 아기, 알 0은 돌려주지 않음). 화면 계산(`derive`)과 옛 저장값 변환(`load`)이 모두 이 함수를 쓴다 | `distanceHold`에 "제한 걸림(`true`)"을 넣으면 **실제 차에서 토토가 절대 자라지 않는다**(`tests/web-connector.mjs`가 잡음). 함수를 바꾸면 **화면과 옛 저장 데이터 읽기가 함께 바뀐다.** 단계 목록 `stages`의 0번이 "알"이라 0부터 세면 새 사용자가 "알"로 보인다. 한번 오른 단계(`ackStage`)와 받은 "첫 성장" 배지는 되돌릴 수 없다 |
| **단계 목록 `stages`와 최고 단계** (`logic.js`의 `stages`, `MAX_STAGE`) | 성장 기준 거리(300/2,000/6,000km)는 이 목록에만 있다. 최고 단계 `MAX_STAGE`는 **목록 길이로 정해진다**(`stages.length - 1`, 지금 4 = 어른). `load`는 저장된 단계를 1~`MAX_STAGE`로 맞춰 읽는다 | **`stages` 목록에는 단계만 넣는다(최고 단계가 목록 길이로 정해짐).** 단계가 아닌 것을 넣으면 최고 단계가 같이 늘어난다. 단계를 줄이면 그보다 높게 저장된 사용자가 내려간 단계로 읽힌다. 단계를 추가·삭제할 때는 단계 그림(`stage1~4.webp`)과 성장 기록 화면도 같이 맞춘다 |
| **부화 기준 ODO** (`baseOdo`, 모의·시연용 10,000 고정) | 모의 ODO의 성장 출발점 | **진짜 ODO를 이 값과 빼면 안 된다.** ODO 45,000km 차라면 35,000km를 달린 것으로 계산돼 **바로 어른이 된다.** `derive`는 ODO 꼬리표가 `real`이면 이 값을 쓰지 않는다 |
| **실차 출발점** (`realBaseOdo`, `realCarryKm`, 2026-12-02 새 저장 칸. `logic.js` `initial`·`load`·`derive`, `state-machine.js` `anchorRealOdo`) | 첫 만남을 마친 뒤 처음 들어온 유효한 진짜 ODO가 `realBaseOdo`(0km 유효), 그때까지 달린 거리가 `realCarryKm`. 성장 거리 = `realCarryKm` + (진짜 ODO − `realBaseOdo`). 출발점 전에는 `d.distancePending`(화면 "준비 중"). 앱이 켜진 동안 한 번에 `ODO_JUMP_LIMIT_KM`(1,000km) 넘게 늘면 출발점을 새 값으로 옮겨 그 증가분을 넣지 않고 `d.odoJump`로 알린다 | **ODO 값은 `=== null`·`Number.isFinite`·`validOdo`로만 검사한다. `if(odo)`·`odo \|\| …`처럼 쓰면 0km가 "값 없음"이 된다.** `load`에서 두 칸을 빼먹으면 앱을 다시 열 때마다 출발점이 사라져 다시 잡힌다(그동안 달린 거리 손실). 마지막 진짜 ODO(`d.lastRealOdoKm`)는 저장하지 않고 `advance`가 돌려주는 `d`에만 있다 |
| **주행 가능 거리** (`d.range` 표시용, `d.demoRange` 판단용) | 진짜 값은 **표시만**(0km도 표시, 15초 갱신 없으면 숨김). 배고픔(`d.hungry`)·연료 부족·주유 회복·배지·밥그릇은 모의 값(`demoRange`)으로만 판단 (기준서 10.1, N13) | 배고픔·회복 판단에 `d.range`를 쓰면 **확인 안 된 실차 값으로 배지·보상이 생긴다** (되돌릴 수 없음) |
| **회복 판정** (`state-machine.js`의 `advance`) | 주행 가능 거리 50km 미만을 본 뒤 100km 이상 늘면 회복 장면, 배부른 날 배지, 밥그릇 | 받은 배지와 소품은 저장돼 되돌릴 수 없다. 조건을 느슨하게 하면 **엉뚱할 때 배지가 생긴다** |
| **장면 순서** (`state-machine.js`의 `takeEvent`, `completeEvent`) | 장면은 주차 중에만 하나씩 꺼낸다 | 순서를 바꾸면 **주행 중에 성장 장면이 뜨거나**(기준서 위반) 장면이 사라진다 |
| **화면을 막는 판단** (`logic.js`의 `derive` 제한 조건, `signalValid`, `REAL_MAX_AGE_MS`) | **주행 제한 신호(`uxRestricted`)가 없거나 오래되면(진짜 값 15초) 잠금.** 제한 걸림이면 주행 화면, 제한 없음 + 기어 P일 때만 정차 화면. 시동은 판단에 쓰지 않는다 (기준서 3.1, 2026-11-25) | 느슨하게 하면 **주행 중 안전 규칙을 어길 수 있다.** 기어·속도로 제한을 추정하지 않는다. 기어를 모르면 정차 화면을 열지 않는다 |
| **진짜·모의 꼬리표 `origin`** (`vehicle.js`의 `origin`, `state-machine.js`의 저장 직전) | 차 값마다 진짜(`real`)·모의(`mock`)를 표시한다. `signalValid`는 이 꼬리표로 항목마다 판단하고(mock은 유효, real은 OK + 15초), "모의 데이터" 표시도 이걸 본다. **`origin`은 화면이 쓰는 값에만 있고, 저장 직전(`advance`의 `vehicleSnapshot`)에 뺀다** | 저장 직전에 빼는 줄을 지우면 **저장 형식이 바뀐다**(스냅샷에 `origin`이 들어감). 진짜 값이 섞인 스냅샷은 `isMock:false`가 되어 `load`가 버린다. 진짜 차량 값은 저장하지 않는다(기준서 13.1). 저장 직전 `snapshotForSave`가 **이전 저장값에 모의 항목만 덮어쓰고**, 이전 저장값에 없던 칸은 만들지 않는다(계약 문서 3.6) |
| **보상 기록** (2026-12 새 저장 칸: `metAt`, `metAtEstimated`, `stageReachedAt`, `rideDayCount`, `lastRideDay`, `weeklyStickers`, `lastStickerWeek`. `logic.js` `initial`·`load`·`kstDay`·`kstWeekStart`, `state-machine.js` `recordRideDay`·`markStages`·`stickerCount`) | 처음 만난 날(옛 토토는 `load`에서 가장 이른 배지 날 → 없으면 처음 연 날로 추정, `metAtEstimated`), 단계 도달 날짜(경계를 넘은 순간, 덮어쓰지 않음), 함께 달린 날 누적(함께 달린 거리가 실제로 는 날만 하루 1번), 주간 스티커(그 주 첫 함께 달린 날에 1장, 장면 `'sticker'`는 정차 때). 날짜는 **한국 시간 `YYYY-MM-DD`**, 주는 **그 주 월요일 날짜** | **개수는 더하기만 한다**(빼는 코드 금지, 원칙 2). 같은 날·같은 주 비교를 지우면 두 번 센다. 시계가 거꾸로 가면 세지 않는다. 화면에 "연속 ○일"을 쓰지 않는다(누적 숫자만). 시연 중에는 `advance(…,{records:false})`로 세지 않는다(시연 순서가 스티커 카드로 끊기지 않게). 대기열의 `'sticker'`만 여러 개 허용("스티커 n장"), 다른 장면은 한 번씩 |
| **새 배지와 카드** (2026-12 새 저장 칸 `newBadges`, 장면 `'badge'`. `logic.js` `DAY_BADGES`·`DISTANCE_BADGES`·`ANNOUNCED_BADGES`·`BADGE_ITEMS`·`dayNumber`, `state-machine.js` `addBadge`·`advance`·`completeEvent`) | 함께한 날(처음 만난 날을 1일째로, 한국 날짜)·거리(함께 달린 거리가 늘 때만)·날씨(주행 중) 배지를 주고, 카드에 보여 줄 배지를 `newBadges`에 모은다. 대기열의 `'badge'`는 하나뿐이고 카드 한 장에 모두 보여 준 뒤 함께 비운다. 보상 소품은 `BADGE_ITEMS`(밥그릇·니트 모자·꽃 브로치·별 브로치)에서 배지와 함께 주고, `load`가 빠진 소품을 채운다 | `addBadge`는 같은 배지를 두 번 주지 않는다. **새 배지는 `records`가 참일 때만 준다**(시연은 `records:false`). 첫 드라이브·추운 날은 시연에서도 기존처럼 주지만 카드는 만들지 않는다. `load`는 가진 배지·카드 대상만 `newBadges`에 남기고, 남은 것이 있으면 `'badge'`를 다시 넣고 없으면 뺀다. 거리 배지를 "열 때마다" 확인하게 바꾸면 실차 출발점 전에 받은 모의 거리로 배지가 생길 수 있다 |
| **시연 칸막이** (`session.checkpoint`) | 시연 중에는 진짜 저장을 하지 않는다 | `save`를 직접 부르면 **시연 값(예: 2,180km, 청소년)이 진짜 토토에 덮어써진다** |

### 2.1 성장 이벤트 (모션을 붙일 곳, 윤정 님용)

성장 장면은 "예약 → 주차 때 꺼냄 → 확인 버튼으로 끝냄" 세 단계로 흐른다. 이름은 모두 글자 `'growth'`다.

| 단계 | 어디서 | 무엇이 바뀌나 | 모션에 쓸 값 |
| --- | --- | --- | --- |
| ① 예약 | `state-machine.js` `advance` → `enqueue(s,'growth')` | 성장 거리로 계산한 단계 `d.stage`가 확인된 단계 `s.ackStage`보다 커지면 `s.pendingGrowthStage`를 올리고 `s.queuedEvents`에 `'growth'`를 넣는다. 주행 중이어도 예약만 된다(진짜 ODO 299→300km도 여기) | `s.pendingGrowthStage` (오를 단계 번호) |
| ② 꺼냄 (장면 시작) | `state-machine.js` `takeEvent` ← `hmi-app.js` `render()`의 `const event=d.parked?(previewEvent\|\|takeEvent(s,d)):null` | **정차(`d.parked`)일 때만** 대기열에서 꺼내 `s.activeEvent='growth'`, `s.activeEventData.stage`=오를 단계로 정한다. 화면은 `eventPage('growth')`("○○ 토토로 성장했어요") | `event==='growth'`이고 `previewEvent`가 아닐 때(시연 미리보기 제외). 단계: `s.activeEventData.stage` (2 어린이, 3 청소년, 4 어른) |
| ③ 끝냄 | `state-machine.js` `completeEvent` ← `hmi-app.js` 확인 버튼 `case'confirm'`("함께하기") | `s.ackStage`를 그 단계로 올리고 처음이면 `'grow'` 배지를 준다. 다음 단계도 이미 넘었으면 다시 `'growth'`를 예약한다(경계마다 한 번씩) | 끝난 뒤 `s.ackStage` |

- 같은 장면은 확인하기 전까지 `render()`마다 다시 꺼내진다(`takeEvent`가 같은 `s.activeEvent`를 돌려줌). 모션은 **`s.activeEvent`가 새로 `'growth'`가 된 순간**에 한 번만 시작하고, 다시 그릴 때마다 다시 틀지 않게 한다.
- 주행 중(`d.parked`가 false)·잠금·빨간 경고에는 꺼내지 않는다. 주행 중 화면 규칙(정지 이미지만)은 그대로다.
- 시연(`session.active`)·미리보기(`previewEvent`)에서도 같은 흐름이 돌지만 저장되지 않는다. 실차 모션만 원하면 `isLive()`(hmi-app)도 함께 본다.
- 첫 만남 장면 이름은 `'birth'`, 주유 회복은 `'recovery'`, 하루 마무리는 `'summary'`, 주간 스티커는 `'sticker'`다(대기열에 주마다 하나씩 쌓이고, 한 장면으로 "스티커 n장"을 보여 준 뒤 함께 비운다). 새 배지는 `'badge'`다(대기열에 하나, 보여 줄 배지는 `s.newBadges`).

---

## 3. 테스트

### 3.1 데이터 로직을 검사하는 테스트

| 테스트 | 무엇을 검사하나 |
| --- | --- |
| [`tests/logic.mjs`](../tests/logic.mjs) | 기본 계산 (주행·주차 판단, 거리, 단계) |
| [`tests/state-regressions.mjs`](../tests/state-regressions.mjs) | 이상한 신호·오래된 신호면 막기, 어른이 거꾸로 안 내려가기, 회복과 성장 순서, 저장 후 복원 |
| [`tests/event-lifecycle.mjs`](../tests/event-lifecycle.mjs) | 천천히 주유해도 회복, 앱을 껐다 켜도 보상 유지, 장면 중복 방지 |
| [`tests/team-integration-data.mjs`](../tests/team-integration-data.mjs) | 주행 제한 신호 없음·빨간 경고 중 거리 멈춤과 해제 후 반영, 옛 저장 데이터 유지 |
| [`tests/final-data-qa.mjs`](../tests/final-data-qa.mjs) | S1~S10 시나리오별 데이터·장면, 같은 값 반복 수신 |
| [`tests/onboarding-persistence.mjs`](../tests/onboarding-persistence.mjs) | 새 사용자·옛 사용자·완료 사용자의 첫 만남 처리, 시연 격리 |
| [`tests/save-dedup.mjs`](../tests/save-dedup.mjs) | 같은 내용 반복 저장 안 하기, 시연 중 저장 안 하기 |
| [`tests/team1.mjs`](../tests/team1.mjs) | 차 데이터 검증, 시연 재생 멈춤·재개 |
| [`tests/thresholds.mjs`](../tests/thresholds.mjs) | 기준값(연료·기온·성장 거리)과 경계, 단계 목록 규칙(최고 단계 4, 거리 증가 순서), 회복 판정, `load`의 연료 부족 기록, 추운 날 배지 |
| [`tests/growth-stages.mjs`](../tests/growth-stages.mjs) | 성장 현재 동작 고정: 옛 저장 데이터의 단계, 단계가 내려가지 않음, 경계마다 성장 장면 한 번 |
| [`tests/web-connector.mjs`](../tests/web-connector.mjs) | 웹 연결기: 실차·모의·시연 모드, 화면 판단(제한 걸림 + 기어 없음 → 주행, 제한 없음 + 기어 없음 → 정차 아님, 시동은 판단 안 함), 15초·45초 만료와 1초 타이머, 진짜 ODO가 와도 출발점 없이는 성장 안 함, 주행 제한 `true`로 달리는 동안 거리가 쌓이고 멈춤은 신호 없음·오래됨·빨간 경고 때만, 저장에 진짜 값 없음, 시연 중 진짜 값 무시·복귀 |
| [`tests/rewards.mjs`](../tests/rewards.mjs) | 보상: 별 브로치·니트 모자 허용 목록과 착용 저장, 추운 날 배지 → 니트 모자(이미 받은 토토는 `load`에서 채움), 저장 칸 그대로, 배지 도감 전체 수 자동·받은 날짜, 성장 기록 배지 띠 잠김 |
| [`tests/reward-records.mjs`](../tests/reward-records.mjs) | 보상 기록: 새 칸 기본값·이상한 값 버림, 처음 만난 날(새·옛 토토 추정), 단계 도달 날짜(경계 순간·덮어쓰지 않음·옛 단계 없음), 함께 달린 날(하루 1번·거리 늘 때만), 한국 날짜·월요일 주 경계, 주간 스티커(주 1장·줄지 않음·시계 역행), 정차 때만 장면, 시연은 세지 않음, 실차는 진짜 ODO가 늘 때만, 화면에 "연속" 없음 |
| [`tests/badges.mjs`](../tests/badges.mjs) | 새 배지: 15개 허용 목록·날짜·소품 저장 → 다시 읽기, 옛 저장의 `newBadges`·카드 맞추기, 함께한 30·100·365일(만난 날 1일째·한국 날짜·추정 날짜·시계 역행), 거리 1,000~10,000km(늘 때만·여러 개 한 카드·옛 토토), 실차는 진짜 ODO로 는 거리만·급변 제외, 날씨(주행 중만·값 없음·시연 제외), 정차 때만 카드·첫 드라이브·추운 날 포함, 시연 저장 안 함, 모든 배지 그림 파일, 화면 카드 3줄 + "그 밖에 n개", 시연 미리보기가 저장을 안 바꿈 |
| [`tests/odo-growth.mjs`](../tests/odo-growth.mjs) | 진짜 ODO 성장: 첫 만남 전에는 출발점 안 잡음, 첫 만남은 ODO 없이 진행, 0km 출발점과 300km 어린이 성장(주행 중 예약 → P에서 장면), ODO 45,000km 차도 0km(바로 어른 방지), 옛 토토 이어 받기(단계·배지 유지), `load` 새 칸 검사, 저장에 현재 ODO 없음, 시연 값은 출발점이 안 됨, 출발점 아래로 내려가면 멈춤, 45초 오래됨 유지, 1,000km 급변 막기, 진짜 주행 가능 거리 0km 표시·배고픔·회복 안 바뀜·15초 숨김 |
| [`tests/vehicle-bridge.mjs`](../tests/vehicle-bridge.mjs) | 가짜 차량 패킷: 진짜 ODO + 모의 기어 구분, 진짜 신호만 15초 만료, 비정상 패킷은 값 `null`·화면 막음, 저장 스냅샷에 `origin` 없음, 옛 스냅샷·옛 ODO 패킷 호환, 기어 패킷이 와도 ODO 확인 칸이 오류 아님 |

실행: 저장소 루트에서 `node --test tests/파일이름.mjs`. 고친 뒤에는 `tests/` 전체를 돌린다.

### 3.2 테스트가 못 잡는 것
- **옛 앱 버전으로 되돌리기 (알려진 한계, 2026-12)**: 옛 `load`는 모르는 칸을 버린다. 새 버전에서 모은 처음 만난 날·단계 도달 날짜·함께 달린 날·주간 스티커는 옛 버전이 한 번 저장하면 사라진다. 다시 새 버전을 쓰면 처음 만난 날은 다시 추정하고(배지 날 또는 그날), 개수는 0부터 다시 센다. 단계·배지·소품·거리·이름은 남는다. 2026-12-09 이전 앱은 새 배지 11개(함께한 날·거리·더운 날·비·밤)를 모르는 배지로 버리고, 아직 안 본 새 배지 목록(`newBadges`)도 버린다. 꽃·별 브로치는 소품 목록에 남는다. 앱 업데이트는 되돌리지 않는 것을 전제로 하고, 되돌림이 필요해지면 그 전에 저장 이름표를 나누는 방법을 따로 정한다.
- **저장 이름표 변경**: 이름표를 글자로 확인하는 테스트는 `hmi-integration.mjs` 하나뿐이다. 나머지는 코드가 쓰는 이름표를 그대로 따라가므로 이름표를 바꿔도 통과한다.
- **기준값 변경의 의도**: [`tests/thresholds.mjs`](../tests/thresholds.mjs)가 지금 기준값(연료 50/150km, 주유 감지 100km·10초, 기온 3/30°, 성장 300/2,000/6,000km)과 경계(49/50km, 1,999/2,000km 등), 회복 판정과 `load`의 연료 부족 기록을 검사한다. `logic.js`·`state-machine.js`는 이제 숫자 대신 `FUEL_THRESHOLDS`를 쓰므로 둘이 어긋나지 않는다. 다만 기준값을 **일부러 바꾸면** 이 테스트가 실패하니, 기준서를 먼저 고치고 테스트의 기대값도 함께 바꾼다. 테스트는 "값이 바뀌었다"만 알려 주고, 그 값이 맞는지는 판단하지 못한다.
- **허용 목록 누락**: 새 배지를 만들고 허용 목록에 넣지 않는 실수는 그 배지를 저장·다시 읽는 테스트를 따로 만들어야 잡힌다.
- **진짜 기기 저장소**: 테스트는 가짜 저장소를 쓴다. 실제 차 WebView의 저장 동작, 앱 업데이트 뒤 데이터 유지, 저장 공간 부족은 확인하지 못한다.
- **진짜 옛 데이터**: 옛 저장 데이터는 손으로 만든 샘플 몇 개만 검사한다.
- **실제 차 데이터**: 모두 가짜 값이다. 실제 단위(m/km), 수신 간격, 실제 ODO 크기는 확인하지 못한다.
- **오랜 기간 사용**: 몇 달 동안 쓰거나 날짜가 바뀌는 상황은 검사하지 않는다.
- **화면 모양**: 화면에 글자가 들어 있는지만 본다. 실제로 어떻게 보이는지는 확인하지 않는다.

### 3.3 고치기 전에 추가하면 좋은 테스트
- 기준값 경계: 49km는 연료 부족, 50km는 아님 / 1,999km는 어린이, 2,000km는 청소년
- 새 배지·소품을 만들 때: 얻기 → 저장 → 다시 읽기 → 남아 있는지

---

## 4. 작업 규칙 요약
- 저장 이름표(`bungbung-v1`)와 옛 저장 데이터 변환(`load`)은 고치기 전에 무엇이 바뀌는지 설명하고 확인받는다.
- 새 배지·소품·저장 항목을 만들면 허용 목록과 `load`·`initial`에 같이 넣는다.
- 저장은 반드시 `session.checkpoint`를 거친다. `save`를 직접 부르지 않는다.
- 남은 코드 작업과 위험도는 [SERVICE_SPEC.md](SERVICE_SPEC.md) 13.3을 본다.
