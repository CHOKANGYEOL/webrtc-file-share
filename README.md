# WebRTC File Share — Codex Starter v2

Expo 한 프로젝트로 iOS·Android·Web을 개발하는 파일 공유 사이드 프로젝트의 **개발 인계 패키지**입니다. Public GitHub 포트폴리오를 목표로 합니다.

**현재 상태: 앱 미생성.** 이 패키지에는 설계·작업 지침·검증 러너가 있습니다. 실행 가능한 파일 공유 앱, 실제 전송 성공, MCP 연결 완료, CI 운영을 의미하지 않습니다.

## 시작하기

1. [초기 설정](docs/SETUP.md)을 읽습니다.
2. Codex에서 이 폴더를 열고 [첫 작업 프롬프트](prompts/00-bootstrap.md)를 전달합니다.
3. 환경 구축 다음에는 [네이티브·파일 I/O 검증](prompts/01-capabilities.md)을 진행합니다.
4. 이후 작업은 [현재 상태](docs/STATUS.md)와 [개발 순서](docs/ROADMAP.md)에서 이어갑니다.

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
| 백엔드 | NestJS, 초기 로컬 단일 프로세스 시그널링 |
| 공통 코드 | `@webrtc/protocol`, `@webrtc/transfer-core` |
| 테스트 | 공통 코드 Vitest, Expo jest-expo, NestJS Jest, 웹 Playwright |
| 인프라 | 웹 Vercel, TURN Cloudflare; API 공개 배포는 별도 결정 |
| 개발 협업 | Codex + AGENTS.md + 선택적 Figma/Expo MCP + GitHub CI |

## 검증 상태를 정확히 읽기

```bash
node --test scripts/verify.test.mjs
node scripts/verify.mjs --preflight
```

첫 명령은 **검증 러너 자체 테스트**입니다. 두 번째 명령은 앱·버전·lockfile이 아직 없으므로 실패하는 것이 정상입니다. 앱을 만든 뒤 `pnpm verify`가 필수 패키지의 실제 검사를 수행해야 합니다. 러너 테스트 통과를 제품 테스트 통과로 표시하지 않습니다.

CI 예시는 `templates/ci.yml.example`에 있으며 아직 활성화되지 않았습니다.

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
