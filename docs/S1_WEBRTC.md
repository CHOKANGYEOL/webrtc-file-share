# S1 · Web과 네이티브 DataChannel 실험

**2026-12-31 · 리뷰 수정 후 재검증** · Chrome ↔ Chrome, Galaxy Z Flip6 ↔ Chrome, iPhone 17 시뮬레이터 ↔ Chrome에서 각각 새 세션 두 번으로 양방향 256바이트와 양쪽 종료를 확인했다. 추가로 Chrome이 채널을 생성한 한 세션에서 Galaxy의 수신 속성 미확인 표시와 양방향 일치, 양쪽 종료를 확인했다. iOS 시뮬레이터는 같은 세션과 어댑터를 임시 진입점에서 실행했다. [최신 결과와 한계](STATUS.md)에 실행 방식을 구분했다.

**2026-12-30 · Android 실기기 ↔ Web 통과.** Galaxy Z Flip6(SM-F741N, Android 17)와 macOS의 헤드리스 Chrome 159.0.8154.113에서 최초 검증과 종료 판정 재검증을 각각 두 세션씩 실행했다. 네 세션 모두 양방향 256/256 B가 일치했다. Android에서 Offer를 만들고 Chrome에서 Answer를 만들었다. 선택된 후보 쌍은 모두 UDP host ↔ host였다. 각 검증의 첫 회는 웹, 두 번째는 Android에서 종료했다. [실행 기록](STATUS.md)에 기기 상태와 검증 명령을 남겼다.

아래는 수동 재현 절차다. 실제 검증에서는 ADB와 로컬 테스트 도구가 두 앱 화면의 신호 입력을 자동화했다. OS 클립보드를 통한 수동 복사·붙여넣기와 iOS 실기기는 **NOT VERIFIED**다.

## 준비

