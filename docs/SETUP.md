# 초기 설정 — 개발자와 Codex의 역할

현재 저장소의 실행 방법은 [README](../README.md)와 [검증 기록](STATUS.md)을 따릅니다. 1~3절은 초기 starter에서 M0를 구성할 때의 참고 자료입니다. 기존 앱에 생성 명령을 다시 실행하지 않습니다.

## 1. 패키지를 놓을 위치

새 프로젝트라면 빈 로컬 `webrtc-file-share` 폴더에 ZIP 내용을 풉니다. **기존 저장소가 있다면 바로 덮어쓰지 말고 diff를 비교해 필요한 변경만 합칩니다.** 이 ZIP은 package.json과 AGENTS.md도 포함합니다.

코덱스에서 이 로컬 폴더를 연 다음 `prompts/00-bootstrap.md`를 전달합니다. ChatGPT 프로젝트의 대화가 자동으로 로컬 Codex의 모든 context에 동기화됐다고 가정하지 않습니다. 이 패키지의 문서가 인계 내용입니다.

GitHub Public 저장소 생성·remote 설정은 원할 때 진행합니다. 로컬 구현에 GitHub MCP나 공개 배포가 필요한 것은 아닙니다. 이미 저장소가 있다면 `.git`과 기존 remote를 보존합니다. README·AGENTS·기술 docs는 공개하고 개인 대화/비밀키는 제외합니다.

## 2. Codex가 처음 해야 할 일

1. 로컬 OS·Git 상태·Node·pnpm·Codex 버전을 확인한다. 설치된 호환 도구를 우선 재사용한다.
2. 현재 Expo/NestJS 공식 문서와 템플릿의 호환 버전을 확인한다. Expo SDK, React, RN을 임의의 최신 조합으로 맞추지 않는다.
3. Node 정확한 버전을 `.node-version`, pnpm 정확한 버전을 root `packageManager`에 기록한다. M0에서 고정한 값을 사용한다.
4. 아래 네 package를 생성한다. 생성 도구가 비어 있지 않은 폴더를 덮어쓰면 안 된다. 필요하면 임시 폴더에 생성 후 merge한다.
5. 타입·lint·테스트·build 스크립트, 실제 테스트, `pnpm-lock.yaml`을 만든다.
6. `pnpm verify:preflight`, `pnpm test:harness`, `pnpm verify`를 실행한다.
7. 검증을 통과하면 `templates/ci.yml.example`을 `.github/workflows/ci.yml`로 활성화한다. action ref 및 runner 호환성도 확인한다.
8. 웹/API를 실제 실행하고 STATUS에 명령과 관찰 결과를 남긴다. 실기기 검증은 S1/S2에 별도 기록한다.

| 경로 | name | 필수 검사 script |
|---|---|---|
| packages/protocol | @webrtc/protocol | lint, typecheck, test, build |
| packages/transfer-core | @webrtc/transfer-core | lint, typecheck, test, build |
| apps/api | @webrtc/api | lint, typecheck, test, build |
| apps/client | @webrtc/client | lint, typecheck, test, build:web |

저장소 루트에서 사전 검사는 `pnpm verify:preflight`, 전체 검사는 `pnpm verify`로 실행한다. pnpm이 설정한 `npm_execpath`로 실제 실행 파일을 찾는다. `node scripts/verify.mjs --preflight`를 직접 실행해도 필수 파일·스크립트·테스트 누락 검사는 수행한다. 유효한 pnpm 진입점이 없으면 버전 검사에서 공식 명령을 안내하고 실패한다. 셸이나 PATH의 래퍼로 우회하지 않는다.

root dev 명령은 실제 생성한 앱 scripts에 맞춰 Codex가 추가한다. 생성 전부터 `pnpm dev:client`가 동작한다고 표시하지 않는다.

## 3. 템플릿 생성의 참고 명령

