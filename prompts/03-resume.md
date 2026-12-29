# M3 — R1 네트워크 중단 후 재개

AGENTS/STATUS, TRANSFER_PROTOCOL, TEST_PLAN R-01/T-02/T-03/T-04를 기준으로 R1을 구현해줘.

조건: 앱/탭과 원본 파일 접근이 살아 있다. 프로세스 종료 후 재개는 별도 R2 단계다.

- transfer/recipient identity와 connection epoch, receiver committedOffset, receiver credit를 도입해줘.
- 저장이 실패한 바이트를 ACK에 포함하지 말고 stale ACK나 허용 범위 밖 offset을 거부해줘.
- transport를 다시 만들거나 재연결해도 이미 확인한 바이트를 처음부터 다시 보내지 않게 해줘.
- 10%, 50%, 90%에서 연결을 끊고 복구하는 테스트, 취소·해시 불일치 테스트를 작성해줘.
- 시그널링 WebSocket 재접속과 DataChannel 재개를 별개로 처리해줘.
- fake adapter 테스트 이후 가능한 실제 browser 전송으로 확인해줘.

pnpm verify와 관련 E2E를 실제로 수행하고, 재전송 시작 위치·해시·테스트 환경을 STATUS에 기록해줘. R2 저장소 보장을 아직 검증하지 않았다면 구현했다고 쓰지 마.
