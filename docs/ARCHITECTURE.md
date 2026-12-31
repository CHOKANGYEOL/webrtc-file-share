# Architecture

## 기본 경계

```mermaid
flowchart TD
  UI["Expo UI · iOS / Android / Web"] --> Engine["transfer-core · 수신자별 상태"]
  Engine --> RTC["Web / Native RTC adapter"]
  Engine --> Storage["파일 · 체크포인트 · 해시 adapter"]
  UI --> Signaling["시그널링 client"]
  Signaling <--> API["NestJS · 방 / 인증 / SDP / ICE"]
  RTC <--> Peer["상대 기기 DataChannel"]
  RTC <--> Relay["Cloudflare TURN"]
  Relay <--> Peer
```

파일 바이트는 NestJS를 통과하지 않는다. TURN은 파일을 저장하는 클라우드 공유 기능이 아니며, 양쪽 기기가 참여해야 한다.

## 목표 workspace

| 위치 | package name | 책임 |
|---|---|---|
| apps/client | @webrtc/client | Expo UI, web/native 어댑터, lifecycle |
| apps/api | @webrtc/api | NestJS 방·승인·시그널링·중계 credential |
| packages/protocol | @webrtc/protocol | 버전·메시지 스키마·검증 |
| packages/transfer-core | @webrtc/transfer-core | 순수 TS 상태·전송·backpressure·재개 |

당장 소비처가 없는 공통 utils 패키지, DI 프레임워크, 터보 빌드 캐시는 추가하지 않는다. 필요한 추상화는 실제 web/native 어댑터 경계부터 만든다. 상태 관리는 UI 로컬 state로 시작하고 공유할 UI 상태가 생길 때 Zustand를 적용한다. 전송 엔진 자체는 React/Zustand에 의존하지 않는다.

## 파일과 RTC 어댑터

- browser: 브라우저 RTCPeerConnection, Blob/File 부분 읽기, S2에서 OPFS 쓰기와 다운로드 실험.
- native: react-native-webrtc, Expo 개발 빌드, S2에서 expo-file-system의 `FileHandle`로 sandbox 부분 읽기·쓰기 실험.
- FileSource, FileSink, CheckpointStore, HashAdapter, PeerTransport 경계를 정의한다.
- 어댑터는 seek/append/reopen/persistence/export 지원과 commit의 의미를 반환한다.
- JS 전체 파일 적재는 금지한다. 웹 최종 Blob 다운로드가 전체 메모리 재적재를 유발하는지까지 검증한다.
- 앱 sandbox에 받은 것과 사용자가 Files/Downloads로 꺼낼 수 있는 것은 서로 다른 완료 상태일 수 있다.

S2는 [플랫폼 독립 실행기](../apps/client/src/file-io/experiment.ts)에서 원본을 청크로 생성하고 복사하면서 원본 SHA-256을 계산한다. 어댑터가 쓰기를 닫은 후 결과 파일을 다시 열어 크기와 SHA-256을 대조한다. 동시 I/O 요청은 거부하며 청크를 미리 읽어 쌓아 두는 큐는 없다. 내보내기는 검증 성공 후 별도로 실행한다. 검증된 크기·청크 크기·결과 해시를 어댑터에 넘겨 Web은 실제 다운로드에 쓰는 File을, Native는 전용 복사본을 다시 검증한다. Android는 SAF 출력도 다시 읽는다. 세부 경계, 플랫폼 제약 및 검증 증거는 [파일 I/O 실험 기록](S2_FILE_IO.md)에 둔다.

### S2 정리 경계

