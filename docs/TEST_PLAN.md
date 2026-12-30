# 검증 계획

## 명령 계약

M0부터 다음 명령으로 검증한다. 실제 수행 결과와 미검증 범위는 [STATUS](STATUS.md)에 기록한다.

- `pnpm verify:preflight`: 정확한 도구 버전·lock·4개 패키지·필수 scripts·테스트 파일 존재를 검사한다.
- `pnpm test:harness`: 검증 러너의 실패/실행 경로를 시험한다.
- `pnpm verify`: preflight 이후 config/verify-targets.json의 패키지별 lint/typecheck/test/build를 실제 실행한다. client build는 build:web이다.

`--if-present`, `passWithNoTests`, 단순 echo 대체를 허용하지 않는다. recursive command는 script 없는 일부 패키지를 생략할 수 있어 필수 대상을 명시적으로 실행한다. lockfile 없거나 불일치하면 CI가 `--frozen-lockfile`로 실패해야 한다.

`pnpm verify`는 패키지마다 새 임시 경로에 Jest 또는 Vitest JSON을 요청한다. 종료 코드 0, 이번 실행의 시작 시각, 1개 이상의 테스트, 집계와 개별 결과의 전체 통과를 모두 확인한다. skip·pending·todo, 누락·파싱 실패·이전 결과는 검증을 중단한다. 하네스는 별도 `node --test` 명령으로 실행한다. 테스트 내용의 적절성은 리뷰에서 확인하며 측정이 없는 성능·기기 주장은 금지한다.

사전 검사와 전체 검사 보고서는 각각 `.artifacts/validation/preflight.json`과 `.artifacts/validation/full.json`에 기록한다. 새 검사 시작 시 이전 전체 결과를 무효화한다. CI는 이번 전체 검사 단계가 성공한 경우에만 해당 보고서를 출력한다.

## 영역별 도구

| 대상 | 도구 | 집중할 내용 |
|---|---|---|
| protocol | Vitest | 스키마/버전/크기/offset/ID 유효성 |
| transfer-core | Vitest + fake transport/storage | 저장/재개/취소/window/recipient 독립 |
| Expo UI | jest-expo + React Native Testing Library | 승인/진행/오류/복귀 상태와 사용자 행동 |
| NestJS | Jest + 필요시 Supertest | 방 만료·토큰·권한·SDP/ICE 대상 검사 |
| Expo Web | Playwright | 두 브라우저 context의 실제 WebRTC 전송 |
| Native | 실제 기기 검증 | URI·저장·내보내기·메모리·lifecycle |

프레임워크 수를 억지로 하나로 맞추거나 필요 없는 테스트를 늘리지 않는다. API는 Nest 기본 Jest, Expo는 공식 jest-expo 경로, 순수 TS는 Vitest로 시작한다. browser E2E를 붙이기 전까지 CI가 E2E를 검증했다고 표시하지 않는다.

## 핵심 시나리오

| ID | 상황 | 기대 결과 |
|---|---|---|
| P-01 | 음수/NaN/큰 offset, 잘린 헤더, 알 수 없는 version | 처리 전 거부, 파일/세션 오염 없음 |
| T-01 | 0 byte, 청크 경계 ±1 | 정해진 파일 정책과 크기/해시 일치 |
| T-02 | 저장 실패 후 ACK | 쓰기 실패 영역은 ACK에 포함하지 않음 |
| T-03 | 느린 저장 | receiver queue/window가 상한을 지킴 |
| T-04 | stale epoch ACK | 최신 재개 offset에 영향 없음 |
| R-01 | 10/50/90% 연결 중단 | R1 offset 재개·해시 일치 |
| R-02 | 이름/크기 같지만 내용 다른 source | 재개 거부 |
| R-03 | checkpoint가 partial file보다 앞섬 | 검증된 경계 rollback 또는 재시작 |
| R-04 | 방 만료 후 새 페어링 | 검증된 transfer 권한/identity로만 R2 재개 |
| F-01 | 3 receiver 중 1명 취소 | 나머지 두 명 계속 |
| F-02 | 1명 느린 디스크 | 다른 receiver 진행 유지·전체 메모리 상한 |
| E-01 | FINISH 후 해시 불일치 | 완료로 표시하지 않음 |
| E-02 | 시그널링 단절/재접속 | 열린 DataChannel을 불필요하게 닫지 않음 |
| N-01 | Android/iOS 앱 전환·복귀 | 지원 capability에 맞게 지속 또는 안전한 재개 |

