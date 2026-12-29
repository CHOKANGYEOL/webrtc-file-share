# 현재 상태

2026-12-29 · **M0 로컬 종료 기준 충족** · 독립 리뷰 6건 해결 확인 · [S1](ROADMAP.md)은 시작 전

초기 `main`은 계획 문서와 검증 하네스만 있는 `5f472ec`였고 작업 트리는 깨끗했다. M0는 로컬 `feat/m0-bootstrap`에서 진행했다. 원격 push, 병합, 배포는 하지 않았다.

## 실행 가능한 범위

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

## 다음 작업 · S1 네이티브 연결 실험

[S1/S2 실험 지침](../prompts/01-capabilities.md) 중 S1만 진행한다. **종료 기준은 Android 실기기와 Web 사이에서 reliable ordered DataChannel로 바이너리를 왕복하고 원본과 수신 바이트가 일치하는 것이다.**

1. 단일 Expo 앱에서 개발 빌드, config plugin, `react-native-webrtc`의 호환성과 네이티브 프로젝트 재생성을 확인한다. Web과 native의 RTC 구현은 어댑터로 분리한다.
2. 최소 실험 화면에서 연결에 필요한 SDP·ICE를 교환한다. 현재 API는 `127.0.0.1`에만 바인딩된다. 실기기가 API에 접근해야 한다면 테스트 네트워크에서 사용할 주소와 허용 범위를 정한다. 바이너리는 DataChannel로만 보낸다.
3. 카메라·마이크 권한 요청 없이 양방향 전송을 확인한다. 기기·OS·브라우저·패키지 버전, 실행 명령, 송수신 크기와 비교 결과를 기록한다. 가능한 경우 iOS 개발 빌드도 확인하고, 막히면 오류와 시도한 대안을 기록한다.

100 MiB 파일 부분 읽기·쓰기, 해시, 내보내기와 메모리 측정은 S2에 둔다. 방·승인과 실제 단일 파일 전송은 M1 범위다.
