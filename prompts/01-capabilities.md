# S1/S2 — 플랫폼 위험부터 검증

AGENTS.md, docs/STATUS.md, ARCHITECTURE/TRANSFER_PROTOCOL의 adapter 제약을 읽어줘. M0가 준비되지 않았으면 미완료 항목부터 파악해줘.

이번 목표는 native WebRTC와 파일 I/O가 가능한지 작은 실험으로 확인하는 것이다. 완성 UI와 대용량 재개 기능을 한 번에 만들지 마.

- Expo development build에서 react-native-webrtc를 연결하고 web ↔ Android binary DataChannel 왕복을 검증해줘. iOS 개발 환경이 실제로 있으면 iOS도 확인하되 없는 기기 결과를 추정하지 마.
- 데이터 채널 자체에 카메라/마이크 권한을 요구하지 않아야 한다. QR scan 권한은 별도다.
- 플랫폼별 FileSource/FileSink/HashAdapter를 통해 100 MiB fixture의 부분 읽기/쓰기/최종 hash/사용자 export를 확인해줘. 전체 Base64/ArrayBuffer 적재로 해결하지 마.
- OPFS·직접 파일 저장·앱 sandbox의 지원 능력을 표로 기록해줘. write 완료, commit, 재실행 보장을 구분해줘.
- JS heap/native memory 중 무엇을 실제 측정했는지 명시해줘.
- 버전 호환성이 막히면 적용한 버전·오류·작은 대안 실험을 기록하고 과도한 라이브러리 교체를 반복하지 마.

결과는 STATUS에 실제 기기/OS/browser/명령/관찰 결과로 남기고, 다음 M1의 전송 경로를 제안해줘. 유료 빌드/외부 배포/계정 생성은 요청 범위를 확인한 뒤 진행해야 한다.