ordered reliable 채널은 정상 연결의 패킷 순서·재전송을 제공한다. fake transport는 실제로 일어나는 disconnect, stale control message, 저장 실패와 손상 입력을 우선 시험한다. 정상 채널에서 손실된 DATA를 앱 자체 재전송으로 회복하는 테스트가 핵심이 되지 않게 한다.

## 단계별 gate

- Bootstrap: schema의 잘못된 입력 거부, 전송 byte budget 경계, health route, 기본 화면의 사용자 행동 등 작은 실제 계약을 검증한다. assert true 테스트로 대체하지 않는다.
- S1: [실기기 절차](S1_WEBRTC.md)에 따라 Android 실기기와 Web 사이의 reliable ordered DataChannel에서 양쪽 수신 256바이트를 각각 전부 비교한다. 카메라·마이크 미요청과 양쪽 종료를 확인하고 새 SDP·ICE로 다시 연결해 종료 주체를 바꿔 반복한다. iOS 실기기는 추가 검사로 두고 시뮬레이터 기록과 구분한다. [실행 결과](STATUS.md)를 참고한다.
- M1: web direct 전송 E2E. `iceTransportPolicy: relay` 테스트는 실제 선택된 relay candidate를 확인한 경우만 성공이라고 기록한다.
- R1/F1: fake adapter의 결정적 테스트 + 브라우저 전송 실험.
- R2: 저장된 파일과 checkpoint를 프로세스 재시작 후 검증. 지원 브라우저/기기 표 필수.
- Background: emulator/mock 통과만으로 출시하지 않는다. 실기기 잠금·앱 전환·timeout·취소를 기록한다.

외부 TURN 테스트에는 credential/비용이 필요할 수 있다. 기본 PR CI는 deterministic 테스트와 local direct E2E, TURN 실험은 명시적으로 준비한 별도 환경에서 실행한다. skip은 skip이라고 보고하며 green에 포함시키지 않는다.

### S1 회귀 검사

[세션 테스트](../apps/client/test/session.test.ts)에서 ICE 수집 완료 후 늦게 도착한 후보가 최신 SDP에 한 번만 반영되는지 검사한다. 후보가 없으면 기존 20초 안에 실패하고, 대기 중 종료하면 타이머와 리스너가 남지 않아야 한다.

실기기 재검증에서는 다음 증거를 회차별로 대조한다. [실행 기록](STATUS.md)에는 신호 원문이나 기기 주소를 남기지 않는다.

- **연결과 데이터** · 두 화면의 수신 일치 판정을 각각 확인하고 Chrome의 채널 옵션, 선택된 ICE 후보 쌍과 `getStats()`의 `bytesSent`·`bytesReceived`를 대조한다. 통계만으로 바이트 일치를 판정할 수 없다.
- **권한** · APK와 설치 패키지의 권한 선언, 실행 중 요청 화면, 전후 카메라·마이크 AppOps 기록을 구분한다. 재설치 시 기존 로컬 네트워크 권한이 유지될 수 있다.
- **정리와 재연결** · 양쪽 종료 상태와 Android 앱 프로세스의 피어별 `close()`·`dispose()`를 대조한다. 다시 시작하면 송수신 값이 초기화되고 새 피어와 ICE 자격 정보로 연결되는지 확인한다.

## 성능 기록 형식

날짜, commit, 기기/OS/browser, 직접/중계 경로, 파일 크기, elapsed, 처리량, 메모리 관측 도구/peak, 해시, 복구 offset, 재전송 바이트, 수신자 수를 남긴다. JS heap만 측정했다면 전체 native RSS 측정처럼 설명하지 않는다. 같은 파일을 두 번 읽는 해시 비용도 포함 여부를 표시한다.
