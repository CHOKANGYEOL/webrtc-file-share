# Changelog

## v2 — 2026-11-19

기존 17개 파일의 planning starter를 다시 검토했다.

### 정정 및 구체화

- Vercel WebSocket GA를 유지하면서 Hobby duration 300초와 분산 공유 상태 요구를 명확히 했다.
- R1 네트워크 재개, R2 앱/탭 재실행 재개, Android background를 별도 단계로 나눴다.
- ACK durability 과장을 storage commit/재시작 검증 계약으로 수정했다.
- reliable ordered DataChannel 위에 불필요한 앱 패킷 재전송 엔진을 만들지 않도록 했다.
- 스트리밍 hash, 수신 쓰기 직렬화, 전체 recipient memory budget을 명시했다.
- 기능 UI 전체보다 native WebRTC/file I/O 위험 실험을 먼저 배치했다.
- 긴 모든-문서-필독 지침을 관련 문서 선택 방식으로 바꿨다.
- package 누락을 성공 처리하는 root recursive --if-present scripts와 활성 CI를 제거했다.
- 검증 러너/자체 테스트/비활성 CI 템플릿을 추가했다. 실제 앱은 만들지 않았다.
- 미검증 도구 버전 pin을 제거하고 bootstrap에서 현재 호환 버전+lockfile을 고정하도록 했다.
- Expo plugin 명령은 현재 공식 문서에서 확인해 선택 사항으로 유지했다.
- native 디렉터리를 일괄 ignore하지 않도록 했다.
- STATUS와 후속 프롬프트, 다른 코딩 도구용 공통 연결 문구를 추가했다.

앱 설치, native build, 실제 전송, 클라우드 배포, MCP 계정 연결, GitHub push는 이번 개정에 포함하지 않았다.
