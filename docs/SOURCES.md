# 공식 자료와 확인 범위

확인일: **2026-11-19, Asia/Seoul**. 버전·호스팅·요금은 구현/배포 때 재확인한다. 이 자료는 문서 확인이며 실제 계정 연결·앱 실행 증거는 아니다.

| ID | 자료 | 이 패키지에 반영한 사실 |
|---|---|---|
| S1 | [Vercel WebSocket GA](https://vercel.com/changelog/websocket-support-is-now-generally-available) | 2026-10-20 GA. 지원 자체를 부정하지 않음 |
| S2 | [Vercel WS 운영](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections) | duration, 인스턴스 배정, 외부 공유 상태/pubsub. KB에 beta 표기가 남아 있으면 GA 여부는 더 최신 changelog로 판단 |
| S3 | [Expo monorepo](https://docs.expo.dev/guides/monorepos/) | workspace 지원, 현재 Metro 구성을 기준으로 설정 |
| S4 | [Expo Codex](https://docs.expo.dev/agents/codex/) | 공식 Expo plugin 설치·인증 명령 |
| S5 | [RN WebRTC / Expo](https://react-native-webrtc.github.io/handbook/guides/extra-steps/expo.html) | Expo Go 제약, native development build |
| S6 | [Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/) | FileHandle 부분 읽기/쓰기, 같은 handle의 async 작업 직렬화 |
| S7 | [Apple background transfers](https://developer.apple.com/documentation/foundation/downloading-files-in-the-background) | background URLSession은 HTTP/HTTPS. DataChannel을 그대로 위임할 수 없음 |
| S8 | [Android FGS timeouts](https://developer.android.com/develop/background-work/services/fgs/timeout) | Android dataSync FGS 시간 제한. 무제한 background 보장 아님 |
| S9 | [MDN OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) | 브라우저 origin 저장소와 quota/삭제 제약 |
| S10 | [MDN digest](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest) | Web Crypto digest streaming 미지원 |
| S11 | [OpenAI AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) | 경로별 지침, 문서 크기/범위, concise rules |
| S12 | [OpenAI MCP](https://learn.chatgpt.com/docs/extend/mcp) | server 설정·인증, 로컬 연결 상태 확인 |
| S13 | [pnpm run](https://pnpm.io/cli/run) | recursive skip/if-present 동작 |
| S14 | [pnpm install](https://pnpm.io/cli/install) | frozen lock 검증 |
| S15 | [Cloudflare pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) | SFU/TURN 합산 월 첫 1,000 GB 무료, 이후 egress $0.05/GB. 현시점 정책 |
| S16 | [Cloudflare TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/) | 사용량/credential 수명 및 관측 지연 |
| S17 | [Cloudflare TURN migration](https://developers.cloudflare.com/realtime/turn/replacing-existing/) | customIdentifier와 adaptive sampling을 고려한 사용량 해석 |
| S18 | [Claude instructions](https://code.claude.com/docs/en/memory) | AGENTS 지원과 CLAUDE import 적용 여부 확인 |
| S19 | [Cursor rules](https://cursor.com/docs/context/rules) | AGENTS 지원, 별도 project rules 선택 |
| S20 | [Copilot instructions](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) | repository instructions 파일과 기능별 적용 범위 |
| S21 | [WebRTC spec](https://www.w3.org/TR/webrtc/) | DataChannel 동작·순서·신뢰성·buffered amount |
| S22 | [GitHub checkout](https://github.com/actions/checkout), [setup-node](https://github.com/actions/setup-node), [pnpm setup](https://github.com/pnpm/action-setup) | CI 템플릿 action 참조. 활성화 시 다시 검증 |

수용 기준·MVP 순서·테스트 시나리오·최대 3 receiver 선택은 이 프로젝트를 위한 설계 판단이다. 외부 문서가 우리 구현의 성공을 보장한다는 뜻이 아니다.
