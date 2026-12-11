# GEMINI / AI HANDOFF — 울주온살림 v3.3.74

## 작업 범위

v3.3.74 단일 HTML을 GitHub Pages 정적 배포 및 유지보수를 위한 구조로 분할. 원본 앱의 계산·저장·부서 전환·데이터·스타일 변경은 하지 않았음. 실행 로직은 클래식 스크립트로 보존. 루트가 원본 편집 대상이며 dist는 산출물.

## 주요 파일과 수정 지점

| 파일 | 역할 |
|---|---|
| `index.html` | 기존 DOM, UI 템플릿, 로더 순서 |
| `src/css/01-base.css` | 원본 기본 스타일 및 내장 폰트 선언 |
| `src/css/02-*.css` ~ `34-*.css` | 원본 후속 스타일 패치, 순서 중요 |
| `src/css/34-v374-project-detail-and-rate-refinements.css` | 최신 v3.3.74 스타일 (조회조건 폰트, 집행률 배치, 바 간격) |
| `src/js/01-department-bootstrap.js` | 부서별 번들 읽기 및 11개 DOM 데이터 요소 초기화 |
| `src/js/02-app-core.js` | 원본 메인 실행 코드 및 UI |
| `src/js/03-jszip-3.10.1.js` | 원본 JSZip 라이브러리 (라이선스 포함) |
| `src/js/04-execution-import-dashboard.js` | 누적 집행 가져오기, 관련 대시보드 및 후속 로직 |
| `src/js/05-bottom-search.js` | 하단 검색 연동 |
| `src/js/06-intro-empty-onboarding.js` | 시작 안내 |
| `src/js/07-motion-controller.js` | 화면 모션 |
| `src/js/08-budget-selection-layout.js` | 예산 선택 레이아웃 |
| `src/data/01-*.js`, `02-*.js` | 안내 PDF 및 페이지 텍스트 |
| `src/data/03-*.js` ~ `07-*.js` | 건강관리과, 보건과, 기획예산실, 에너지정책과, 지역경제과 |
| `split-manifest.json` | 원본 블록 위치, 바이트 및 해시 기준 |

## 유지보수 원칙

1. `index.html`의 로더 순서, 기존 DOM ID 및 CSS 패치 순서를 유지한다. 특히 데이터 로더 7개가 부서 bootstrap보다 먼저 실행되어야 한다. async/defer 또는 type=module로 변경하면 초기화 순서/전역 참조가 달라질 수 있다.
2. CSS 후속 패치는 원본 순서대로 적용된다. 최신 UI 수정은 해당 파일의 선택자 범위를 먼저 확인한다. 기존 숫자/금액/예산 계산 로직은 UI 변경과 분리한다.
3. `src/data` 파일의 대입 대상 및 원본 JSON 문자열 형식을 유지한다. PDF는 원본 Base64 문자열을 유지한다. 외부 네트워크 요청 없이 정적 자산을 읽는다.
4. 기존 localStorage 키와 부서별 접미사를 변경하지 않는다. 다른 사이트 주소의 브라우저 저장 데이터는 별개일 수 있다. 사용자 백업을 권장한다.
5. 경로는 상대경로를 유지한다. `dist`를 직접 수정하지 말고 `npm run build`로 생성한다.
6. 버전 갱신 시 HTML meta app-version, package.json/lock 및 관련 문서의 버전을 점검한다. manifest는 최초 분리 기준이므로 의도적 변경 후 해시 비교가 실패할 수 있다.

## 검증 현황

Node 문법, 원본 내용 일치 및 부서별 초기화 데이터, HTTP 자산 경로 검증 통과. 실제 Chromium 탐색은 환경 정책에 막혀 미완료. 배포 후 프로필 진입, 부서 전환, 예산 선택, 집행률/차트, PDF 안내, 검색, 엑셀 가져오기 및 백업·복원 등을 실제 브라우저에서 점검한다.

## 공개 배포 주의

원본에 포함된 내부 예산·집행 데이터는 그대로 존재한다. 공개 여부를 검토하고 민감한 자료는 공개 저장소/Pages에 배포하지 않는다. 정적 프로필 선택은 접근 통제가 아니다.