- 앱 내부 작업 폴더의 소유자는 실험 화면이다. Home은 삭제 실패 작업을 최대 2건 보관한다. 실행 중에는 홈 이동을 막고, 화면이 사라지면 중단을 요청한 뒤 진행 중인 I/O가 끝나야 폴더를 해제한다.
- Native 작업의 전용 복사본은 한 번에 하나다. 전달 결과와 복사본 정리 상태를 따로 읽는다. 정리 대기 중에는 동일 작업의 재출력을 막고, 홈 이동이나 새 실험으로 작업을 버리면 폴더 정리에 포함한다.
- [SAF 정리 상태](../apps/client/src/file-io/safCleanup.ts)는 JS 세션에 속한다. Android 어댑터가 문서 생성 직전에 자리를 확보한다. 생성 중인 출력과 미정리 실패 출력을 합해 최대 2건이며 내부 폴더를 삭제해도 사라지지 않는다. 성공하면 자리를 반환한다. 실패하면 해당 시도의 폴더와 문서 참조를 보존한다. 사용자가 파일 앱에서 정리하고 같은 폴더를 다시 선택하면 앱은 해당 항목의 부재만 확인한다. [ADR-013](DECISIONS.md#adr-013--s2-파일-io와-내보내기)에 삭제 제한 근거를 기록했다.

## 시그널링

초기에는 NestJS 단일 로컬 프로세스와 메모리 방 저장소로 구현한다. 단일 런타임에서 동작하는 코드를 serverless 분산 환경에서도 그대로 동작한다고 가정하지 않는다.

권장 REST 경계: POST /rooms, POST /rooms/:id/join, POST /turn/credentials, GET /health.
권장 WS 경계: room join/approve/leave, peer joined/disconnected, signal offer/answer/ice. 각 메시지에 수신자와 방 권한을 검사한다. WebSocket과 Socket.IO는 같은 프로토콜이 아니므로 하나를 결정하고 양쪽에 맞춘다. 기본 제안은 NestJS ws adapter + native/browser WebSocket이며 설치 버전의 지원 여부를 검증한다.

연결 복구에서는 peer/transfer identity와 authorization을 갱신한다. 시그널링 연결이 끊겼다고 이미 열린 DataChannel을 무조건 닫지 않는다. 다시 협상할 때는 시그널링이 필요하다.

## 배포 결정

**웹은 Vercel 정적 배포를 유지한다. API는 개발 중 로컬에서 실행한다. 공개 배포는 단일 전송과 재개가 동작한 뒤 ADR로 결정한다.**

| 선택 | 필요 작업 | 선택 이유 |
|---|---|---|
| 상시 NestJS 한 프로세스 | TLS, 재시작, 로그, 방 복구 UX | 운영·디버깅 단순성 우선 |
| Vercel NestJS WebSocket | 외부 공유 상태/pubsub, 재연결, 함수·배포 세대 간 라우팅 | 무료 한도·serverless 학습 우선 |
| Vercel REST + 외부 realtime | provider 권한·메시지·토큰 adapter | 연결 운영을 관리형 서비스에 위임 |

2026-11-19 확인: Vercel WebSocket은 GA이고 Hobby duration 표는 300초다. 여러 클라이언트가 다른 인스턴스로 배정될 수 있어 메모리 Map만으로 방을 공유할 수 없다. 무료 우선으로 시작하되 분산 시그널링 작업의 비용도 판단한다. 현재 무료 플랜/조건은 실제 공개 시 다시 확인한다. 출처: SOURCES.md S1–S2.

## TURN

서버가 짧은 TTL의 credential을 발급한다. 장기 TURN secret은 네이티브 앱에도 포함하지 않는다. provider 인터페이스를 얇게 두고 Cloudflare를 첫 후보로 쓴다. 직접 연결을 우선하며 relay 강제 모드는 검증에만 명시적으로 사용한다.

초기에는 credential 발급 제한, 방 인원 제한, 서비스 전체 사용량 관측, 신규 발급 중지 수단을 둔다. 중지 스위치가 기존 세션까지 즉시 종료해 비용을 정확히 제한한다고 주장하지 않는다. provider analytics 지연/샘플링이 있는 월간 사용자 billing·하드 한도는 별도 설계다.

## 최소 보안·개인정보

- 추측하기 어려운 초대 토큰, 만료, 참가 승인, 전송별 수신 동의.
- URL query에 장기 secret을 넣지 않는다. 초대 링크 로깅/리퍼러 노출을 점검한다.
- 파일 이름은 표시용으로 취급하고 수신 경로에는 정규화한 안전한 이름을 쓴다.
- SDP/ICE가 포함하는 네트워크 정보, 파일명, 원본 내용, 토큰은 기본 로그에서 제외한다.
- WebRTC 암호화는 데이터 경로 보호이며, 안전한 상대방 인증을 자동으로 해결하지는 않는다.
- 카메라는 QR 스캔 기능에만 필요하다. DataChannel 때문에 마이크/카메라 권한을 요구하지 않는다.
