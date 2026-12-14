울주온살림 v3.3.94 — 기존 Cloudtype/GitHub 구조 호환 복구 패치

기존 프로젝트 루트에 ZIP의 모든 내용을 덮어쓰세요.
기존 package.json 및 scripts/build.mjs는 변경하지 않습니다.
새 파일은 src/css/v3.3.94/, src/js/v3.3.94/, src/data/v3.3.94/에 저장했습니다. 기존 파일의 충돌과 캐시를 피하기 위한 경로입니다.
루트와 dist 모두 갱신됩니다.

npm run check -- --baseline
npm run build
npm run check -- dist --baseline
node scripts/verify-data.mjs
node scripts/verify-data.mjs dist

git add index.html src dist .nojekyll split-manifest.json scripts/verify-data.mjs README-cloudtype-fix.txt
git status
git commit -m "Fix v3.3.94 Cloudtype build asset paths"
git push

Cloudtype 재배포 후 Ctrl+F5로 새로고침하세요. 브라우저 저장 데이터는 지우지 마세요.
기존 css/, js/, data/ 및 구버전 src 파일은 새 HTML이 참조하지 않습니다. 복구를 위해 삭제할 필요는 없습니다.
원본 35 CSS 블록, 11 기능 JS, 9 데이터 페이로드의 일치 및 루트/dist 55 경로 검사, JS 구문 검사, 5개 부서 및 건강관리과 시연 단계별 데이터 초기화 테스트 완료. 실제 Cloudtype URL 및 브라우저 렌더링은 환경 제한으로 미검증.
