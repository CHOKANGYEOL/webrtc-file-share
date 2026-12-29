# Codex 첫 작업 — M0 초기 환경

이 저장소의 AGENTS.md와 docs/STATUS.md를 읽고, SETUP/ARCHITECTURE/TEST_PLAN 중 이번 작업에 필요한 부분을 확인해줘. 기존 사용자 파일과 Git 변경을 보존해줘.

목표는 실행 가능한 최소 pnpm workspace와 실제 검증 체계를 만드는 것이다. 현재 앱은 없고, 검증 러너가 필수 항목 부재로 실패하는 것은 정상이다.

1. 현재 OS·설치된 Node/pnpm·Git 상태를 확인하고, 공식 Expo/NestJS 문서에 맞는 호환 버전을 선택해줘. Node를 .node-version에 정확히 고정하고 packageManager에 pnpm 정확한 버전을 기록해줘.
2. apps/client(@webrtc/client): Expo + React Native Web + Expo Router + TypeScript strict.
3. apps/api(@webrtc/api): NestJS + TypeScript, GET /health.
4. packages/protocol(@webrtc/protocol), packages/transfer-core(@webrtc/transfer-core): 플랫폼 비의존 TS 패키지. 빈 껍데기 통과 대신 다음 구현에서 쓸 최소 계약을 둬줘. 예: 파일 메타데이터/offset 유효성 검사, 제한된 byte budget 계산. 전체 전송 엔진은 아직 구현하지 않아도 된다.
5. config/verify-targets.json의 필수 scripts를 실제 도구로 구성해줘. client는 build:web, 나머지는 build. lint는 --fix 없는 검사, 테스트는 watch가 아닌 실행 모드. 빈 테스트나 passWithNoTests로 통과시키지 마.
6. 실제 입력·경계·사용자 행동에 의미 있는 최소 테스트를 작성해줘. 단순 true assertion이나 표시용 테스트는 제외해줘.
7. 실제 설치로 pnpm-lock.yaml을 생성하고 pnpm verify:preflight, pnpm test:harness, pnpm verify를 실행해줘. 실패하면 원인을 고쳐 재검증해줘. 같은 미해결 오류는 최대 3회 수정 뒤 증거와 다음 실험을 기록해줘.
8. 명령이 동작한 뒤 templates/ci.yml.example을 .github/workflows/ci.yml로 활성화하고 현재 action ref/runner 호환성을 확인해줘. frozen lock 유지, 검사 생략 성공 금지.
9. web/API를 실행해 관찰한 결과와 정확한 명령을 docs/STATUS.md에 남겨줘. 아직 실행하지 않은 실기기 검증은 미검증으로 표시해줘.

이번 범위의 편집·로컬 테스트·수정은 바로 진행해줘. WebRTC 전체 기능, 디자인 전체, 로그인, DB, 결제, 외부 배포, 과금 자원 생성은 다음 작업이다.

완료 보고: 변경 이유, 실제 실행 명령/결과, 미검증 항목, S1 네이티브 연결 실험의 다음 작업. 설치/권한/기기 제약으로 막히면 성공처럼 표시하지 말고 수행 가능한 부분까지 완료해줘.
