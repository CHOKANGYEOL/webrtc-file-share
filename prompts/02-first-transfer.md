# M1 — 웹 ↔ 웹 단일 파일

현재 AGENTS/STATUS와 PRD·TRANSFER_PROTOCOL·TEST_PLAN을 읽고 M1 한 단계만 구현해줘.

- 로컬 NestJS에서 임시 방, 추측하기 어려운 참가 토큰, 만료, 참가 승인, 대상 peer 권한을 구현한다.
- Expo Web에서 QR/링크 참가, 파일 선택, OFFER/ACCEPT, binary chunk 전송, bounded queues, 취소/실패/검증 중/완료 UI를 연결한다.
- reliable ordered DataChannel을 사용하고 수신 저장은 직렬화한다. 파일 내용은 NestJS로 보내지 않는다.
- FINISH는 완료가 아니다. 수신 측 저장/크기/hash 확인과 COMPLETE를 처리한다.
- protocol/transfer-core의 경계·오류 테스트와 Playwright 두 context의 실제 전송 테스트를 추가한다. 접근 가능한 환경에서만 실제 수행한다.
- TURN은 짧은 credential을 서버에서 발급한다. provider 연결이 아직 없으면 direct 검증을 완료하고 relay는 미검증으로 남긴다. 장기 키를 앱에 넣지 않는다.
- 전체 검증을 실행하고 상태 문서를 갱신한다.

실행 성공과 mock 성공을 구분해서 보고해줘. R1·1:N·background는 이 작업의 필수 완료 조건이 아니다.
