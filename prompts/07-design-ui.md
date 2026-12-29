# 디자인 화면 한 단위 구현

AGENTS.md와 docs/DESIGN.md를 읽어줘. 다음 Figma frame을 기준으로 요청한 화면만 구현해줘.

Frame URL: <실제 프레임 URL>
화면 범위: <홈 / 공유방 / 전송 등 한 가지>

Figma MCP의 접근·프레임 조회를 실제로 확인하고 화면 구조, 색상/간격/문자 스타일과 에셋을 확인해줘. 읽을 수 없는 값을 확인한 것처럼 쓰지 마.

React Native 공유 컴포넌트와 tokens를 사용하고 native Safe Area·touch·web keyboard·responsive를 고려해줘. 플랫폼 API는 adapter에 유지한다. 처음 mock 상태를 사용한다면 실제 전송과 구분한다.

오류/일시중단/검증 중/취소 상태까지 구현하고 사용 가능한 실행 환경에서 screenshot 비교와 관련 UI 검증을 진행해줘. 전체 기능 구현이나 API contract 변경은 이 화면 작업에 끼워 넣지 마.
