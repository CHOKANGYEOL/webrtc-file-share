# Current status

갱신일: 2026-11-19

## 상태

**planning starter v2. 실제 앱은 아직 생성하지 않았다.**

## 준비한 것

- 공개 저장소용 요구사항·아키텍처·프로토콜 초안·개발 순서.
- root AGENTS, 단계별 Codex 프롬프트, 다른 코딩 도구용 연결 문구.
- 필수 workspace와 scripts가 없으면 실패하는 Node 검증 러너.
- 앱 생성 이후 활성화할 CI 템플릿.

## 현재 제품 기능

| 항목 | 상태 |
|---|---|
| Expo Web / native 앱 | 미생성 |
| NestJS API / 시그널링 | 미생성 |
| WebRTC 파일 전송 / R1 / 1:N | 미구현 |
| R2 / Android background | 미구현, 후속 단계 |
| Figma/Expo MCP 계정 연결 | 이 패키지에서 실행하지 않음 |
| 배포 / GitHub remote / PR / 스토어 | 실행하지 않음 |

## 검증 기록

검증 러너 자체 테스트 및 불완전 workspace의 실패 검사를 수행했다. 실제 Expo/NestJS 빌드·네트워크 전송 증거는 없다.

| 실행한 검사 | 관찰 결과 | 의미 |
|---|---|---|
| `node --test scripts/verify.test.mjs` | 16 pass / 0 fail / 0 skipped | 합성 workspace와 실제 작은 subprocess로 러너 자체 검증 |
| `node scripts/verify.mjs --preflight` | exit 1, 외부 명령 0개 | 앱·정확한 버전·lockfile 부재를 정상적으로 실패 처리 |
| Markdown 내부 링크·JSON·code fence 검사 | 통과 | 문서 패키지 구조 검사 |
| 활성 workflow 확인 | 없음 | CI는 .example이며 아직 배포/운영되지 않음 |

검증 환경은 Linux다. pnpm JS entry의 배열 인자 전달을 검사했지만 Windows 실환경을 실행한 것은 아니다. 보고서에 실제 파일 전송 성능/기기 결과를 추가하지 않았다.

## Next task

**M0: prompts/00-bootstrap.md.** 실제 앱 4개 package 생성, 호환 Node/pnpm 버전과 lockfile 고정, 의미 있는 tests/scripts를 만들고 pnpm verify 통과 후 CI 활성화.

## 남은 결정

공개 API 호스팅, 실제 Figma frame, native CNG/직접 관리, 목표 브라우저별 저장·재시작 능력, 초기 파일 크기/성능 한도.

## 작업 후 기록 템플릿

- 작업/commit:
- 구현한 동작:
- 실제 실행 명령과 결과:
- 실제 기기/OS/browser/네트워크 조건:
- 구현했지만 검증하지 않은 항목:
- 블로커와 시도한 해결:
- 다음 한 가지 작업:

이 템플릿에 계획을 성공 결과처럼 채우지 않는다. 민감한 로그와 credential은 복사하지 않는다.
