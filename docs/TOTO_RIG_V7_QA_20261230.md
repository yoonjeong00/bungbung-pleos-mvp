# 토토 착용 레이어 v7 · 통합 검수 (2026-12-30)

## 기준 / 복구
- 기존 비공개 v6 작업의 정확한 백업 파일을 b84751ca0f8f333f9c378377a7f1992a3664befd 기준 별도 체크아웃에 복구(42개 파일의 SHA-256 확인).
- PR #27의 병합 커밋 5e65e798e420d95ba1c7135271fb114e9dd152b5에서 dist/hmi-assets/toto/만 가져옴. 원본 159개(24 JSON 포함) 유지. main/이전 QA 브랜치에 병합 또는 push 하지 않음.
- v7 백업의 patch_files는 b84751c 기준 전체 오버레이. v6와 중복 적용 금지. SHA256.json 검증 후 별도 checkout에 상대 경로대로 복사.
- 생성 모듈 갱신: python scripts/generate-toto-rigs.py (수정은 원본 JSON에서, 모듈 직접 수정 금지).
- 검수: node --test tests/*.mjs, python scripts/sync-android.py, 로컬 서버에서 scripts/qa-toto-rig-browser.py와 scripts/qa-driver-experience-browser.py.
- 일반 Android SDK 경로와 별개 모의 검수: ?android=1&mock=1&totoRigReview=1. Android 디버그 인텐트 extra toto_rig_review=true 별도. 기존 toto_motion_review=true 경로와 데이터는 유지.

## 적용
- 기존 앱 성장 단계 ID 1~4 → baby/kid/teen/adult; 알(0)은 기존 상태 그대로. 원래 거리·성장·보상·소유 기록과 슬롯 ID 그대로 둠.
- PR 24개 좌표를 읽고 body(10), 목·브로치·바닥(21~25), head(30), 헤드폰 back(40), ears(50), 머리 front(63~64) 순서로 SVG 합성. 소스 이미지를 추가 축소하지 않음.
- 기존 cap→beret, scarf→muffler, brooch→chest는 표현에서만 대응. 아기 머플러 착용은 비표시, 새 선택은 제한, 구버전에서 저장된 머플러 설정은 유지되어 어린이부터 표시. 어린이 이상 머플러 선택 시 body·head·ears의 noscarf 경로 3개 교체, 벗기면 세 경로 모두 복원.
- 밥그릇은 착용 슬롯이 아니고 회복 및 검수 옵션에서만 사용. 청소년의 원래 밥그릇 x=443, width=143, canvas=584에서 끝 2픽셀을 벗어나는 원본 PNG의 알파 범위 확인(최대 255). 원본 JSON은 그대로 두고 표현 좌표에서 x=441로 맞춤.
- 옷장, 내 방, 성장기록 잠금 해제 카드, 보상·오늘의 주행과 주행 중 수동 조작 없는 정적 포즈 연결. 정차 터치 반응은 happy, 회복은 full, 기존 모의 상황 정보에 제한해 pose 대응. 부화/첫 성장 전용 모션은 기존 자산 보존. 주행 제한·경고 우선 및 저장 모델 유지.
- 3D 헤드폰 밴드 이음새 일부에서 얇은 투명 경계가 보일 수 있음. 아기·어린이 기본값은 실제 Pleos 화면에서 최종 접촉 위치를 검수할 것. 임의로 확정 좌표라고 표시하지 않음.

## 검수 증거와 제한
- 자동 코드 테스트 32개 파일, 24×24=576 가능한 저장 슬롯 조합, 전체 원본 159개 파일 참조/해시, alpha, 좌표/레이어 순서, noscarf, 소유 검증, 선택 안 된 아이템 생략, 원본 저장 불변.
- Chromium 2048×1152 / 1280×720 실제 화면 24포즈씩(총 48), 6소품 선택/해제, 열기·재실행, D 조작 차단 및 검수 저장 분리. 일반 Android 모의 SDK 경로 1680×1210/1120×720에서 내 방, 스티커/성장/배지 통합, 0/미수신, 의상·기록, 주행 신호 차단, 동일 하트비트, 배경 전환과 잠김 유지 검수.
- 맥북 오프라인 및 기존 저장공간 제약. Android APK 빌드, 실제 Pleos WebView 설치·화면 및 실제 차량 검수 미실시. 브라우저 캡처는 에뮬레이터 캡처가 아님.
- 최종 native: Mac의 별도 QA checkout에서 확인, 기존 앱 기록 덮어쓰기 금지, 공간 확인 후 isolated debug APK 및 실제 Pleos 화면 비교. main 병합은 팀 code review/실제 native 확인과 별도 수행.

## 12/30 후속 검수 및 안정화 백업
- Pleos Connect 2.1.0 검수 APK 설치, 아기·어린이 헤드폰 착용/해제·재실행 기록 보존, 차량 SDK 누적 거리 0 km 수신 확인. 청소년·어른, 기타 소품의 실제 Pleos 검수는 미완료.
- 기존 v5.1에서도 WebView tile memory limits exceeded 경고 및 화면 전환 지연 재현. 새 에셋만의 문제로 단정하지 않으며 원본 159개 SHA-256 일치 확인. 불필요한 동일 화면 재갱신과 Android 버튼 텍스트 선택/드래그를 보완했다.
- Node 32개 테스트, Chromium 두 화면 크기 각각 24 포즈/6종 소품 및 저장, 주행 중 조작 차단 통과. 안정화 디버그 APK 빌드 성공; 변경 APK의 실제 Pleos 설치·분할 화면 재검증은 대기. 실차 검증 아님.
- 이 브랜치는 복구용 독립 스냅샷이며 main과 병합 금지. `com.hipnote.bungbung.totorigqa`는 검수 목적의 별도 패키지이다. 팀 통합 시 현재 main과 변경을 검토하여 선별 적용한다.