- 저장소 루트에서 Node 26.15.1과 pnpm 12.29.0을 사용한다. Expo Go에는 이 네이티브 모듈이 없으므로 [개발 빌드](https://docs.expo.dev/develop/development-builds/create-a-build/)를 설치한다.
- PC와 기기를 서로 통신할 수 있는 신뢰하는 같은 LAN에 연결한다. 이 실험은 외부 STUN/TURN을 사용하지 않는다. 게스트 Wi-Fi의 기기 격리, VPN, 방화벽이나 mDNS 제한이 있으면 직접 연결이 실패할 수 있다.
- 기기 사이에서 긴 JSON을 옮길 수 있도록 신뢰하는 로컬 클립보드 공유 수단을 준비한다. Android에서는 예를 들어 USB로 연결한 scrcpy의 클립보드 동기화를 사용할 수 있다. 신호에는 주소, ICE 자격 정보와 인증서 지문이 포함된다. 외부 메신저, 이슈, 화면 녹화나 공개 로그에 올리지 않는다.
- 시그널링은 수동이다. NestJS 서버, 방, 계정, 파일, URL 토큰이 필요 없다. 연동 대상은 실험을 위해 직접 실행한 상대 기기로 한정한다.

## Android 실기기 우선

Android SDK·platform-tools와 프로젝트용 JDK를 준비한다. 신뢰하는 PC에 USB 디버깅을 허용하고 기기를 연결한다. 아래는 개발 빌드와 수동 검사를 재현하는 절차다.

- 이 프로젝트의 Expo 58.1.5와 React Native 0.88.2 조합은 Gradle 9.4.1, Android Gradle Plugin 9.2.1, compileSdk 37, targetSdk 36, minSdk 24를 사용한다. Mac에서 JDK 21.0.2와 SDK Platform `android-37.0`으로 실행했다.
- [AGP 9.2 호환표](https://developer.android.com/build/releases/agp-9-2-0-release-notes)의 Build Tools 최소 버전은 36.0.0이다. 실제 빌드에는 Build Tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1을 사용했다. 라이선스가 승인된 SDK에서 Gradle이 세 항목을 자동 설치했고 기존 36.0.0도 유지했다.
- macOS의 기본 SDK 경로를 사용하면 `export ANDROID_HOME="$HOME/Library/Android/sdk"`와 `export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"`로 현재 셸에 도구를 추가할 수 있다.

```bash
pnpm verify:preflight
pnpm install --frozen-lockfile
adb devices
pnpm --dir apps/client run android --device
```

1. adb 목록에서 실기기가 `device` 상태인지 확인한다. Expo에서 해당 실기기를 선택한다. 첫 실행은 CNG로 Android 프로젝트를 생성한 뒤 Debug 빌드를 설치한다. 실험용 앱 ID는 `dev.webrtcfileshare.spike`다.
2. Metro 터미널의 `w` 키로 같은 프로젝트를 데스크톱 Chrome에 연다. 기본 웹 주소는 `http://localhost:8081`이다. 개발 앱만 다시 열 때는 `pnpm --dir apps/client run start:dev`로 서버를 시작할 수 있다. 의존성이나 네이티브 설정이 변경됐으면 새 개발 빌드가 필요하다.
3. 설치된 앱의 카메라와 마이크 권한이 허용되지 않았음을 확인한다. 필요하면 `adb shell dumpsys package dev.webrtcfileshare.spike`에서 해당 권한을 확인한다. 기기의 로컬 네트워크 접근 안내와 카메라·마이크 요청을 구분한다. 카메라나 마이크 요청이 나타나면 허용하지 않고 실패로 기록한다.

iOS에서는 Xcode, CocoaPods와 시뮬레이터 또는 개발 서명이 가능한 기기를 준비하고 Android 명령 대신 `pnpm --dir apps/client run ios --device`를 사용한다. 실제 기기의 서명이나 유료 계정 설정은 이 실험에 포함하지 않았다.

## 신호 교환과 관찰

1. 두 화면에서 **S1 연결 실험 열기**를 누른다. 홈의 API 연결 확인은 생략한다.
2. 모바일에서 **Offer 만들기**를 누른다. ICE 수집 후 나타난 내 Offer JSON을 전체 복사해 웹의 상대 Offer 입력란에 붙여 넣는다. 줄바꿈 이스케이프와 따옴표를 바꾸지 않는다.
3. 웹에서 **Answer 만들기**를 누른다. 내 Answer JSON 전체를 모바일의 상대 Answer 입력란에 붙여 넣고 **Answer 적용**을 누른다. 각 SDP에 ICE 후보를 포함하므로 후보를 따로 입력할 필요가 없다.
4. 양쪽에서 Peer가 `connected`, ICE가 `connected` 또는 `completed`, DataChannel이 `open`인지 확인한다. Android에서 만든 채널은 `생성 설정: reliable ordered`로 표시한다. Chrome에서는 `reliable ordered` 표시와 실제 `ordered=true`, `maxRetransmits=null`, `maxPacketLifeTime=null`을 대조한다. Offer 측은 0부터 255, Answer 측은 255부터 0까지의 바이너리 256바이트를 자동으로 한 번씩 보낸다.
5. **양쪽 모두** 전송 요청 256 B, 수신 일치 256 B인지 확인한다. 한쪽의 전송 요청만으로 상대 수신을 판정하지 않는다. 일치 판정은 수신 형식, 길이, 모든 바이트를 비교한다. 한쪽이라도 오류가 있으면 실패다.
6. 웹에서 **연결 종료**를 누른다. 양쪽에서 `DataChannel closed`, `종료 시 Signaling closed`와 정상 종료 문구를 확인한다. Peer와 ICE도 표시된 값을 그대로 기록한다. 네이티브에서는 각 상태의 알림 순서가 다를 수 있다. 확인하지 못한 상태를 `closed`로 간주하지 않는다.
7. 양쪽에서 **다시 시작**을 누르고 새 신호로 2~5단계를 반복한다. 이번에는 모바일에서 종료하고 같은 항목을 확인한다. **실험 나가기** 후에도 이전 세션이 새 화면을 갱신하지 않아야 한다. 종료 후 클립보드에서 실험 신호를 지운다.

상대가 만든 채널을 Android에서 받으면 `순서·신뢰성 미확인 (브리지 기본값)`으로 표시한다. 여기서 수신은 채널 생성 주체에 따른 구분이다. 데이터는 두 방향으로 흐른다. Android 브리지의 기본 반환값이나 256바이트 왕복만으로 해당 속성을 확정할 수 없다. [ADR-012](DECISIONS.md)에 근거를 남겼다.

ICE 수집은 시작부터 20초, 수동 교환은 SDP 발행부터 180초, Offer 측 Answer 적용 이후 연결은 30초, 채널 개방 이후 수신은 15초까지 기다린다. 로컬 SDP 설정과 수집 완료가 모두 충족되면 100ms 뒤 최신 SDP를 검사한다. 그 사이 후보가 추가되거나 완료 알림이 반복되면 100ms를 다시 센다. 후보가 없으면 발행하지 않고 후속 이벤트를 기다린다. 이 대기는 최초 20초에 포함된다.

100ms는 Galaxy에서 관찰한 지연을 고려한 경험값이다. 더 늦게 도착한 후보는 이미 공유한 SDP에서 빠질 수 있다. 한 번 발행한 신호는 바꾸지 않는다.

만료·실패 시 양쪽을 종료하고 **다시 시작**으로 새 신호를 만든다. 이전 신호를 재사용하지 않는다. 기본 Chrome이 Offer를 만들 때 실패한 사례가 있어 모바일 Offer부터 시도한다. 브라우저 개인정보 설정을 바꿀 필요가 없다.

정상 종료, 취소 및 오류 시 닫히지 않은 채널의 close 이벤트와 피어의 signalingState 종료를 차례로 각각 최대 1.5초 기다린다. 최초 오류가 있으면 확인 중에도 표시하고 이후 시간 초과로 덮어쓰지 않는다. 최종 화면에는 마지막으로 관찰한 상태를 표시한다. 시간 초과 또는 수신 확인 전의 상대 종료는 실패로 기록한다. 종료 화면으로 OS 수준의 자원 해제까지 판정할 수는 없다.

## 기록할 증거

| 항목 | 기록할 값 |
|---|---|
| 환경 | 날짜, 코드 버전, 기기 모델·OS, 브라우저·버전, Wi-Fi 조건, 앱 빌드와 패키지 버전 |
| 신호 | Offer 측, 각 피어의 연결·ICE·채널 상태, 실패한 단계와 시간 |
| 데이터 | 모바일 → 웹, 웹 → 모바일 각각의 송수신 바이트, 일치 여부 또는 첫 불일치 위치 |
| 권한·종료 | 카메라·마이크 요청 및 허용 여부, 양쪽 종료, 새 연결 재현 여부 |

S1 종료에는 Android 실기기와 Web의 증거가 필요하다. 이 결과로 파일 전송, 체크포인트, 다중 수신, 백그라운드 실행, 다른 네트워크에서의 도달성을 보장하지 않는다.
