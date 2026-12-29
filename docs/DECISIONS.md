# Decisions

작성 기준: 2026-11-19. accepted는 프로젝트 방침이고, validated는 실제 검사 증거가 있을 때만 표시한다.

| ID | 상태 | 결정 / 이유 |
|---|---|---|
| ADR-001 | accepted | Expo 하나로 native+web. 플랫폼 API는 어댑터로 분리 |
| ADR-002 | accepted | pnpm workspace, client/api/protocol/transfer-core만 먼저 구성 |
| ADR-003 | accepted | 파일은 DataChannel, NestJS는 시그널링/권한. 기본 reliable ordered |
| ADR-004 | proposed default | 개발은 로컬 NestJS 단일 프로세스, 웹 Vercel. API 공개 배포는 M1 이후 결정 |
| ADR-005 | accepted | Cloudflare TURN 첫 후보. 관리형 비용/기능은 공개 시 재확인 |
| ADR-006 | revised | R1→최대3 receiver→지원 플랫폼 R2→Android background. 전체 플랫폼 R2를 첫 필수로 두지 않음 |
| ADR-007 | accepted | root AGENTS는 짧은 운영 규칙. spec/status/test 문서를 분리 |
| ADR-008 | revised | 코드 없는 CI 성공 금지. explicit target runner, frozen lock, 실제 앱 후 CI 활성화 |
| ADR-009 | accepted | 로컬 Codex 수정 루프+CI 독립 검증. 자동 복구 봇/자체 에이전트 런타임은 당장 만들지 않음 |
| ADR-010 | accepted | public repo 문서는 공개하되 미구현 계획과 관측 결과를 구분 |

## 앞선 패키지에서 고친 것

- Vercel WebSocket 지원 자체는 현재 맞다. Hobby 60초 설명은 현재 공식 300초 표와 맞지 않는다. 외부 공유 상태/라우팅이 필요한 점을 명시한다.
- `--if-present`와 workspace recursive skip에 의존한 CI를 제거한다.
- 앱이 없는데 CI 성공을 의미하는 설정 대신 비활성 템플릿을 제공한다.
- ACK의 '항상 디스크에 영구 저장' 표현을 storage commit 및 재시작 검증 계약으로 좁힌다.
- 앱 강제 종료 후 재개와 네트워크 재개를 분리한다.
- Expo 공식 Codex 플러그인 명령은 검증되었으며 선택 사항으로 유지한다.
- 모델에게 3회 수정하라고 지시한 것과 자동 실행 코드가 재시도를 강제하는 것은 다르다.

## 아직 실험해야 할 것

1. 선택한 Expo/RN/WebRTC 모듈 버전의 native build 호환성.
2. 모바일 source URI의 재접근/재선택과 partial write/export의 메모리 사용.
3. browser 저장 방식별 quota, final export, 재실행 보장 범위.
4. 공통 메시지 byte framing과 stale epoch/ACK 방어.
5. 공개 API 배포 시 무료 한도와 분산 상태 구현 부담.
6. TURN 실제 중계 비율·송신량 및 단기 credential 중지의 관측 지연.

## 변경 템플릿

### ADR-XXX: 제목

- 상태: proposed / accepted / superseded
- 문제와 제약:
- 비교한 선택:
- 결정과 근거:
- 구현·검증 증거:
- 감수하는 비용/제약:
- 대체한 결정:

가설을 실험 결과처럼 기록하지 않는다. 모든 문서에 같은 결정문을 복사하지 않고 이 문서 또는 해당 spec으로 연결한다.
