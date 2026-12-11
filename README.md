# 울주온살림 v3.3.74 — GitHub Pages 배포용

원본 `울주온살림_v3.3.74_조회조건폰트정렬_집행률위치_바간격8px.html`의 화면 구조, 스타일, 자바스크립트, 내장 부서별 예산 및 집행 데이터, 안내 문서와 이미지를 파일 단위로 분리한 정적 웹 앱입니다. 버전과 계산 로직은 그대로 유지했습니다. 원본 HTML 약 20.27 MB, 분리 후 루트 `index.html` 65,446 bytes입니다. 전체 자산은 여전히 필요하며 분리는 총 다운로드 용량을 크게 줄이는 작업은 아닙니다.

## 1. GitHub Pages에 올리기 (권장)

1. ZIP을 풀고 이 폴더 **안의 내용 전체**를 저장소 루트에 업로드합니다. `index.html`, `src/`, `.nojekyll`은 필수입니다. `dist/`, 문서, 빌드 설정도 함께 보관할 수 있습니다.
2. 저장소의 Settings → Pages → Build and deployment에서 Source를 **Deploy from a branch**, Branch를 `main`, Folder를 `/ (root)`로 선택 후 Save합니다. 실제 기본 브랜치가 다르면 해당 브랜치를 사용합니다.
3. Pages 설정에 표시되는 사이트 주소로 접속합니다. GitHub의 파일 미리보기나 raw 파일 URL은 실제 사이트 주소가 아닙니다.

경로는 모두 `./src/...`로 지정하여 저장소 이름이 들어가는 하위 경로에서도 동작하도록 구성했습니다. GitHub Pages 루트 배포에는 Node.js나 빌드 작업이 필요하지 않습니다. `dist/`를 별도 배포하려면 그 안의 **전체 내용**을 배포 대상 루트에 복사하세요. `index.html`만 따로 업로드하면 동작하지 않습니다. 기존 저장소에 다른 앱이 있으면 백업 및 브랜치 확인 후 덮어쓰세요.

> 공개 주의: 원본에 포함된 5개 부서의 예산·집행·과거 자료를 제거하거나 익명화하지 않았습니다. 정적 웹 앱은 배포된 모든 데이터 파일을 방문자가 열람·다운로드할 수 있습니다. 공개 저장소 및 공개 Pages에 올리기 전 개인정보·내부자료 공개 가능 여부를 확인하세요. 프로필 선택 화면은 서버 인증이나 접근 통제가 아닙니다. 브라우저 저장 데이터도 기존 주소와 새 주소가 다르면 자동 승계되지 않을 수 있으므로 필요한 경우 기존 앱에서 먼저 백업하세요.

## 2. 로컬 실행 / 재빌드

Node.js 22 권장(20 이상). 외부 npm 의존성은 없습니다.

```sh
npm ci
npm run check
npm run build
npm run start
```

브라우저에서 `http://127.0.0.1:8080/`을 엽니다. `npm run preview`는 `dist/`를 같은 포트에서 제공합니다(먼저 기존 서버를 종료하세요). `PORT` 환경변수로 포트를 바꿀 수 있습니다. `npm run build`는 기존 `dist/`를 지우고 루트 `index.html`, `src/`, `.nojekyll`을 복사합니다. 수정은 루트 및 `src/`에서 하고 `dist/`는 재생성하세요.

## 3. 폴더 구조

```text
index.html                    앱 HTML 및 순서가 보존된 로더
src/
  css/                        원본 34개 스타일 블록 (01~34)
  js/                         원본 8개 실행 스크립트
  data/                       안내 PDF/페이지 텍스트 및 5개 부서 데이터 (7개)
  assets/                     브랜드 로고, 시작 안내 이미지 (PNG 2개)
scripts/                      빌드, 정적 검증, 로컬 HTTP 서버, 데이터 검증
dist/                         빌드된 독립 정적 사이트 (index.html, src/, .nojekyll)
.gitignore
.nojekyll                     GitHub Pages 정적 배포
.nvmrc
package.json
package-lock.json
split-manifest.json           최초 분리 기준 원본/파일 SHA-256 및 매핑
GEMINI_HANDOFF_V74.md         유지보수 및 AI 인수인계
```

CSS의 내장 폰트 선언은 원본 내용 그대로 보존합니다. 각 스타일 블록의 순서 및 기존 ID, 실행 JS의 전역 스코프와 실행 순서는 유지했습니다. 데이터 JS는 원본 비실행 스크립트 요소에 원본 문자열을 동기적으로 복원합니다. 기존 코드가 데이터를 읽는 방식을 그대로 쓸 수 있도록 하였고, 비동기 fetch나 모듈 번들러로 변경하지 않았습니다.

## 4. 검증

- Node.js 22에서 `npm ci`에 필요한 lockfile 생성, `npm run build`, `npm run check -- --baseline`, `npm run check -- dist --baseline` 통과.
- 원본 CSS 34개, JS 8개의 내용은 바이트 단위 일치. HTML 내 PNG 2개는 디코딩된 바이트 일치.
- 7개 데이터 문자열은 원본 SHA-256과 일치. `node scripts/verify-data.mjs` 및 `node scripts/verify-data.mjs dist`에서 5개 부서 초기화 및 11개 데이터 요소의 결과 일치.
- 저장소 이름이 포함된 로컬 HTTP 하위 경로에서 루트/`dist/` 각각 51개 참조 파일의 HTTP 200 및 파일 내용 일치 확인.
- 실제 브라우저 테스트는 실행 환경의 `ERR_BLOCKED_BY_ADMINISTRATOR` 정책으로 로컬 페이지 탐색이 차단되어 완료하지 못했습니다. 실제 GitHub Pages 배포, 화면 비교, 엑셀 가져오기/백업·복원 등 전체 사용자 흐름은 미검증입니다.

`npm run check`는 파일 존재 및 JS 문법을 확인합니다. `--baseline`을 붙이면 최초 분리 해시와도 비교합니다. `verify-data.mjs`는 최초 기준 데이터 해시를 확인하므로 의도적으로 데이터를 수정한 후에는 기준 해시를 검토하여 갱신해야 합니다.
