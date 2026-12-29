# Transfer protocol — draft, not implemented

이 문서는 엔진 구현 시 지킬 계약이다. 라이브러리 버전별 동작과 저장 보장은 어댑터 실험으로 확인한다.

## 1. 의미

- reliable + ordered DataChannel을 기본으로 한다. maxRetransmits/maxPacketLifeTime 제한을 두지 않는다.
- 채널은 정상 연결의 순서/신뢰성을 제공한다. 앱 계층에서 TCP와 같은 패킷 재전송 엔진을 새로 만들지 않는다.
- send 성공은 로컬 큐 입력이다. 수신 저장이나 파일 완성의 확인이 아니다.
- ACK는 수신 저장 어댑터가 정한 commit 경계까지의 **연속 바이트**를 확인한다.
- write Promise 완료를 전원 손실까지 안전한 fsync로 간주하지 않는다. 재시작 복구는 실제 파일과 체크포인트를 다시 검증한다.

## 2. 식별

`transferId`, `fileId`, `recipientId`, `connectionEpoch`, `protocolVersion`을 구분한다. roomId는 임시 연결 장소이며 영속 transfer identity의 유일한 키가 아니다.

재개 시 source가 같은 파일인지 확인한다. 파일명/크기/mtime/부분 샘플은 단독 동일성 증명이 아니다. 첫 구현의 권장 선택은 streaming 전체 SHA-256을 계산하고 재선택 때 다시 검증하는 방식이다. 읽는 동안 파일이 바뀔 가능성과 native snapshot 비용도 실험한다. 자동으로 source를 복사해 디스크를 2배 소비하지 않는다.

## 3. 메시지 초안

| 메시지 | 주요 내용 |
|---|---|
| OFFER | protocolVersion, transferId, fileId, size, displayName, content hash/선택한 identity 방식 |
| ACCEPT / REJECT | transferId, recipientId, 수신 동의, 저장 능력/사유 |
| DATA | transferId, epoch, offset, payloadLength, binary payload |
| ACK | transferId, epoch, committedOffset, receiveWindowBytes |
| RESUME | transferId, 새 epoch, identity, local committedOffset |
| RESUME_ACCEPT / REJECT | 검증한 시작 offset 또는 불일치/저장소 유실 사유 |
| FINISH | 송신 바이트 완료, expectedSize/hash |
| COMPLETE | 수신 저장·크기·해시 확인 완료 |
| CANCEL / ERROR | scope, code, 복구 가능 여부 |

메시지는 draft다. 구현 직전에 framing의 endianness, 버전, 길이 상한, ID 인코딩을 protocol 패키지의 스키마와 테스트로 확정한다. 헤더 포함 전체 메시지가 협상된 maxMessageSize 이하인지 확인한다. 고정 16 KiB payload는 보수적 실험 시작값일 뿐 모든 환경 보장이 아니다.

## 4. 오프셋과 큐

- ordered channel에서도 비동기 onmessage 핸들러 여러 개가 쓰기 완료 순서를 보장하지 않는다. 수신 write → commit → checkpoint → ACK는 직렬 큐를 이용한다.
- committedOffset은 [0, fileSize] 범위이며 검증된 연속 영역만 증가한다. stale epoch의 ACK, offset 초과, negative/NaN/non-integer, 과거 완료 이벤트를 거부한다.
- offset만 믿고 seek하지 않는다. 길이·소스 동일성·부분 파일 상태를 검증한다.
- 중복 재개 요청/경계 재전송은 멱등성을 유지한다. 검증 없이 기존 부분 파일 위에 이어 붙이지 않는다.
- sender bufferedAmount, receiver 저장 대기 바이트, 미확인 window, 모든 recipient의 합계 큐를 각각 제한한다.
- source 핸들의 공유 offset 경쟁을 피한다. 처음은 recipient별 reader 또는 안전하게 직렬화한 readAt 인터페이스를 사용한다.

## 5. 재개 단계

### R1: 같은 실행 세션

1. 연결 중단을 PAUSED로 표시하고 엔진 상태/파일 접근을 유지한다.
2. 재연결·상대방 권한 확인 후 새 epoch로 재개 협상한다.
3. 수신자가 유효한 committedOffset을 응답한다.
4. 송신자가 해당 위치부터 시작한다.
5. 수신자의 최종 검증과 COMPLETE 응답 후 성공으로 표시한다.

### R2: 앱/탭 재실행

R1에 더해 source 재접근/재선택, partial file 영속성, checkpoint 검증, 새 방에서 재페어링·승인, 기간 만료/청소 UX가 필요하다. source 원본이 없어졌으면 상대가 받을 수 없다는 것을 안내한다.

데이터 저장이 checkpoint보다 먼저 commit되도록 설계한다. 파일 길이가 checkpoint보다 짧거나 boundary hash가 다르면 checkpoint를 신뢰하지 않는다. 검증 가능한 마지막 경계로 되돌리거나 안전한 재시작을 안내한다. 서로 다른 저장소를 원자적 transaction이라고 가정하지 않는다.

## 6. 해시와 완료

웹 crypto.subtle.digest는 입력을 한 번에 받는다. 대용량 파일 전체를 arrayBuffer로 읽어서 해시하지 않는다. 검증된 incremental hash 구현/worker 또는 플랫폼 기능을 HashAdapter 뒤에 사용한다.

FINISH → 수신 최종 쓰기 → 길이/해시 확인 → 사용자 저장/내보내기 상태 확인 → COMPLETE.
해시 불일치는 성공이 아니며 조용히 수신 파일을 덮어 쓰거나 자동 실행하지 않는다. 전체 해시 확인에 파일을 다시 읽어야 하는 비용은 UI와 측정값에 반영한다.

## 7. 상태

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Transferring: 수신 승인
  Pending --> Cancelled: 거절/취소
  Transferring --> Paused: 연결/저장 중단
  Paused --> Resuming: 재연결 및 승인
  Resuming --> Transferring: offset 검증
  Transferring --> Verifying: FINISH
  Verifying --> Completed: 수신 검증/확정
  Verifying --> Failed: 해시/크기 불일치
  Resuming --> Failed: identity 불일치
  Transferring --> Cancelled: 취소
  Paused --> Cancelled: 취소
  Completed --> [*]
  Cancelled --> [*]
  Failed --> [*]
```

상태는 수신자별로 독립이다. 공통 파일 선택 상태가 한 recipient의 실패를 나머지 recipient에 전파하지 않도록 한다.
