# WebRTC File Share

Expo 한 프로젝트로 iOS·Android·Web에서 파일을 주고받는 서비스를 개발합니다.

홈에서 로컬 API 상태를 확인하거나 **S1 연결 실험 열기**로 WebRTC 바이너리 검사를 시작할 수 있습니다. 같은 Wi-Fi에서 Galaxy Z Flip6와 Chrome이 새 세션 두 번 모두 양방향 256바이트를 정확히 주고받아 S1 종료 기준을 충족했습니다. iOS는 시뮬레이터에서 확인했고 실기기는 **NOT VERIFIED**입니다. 파일 전송은 구현 전입니다.

**S2 파일 실험 열기**에서는 10 MiB 또는 100 MiB 파일을 생성하고, 부분 읽기·쓰기, SHA-256 대조, 로컬 내보내기를 실행합니다.

[S1 실기기 절차](docs/S1_WEBRTC.md) · [S2 실행 절차와 실측](docs/S2_FILE_IO.md) · [검증 기록과 다음 작업](docs/STATUS.md)

## 시작하기

[.node-version](.node-version)의 Node.js 26.15.1과 [package.json](package.json)의 pnpm 12.29.0을 사용합니다. nvm을 쓴다면 `nvm use "$(cat .node-version)"`으로 설치된 Node 버전을 선택할 수 있습니다.

```bash
pnpm install --frozen-lockfile
pnpm dev:api
```

다른 터미널에서 저장소 루트로 이동해 `pnpm dev:web`을 실행합니다. [로컬 웹](http://localhost:8081)에서 **연결 확인**을 누르면 [GET /health](http://localhost:3000/health) 응답을 확인합니다. 기본 설정은 같은 컴퓨터에서 실행하는 경우를 가정합니다.

API 설정을 바꾸려면 [예제](.env.example)의 서버 항목만 `apps/api/.env`에 넣습니다. `pnpm dev:api`와 빌드 후 실행하는 `pnpm --dir apps/api run start` 모두 셸 환경변수, 해당 파일, 기본값 순으로 적용합니다. `CLIENT_ORIGINS`는 쉼표로 구분합니다. API 포트를 바꾸면 `apps/client/.env`의 `EXPO_PUBLIC_API_URL`도 맞춥니다.

### 실기기에서 API 연결 확인

1. 개발 컴퓨터와 휴대폰을 같은 신뢰할 수 있는 LAN에 연결합니다. 기존 API를 종료하고 저장소 루트에서 `API_HOST=0.0.0.0 pnpm dev:api`를 실행합니다. 이 설정은 모든 IPv4 인터페이스에서 요청을 받습니다.
2. `apps/client/.env`에 `EXPO_PUBLIC_API_URL=http://<개발 컴퓨터의 LAN IPv4 주소>:3000`을 설정한 뒤 Expo 앱을 새로고침합니다. 주소 변경이 반영되지 않으면 Metro를 재시작합니다.
3. 휴대폰 브라우저에서 같은 주소의 `/health`가 `{"status":"ok"}`를 반환하는지 확인하고 앱에서 **연결 확인**을 누릅니다.

테스트 후 API를 종료하고 `API_HOST`를 지정하지 않은 상태로 `pnpm dev:api`를 실행하면 기본값인 `127.0.0.1`로 돌아갑니다. 컴퓨터에서만 테스트할 때는 클라이언트 주소도 `http://localhost:3000`으로 되돌립니다.

## 제품 방향

- QR/링크로 접속하고 상대방 승인을 거쳐 파일을 보냅니다.
- WebRTC DataChannel을 사용하고 필요할 때 TURN을 경유합니다.
- 첫 베타의 차별화: 연결이 끊겼다가 복구됐을 때 전송 재개, 송신자 1명 → 수신자 최대 3명의 개별 진행 상태.
- 앱·탭 재실행 후 재개, Android 백그라운드는 검증을 통과한 다음 단계입니다.
- iOS의 무제한 백그라운드 WebRTC 전송을 약속하지 않습니다.

## 핵심 기술

| 역할 | 선택 |
|---|---|
| 클라이언트 | Expo + React Native + React Native Web + TypeScript |
| 백엔드 | NestJS 로컬 API, 시그널링은 이후 구현 |
| 공통 코드 | `@webrtc/protocol`, `@webrtc/transfer-core` |
| 테스트 | 공통 코드 Vitest, Expo jest-expo, NestJS Jest (웹 Playwright는 도입 전) |
| 인프라 | 웹 Vercel과 TURN Cloudflare를 검토 중이며 배포 전 |
| 개발 협업 | Codex + AGENTS.md + 선택적 Figma/Expo MCP + GitHub CI |

## 검증

```bash
pnpm verify:preflight
pnpm test:harness
pnpm verify
```

preflight는 도구 버전과 필수 검사 대상을 확인합니다. harness는 검사 러너 자체를 시험합니다. verify는 네 패키지의 lint, 타입 검사, 테스트와 빌드까지 실행합니다. 웹 출력은 `apps/client/dist`에 생성됩니다. [CI](.github/workflows/ci.yml)는 PR과 main push에서 같은 검사와 frozen 설치를 수행하도록 구성했습니다.

## 문서 소유권

| 질문 | 기준 문서 |
|---|---|
| 무엇을 만들고 어디까지 공개하나? | [PRD](docs/PRD.md) |
| 구성 요소의 책임은 무엇인가? | [Architecture](docs/ARCHITECTURE.md) |
| ACK·이어받기는 무엇을 보장하나? | [Transfer protocol](docs/TRANSFER_PROTOCOL.md) |
| 다음 작업과 현재 증거는 무엇인가? | [Status](docs/STATUS.md), [Roadmap](docs/ROADMAP.md) |
| 검증·피드백 루프는 어떻게 동작하나? | [Test plan](docs/TEST_PLAN.md), [AI workflow](docs/AI_WORKFLOW.md) |
| 어떤 가정을 바꿨나? | [Decisions](docs/DECISIONS.md), [Changelog](CHANGELOG.md) |
| 외부 제약의 근거는? | [공식 자료](docs/SOURCES.md) |

공개 문서에는 관측한 사실과 아직 구현하지 않은 목표를 구분합니다. 실제 제품이 생기면 README의 첫 부분을 데모·지원 범위·실행 방법으로 바꾸고 인계 설명은 docs로 옮깁니다.
