# 현재 상태

2026-12-29 · **M0 Bootstrap 로컬 검증 완료** · 다음 단계 [S1](ROADMAP.md)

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

## 검증 기록

| 실행 명령 | 관찰 결과 |
|---|---|
| `node scripts/verify.mjs --preflight` | 시작 시 버전·패키지·lockfile 부재로 exit 1, 외부 명령 0개. 완성 후 lockfile을 제외한 임시 복사본에서도 exit 1 |
| `pnpm install`, `pnpm install --frozen-lockfile` | lockfile 생성 후 고정 설치 성공. 기존 node_modules 없는 임시 복사본에서도 성공 |
| `pnpm peers check`, `pnpm --dir apps/client exec expo install --check` | peer 충돌 없음, Expo 권장 버전 검사 통과 |
| `pnpm verify:preflight` | 완성된 workspace에서 통과. 임시 복사본에서 설치 전에도 통과하고 node_modules를 생성하지 않음. lockfile이 없으면 importer 누락으로 실패 |
| `pnpm test:harness` | 16개 통과, 실패·건너뜀 0개. 필수 대상·스크립트·테스트 누락과 우회 옵션 거부 포함 |
| `pnpm verify` | pnpm 버전 1개와 네 패키지별 lint, typecheck, test, build 총 17개 명령 통과. 클라이언트는 build:web으로 apps/client/dist 생성 |
| `pnpm audit deprecations` | exit 1. 전이 의존성 glob 3개 버전, inflight와 whatwg-encoding의 지원 종료 경고가 남음 |

패키지 테스트 40개가 통과했다. protocol 23개, transfer-core 12개, 실제 임시 HTTP 포트에서 API 2개, fetch를 모의한 클라이언트 3개다. 하네스 16개는 별도다.

## 실행 관찰

1. 별도 터미널에서 `pnpm dev:api`와 `BROWSER=none pnpm dev:web`을 실행했다.
2. `curl -isS -H 'Origin: http://localhost:8081' http://localhost:3000/health`에서 HTTP 200, 해당 origin 허용 헤더, `{"status":"ok"}`를 확인했다.
3. `curl -fsS http://localhost:8081/`에서 HTML을 확인했다. Node fetch로 HTML과 해당 페이지가 참조한 Metro JS 번들 모두 HTTP 200을 확인한 뒤 두 서버를 종료했다. 브라우저 제어 도구에 연결할 수 없어 렌더링과 실제 버튼 클릭은 확인하지 못했다.

## 수정한 실패와 CI

- pnpm이 차단한 설치 스크립트를 확인해 `@parcel/watcher@2.6.0`만 허용했다. 자동 선택된 Metro 설정을 RN과 같은 0.88.2로 맞췄다. 새 버전 대기 기간 예외는 두지 않았다.
- 첫 전체 검증은 NestJS ES 모듈 로딩 실패로 API 테스트 0개에서 중단됐다. API 테스트 명령에만 `--experimental-vm-modules`를 적용했다. Node의 실험적 기능 경고가 남는다.
- 새 복사본에서 pnpm이 preflight 실행 전에 자동 설치하는 것을 확인했다. `verifyDepsBeforeRun: false`로 명시적인 frozen 설치 단계를 분리하고 누락 실패를 다시 확인했다.
- 로컬 검증이 통과한 뒤 [CI](../.github/workflows/ci.yml)를 활성화했다. checkout v7, setup-node v7, pnpm/action-setup v6의 공식 action.yml에서 Node 24 런타임과 입력을 확인했다. 프로젝트 Node는 .node-version으로 설정한다. macOS 임시 복사본에서 CI 순서로 재검증했다. GitHub 호스팅 Ubuntu와 Windows는 실행하지 않았다.

## 다음 작업

[S1 네이티브 연결 실험](../prompts/01-capabilities.md)부터 진행한다. Expo 개발 빌드와 react-native-webrtc의 호환성을 확인하고 Android 실기기와 Web 사이에서 reliable ordered DataChannel로 바이너리를 왕복한다. 현재 API는 127.0.0.1에만 바인딩하므로 실기기 접근 주소와 허용 범위는 별도로 구성해야 한다. 가능하면 iOS 개발 빌드도 확인한다.
