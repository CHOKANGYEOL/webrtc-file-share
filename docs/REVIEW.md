# v2 설계 검토 결과

## 추천

하나의 Expo client, NestJS, 두 공통 패키지는 유지한다. 앱을 만들어 검증할 수 있는 최소 하네스를 먼저 붙이고, native RTC/파일 I/O 실험 후 단일 전송→R1→1:N으로 진행한다. 공개 API 배포와 R2/background는 별도 단계다.

## 유지하는 선택

Expo Web 코드 공유, NestJS 제어 경로와 WebRTC 데이터 경로 분리, Cloudflare 관리형 TURN, public 기술 docs, Figma 레퍼런스, 로컬 Codex+PR CI.

## 바꾼 이유

| 이전 위험 | v2 선택 | 효과 |
|---|---|---|
| 전체 기능/모든 플랫폼을 처음부터 약속 | capability 실험과 단계별 지원표 | 막히는 제약을 초기에 발견 |
| Vercel 단일 메모리 방 전제 | local 우선, 공개 호스팅 ADR | 분산 문제와 전송 기능 분리 |
| 모든 resume를 하나로 취급 | R1/R2/lifecycle 구분 | 실행 가능한 출시 범위 |
| ACK를 무조건 영속 보장으로 표현 | adapter commit + 복구 검증 | 잘못된 성공·부분파일 손상 방지 |
| 전체파일 해시/수신 async 순서 위험 | incremental hash, 직렬 write queue | 메모리와 무결성 |
| 없음/skip CI가 초록색 | explicit targets, strict lock, inactive template | 검증 증거 신뢰 |
| 문서마다 모든 규칙 복제 | AGENTS/spec/status 분리 | 새로운 대화에서도 변경을 추적 |
| 3회 규칙을 자동 복구로 과장 | agent 지침과 runner 역할 분리 | 하네스 경험을 정확히 설명 |

## 기술적 강점으로 남길 증거

1 GiB 전송의 플랫폼/메모리/해시, 50% 단절 재개 시작 offset, 3 receiver 실패 격리, 실제 foreground/background 테스트, 검증 스크립트의 실패 사례, 문제 해결 ADR을 남긴다. 아직 결과를 얻지 않았으므로 README에 성능 수치를 만들지 않는다.