아래는 현재 CLI 확인 후 사용할 참고 형식이다. **정확한 버전/생성 위치/기존 파일을 확인한 뒤 실행한다.** 초기 한 번 템플릿을 선택하고 결과와 lockfile을 커밋한다. 이후 매 작업마다 latest로 다시 생성하지 않는다.

```bash
pnpm create expo-app apps/client
pnpm dlx @nestjs/cli new apps/api --package-manager pnpm --skip-git
```

Nest CLI가 경로형 project name을 처리하는 방식과 현재 help를 먼저 확인한다. Expo가 생성하는 AGENTS.md/tsconfig/Metro 설정은 읽고 프로젝트 규칙과 합친다. 예전 모노레포용 Metro hack을 습관적으로 추가하지 않는다. 이 명령들이 이 환경에서 실행됐다는 뜻은 아니다.

## 4. 최소 연결

로컬 Codex가 이미 설치되어 있다면 프로젝트를 열어 바로 시작할 수 있다. 프로젝트 파일 수정/테스트에는 MCP가 필수는 아니다.

Figma 디자인이 있을 때:

```bash
codex mcp add figma --url https://mcp.figma.com/mcp
codex mcp login figma
codex mcp list
```

프레임 URL과 조회 성공을 확인하고 `docs/DESIGN.md`에 기록한다. 계정 인증은 사용자의 화면에서 완료하며 토큰을 채팅이나 저장소에 복사하지 않는다.

Expo plugin은 선택 사항이다. 2026-11-19 공식 문서에서 아래 명령을 확인했다. 사용 중인 CLI/계정에서 제공되는지 확인하고 설정을 추가한다.

```bash
codex plugin add expo@openai-curated
codex mcp login expo
```

OpenAI 설정 설명이 자주 필요하면 선택적으로:

```bash
codex mcp add openaiDeveloperDocs --url https://developers.openai.com/mcp
```

GitHub는 먼저 일반 git/gh workflow로 충분하다. 여러 MCP/Skills/Hooks를 한 번에 설치하지 않는다. `templates/codex-config.toml.example`은 인증값이 없는 참고 자료이며 기존 사용자 설정을 덮어쓰는 용도가 아니다.

## 5. Web와 native

- Web 정적 출력: 생성 프로젝트에서 `expo export --platform web`, 빌드 디렉터리는 실제 결과를 확인한다. deep link/QR 경로 재접속도 테스트한다.
- Native WebRTC: `react-native-webrtc`는 Expo Go만으로 실행되지 않는다. expo-dev-client/config plugin과 SDK 호환성을 검증한 개발 빌드를 만든다.
- Android: Android Studio 또는 사용자가 선택한 빌드 경로. 실제 기기와 PC가 서로 도달할 수 있는 주소를 사용한다.
- iOS 로컬 native build에는 macOS/Xcode가 필요하다. 사용 가능한 대체 빌드 서비스는 그때 선택하며 비용/계정 작업은 자동 실행하지 않는다.
- 플랫폼 디렉터리를 ignore할지는 CNG/config plugin으로 재생성할지, native 소스를 Git으로 관리할지 결정한 뒤 정한다. 네이티브 수정을 숨겨서 잃어버리지 않는다.

## 6. 공개 배포 전

아직 API 배포 계정을 만들 필요는 없다. 개발 중에는 로컬 NestJS로 핵심 기능을 완성한다. M1 이후 운영 단순성을 우선하면 상시 한 프로세스, 월 0원 서버리스 우선이면 Vercel+공유 상태 또는 외부 realtime을 비교한다. Vercel은 WebSocket을 지원하지만 단일 메모리 방 구조를 그대로 올릴 수 있다는 뜻은 아니다.

TURN/스토어/도메인 비용은 실제 사용과 출시 시점에 결정한다. 무료 한도와 사용조건을 docs/SOURCES.md의 공식 자료로 다시 확인한다.
