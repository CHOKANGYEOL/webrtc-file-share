# 현재 상태

2026-12-31 · **S2 재리뷰 M-04·M-05·L-04 구현자 검증 PASS · 독립 최종 승인 대기.** [검증 상세](S2_FILE_IO.md#재리뷰-수정-검증) · [결정과 삭제 근거](DECISIONS.md#재리뷰-후-saf와-내부-정리-결정)

- `feat/s2-large-file-io` · HEAD `22055a6`에서 기존 미커밋 변경을 유지했다. SAF에 새 문서 하나를 쓰고 실패 시 세션에 참조를 남긴다. 진행 중과 미정리 합계 최대 2건이다. 앱은 외부 삭제를 하지 않는다. 사용자가 실패 출력을 직접 정리하고 같은 폴더를 다시 선택하면 잔여물을 확인한다. 내부 복사본 정리 실패 시 저장 성공을 유지하고 중복 내보내기를 차단한다.
- `pnpm verify:preflight`, `pnpm test:harness` 28건, `pnpm verify` 17개 명령, `git diff --check`, `git diff --cached --check` 통과. 패키지 171건은 protocol 40, transfer-core 12, API 9, client 110이다. S2 46 → 56건, 임시 복사본의 단일 결함 6종 모두 단언 실패로 검출했다.
- Galaxy Z Flip6, Chrome, iPhone 17 시뮬레이터에서 10/100 MiB 내보내기 크기·독립 SHA-256·내부 정리를 확인했다. Galaxy에서 선택 취소·재시도, 손상 출력 보존·홈 복귀·직접 정리 후 재확인, 저장 성공 후 복사본 삭제 거부·복구를 확인했다.
- 실제 외부 삭제 거부·권한 철회, 클라우드 provider, 재시작 복구, iOS 실기기는 미검증이다. Chrome 100 MiB에서 렌더러 RSS 증가 약 158 MiB를 다시 관찰했다. 다음 작업은 외부 수동 정리 정책과 검증 증거를 포함한 독립 최종 재리뷰다. M1은 시작하지 않았다.

---

2026-12-31 · **S2 독립 리뷰 수정 6건 검증 통과 · 독립 재리뷰 대기.** [결함 주입과 실측](S2_FILE_IO.md#독립-리뷰-수정과-재검증) · [기술 결정](DECISIONS.md#adr-013--s2-파일-io와-내보내기)

## S2 · 독립 리뷰 후 재검증

- `feat/s2-large-file-io`에서 로컬 main `22055a6` 기반 미커밋 구현을 보완했다. 첫 판정은 CONDITIONAL PASS였다. M-01은 실제 전달 파일 재검증, M-02는 정리 실패 시 홈 복귀와 제한된 재시도 보관, M-03은 플랫폼 어댑터와 화면 회귀 검사로 대응했다. L-01은 고정 원본 해시, L-02는 읽기 커서 검사, L-03은 계산 상한과 메모리 실측 구분으로 수정했다.
- `pnpm verify:preflight`, `pnpm test:harness` 28개, `pnpm verify` 17개 명령, `git diff --check`가 통과했다. 패키지 테스트는 protocol 40 · transfer-core 12 · API 9 · client 100으로 총 **161개**다. 기존 S2 26개에 20개를 추가했다. 수정 전후 임시 복사본에서 개별 주입한 11개 결함 중 10개를 수정 후 테스트가 검출했고 청크 누적은 별도 Chrome 비교 실험으로 확인했다.
- Chrome, Galaxy Z Flip6, iPhone 17 시뮬레이터에서 256 KiB로 10/100 MiB 생성·복사·검증을 다시 실행했다. 세 환경 모두 새 100 MiB 내보내기 파일의 실제 크기와 독립 해시가 일치했고 내부 정리를 확인했다. S1은 Chrome 간 두 세션과 Galaxy ↔ Chrome 두 세션에서 양방향 256 B 일치 및 정상 종료를 확인했다.
- Chrome의 첫 100 MiB 렌더러 RSS 합계 증가 156.97 MiB는 원인 미확정이다. 이후 여섯 번은 38.50–39.36 MiB였다. 지속적인 청크 누적은 정상 빌드에서 재현되지 않았다. I-01 Android 단계별 성능, I-02 Native 내보내기 메모리와 Hermes heap은 후속 측정 대상이다. iOS 실기기, Safari·Firefox, 1 GiB, 외부 SAF provider와 재시작 복구는 미검증이다.
- 다음 작업은 현재 변경분 독립 재리뷰다. M1은 시작하지 않았다.

---

2026-12-31 · **S2 최초 구현 검증 기록 · 독립 리뷰 전.** [실행 절차, 벤치마크, 해시](S2_FILE_IO.md) · [기술 결정](DECISIONS.md)

## S2 · 대용량 파일 I/O 실험

- 시작점은 S1 최종 리뷰 수정 `22055a6`을 포함한 로컬 `main`이다. S2 시작 전에 `git ls-remote --heads origin main feat/s1-native-webrtc`로 원격 `main`이 M0의 `24f08e2`에 있고 S1이 원격 `main`에 반영되지 않았음을 보고했다. 로컬 `feat/s2-large-file-io`에서 작업했다.
- [공통 실험 실행기](../apps/client/src/file-io/experiment.ts)의 원본 생성 → 부분 복사 → 닫은 결과 파일 재검증을 Chromium과 Galaxy Z Flip6 실기기에서 10 MiB 및 100 MiB로 실행했다. iPhone 17 시뮬레이터에서도 두 크기를 확인했다. 세 환경에서 100 MiB 내보내기 파일의 실제 크기와 독립 SHA-256 기준이 일치했다.
- 같은 256 KiB 조건에서 10/100 MiB 비교 시 앱 동시 작업 버퍼는 한 청크였다. Galaxy의 RSS는 404.78 → 433.05 MiB와 404.69 → 439.61 MiB였고 iOS 시뮬레이터는 560.69 → 563.50 MiB와 559.69 → 574.88 MiB였다. Chromium V8 heap과 backing storage의 최대 증가폭은 각각 2.01 MiB와 19.50 MiB였다. 세 환경의 비교에서 입력 크기에 비례하는 메모리 증가는 관측되지 않았다.
- `pnpm verify:preflight`, `pnpm test:harness` 28개, `pnpm verify` 17개 명령과 141개 패키지 테스트가 통과했다. 기존 S1 자동 회귀에 더해 Chrome ↔ Chrome의 신호 교환과 양방향 256 B 왕복·정상 종료를 두 번 재확인했다. [결함 주입과 빌드 복구](S2_FILE_IO.md#수정-전-자동-검사와-실패-처리)를 기록했다.
- 다음 작업은 S2 독립 리뷰다. Hermes JS heap, Safari·Firefox, iOS 실기기, 1 GiB, 재실행 복구와 Android 외부 SAF provider는 미검증이다. Native 시간은 개발 빌드 실측이다.

---

2026-12-31 · **S1 종료 기준 유지. 최종 리뷰의 M-03·L-03 테스트 보강 및 검출 확인 완료.** [실기기 절차](S1_WEBRTC.md) · [기술 결정](DECISIONS.md)

## S1 · 확인한 범위

`feat/s1-native-webrtc`의 M0 병합 커밋 `24f08e2`에서 시작했다. 기존 API 상태 확인을 유지하고 단일 Expo 앱에 데이터 전용 실험 화면을 추가했다. [웹](../apps/client/src/spike/peer.web.ts)과 [네이티브](../apps/client/src/spike/peer.native.ts) 어댑터가 [동일한 세션 코드](../apps/client/src/spike/session.ts)를 사용한다. 제품 시그널링, 실제 파일 전송과 S2 작업은 포함하지 않는다.

### 최종 리뷰 후 테스트 보강 · 2026-12-31

[세션 테스트](../apps/client/test/session.test.ts)와 검증 기록만 변경했다. M-03은 메시지 직후 최초 오류와 종료 요청을 먼저 검사하고, 채널과 Peer의 종료 알림 후 같은 원인이 유지되는지 확인한다. L-03은 기존 입력에 정상 패턴의 앞 255바이트, 빈 버퍼, 정상 패턴에 1바이트를 덧붙인 257바이트를 추가했다. [회귀 판정](TEST_PLAN.md)에 오류 구분 기준을 기록했다.

같은 세션 구현의 임시 복사본에 결함을 하나씩 주입했다. 무변경 대조군은 보강 전 43개, 보강 후 46개 모두 통과했다. 아래 실패는 모두 후속 종료 이벤트를 보내기 전의 단언에서 발생했다.

| 주입한 결함 | 보강 전 실패 수 | 보강 후 실패 수 | 검출 근거 |
|---|---:|---:|---|
| 비바이너리·잘못된 길이 입력 무시 | 0 | 5 | 텍스트와 길이가 다른 네 입력에서 오류 없이 `open` 유지 |
| 0으로 채운 256바이트 손상 데이터 무시 | 0 | 1 | 위치 0 불일치 오류 없이 `open` 유지 |
| `data.byteLength !== size` 제거 | 0 | 4 | 정상 패턴 앞 255바이트와 빈 버퍼는 `matched`, 255바이트의 0 배열과 257바이트는 각각 위치 0·256 불일치로 오판 |

`pnpm verify:preflight`, `pnpm --dir apps/client run test --runTestsByPath test/session.test.ts test/spike.test.tsx`(51개), `pnpm test:harness`(28개), `pnpm verify`(17개 명령), `git diff --check`, `git diff --cached --check` 통과. 패키지 테스트는 protocol 40, transfer-core 12, API 9, client 54로 총 **115개**다.

제품 코드가 그대로여서 아래 실기능 7개 세션의 결과를 유지했다. 이번에는 기기 검증을 다시 실행하지 않았다. 다음 작업은 두 지적사항에 대한 테스트 변경분의 최종 확인이다.

### 독립 리뷰 수정 · 2026-12-31

`feat/s1-native-webrtc`의 `8b1ec5b`에서 깨끗한 작업 트리로 시작했다. 아래 M0·S1 증거와 `API_HOST` 변경을 보존했다. [종료 기준](ROADMAP.md)은 Android 실기기 ↔ Web 바이너리 왕복으로 유지한다.

| 지적 | 재현과 수정 근거 |
|---|---|
| M-01 | 기존 코드에서 후보가 이미 있는 수집 완료, 완료 뒤 후보 도착, 늦은 로컬 설정 완료, 완료 알림 반복 시 안정화 전에 SDP가 발행됐다. 19,950ms의 완료도 즉시 발행했다. [세션](../apps/client/src/spike/session.ts)에서 로컬 설정·수집 상태·후보 이벤트가 같은 경로로 100ms 타이머를 다시 예약한다. 만료 시 조건과 최신 SDP를 재검사한다. 20초 기한은 독립적이다. |
| M-02 | [세션 테스트](../apps/client/test/session.test.ts)에서 송수신을 독립 기대 배열과 비교한다. 양방향 단일 바이트 손상, 중복, 신호 교환·연결·수신 기한과 추가 후보 처리에 대한 [경계 검사](TEST_PLAN.md)를 추가했다. |
| L-01 | 오류 직후 비동기 종료를 기다리지 않고 상태를 확정하던 현상을 재현했다. 오류와 취소 모두 채널 및 Peer 종료를 차례로 최대 1.5초씩 확인한다. 최초 오류와 마지막 관찰값을 표시한다. 지연·누락·중복 알림과 실제 표시값을 [화면 테스트](../apps/client/test/spike.test.tsx) 및 세션 테스트로 검사했다. |
| L-02 | 기존 화면은 열린 채널에 항상 같은 문구를 표시했다. [ADR-012](DECISIONS.md)에 Android 브리지의 고정 반환값을 기록하고 [화면](../apps/client/src/spike/Spike.tsx)에서 로컬 생성 설정과 상대가 만든 채널의 미확인 속성을 구분했다. |

**결함 주입** · 별도 임시 복사본에서 기존 코드와 테스트 24개, 수정 코드와 테스트 43개의 무변경 대조군이 각각 통과했다. 아래 9개 변형은 기존 24개에서 모두 통과했고 수정 후에는 각 변형마다 관련 단언이 실패했다. 테스트 로딩이나 실행 건수 오류는 검출로 세지 않았다. 원본 작업 트리에는 결함을 주입하지 않았다.

- 첫 바이트를 제외한 송수신 공통 패턴을 0으로 채움, 첫 바이트만 비교, 첫 바이트 생략, 마지막 바이트 생략, 중복 수신 검사 제거.
- 수신 기한 15,001ms, 연결 기한 29,999ms, 교환 기한 180,001ms로 각각 변경, 후보 타이머 재예약 시 이전 타이머 취소 제거.

**자동 검사** · `pnpm verify:preflight`, `pnpm --dir apps/client run test --runTestsByPath test/session.test.ts test/spike.test.tsx`(48개), 클라이언트 `run typecheck`와 `run lint`, `pnpm test:harness`(28개), `pnpm verify`(17개 명령), `git diff --check`, `git diff --cached --check` 통과. 전체 패키지 테스트는 protocol 40, transfer-core 12, API 9, client 51로 **112개**다. 기존 90개를 포함한다.

**실기능 재검증** · macOS 27.3.1 arm64, 헤드리스 Chrome 159.0.8154.113과 빌드한 웹 앱을 사용했다. 각 조합에서 새 연결을 두 번 만들고 종료 주체를 바꿨다. 매번 양쪽 수신 256/256 B 일치와 양쪽 DataChannel·Peer·Signaling 종료를 확인했다.

| 조합 | 실행 방법 및 결과 |
|---|---|
| Chrome ↔ Chrome | `node .artifacts/s1-fixes/web.mjs`로 같은 Chrome의 두 프레임을 조작했다. 기본 mDNS 후보로 모두 연결했다. Answer 측, Offer 측 순서로 종료하고 홈으로 복귀했다. |
| Galaxy Z Flip6(SM-F741N, Android 17/API 37) ↔ Chrome | 설치된 개발 APK에 `CI=1 EXPO_OFFLINE=1 pnpm --dir apps/client exec expo start --dev-client --localhost --port 18847`과 `adb -d reverse`로 수정 JS를 로드했다. `PYTHONPATH=.artifacts python3 -u .artifacts/s1-fixes/android.py`로 두 UI를 조작했다. Galaxy Offer에서 생성 설정 표시를 확인했다. Chrome, Galaxy 순으로 종료하고 홈으로 복귀했다. |
| iPhone 17 시뮬레이터(iOS 27.3) ↔ Chrome | 기존 Pods와 아래와 같은 arm64 Debug `xcodebuild` 설정으로 빌드했다. `xcrun simctl install` 후 `python3 -u .artifacts/s1-fixes/ios-test.py`에서 `simctl launch --terminate-running-process`와 `--initialUrl`을 사용했다. 같은 세션·어댑터를 복사한 임시 진입점과 루프백 HTTP로 신호와 검사 상태를 교환했다. 바이트는 DataChannel로 전송했다. Chrome, iOS 순으로 종료했다. |

- 두 모바일 조합에서 각 회차에 새 ICE 자격 정보, 모바일 Offer 후보 2개, Chrome Answer 후보 1개(mDNS)를 확인했다. 모바일 ICE는 `completed`, Chrome ICE는 `connected`였다. Chrome의 선택 경로는 UDP host ↔ host, `ordered=true`, 두 부분 신뢰성 제한은 `null`, 송수신 통계는 각각 256 B였다. 종료 시 양쪽 ICE도 `closed`였다.
- Galaxy의 `adb -d shell logcat`에서 수집 완료 후 후보가 1회차 8·14ms, 2회차 4·7ms 뒤에 왔다. 두 피어 모두 close, 네트워크 감시 중지와 dispose를 확인했다. 설치 패키지에서 카메라·마이크 권한 선언이 없었고 두 세션 전후 AppOps는 모두 `ignore`였다. 미디어 요청 화면을 관찰하지 않았고 Chrome 미디어 호출은 0회였다. 로컬 네트워크 권한은 이미 허용돼 있었다.

**L-02 반대 방향 추가 검증** · `PYTHONPATH=.artifacts python3 -u .artifacts/s1-fixes/reverse.py`로 Chrome Offer(mDNS 후보 1개) → Galaxy Answer(후보 2개)를 한 번 더 실행했다. 양쪽 Peer·ICE는 `connected`였다. Galaxy에서 `DataChannel open · 순서·신뢰성 미확인 (브리지 기본값)`을 직접 확인했다. 생성 측 Chrome은 ordered가 true이고 두 제한은 null이었다. 양방향 256/256 B가 일치했다. Chrome에서 종료한 뒤 양쪽 네 상태가 모두 `closed`였고 Galaxy 로그에서 close와 dispose를 확인했다.

**한계** · 100ms는 경험값이다. 발행 후 도착한 후보는 누락될 수 있다. iPhone 15 Pro(iOS 27.3.1)는 설치된 개발 앱 실행을 시도했으나 잠금으로 거부돼 **NOT VERIFIED**다. 수동 클립보드, 다른 망·TURN, OS 자원 해제 전반 및 백그라운드는 미검증이다. 위 `.artifacts` 도구는 로컬 임시 도구이며 CI에 포함되지 않는다. [수동 재현 절차](S1_WEBRTC.md)를 참고한다.

### 실기기용 API 주소 설정 · 2026-12-30

[실기기 연결 확인](../README.md)용으로 NestJS에 `API_HOST`를 추가했다. 미설정·공백이면 `127.0.0.1`을 유지한다. Expo의 기존 `EXPO_PUBLIC_API_URL`은 Git에서 제외한 `apps/client/.env`에 개발 컴퓨터의 LAN 주소로 설정했다.

- 기본값으로 임시 포트에서 루프백 응답과 LAN 접근 실패를 확인했다. `API_HOST=0.0.0.0 pnpm dev:api` 실행 후 IPv4 전체 인터페이스의 3000번 포트에서 수신했다. Mac에서 루프백과 LAN 주소로 각각 요청한 `GET /health`가 모두 HTTP 200과 `{"status":"ok"}`를 반환했다.
- Metro의 iOS 개발 번들에 지정한 LAN 주소가 반영됐다. iPhone에서 직접 보낸 HTTP 요청은 **NOT VERIFIED**다. S1의 WebRTC 신호 교환은 이 API를 사용하지 않는다.
- `pnpm verify:preflight`, `pnpm --dir apps/api run typecheck`, 같은 위치의 `run test`(9개)와 `run build`, `pnpm verify`(17개 명령, 90개 테스트)가 통과했다. 아래 S1 판정 이후 API 바인딩 테스트 3개를 추가했다.

### 종료 판정 재검증 · 2026-12-30 13:22~13:24 KST

**S1 통과 · 독립 리뷰 가능.** 아래 최초 통과 기록과 같은 작업 트리에서 Galaxy Z Flip6(SM-F741N, Android 17/API 37)와 macOS 27.3.1 arm64의 헤드리스 Chrome 159.0.8154.113으로 두 세션을 추가 실행했다. 시작 시 Galaxy는 이동통신만 사용했다. Wi-Fi 연결 후 Mac과 같은 IPv4 서브넷임을 확인했다. 앱 코드·의존성·종료 조건은 변경하지 않았다.

| 새 세션 | Galaxy → Chrome | Chrome → Galaxy | Android ICE 수집 완료 후 후보 도착 | 종료 주체 |
|---|---|---|---|---|
| 1 | 256/256 B 일치 | 256/256 B 일치 | 6ms, 15ms | Chrome |
| 2 · 양쪽 다시 시작 | 256/256 B 일치 | 256/256 B 일치 | 4ms, 8ms | Galaxy |

- 두 번 모두 Galaxy Offer에 후보 2개, Chrome Answer에 mDNS 후보 1개가 포함됐다. 세션마다 새 피어와 서로 다른 ICE ufrag를 확인했다. 두 Peer는 `connected`, Android ICE는 `completed`, Chrome ICE는 `connected`였다. Chrome에서 선택된 경로는 UDP host ↔ host였다.
- 양쪽 화면에서 수신 데이터 전체가 일치했다. Chrome의 `s1-bytes`는 `ordered=true`, 두 부분 신뢰성 제한은 `null`, 송수신 통계는 각 256 B였다. 매번 양쪽의 DataChannel·Peer·ICE·Signaling이 모두 `closed`였고 Android 피어 0·1 각각에서 close, 네트워크 감시 중지, dispose를 확인했다. 두 번째 종료 후 양쪽이 홈으로 복귀했다.
- APK와 설치 패키지에 CAMERA·RECORD_AUDIO 선언이 없었다. 두 세션에서 미디어 권한 요청 화면이 나타나지 않았고 실행 전후 두 AppOps 모두 `ignore`로 접근 기록이 없었다. Chrome의 getUserMedia 호출은 0회였다. 재설치 전부터 로컬 네트워크 권한은 허용 상태였다.

아래 검증 명령을 다시 실행했다. 이번에는 기존 Android 프로젝트에서 `NODE_ENV=development ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --max-workers=4 --console=plain --offline`으로 증분 빌드했다. 463개 작업 중 21개를 실행하고 442개는 최신 상태였다. SDK 추가 설치 없이 `adb -d install -r`과 개발 앱 실행에 성공했다. `python3 -u .artifacts/s1_pair.py`로 두 화면을 조작하고 앱 프로세스의 logcat과 대조했다. 검사 후 앱과 Metro를 종료하고 포트 연결을 해제했다.

`pnpm verify:preflight`, `pnpm test:harness`(28개), `pnpm verify`(17개 명령, 패키지 테스트 87개), `git diff --check`가 통과했다. 패키지 테스트에는 기존 M0 61개와 늦은 ICE 후보 관련 3건을 포함한 S1 26개가 들어 있다. iOS 실기기는 **NOT VERIFIED**이며 추가 검증 항목이다.

### Android 실기기 최초 통과 · 2026-12-30

**최종 결과** · `24f08e2` 기반 작업 트리에서 Galaxy Z Flip6(SM-F741N, Android 17/API 37)와 macOS 27.3.1 arm64의 헤드리스 Chrome 159.0.8154.113을 같은 Wi-Fi 서브넷에 연결했다. 개발 APK와 `pnpm verify`가 생성한 웹 화면에서 다음 두 세션을 검증했다. 각 회차에 Android가 Offer, Chrome이 Answer를 만들었다.

| 세션 | Android → Chrome | Chrome → Android | 종료 |
|---|---|---|---|
| 1 | 0부터 255까지 256/256 B 일치 | 255부터 0까지 256/256 B 일치 | Chrome에서 종료, 양쪽 정상 종료 |
| 2 · 양쪽 다시 시작 | 256/256 B 일치 | 256/256 B 일치 | Galaxy에서 종료, 양쪽 정상 종료 후 홈 복귀 |

- **연결** · 각 회차에 새 피어와 새 ICE 자격 정보를 사용했다. 데이터 전용 SDP에 Offer 후보 2개, Answer 후보 1개(mDNS)가 포함됐다. 양쪽 Peer는 `connected`, Android ICE는 `completed`, Chrome ICE는 `connected`였다. Chrome의 `getStats()`에서 선택된 후보 쌍은 두 번 모두 UDP host ↔ host였다. 외부 STUN/TURN은 사용하지 않았다.
- **데이터** · 양쪽 화면에서 `DataChannel open · reliable ordered`, 전송 요청 및 수신 일치 각 256 B를 확인했다. Chrome에서 `s1-bytes`의 ordered는 true, maxRetransmits와 maxPacketLifeTime은 모두 null, bytesSent와 bytesReceived는 각각 256이었다. [세션 코드](../apps/client/src/spike/session.ts)가 수신한 ArrayBuffer의 길이와 각 바이트를 대조했다.
- **권한** · APK와 설치 패키지에 CAMERA·RECORD_AUDIO 선언이 없었다. 최초 개발 앱 실행 전후 ACCESS_LOCAL_NETWORK가 미허용에서 허용으로 바뀌었다. 최초 권한 창 문구는 직접 확인하지 못했다. 최종 두 세션에서는 Android 권한 요청 화면이 나타나지 않았고 두 미디어 AppOps에 접근 기록이 없었다. Chrome의 getUserMedia 호출도 0회였다.
- **정리** · 매번 양쪽 모두 DataChannel, Peer, ICE, Signaling이 `closed`였다. Android 로그에서 피어 0과 1 각각의 `PeerConnection.close()`, 네트워크 감시 종료, `PeerConnection.dispose()`를 확인했다. 검사 후 임시 Chrome 프로필과 서버를 정리하고 개발 앱과 Metro를 종료했다.

**실기기에서 발견한 문제와 수정** · 초기에는 Wi-Fi가 연결되지 않아 같은 LAN에 연결한 뒤 진행했다. 개발 런처의 첫 번들 로드 오류는 Metro 주소를 지정해 앱을 다시 열어 해결했다. 최초 Android Offer에서는 후보가 없다는 오류로 전송 전에 중단됐다. 네이티브 로그로 수집 완료 뒤에 후보가 도착하는 순서를 확인했다. 임시 진단 APK는 일반 개발 APK로 교체했다. ICE 재시작을 넣은 비교 실험에서도 왕복했지만 최종 구현은 재협상하지 않는다.

[세션 코드](../apps/client/src/spike/session.ts)는 후보가 비어 있으면 수집을 유지하고, 완료 뒤 도착하는 `icecandidate` 이벤트를 모아 마지막 이벤트 100ms 후 최신 로컬 SDP를 검사한다. 기존 20초 제한, 데이터 전용 SDP와 후보 필수 조건은 유지한다. 최종 로그에서 수집 완료 뒤 각각 6·16ms, 8·15ms에 두 후보가 도착했다. 회차당 Offer는 한 번만 생성했다.

| 최종 검사 | 결과 |
|---|---|
| `EXPO_OFFLINE=1 pnpm --dir apps/client exec expo install --check`, `pnpm peers check` | 오프라인 검사 신뢰도 경고와 함께 버전 일치. peer 충돌 없음. 아래 SDK 구성과 고정된 Expo 58.1.5, RN 0.88.2, expo-dev-client 58.0.23, react-native-webrtc 155.0.2로 실제 실행 |
| 아래와 같은 arm64 `:app:assembleDebug`, `adb -d install -r apps/client/android/app/build/outputs/apk/debug/app-debug.apk` | JDK 21.0.2로 증분 빌드 및 재설치 성공. 필요한 SDK 구성 요소가 이미 설치돼 있었다. 이전 Java 플러그인 자동 감지와 Gradle 10 관련 경고가 남았다 |
| `EXPO_OFFLINE=1 pnpm --dir apps/client exec expo start --dev-client --localhost --port 18847`, `adb -d reverse --no-rebind tcp:18847 tcp:18847`, `adb -d shell am start -S -W`로 개발 URL 실행 | 일반 APK에서 홈과 S1 화면 실행 성공. 종료 후 `adb -d reverse --remove tcp:18847` 실행 |
| `python3 -u .artifacts/s1_pair.py` (임시 로컬 도구), `adb -d shell logcat`, `dumpsys package`, `cmd appops get` | ADB UI Automator와 Chrome 화면에서 신호를 자동 입력했다. 긴 Answer는 나누어 입력 후 전체가 원본과 일치할 때만 적용했다. 로컬 도구는 SDP·ICE와 검사 상태를 교환했다. 바이너리는 DataChannel로만 전송했다 |
| `pnpm verify:preflight`, `pnpm --dir apps/client run test --runTestsByPath test/session.test.ts`, `pnpm test:harness` | 사전 검사, 세션 24개, 별도 하네스 28개 통과. [회귀 검사](TEST_PLAN.md)에 늦은 후보, 기존 기한 만료, 대기 중 종료 3건 추가 |
| `pnpm verify`, `git diff --check` | lint·strict 타입 검사·테스트·빌드 등 17개 명령과 공백 검사 통과. protocol 40, transfer-core 12, API 6, client 29로 총 87개(M0 61, S1 26) |

**NOT VERIFIED** · iOS 실기기는 추가 검증 항목이다. 기존 iOS 시뮬레이터 및 Chrome 간 기록은 아래에 보존했다. 최종 ICE 수정 후 두 조합을 다시 실행하지 않았다. OS 클립보드 수동 교환, 다른 기기·망, NAT/TURN, 장시간 리소스 누수, 백그라운드 실행은 미검증이다. S2 파일 I/O 및 메모리 측정은 시작하지 않았다.

### Android 최초 빌드와 설치 기록 · Wi-Fi 연결 전

당시 SM-F741N은 이동통신을 사용했고 Android ↔ Web 왕복은 **NOT VERIFIED**였다.

| 실행한 검사 | 결과 |
|---|---|
| `java -version`, `adb version`, `adb devices -l`, `adb -d shell getprop`으로 모델·버전·ABI 조회 | macOS 27.3.1 arm64, JDK 21.0.2, ADB 37.0.3. SM-F741N, Android 17, API 37, arm64-v8a, USB 상태 `device` |
| `pnpm verify:preflight`, `CI=1 EXPO_OFFLINE=1 pnpm --dir apps/client exec expo prebuild --no-install --platform android` | 통과. 기존 Android 프로젝트가 없어 새로 생성했다. package.json 변경 없음 |
| `EXPO_OFFLINE=1 pnpm --dir apps/client exec expo install --check` | 설치 버전 일치. 오프라인 검사 신뢰도 경고가 있어 실제 빌드 결과도 대조했다 |
| `apps/client/android`에서 `NODE_ENV=development ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --max-workers=4 --console=plain` | Gradle 9.4.1, AGP 9.2.1, Kotlin 2.2.10, compileSdk 37, targetSdk 36, minSdk 24. SDK Platform android-37.0에서 463개 작업 성공. 7분 44초 소요. Gradle 10에서 제거될 API 경고가 남았다 |
| SDK 설치 내역 | Gradle이 Build Tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1을 자동 설치했다. 기존 Build Tools 36.0.0도 유지했다 |
| `aapt2 dump permissions`, `unzip -Z1`, `adb -d install apps/client/android/app/build/outputs/apk/debug/app-debug.apk`, `adb -d shell dumpsys package dev.webrtcfileshare.spike` | arm64 WebRTC 네이티브 라이브러리 포함. Debug 0.0.0(1) 설치 성공. 자동 권한 허용 없이 설치했고 APK와 설치 패키지에서 CAMERA·RECORD_AUDIO 선언이 없었다. ACCESS_LOCAL_NETWORK는 별도 선언됨 |
| `pnpm test:harness`, `pnpm verify` | 하네스 28개와 패키지 테스트 84개 통과. M0 61개 포함. protocol 40, transfer-core 12, API 6, client 26. lint, strict 타입 검사, 테스트, 빌드 등 17개 명령 통과 |

### Android 환경 준비 전 재부팅 복구 기록 · 2026-12-30

복구 시 수정 9개와 미추적 10개, 스테이징 0개였다. 이전 전체 검사 보고서와 하네스 로그, 두 플랫폼의 Hermes 산출물이 남아 있었다. Node 26.15.1, pnpm 12.29.0과 직접 의존성 41개가 고정 버전과 일치해 원본 설치를 유지했다.

기존 종료 화면은 시간 초과로 피어를 정리해도 모든 상태를 `closed`로 표시했다. 이제 열린 채널의 close와 피어의 signalingState 종료를 각각 최대 1.5초 기다린다. 확인이 늦어지면 오류를 표시하고 Peer, ICE, DataChannel의 마지막 관찰값을 남긴다. 상대가 바이트 확인 전에 종료한 경우도 오류로 구분한다.

| 실행한 검사 | 결과 |
|---|---|
| `pnpm verify:preflight`, `pnpm test:harness` | 통과. 하네스 28개, 실패·건너뜀·todo 0개 |
| `pnpm --dir apps/client run test`, 같은 위치의 `run typecheck`, `run lint` | 모두 통과. 네이티브 종료 이벤트 지연·누락, 수신 전 종료, 화면 재진입 후 이전 피어 정리를 추가로 검증했다. 채널 종료 시간 초과 검증도 강화했다 |
| `pnpm verify` | 최종 lint, strict 타입 검사, 테스트, 빌드 포함 17개 명령 통과. protocol 40, transfer-core 12, API 6, client 26으로 총 84개. M0 61개 포함 |
| `pnpm --dir apps/client exec expo export --platform ios --platform android --output-dir ../../.artifacts/native-export-recovery` | iOS와 Android Hermes 번들 생성 성공 |
| `node .artifacts/s1-recovery-smoke.mjs` (임시 로컬 검사 도구) | macOS 27.3.1 arm64의 헤드리스 Chrome 159.0.8154.113에서 빌드된 웹 화면 두 개와 로컬 NestJS 실행. 수정 전후 각각 API 상태 확인, 신호 입력, 왕복 2회, 재시작과 홈 복귀 통과 |
| 임시 복사본에서 `pnpm verify:preflight`, `pnpm install --offline --frozen-lockfile`, 클라이언트에서 `CI=1 EXPO_OFFLINE=1 pnpm exec expo prebuild --no-install --platform ios` | 사전 검사, 고정 설치와 iOS 프로젝트 생성 성공 |
| 임시 경로에서 `gem install cocoapods -v 1.17.0 --no-document`, 생성된 ios에서 `pod install`, 아래 기록과 동일한 `xcodebuild` 명령 | Xcode 27.3, 116개 Pod, JitsiWebRTC 155.0.1. 시뮬레이터 Debug 빌드 성공. WebRTC.framework 확인. Info.plist에 카메라·마이크 사용 설명 없음 |
| `CI=1 EXPO_OFFLINE=1 pnpm exec expo start --dev-client --localhost --port 18846`, `xcrun simctl install`, `xcrun simctl launch --terminate-running-process <기기> dev.webrtcfileshare.spike --initialUrl http://127.0.0.1:18846/` | iPhone 17 시뮬레이터 iOS 27.3 ↔ Chrome 왕복과 양쪽 종료 2회 통과. Metro의 manifest asset 해석 경고가 있었고 아이콘·폰트는 확인하지 않음 |
| `ioreg -p IOUSB -w0`, `command -v adb sdkmanager`, `xcrun xcdevice list --timeout 4` | USB에 연결된 휴대폰 없음. Android SDK 경로와 adb 미확인. Xcode 등록 iPhone도 사용 불가. **Android·iOS 실기기 NOT VERIFIED** |
| `git diff --check`, `git diff --cached --check`, 로컬 문서 대조 | 통과. README와 S1 관련 문서 4개의 로컬 링크 38개, UI 버튼명 7개, 패키지 버전 4개 확인 |

최종 웹 검사에서 두 화면 모두 Peer connected, ICE connected 또는 completed, reliable ordered 채널 open과 송신 요청·수신 일치 각 256 B를 확인했다. 첫 회는 Answer 측, 두 번째는 Offer 측에서 종료했고 매번 양쪽 모두 Peer, DataChannel, Signaling이 closed였다. 같은 Chrome의 두 프레임에서 기본 mDNS 후보와 실제 DataChannel을 사용했다. 스크립트로 버튼과 입력란을 조작했으며 서로 다른 기기, OS 클립보드, 실제 LAN이나 CI에서의 성공을 의미하지 않는다.

**종료 처리 수정 후 iOS 재검증** · 같은 Mac의 iPhone 17 시뮬레이터에서 Offer를 만들고 Chrome의 웹 화면에서 Answer를 생성했다. 두 번 모두 iOS의 Peer connected, ICE completed, 채널 open과 양방향 256/256 B 일치를 확인했다. 첫 회는 웹, 두 번째는 새 연결에서 iOS가 종료했다. 매번 양쪽에서 DataChannel, Peer, Signaling이 closed였고 iOS의 ICE도 closed였다. 카메라·마이크 권한을 부여하지 않았다.

시뮬레이터에서는 임시 진입점으로 원본과 동일한 어댑터와 세션 코드를 실행했다. 루프백 HTTP로 SDP·ICE와 검사 상태를 교환하고 테스트 바이트는 DataChannel로만 보냈다. 실기기의 권한 요청 여부, 수동 복사·붙여넣기와 OS 수준의 자원 해제는 **NOT VERIFIED**다. JS heap과 네이티브 메모리는 측정하지 않았다. 파일 I/O와 메모리 측정은 S2에 둔다.

### 재부팅 전 S1 실험 기록

| 확인 대상 | 관찰 결과 |
|---|---|
| 개발 빌드 설정 | Expo 58.1.5, RN 0.88.2, expo-dev-client 58.0.23, react-native-webrtc 155.0.2. Android·iOS prebuild와 JS 번들 생성 성공 |
| Android 실기기 ↔ Web | **NOT VERIFIED**. adb, Android SDK 경로, 연결된 Android 기기를 확인하지 못했다. WebRTCModulePackage 자동 연결 설정과 권한 제거 지시를 확인했다. APK 컴파일, 설치, 양방향 연결·종료와 런타임 권한은 미검증 |
| iOS 시뮬레이터 ↔ Chrome | **조건부 성공**. macOS 27.3.1 arm64, Xcode 27.3, iPhone 17 시뮬레이터 iOS 27.3과 동일 Mac의 헤드리스 Chrome 159.0.8154.113. 시뮬레이터 Offer → 기본 Chrome Answer로 3회 성공. 마지막 1회는 SDK 지연 로딩 위치를 바꾼 최종 어댑터로 재실행 |
| 채널 및 바이트 | Peer connected, ordered 채널 open, 부분 신뢰성 제한 미설정. iOS → Chrome 256/256 B, Chrome → iOS 256/256 B 전부 일치. Chrome 종료 후 양쪽 세션 closed 확인 |
| 권한과 정리 | 미디어 트랙이나 getUserMedia 호출 없이 실행했다. iOS Debug 앱에 카메라·마이크 사용 설명이 없고 테스트 중 권한을 부여하지 않았다. 타이머·리스너 정리는 단위 테스트로 확인했다. 실기기 권한 팝업과 OS 수준 리소스 해제는 **NOT VERIFIED** |
| iOS 실기기, 화면 수동 조작 | **NOT VERIFIED**. 연결 가능한 iOS 실기기가 없었다. 실제 앱의 신호 복사·붙여넣기까지 수행한 결과는 없다 |

임시 복사본의 테스트 진입점에서 실제 어댑터와 세션 코드를 실행했다. 임시 루프백 HTTP 도구가 완성된 SDP·ICE와 검사 상태만 교환했고 테스트 바이트는 RTCDataChannel로만 전달했다. 앱 자체에서는 신호를 직접 복사한다. 같은 Mac의 결과이므로 실제 Wi-Fi를 경유하는 기기 간 연결, NAT 통과 또는 TURN을 검증한 것으로 해석하지 않는다. 테스트 서버와 전용 시뮬레이터, 임시 복사본은 정리했다.

### 재부팅 전 S1 실행 명령

| 실행한 명령 | 결과 |
|---|---|
| 변경 전 `pnpm verify:preflight`, `pnpm test:harness`, `pnpm verify` | M0 하네스 28개, 패키지 테스트 61개, 전체 명령 17개 통과 |
| `pnpm --dir apps/client add --save-exact expo-dev-client@58.0.23 react-native-webrtc@155.0.2` | 두 직접 의존성과 lockfile 갱신 |
| `pnpm install --frozen-lockfile --offline`, `pnpm peers check`, `pnpm --dir apps/client exec expo install --check` | 고정 설치 성공, peer 충돌 없음, Expo 검사 통과. 기존 전이 의존성 지원 종료 경고가 남음 |
| 클라이언트에서 `pnpm exec expo prebuild --no-install --platform all` | 독립된 두 복사본의 Android manifest와 Info.plist가 각각 일치. 앱의 기존 네이티브 디렉터리는 없었음 |
| `pnpm --dir apps/client exec expo-modules-autolinking react-native-config --platform android --json` | WebRTCModulePackage 확인. 최초 실행에서 출력 형식을 잘못 읽어 --json을 명시하고 재검사 |
| 임시 Ruby gem 경로의 `gem install cocoapods --no-document`, 생성된 ios에서 `pod install` | CocoaPods 1.17.0과 JitsiWebRTC 155.0.1 설치 성공. 임시 CocoaPods 도구는 정리함 |
| `xcodebuild -workspace WebRTCFileShare.xcworkspace -scheme WebRTCFileShare -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath ../../../DerivedData -jobs 5 ARCHS=arm64 ONLY_ACTIVE_ARCH=YES CODE_SIGNING_ALLOWED=NO build` | BUILD SUCCEEDED. 실행 래퍼의 후속 zsh 변수 대입은 실패했다. 빌드 로그, WebRTC.framework, simctl 설치와 실행으로 산출물 확인 |
| `CI=1 EXPO_OFFLINE=1 pnpm exec expo start --dev-client --localhost --port 18846`, `xcrun simctl install`, `xcrun simctl launch` | 초기 URL 열기만으로는 시간 초과. 개발 앱을 --initialUrl로 직접 기동한 후 임시 테스트 진입점과 Chrome 간 결과는 위 표와 같음 |
| `pnpm --dir apps/client run test` | 22개 통과. 신호·바이트 오류, 잘못된 채널, 종료·시간 초과, UI의 입력 오류·재시작 포함 |
| `pnpm verify:preflight`, `pnpm test:harness`, `pnpm verify` | 하네스 28개와 패키지 80개 통과. protocol 40, transfer-core 12, API 6, client 22. lint, strict 타입 검사, 테스트, 빌드를 포함한 전체 17개 명령 통과 |
| `pnpm --dir apps/client exec expo export --platform ios --platform android --output-dir ../../.artifacts/native-export` | 두 플랫폼의 Hermes 번들 생성 성공. Android APK 빌드는 실행하지 않음 |

### S1 실패와 수정

- 기본 Chrome끼리 또는 기본 Chrome이 Offer를 보내는 iOS 실험에서는 mDNS 후보를 관찰했고 시간 초과 또는 ICE 실패가 있었다. 원인은 확정하지 않았다. 격리된 Chrome 테스트 프로필에서 IP 후보로 바꾸면 양쪽 모두 동작했다. 기본 Chrome에서는 모바일을 Offer 측으로 바꿔 성공했다. 브라우저 설정 변경은 앱의 전제 조건이 아니다.
- Chrome 간 실험에서 채널과 피어를 동시에 닫자 상대가 오류를 받았다. 정상 종료 시 채널의 close를 먼저 기다리고 1.5초 안에 이벤트가 없으면 피어를 정리하도록 바꿨다. IP 후보로 두 피어의 256바이트 일치와 정상 종료를 재확인했다.
- 첫 iOS 채널은 미설정 재전송 한도를 65535로 반환해 검사에서 거절됐다. 플랫폼별 판정으로 수정한 후 재검증했다. Jest에서 어댑터 동적 로드가 실패해 네이티브 SDK만 지연 로드하도록 이동했고 UI 테스트와 실제 시뮬레이터 회귀 검사가 통과했다.

**당시 인계** · S1 구현과 테스트, [실기기 절차](S1_WEBRTC.md)는 이후 `8b1ec5b`에 포함됐다.

---

## M0 기록 · 2026-12-29

초기 `main`은 계획 문서와 검증 하네스만 있는 `5f472ec`였고 작업 트리는 깨끗했다. M0는 로컬 `feat/m0-bootstrap`에서 진행했다. 원격 push, 병합, 배포는 하지 않았다.

## M0 당시 실행 가능한 범위

| 패키지 | 구현 | 아직 확인하지 않은 범위 |
|---|---|---|
| `@webrtc/client` | Expo Router 단일 화면에서 요청, 성공·실패 표시와 재시도 | 실제 브라우저 조작, iOS·Android 빌드 및 기기 실행 |
| `@webrtc/api` | NestJS의 로컬 `GET /health`와 웹 origin 설정 | 방, 승인, 시그널링, TURN |
| `@webrtc/protocol` | 표시용 파일명, 크기, 오프셋의 입력 검증 | 저장 경로 생성, 메시지 프레이밍과 ACK |
| `@webrtc/transfer-core` | 파일 잔량, 청크, 수신 윈도, 개별·전체 큐 한도에 따른 다음 payload 크기 계산 | 실제 읽기·쓰기, 큐 예약, 메모리 실측, 다중 수신 |

WebRTC 전송, 이어받기, 백그라운드 처리는 구현 전이다. API 상태 확인으로 기기 간 연결을 판정할 수 없다.

## 환경과 버전

- macOS 27.3.1 arm64, Git 2.54.0 (Apple Git-157), Node 26.15.1, pnpm 12.29.0, npm 12.2.3, Codex CLI 0.180.0. 기존 설치를 사용했다.
- Expo 58.1.5, Expo Router 58.1.2, React·React DOM 19.3.0, React Native 0.88.2, React Native Web 0.21.4. NestJS 12.7.6, TypeScript 6.0.3 strict. SDK 호환표와 기본 템플릿을 참고했다. [ADR-011](DECISIONS.md)에 선택 근거를 기록했다.
- ESLint 10.17.0, Vitest 5.1.2, Jest 30.5.2, jest-expo 58.0.18, React Native Testing Library 14.1.0.

## M0 최종 검토

`2a11f8e` 이후의 로컬 수정본에서 `pnpm verify:preflight`, `pnpm test:harness`, `pnpm verify`를 다시 실행했다. 아래 기록과 동일하게 하네스 28개, 패키지 테스트 61개, 전체 명령 17개가 모두 통과했다. [로드맵](ROADMAP.md)의 M0 종료 기준을 충족했고 검토 범위에서 기존 기능의 회귀를 발견하지 않았다.

- **실행 확인** · `BROWSER=none EXPO_OFFLINE=1 pnpm dev:web` 실행 후 Node fetch로 HTML과 Metro JS 번들에서 각각 HTTP 200을 확인했다. 임시 복사본에서 두 API 시작 명령을 세 가지 환경 조건으로 재실행했다. 총 18회 `GET /health` 응답의 상태 코드, JSON 본문과 CORS 헤더가 예상과 일치했다.
- **실패 경로** · 아래 Jest·Vitest 필터 네 경우를 재현하고 정상·실패 후 임시 결과 파일 정리를 확인했다. Node 버전 파일, lockfile, API manifest, protocol 테스트 파일, transfer-core 테스트 스크립트를 하나씩 뺀 다섯 경우 모두 공식 사전 검사와 직접 실행이 외부 검사 명령 0개로 실패했다.
- **추가 대조** · 빌드된 protocol에 길이 경계와 결합 문자를 포함한 표시명 19건을 대입했다. 모두 예상과 일치했다. CI 템플릿과 실제 워크플로의 실행 부분이 일치하고, 요약 셸은 전체 검사 상태가 비어 있을 때도 성공 보고서를 출력하지 않았다. [README](../README.md), [설정](SETUP.md), [테스트 계획](TEST_PLAN.md)의 명령과 로컬 링크를 확인했다.
- **인계 주의** · [API 시작 테스트](../apps/api/test/start.test.ts)는 최종 검토 시 Git 미추적 상태였다. 검증한 61개를 재현하려면 수정분을 커밋할 때 이 파일도 포함해야 한다. 패키지 검사는 Jest·Vitest의 JSON에 보고된 결과를 판정하며 설정에서 수집 대상 자체를 제외한 테스트까지 탐지하지는 않는다.

## 리뷰 수정 후 검증

기준 커밋은 `2a11f8e`다. 기존 패키지 구성, 고정 버전과 lockfile을 유지했다.

| 실행 명령 | 결과 |
|---|---|
| `pnpm verify:preflight` | 통과. 임시 복사본에서도 설치 전에 통과 |
| `pnpm install --frozen-lockfile --offline` | 임시 복사본에서 로컬 캐시로 설치 성공 |
| `pnpm test:harness` | 28개 통과. 실패·건너뜀·todo 0개 |
| `pnpm verify` | 버전 검사와 4개 패키지의 lint, typecheck, test, build 총 17개 명령 통과. 웹은 `build:web` 실행 |
| `git diff --check` | 통과 |

패키지 테스트 61개가 통과했다. protocol 40개, transfer-core 12개, API 6개, 클라이언트 3개다. 하네스 28개는 별도다. 클라이언트 테스트는 fetch를 모의한다.

### 회귀 검증

- **H-01** · [검증 러너](../scripts/verify.mjs)가 테스트마다 새 임시 디렉터리에서 JSON을 읽고 시작 시각, 집계, 개별 상태를 대조한 뒤 정리한다. 임시 복사본에서 `-t '^NO_MATCH_M0$'`와 단일 테스트 이름 필터를 각각 적용했다. Vitest는 40개 중 40개 또는 39개, Jest는 3개 중 3개 또는 2개를 건너뛰었다. 네 경우 모두 테스트 명령은 exit 0, `pnpm verify`는 exit 1이었다. [하네스](../scripts/verify.test.mjs)에서는 실행 0건, todo, 실패, JSON 누락·손상·집계 불일치, 이전 결과 복사 및 재사용도 거부했다.
- **M-01** · `pnpm dev:api`는 빌드 후 `pnpm --dir apps/api run start`와 같은 시작 스크립트를 사용한다. Node 내장 옵션으로 `apps/api/.env`를 읽는다. 임시 복사본에서 두 명령을 각각 세 번 실행해 `PORT`와 `CLIENT_ORIGINS`를 확인했다. 파일 설정은 6543, 셸 우선은 6544, 파일이 없으면 기본값 8081의 localhost Origin만 허용했다. 매번 임시 포트에서 세 Origin 모두 `GET /health`가 200이었고 허용 Origin에만 CORS 헤더가 있었다.
- **M-02** · 공식 사전 검사 명령은 `pnpm verify:preflight`다. `npm_execpath` 없이 `node scripts/verify.mjs --preflight`를 실행하면 정적 검사 후 공식 명령을 안내하며 exit 1로 끝난다. lockfile을 제외한 임시 복사본에서는 두 방식 모두 외부 검사 명령 0개, exit 1이었다.
- **L-01** · 표시용 이름에서 단독 surrogate, 줄·문단 구분자와 보이지 않는 문자만 있는 이름을 거부한다. 한글·분해형 자모, 결합 문자, 이모지 조합은 원문 그대로 허용한다. 저장 경로 검증 및 기기별 글꼴 표시는 검증 범위 밖이다.
- **L-02** · 사전 검사와 전체 보고서를 `preflight.json`, `full.json`으로 분리했다. 새 사전 검사에서 이전 전체 보고서가 무효화되는지 확인했다. CI 요약 셸을 로컬에서 실행해 skipped, cancelled, failure에서 성공 보고서가 출력되지 않고 success에서만 전체 결과가 출력됨을 확인했다. GitHub 호스팅 러너에서는 실행하지 않았다.
- **L-03** · [AGENTS.md](../AGENTS.md)에서 구현 전이라는 설명을 제거하고 이 문서를 현재 상태의 기준으로 지정했다.

검증 중 하네스가 메모리와 JSON의 결과 형식 차이를 잡아 테스트 수가 적용되지 않는 단계에 `null`을 기록하도록 고쳤다. 실제 API 확인에서는 초기화 로그 직후 포트 연결이 한 번 거부되어 소켓이 열릴 때까지 기다린 뒤 여섯 경우를 재검증했다.

## 초기 Bootstrap 검증 기록 (`2a11f8e`)

| 실행 명령 | 관찰 결과 |
|---|---|
| `node scripts/verify.mjs --preflight` | 시작 시 버전·패키지·lockfile 부재로 exit 1, 외부 명령 0개. 완성 후 lockfile을 제외한 임시 복사본에서도 exit 1 |
| `pnpm install`, `pnpm install --frozen-lockfile` | lockfile 생성 후 고정 설치 성공. 기존 node_modules 없는 임시 복사본에서도 성공 |
| `pnpm peers check`, `pnpm --dir apps/client exec expo install --check` | peer 충돌 없음, Expo 권장 버전 검사 통과 |
| `pnpm verify:preflight` | 완성된 workspace에서 통과. 임시 복사본에서 설치 전에도 통과하고 node_modules를 생성하지 않음. lockfile이 없으면 importer 누락으로 실패 |
| `pnpm test:harness` | 16개 통과, 실패·건너뜀 0개. 필수 대상·스크립트·테스트 누락과 우회 옵션 거부 포함 |
| `pnpm verify` | pnpm 버전 1개와 네 패키지별 lint, typecheck, test, build 총 17개 명령 통과. 클라이언트는 build:web으로 apps/client/dist 생성 |
| `pnpm audit deprecations` | exit 1. 전이 의존성 glob 3개 버전, inflight와 whatwg-encoding의 지원 종료 경고가 남음 |

### 초기 실행 관찰

1. 별도 터미널에서 `pnpm dev:api`와 `BROWSER=none pnpm dev:web`을 실행했다.
2. `curl -isS -H 'Origin: http://localhost:8081' http://localhost:3000/health`에서 HTTP 200, 해당 origin 허용 헤더, `{"status":"ok"}`를 확인했다.
3. `curl -fsS http://localhost:8081/`에서 HTML을 확인했다. Node fetch로 HTML과 해당 페이지가 참조한 Metro JS 번들 모두 HTTP 200을 확인한 뒤 두 서버를 종료했다. 브라우저 제어 도구에 연결할 수 없어 렌더링과 실제 버튼 클릭은 확인하지 못했다.

### 초기 수정과 CI

- pnpm이 차단한 설치 스크립트를 확인해 `@parcel/watcher@2.6.0`만 허용했다. 자동 선택된 Metro 설정을 RN과 같은 0.88.2로 맞췄다. 새 버전 대기 기간 예외는 두지 않았다.
- 첫 전체 검증은 NestJS ES 모듈 로딩 실패로 API 테스트 0개에서 중단됐다. API 테스트 명령에만 `--experimental-vm-modules`를 적용했다. Node의 실험적 기능 경고가 남는다.
- 새 복사본에서 pnpm이 preflight 실행 전에 자동 설치하는 것을 확인했다. `verifyDepsBeforeRun: false`로 명시적인 frozen 설치 단계를 분리하고 누락 실패를 다시 확인했다.
- 로컬 검증이 통과한 뒤 [CI](../.github/workflows/ci.yml)를 활성화했다. checkout v7, setup-node v7, pnpm/action-setup v6의 공식 action.yml에서 Node 24 런타임과 입력을 확인했다. 프로젝트 Node는 .node-version으로 설정한다. macOS 임시 복사본에서 CI 순서로 재검증했다. GitHub 호스팅 Ubuntu와 Windows는 실행하지 않았다.
