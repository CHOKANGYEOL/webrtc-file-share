# 개발 에이전트 운영

## 가장 작은 구성

**Codex + 짧은 AGENTS.md + 기능 계약 + pnpm verify + GitHub PR CI**로 시작한다. Figma MCP는 디자인이 있을 때, Expo plugin은 반복 작업에 도움이 될 때 추가한다. 별도 에이전트 서버나 자동수정 봇은 초기 요구사항이 아니다.

## 무엇이 어디에 있나

| 위치 | 기록할 내용 |
|---|---|
| 전역 개인 설정 | 응답 언어·작업 보고 방식 등 프로젝트와 무관한 선호 |
| root AGENTS.md | 지속 규칙·경계·문서 탐색·검증 명령 |
| docs/PRD.md | 무엇을 구현할지와 수용 기준 |
| docs/STATUS.md | 실제 현재 상태·검증 결과·정확한 다음 작업 |
| docs/DECISIONS.md | 선택과 변경 이유 |
| prompts/*.md | 이번 작업 하나의 범위와 완료 기준 |
| tool별 파일 | 공통 규칙을 가리키는 짧은 연결 문구 |

개인 소개, 전체 채팅 로그, 매번 후속 질문을 출력하라는 대화 스타일은 저장소의 기술 규칙에 복제하지 않는다. 제품 요구사항과 작업 완료에 직접 도움이 되는 내용만 둔다.

## 피드백 루프

```mermaid
flowchart TD
  Task["한 가지 작업 + 수용 기준"] --> Edit["Codex 구현"]
  Edit --> Checks["타깃 테스트 / pnpm verify"]
  Checks -->|통과| Record["STATUS와 검증 증거"]
  Checks -->|실패| Diagnose["오류와 변경 영향 분석"]
  Diagnose -->|수정 가능| Edit
  Diagnose -->|같은 오류 3회 미해결| Stop["원인 / 시도 / 다음 실험 기록"]
  Record --> CI["PR CI 독립 검증"]
```

- AGENTS의 3회 제한은 작업 운영 규칙이다. 모델 실행 횟수를 강제하는 오케스트레이터가 아니다.
- scripts/verify.mjs는 검사를 실행하고 종료 코드/요약을 남긴다. 코드를 수정하거나 모델을 호출하지 않는다.
- GitHub Actions는 CI 검증을 한다. 테스트를 고치는 주체는 Codex 작업이다.
- CI 통과와 사용자의 merge/release 결정은 별도다.
- 환경 문제와 코드 실패를 구분한다. 없는 iOS 기기를 가진 것처럼 테스트 결과를 쓰지 않는다.

## 실제 강제하는 것과 안내하는 것

| 항목 | 수단 | 한계 |
|---|---|---|
| 누락된 workspace/script를 실패 처리 | 검증 러너 | 모든 임의 script 의미를 판정하지 않음 |
| 테스트 실행·실패 종료 | 러너 + 실제 test runner | 테스트 내용의 품질은 리뷰 필요 |
| 의존성 고정 | exact versions + frozen lock CI | 최초 호환성 선택은 실제 설치로 확인 |
| 실패 후 수정 | Codex 지침 | 자동수정 서비스는 미구현 |
| 변경 범위·권한 | 요청 + 런타임 권한 + PR 보호 | AGENTS 문구 자체는 보안 샌드박스가 아님 |
| merge 금지 | GitHub 보호 설정/사용자 절차 | 문서만으로 GitHub 정책이 적용되지는 않음 |

## 다른 도구를 쓸 때

같은 규칙을 도구마다 길게 복제하지 않는다.

- Codex: root AGENTS.md, 관련 경로 지침, STATUS. 로컬 도구 연결 상태는 로컬에서 확인한다.
- Cursor: 현재 공식 문서상 AGENTS.md를 지원한다. 실제 적용을 확인하고 별도 규칙이 필요할 때만 `.cursor/rules`를 추가한다.
- Claude Code: 현재 공식 문서의 AGENTS.md 지원과 사용자 설정을 확인한다. 직접 읽는 환경이면 중복 파일이 필요 없다. 미지원 환경용 import 예시는 templates에 있다.
- Copilot: `.github/copilot-instructions.md`에서 공통 규칙과 명령을 짧게 연결한다. 기능별 instructions 지원 범위는 실제 사용 환경에서 확인한다.

`templates/other-agent-instructions.md`는 어느 도구든 직접 붙여 넣을 수 있다. 특정 설정 파일의 존재가 자동으로 모든 문서를 로드한다는 뜻은 아니다. 첫 작업에서 읽은 규칙과 실제 실행할 명령을 확인하게 한다.

## PR와 포트폴리오

PR에는 문제, 변경 후 동작, 실행한 검증, 남은 제약을 쓴다. 공개 docs에는 테스트 파일·재현 명령·실측 결과를 연결한다.

적절한 표현: 'Codex·Figma MCP 연동, 저장소 지침, 검증 스크립트, CI 및 실패 수정 흐름을 구성했다.'

직접 만들지 않았다면 'MCP 서버 자체 개발', '에이전트 런타임 개발', '완전 자율 복구'라고 쓰지 않는다. 개발 도구보다 파일 전송·복구·메모리·플랫폼 제약을 실제로 해결한 근거를 함께 보여준다.
