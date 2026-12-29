# M4 — 최대 3 receiver

현재 AGENTS/STATUS와 PRD·TRANSFER_PROTOCOL을 읽어줘. 기존 단일 전송/R1을 유지하면서 송신자 1명 + 수신자 최대 3명의 전송을 구현해줘.

- receiver별 PeerConnection/DataChannel/ACK/재개 offset/취소/오류 상태를 분리한다.
- source read 위치 경쟁과 전체 메모리 한도를 해결한다. 가장 느린 receiver가 모두의 payload queue를 붙잡지 않도록 한다.
- 1명 취소·1명 느린 디스크·1명 재연결 상황에서 다른 receiver가 독립적으로 완료하는지 시험한다.
- sender upload와 TURN 사용량이 receiver 수에 따라 늘어남을 측정하고 수신자별 UI를 만든다.
- 네트워크 multicast나 SFU처럼 한 번만 업로드하는 기능이라고 설명하지 않는다.

검증 결과/메모리/사용량/남은 병목을 기록해줘. P2P 메시 분산이나 동적 swarm은 추가하지 마.
