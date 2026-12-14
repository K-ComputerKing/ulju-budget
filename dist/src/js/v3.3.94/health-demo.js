
(function(){
 'use strict';
 const flagBudget='ulju-demo-budget-stage-2026',flagExecution='ulju-demo-exec-stage-2026';
 const $=id=>document.getElementById(id);
 const enabled=window.ULJU_DEMO_ENABLED===true;
 if(!enabled){const card=$('demo-stage-card');if(card)card.hidden=true;const real=$('demo-real-import');if(real)real.hidden=false;return;}
 // Demo laptop: prevent the first-run guide from covering the file-update dialog; the manual guide remains available.
 try{localStorage.setItem('ulju-wallet-guide-v30-auto','off');}catch(_){}
 const b=window.ULJU_DEMO_BUDGET_CURRENT===true, x=window.ULJU_DEMO_EXEC_CURRENT===true;
 const pdf=$('demo-pdf-file'),xlsx=$('demo-xlsx-file');
 const stageResult=$('demo-stage-result');
 const stageDefs={
  pdf:{
   input:pdf,
   zone:$('demo-pdf-dropzone'),
   status:$('demo-budget-state'),
   file:$('demo-budget-file'),
   applied:b,
   ext:'.pdf',
   emptyMessage:'드래그하거나 클릭해 PDF 파일 선택',
   currentName:'현재: 본예산 · 30쪽',
   appliedName:'적용 완료 · 2026년 제3회 추경 · 성립전 5차 · 50쪽',
   progressText:['PDF 형식 확인 중','제3회 추경 예산서 준비 중','예산 항목과 페이지 정리 중','적용 직전 마무리 중'],
   resultText:'예산서 적용 완료 · 2026년도 제3회 추경예산서 · 성립전 5차 · 50쪽'
  },
  xlsx:{
   input:xlsx,
   zone:$('demo-xlsx-dropzone'),
   status:$('demo-exec-state'),
   file:$('demo-exec-file'),
   applied:x,
   ext:'.xlsx',
   emptyMessage:'드래그하거나 클릭해 XLSX 파일 선택',
   currentName:'현재: 2026.11.20. 기준',
   appliedName:'적용 완료 · 2026년 12월 13일까지 집행내역 · 1,496건',
   progressText:['XLSX 형식 확인 중','12월 13일 집행내역 준비 중','거래와 기준일 정리 중','적용 직전 마무리 중'],
   resultText:'집행내역 적용 완료 · 2026.12.13. 기준 집행내역 · 1,496건'
  }
 };
 function refreshStageCard(kind){
  const d=stageDefs[kind]; if(!d||!d.zone)return;
  d.zone.classList.remove('is-ready','is-processing','is-complete','is-dragover');
  d.zone.style.setProperty('--progress',0);
  d.status.textContent=d.applied?d.appliedName:d.currentName;
   d.file.textContent=d.applied?'':d.emptyMessage;
  if(d.applied)d.zone.classList.add('is-complete');
 }
 Object.keys(stageDefs).forEach(refreshStageCard);
 if(b&&x&&stageResult)stageResult.textContent='예산서와 집행자료 적용 완료';
 function setChosen(kind,file){
  const d=stageDefs[kind]; if(!d||!file)return;
  d.zone.classList.remove('is-complete');
  d.zone.classList.add('is-ready');
  d.file.textContent=file.name;
  d.status.textContent='선택 완료 · 파일 확인 대기';
  if(stageResult)stageResult.textContent='선택 파일 · '+file.name;
 }
 function clearDrag(){Object.values(stageDefs).forEach(d=>d.zone?.classList.remove('is-dragover'));}
 let busy=false;
 function captureDemoView(){
  const view=dashboardView==='select'?'select':($('review-quick').classList.contains('full-mode')?'execution':(budgetSubview==='shared'?'shared':budgetSubview==='brief'?'brief':'personal'));
  return {v:1,department:window.ULJU_DEPT,owner:S.selectedOwner,view,page:pg,lastPage:lastVisitedPage,year:$('fiscal-year')?.value||'2026',scrollX:window.scrollX,scrollY:window.scrollY};
 }
 function staged(kind,file){
  if(!file||busy)return;
  const d=stageDefs[kind]; if(!d)return;
  const isPdf=kind==='pdf';
  if(!file.name.toLowerCase().endsWith(d.ext)){alert('올바른 파일 확장자를 선택해 주세요.');refreshStageCard(kind);return;}
  if(isPdf&&b || !isPdf&&x){alert('이 자료는 이미 적용되어 있습니다. 시연 초기화 후 다시 실행할 수 있습니다.');return;}
  // View metadata is optional: never block source updates if a screen state cannot be read.
  let resume;
  try{resume=captureDemoView();}catch(e){console.warn('시연 화면 상태 저장:',e);resume={v:1,department:window.ULJU_DEPT,owner:S.selectedOwner,view:'personal',year:'2026'};}
  setChosen(kind,file);
  busy=true;pdf.disabled=true;xlsx.disabled=true;
  Object.values(stageDefs).forEach(info=>info.zone?.setAttribute('aria-disabled','true'));
  d.zone.classList.remove('is-ready');
  d.zone.classList.add('is-processing');
  const wrap=$('demo-progress-wrap'),fill=$('demo-progress-fill'),label=$('demo-progress-status');
  if(wrap)wrap.hidden=false;
  const ticks=[3,8,14,21,29,38,48,59,70,80,88,94,100];
  let pc=0;
  function tick(){
   if(!document.contains(pdf)){busy=false;return;}
   const value=ticks[Math.min(pc,ticks.length-1)];
   if(fill)fill.style.width=value+'%';
   d.zone.style.setProperty('--progress',value);
   if(label)label.textContent=d.progressText[Math.min(d.progressText.length-1,Math.floor(pc/3.25))]+' · '+value+'%';
   pc++;
   if(pc<ticks.length){setTimeout(tick,320);return;}
   d.zone.classList.remove('is-processing');
   d.zone.classList.add('is-complete');
   d.status.textContent=d.appliedName;
   d.file.textContent=file.name;
   if(stageResult)stageResult.textContent=d.resultText;
   try{sessionStorage.setItem('ulju-demo-resume',JSON.stringify({...resume,modalOpen:!$('ex-modal').hidden}));localStorage.setItem(isPdf?flagBudget:flagExecution,'latest');
    if(!isPdf)localStorage.setItem('ulju-wallet-report-asof-v29-demo','2026-12-13');
    // Never leak or use uploaded bytes; the file selector only triggers a prevalidated internal demo snapshot.
    setTimeout(()=>location.reload(),900);
   }catch(e){try{sessionStorage.removeItem('ulju-demo-resume');}catch(_){}busy=false;pdf.disabled=false;xlsx.disabled=false;Object.values(stageDefs).forEach(info=>info.zone?.removeAttribute('aria-disabled'));alert('시연 저장 상태를 변경할 수 없습니다. 로컬 저장소를 확인해 주세요.');}
  }
  tick();
 }
 pdf?.addEventListener('change',e=>{staged('pdf',e.target.files?.[0]);});
 xlsx?.addEventListener('change',e=>{staged('xlsx',e.target.files?.[0]);});
 Object.entries(stageDefs).forEach(([kind,d])=>{
  if(!d.zone)return;
  ['dragenter','dragover'].forEach(type=>d.zone.addEventListener(type,e=>{e.preventDefault();if(busy)return;clearDrag();d.zone.classList.add('is-dragover');}));
  ['dragleave','dragend'].forEach(type=>d.zone.addEventListener(type,e=>{if(e.target===d.zone||e.currentTarget===d.zone)d.zone.classList.remove('is-dragover');}));
  d.zone.addEventListener('drop',e=>{e.preventDefault();clearDrag();staged(kind,e.dataTransfer?.files?.[0]);});
 });
 // User data is independent of the demo source stages. Leave any legacy snapshot intact.
 try{
  const raw=sessionStorage.getItem('ulju-demo-resume');
  if(raw){
   sessionStorage.removeItem('ulju-demo-resume');
   const resume=raw==='updates'?null:JSON.parse(raw);
   if(resume&&resume.v===1&&resume.department===window.ULJU_DEPT){
    try{
    pickProfile(S.owners.includes(resume.owner)?resume.owner:S.selectedOwner);
    if(resume.view==='select'){
     setMainView('select');
     const safePage=n=>Math.min(Math.max(0,Number.isInteger(n)?n:0),Math.max(0,IMAGES.length-1));
     goPage(safePage(resume.page));lastVisitedPage=safePage(resume.lastPage);
    }else if(resume.view==='shared'){setBudgetSubview('shared');}
     else if(resume.view==='brief'){setBudgetSubview('brief');}
    else if(resume.view==='execution'){setMainView('home');showSimpleExecution();}
    else{setMainView('home');}
    // The historical-year module is private to its own script. Use its existing UI event.
    if(resume.view==='personal'&&['2024','2025'].includes(resume.year)){
     const yearControl=$('fiscal-year');
     if(yearControl){yearControl.value=resume.year;yearControl.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    }catch(e){console.warn('시연 탭 복원:',e);}
    if(resume.modalOpen!==false)$('side-import')?.click();
    // Restore scroll after focus and layout; the early guard prevents the profile gate flashing.
    window.scrollTo({left:Number(resume.scrollX)||0,top:Number(resume.scrollY)||0,behavior:'instant'});
   }else if(raw==='updates'){
    pickProfile(S.selectedOwner);$('side-import')?.click();
   }
  }
 }catch(e){console.warn('시연 화면 복원:',e)}
 finally{document.documentElement.classList.remove('ulju-demo-resuming');}
 $('demo-reset')?.addEventListener('click',()=>{
  if(busy)return;
  if(!confirm('예산서와 집행자료만 초기화할까요?\n본예산(30쪽)·11월 20일 집행자료로 복귀합니다.\n담당자·팀·예산 배분·지출 연결·사용계획 등 현재 사용자 데이터는 그대로 유지됩니다.'))return;
  try{
   // Persist current user data before resetting only the source stage flags. Abort if saving fails.
   S.draftsByOwner[S.selectedOwner]={keys:[...S.draftKeys],details:[...S.draftDetails]};
   localStorage.setItem(KEY,JSON.stringify(S));
   localStorage.removeItem(flagBudget);localStorage.removeItem(flagExecution);
   localStorage.removeItem('ulju-budget-v25-execution-json-override-demo');
   localStorage.removeItem('ulju-wallet-report-asof-v29-demo');
   // Preserve edition metadata for allocations belonging to the supplementary budget.
   // Do not delete the shared non-demo execution backup.
   sessionStorage.removeItem('ulju-demo-resume');
   // Never replace or delete the wallet during demo reset.
   localStorage.setItem('ulju-dept','건강관리과');
   location.reload();
  }catch(e){alert('초기화 실패: '+String(e.message||e));}
 });
})();
