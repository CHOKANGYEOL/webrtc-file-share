# Decisions

갱신일: 2026-12-31. accepted는 프로젝트 방침이고, validated는 실제 검사 증거가 있을 때만 표시한다.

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

## ADR-011 · M0 도구와 네이티브 프로젝트 관리

- **accepted** · [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/)과 공식 기본 템플릿 58.0.41의 React/RN 조합, [NestJS 12](https://docs.nestjs.com/first-steps)를 사용한다. 이미 설치된 Node 26.15.1과 pnpm 12.29.0으로 검증했다. 정확한 직접 의존성은 각 package.json에, 전이 의존성은 pnpm-lock.yaml에 기록한다.
- Expo의 기본 Metro 모노레포 지원을 사용한다. 네이티브 프로젝트는 CNG와 config plugin을 우선한다. S1에서 재생성 가능성을 검증할 때까지 ios/android 디렉터리를 Git에서 숨기지 않는다. 직접 수정이 필요하면 재생성 전에 관리 방식을 다시 결정한다.
- NestJS는 TypeScript로 CommonJS 출력을 빌드한다. Jest에서 NestJS 12의 ES 모듈을 읽을 때만 VM 모듈 옵션을 사용한다. API는 기본적으로 로컬 루프백에 바인딩한다. [실기기 연결 확인](../README.md)에는 실행 시 `API_HOST`로 수신 주소를 지정한다. 브라우저의 허용 Origin은 기존 `CLIENT_ORIGINS`로 별도 관리한다.
- [M0 검증 결과](STATUS.md)는 로컬 HTTP와 웹 빌드까지다. 네이티브 개발 빌드와 WebRTC 모듈 호환성은 아직 확인하지 않았다.

## ADR-012 · S1 데이터 전용 개발 빌드와 수동 신호 교환

- **accepted · S1 한정**. 단일 Expo 앱에서 [react-native-webrtc](https://react-native-webrtc.github.io/handbook/guides/extra-steps/expo.html) 155.0.2와 SDK 58의 expo-dev-client 58.0.23을 사용한다. 실험 식별자는 `dev.webrtcfileshare.spike`다. 스토어용 영구 식별자는 미정이다.
- Web은 브라우저 구현을 사용하고 native는 실험 시작 시 SDK를 불러온다. 네이티브 모듈은 자동 연결한다. 검토한 @config-plugins/react-native-webrtc 15.0.2는 Android 카메라와 녹음 권한 등을 추가하므로 사용하지 않는다. Android에서 두 권한을 차단하고 iOS에는 로컬 네트워크 안내만 추가한다.
- 별도 복사본 두 곳에서 prebuild한 AndroidManifest.xml과 Info.plist가 각각 일치했다. ADR-011의 CNG 방침에 따라 앱의 생성 디렉터리만 Git에서 제외한다. 변경은 앱 설정과 config plugin으로 관리한다. Android 개발 빌드와 실기기 검증 결과는 [실행 기록](STATUS.md)에 둔다.
- 서버와 외부 ICE 서비스 없이 같은 LAN에서 각자 SDP를 한 번만 발행한다. 로컬 설명 설정과 수집 완료 후 모든 발행 경로에서 100ms 동안 추가 이벤트를 기다린다. Android에서 완료 뒤 후보가 도착한 [관찰 기록](STATUS.md)을 반영했다. 20초 기한은 연장하지 않는다. 발행 이후의 후보는 반영할 수 없으며 100ms는 모든 후보를 보장하는 규격값이 아니다.
- Offer 측만 `ordered: true`로 채널을 생성하고 두 부분 신뢰성 옵션은 지정하지 않는다. 제한 미지정 값은 Web의 null, Android 브리지의 -1, iOS의 65535로 구분한다. [iOS WebRTC 구현](https://webrtc.googlesource.com/src/+/refs/heads/main/sdk/objc/api/peerconnection/RTCDataChannel.mm)은 uint16_t에서 -1을 반환하며 시뮬레이터에서도 두 값 모두 65535를 관찰했다.
- **Android의 관찰 한계** · 설치한 155.0.2의 `PeerConnectionObserver.java`에서 `createDataChannel`은 로컬 `DataChannel.Init` 설정을 반환한다. 상대가 만든 채널을 받는 `onDataChannel`은 실제 속성을 읽지 못해 `ordered=true`, `maxPacketLifeTime=-1`, `maxRetransmits=-1`을 고정해 전달한다. [세션](../apps/client/src/spike/session.ts)은 생성 경로를 기록하고 [화면](../apps/client/src/spike/Spike.tsx)은 Android에서 생성 설정과 수신 속성 미확인을 구분한다. 알려진 부적합 값은 계속 거부한다. 채널 설정은 생성 옵션과 Chrome의 실제 속성으로 대조하고 바이트 일치는 따로 검증한다.
- 각 방향의 서로 다른 고정 패턴으로 수신을 판정한다. [실험 절차](S1_WEBRTC.md)는 M1의 인증, 파일 프로토콜과 별개다. 네이티브 모듈의 내부 Base64 변환은 이 작은 메시지로만 시험했다.

## ADR-013 · S2 파일 I/O와 내보내기

- **accepted · S2 한정**. 단일 Expo 앱에서 파일 읽기, 쓰기, 해시 인터페이스로 플랫폼 경계를 둔다. 실험 실행기는 React와 플랫폼 저장 API를 가져오지 않는다. 한 번에 하나의 I/O를 기다리며 지원 청크 상한을 1 MiB로 둔다. 256 KiB는 비교 실측의 기준이다.
- Web은 OPFS의 비동기 `createWritable`과 `File.slice`를 사용한다. 앱이 관리하는 임시 저장과 사용자 다운로드를 구분하고, 검증한 OPFS `File`을 객체 URL로 연결한다. IndexedDB 청크 저장과 `showSaveFilePicker`의 장단점은 실험 문서에 기록한다. [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) · [저장 선택기](https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker)
- Native는 SDK 58 권장 범위의 `expo-file-system@58.0.18`을 직접 고정하고 `FileHandle`의 바이트 API를 사용한다. Android는 SAF에서 선택한 디렉터리에 새 문서를 생성하고, iOS는 `expo-sharing@58.0.25`의 공유 시트를 사용한다. SDK 58 바이트 API를 쓸 수 있어 legacy Base64와 별도 네이티브 모듈은 도입하지 않았다. [Expo FileSystem](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/) · [Expo Sharing](https://docs.expo.dev/versions/v58.0.0/sdk/sharing/)
- `@noble/hashes@2.5.1`의 SHA-256 증분 API를 web과 Hermes에서 공유한다. WebCrypto `digest`의 전체 입력 요구와 플랫폼별 구현 이중화를 피한다. Jest는 Expo preset을 유지하고 해당 ESM 패키지만 기존 Babel 변환 허용 목록에 추가한다. [noble-hashes](https://github.com/paulmillr/noble-hashes) · [검증과 제약](S2_FILE_IO.md)

### 독립 리뷰 후 보완

- 내보내기 검증 단위는 검증된 크기·SHA-256과 실제 전달할 파일이다. Web은 매번 같은 `File` 객체를 검증해 URL을 만든다. Native는 추가 디스크를 사용하는 대신 원래 경로와 분리된 앱 전용 복사본을 검증해서 넘긴다. Android의 저장 성공에는 SAF 출력 재검증까지 필요하다. iOS는 공유 종료까지만 보고한다.
- 임시 작업 삭제가 실패해도 홈으로 복귀한다. 현재 홈 세션은 해당 작업의 삭제 재시도만 보관한다. 한 건 실패 후 새 실험 한 번을 허용하고 두 건이 남으면 정리 전까지 새 생성을 제한한다. 영속 복구와 무관한 폴더 탐색은 도입하지 않는다.

### 재리뷰 후 SAF와 내부 정리 결정

- 설치된 `expo-file-system@58.0.18`의 Android 소스를 확인했다. `FileSystemPath.kt`의 `delete()`는 파일과 폴더가 공유한다. 쓰기 권한과 존재 여부를 검사한 다음 현재 대상이 디렉터리이면 `deleteRecursively()`를 실행한다. `unifiedfile/SAFDocumentFile.kt`의 구현은 자식을 재귀 순회한 뒤 `DocumentFile.delete()`를 호출한다. 일반 파일도 삭제 반환값이 false이면 상위 경로에서 예외를 던진다. 앞선 목록 검사와 삭제 사이에 추가·교체가 가능하다.
- `fsops/DestinationSink.kt`에서 폴더 복사 시 생성한 문서 URI는 복사 실패 전에 JS에 전달되지 않는다. `CopyMoveStrategy.kt`의 SAF 덮어쓰기도 기존 대상을 재귀 삭제할 수 있다. 따라서 하위 폴더 생성과 폴더 단위 복사를 폐기했다. 선택한 폴더에서 `createFile`이 반환한 문서에만 `FileMode.WriteOnly`로 청크를 쓴다. 닫은 뒤 읽기 전용으로 다시 검증한다. 추가 브리지 왕복이 발생한다.
- SAF에는 소유권과 파일 유형을 원자적으로 확인하며 삭제하는 SDK 호출이 없다. 사용자 파일 보호를 위해 외부 자동 삭제를 하지 않는다. 사용자가 실패 출력을 직접 정리한 후 원래 폴더 접근과 대상 부재를 재확인한다. 거부·취소·다른 폴더·대상 잔존 시 대기를 유지한다. JS 세션당 외부 2건 상한은 내부 작업 2건 상한과 독립적이다.
- 내부 복사본 삭제 실패는 기존 전달 결과를 유지하고 해당 작업의 새 내보내기만 막는다. 정리 재시도는 다시 저장하거나 공유하지 않는다. [검증 결과](S2_FILE_IO.md#재리뷰-수정-검증)를 참고한다.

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
