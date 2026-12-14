/* V32: cumulative expenditure imports. The built-in budget remains unchanged.
   JSZip v3.10.1 is embedded in the single HTML (see its included license). */
(()=>{
'use strict';
const $=id=>document.getElementById(id),safe=s=>esc(s),number=n=>Number.isFinite(n)?new Intl.NumberFormat('ko-KR').format(n):'—';
const STORAGE_BACKUP='ulju-wallet-v32-exec-backup';
const DATA_FIELDS=['reference','project','stat','head','description','amount','proposalAmount','date','proposalDate','paid','paidDate','status'];
const FIELD_LABELS={reference:'결의번호 (가능하면 선택)',project:'세부사업명 *',stat:'통계목 코드 *',head:'편성목 (선택)',description:'지출 적요 *',amount:'결의금액 (원) *',proposalAmount:'원인행위금액 (선택)',date:'결의일자 *',proposalDate:'원인행위일자 (선택)',paid:'지급정보 확인여부 (선택)',paidDate:'지급일자 (선택)',status:'결의상태 (선택)'};
const CANDIDATES={
 reference:['지출결의번호','지출결의서번호','결의문서번호','결의번호','전표번호','지출번호','문서번호','거래id','관리번호','결의id','회계일련번호'],
 project:['세부사업명','세부사업','사업명','예산사업명','사업'],stat:['통계목코드','통계목명','통계목','목세목','목-세목','세출과목','예산과목','과목코드','과목'],head:['편성목코드','편성목','목코드','목'],
 description:['지출적요','결의적요','집행내용','사업내용','지출내용','적요','품명','거래내용','내용'],
 amount:['결의금액','지출결의금액','결의액','결정금액','지출금액','집행금액','금액'],
 proposalAmount:['원인행위금액','품의금액','원인행위액','요구금액'],
 date:['결의일자','지출결의일자','결의일','지출일자','지출일','집행일자','발생일자','거래일자','날짜'],
 proposalDate:['원인행위일자','품의일자','원인행위일'],paid:['지급정보확인','지급확인여부','지급확인','지급여부','지급상태','지급구분','지급처리','지급정보'],
 paidDate:['지급일자','지급일','이체일자','이체일'],status:['결의상태','처리상태','결의진행상태','진행상태','상태']
};
const MUST=['project','stat','description','amount','date'];
let uploadFile=null,parsedSheets=[],chosenRows=[],headerRowIndex=0,columns=[],preview=null,compare=null;
const NOTE='새 파일에서 빠진 거래는 자동 삭제하지 않습니다. 주간 조회 엑셀도 누적 반영할 수 있지만, 그 기간에 포함되지 않은 거래는 추가되지 않습니다.';
function normalizeText(v){return String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[‐‑‒–—−]/g,'-');}
function tight(v){return normalizeText(v).replace(/[\s·•._()\[\]]/g,'').toLowerCase();}
function normDesc(v){return tight(v).replace(/[“”"'`]/g,'');}
function trimCell(v){return String(v??'').trim();}
function dateOf(v){
 if(v===null||v===undefined||String(v).trim()==='')return '';
 if(typeof v==='number'&&!Number.isNaN(v)){
  if(v>20000&&v<90000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);return d.toISOString().slice(0,10);}
  if(v>=19000101&&v<=21991231)v=String(v);
 }
 if(v instanceof Date&&!Number.isNaN(v.valueOf()))return v.toISOString().slice(0,10);
 let s=normalizeText(v).replace(/[년월]/g,'-').replace(/일/g,'').replace(/[.\/]/g,'-').replace(/\s.*$/,'').replace(/-+$/,'');
 if(/^\d{4}-\d{2}-\d{2}T/.test(s))s=s.slice(0,10);
 if(/^\d{8}$/.test(s))s=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);
 if(/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)){let [y,m,d]=s.split('-');s=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');}
 return /^\d{4}-\d{2}-\d{2}$/.test(s)&&reportValidDate(s)?s:'';
}
function integerOf(v){
 if(typeof v==='number')return Number.isSafeInteger(v)?v:null;
 const s=String(v??'').replace(/[₩원,\s]/g,'').replace(/^\((.+)\)$/,'-$1');if(!s)return null;
 const n=Number(s);return Number.isSafeInteger(n)?n:null;
}
function paidState(row,sel){
 if(sel.paid<0&&sel.paidDate<0&&sel.status<0)return null;
 const p=sel.paid>=0?normalizeText(row[sel.paid]||''):'';
 const paidDate=sel.paidDate>=0?dateOf(row[sel.paidDate]):'';
 const state=sel.status>=0?normalizeText(row[sel.status]||''):'';
 if(p){if(/^(미확인|미지급|아니오|아니요|n|no|false|0|대기|지급대기|미처리)$/i.test(p)||/미지급|지급전|미확인|미처리/.test(p))return false;
  if(/^(확인|예|y|yes|true|1|완료|지급|지급완료)$/i.test(p)||/지급완료|지급확인|이체완료|지급처리완료/.test(p))return true;
  if(dateOf(p))return true;
 }
 if(paidDate)return true;
 if(/취소|반려|삭제|무효/.test(state))return false;
 if(/지급완료|이체완료|지급확인/.test(state))return true;
 if(/미지급|지급대기|지급전|미확인/.test(state))return false;
 return null; // 결의확정 alone is not proof of 지급정보 확인.
}
function headersScore(row){
 const cells=row.map(tight);let n=0;for(const k of ['project','stat','description','amount','date'])if(cells.some(c=>CANDIDATES[k].some(a=>tight(a)===c)))n+=2;
 for(const k of ['reference','paid','paidDate','status','head'])if(cells.some(c=>CANDIDATES[k].some(a=>tight(a)===c)))n++;
 return n;
}
function discoverSheetRows(){
 if(!parsedSheets.length)return;
 const select=$('ex-sheet');select.innerHTML=parsedSheets.map((sh,i)=>`<option value="${i}">${safe(sh.name)} (${number(sh.rows.length)}행)</option>`).join('');
 let winner={idx:0,score:-1};parsedSheets.forEach((sh,i)=>{let score=Math.max(...sh.rows.slice(0,35).map(headersScore),0);if(score>winner.score)winner={idx:i,score};});select.value=String(winner.idx);
 chooseSheet(winner.idx);
}
function chooseSheet(i){
 chosenRows=parsedSheets[i]?.rows||[];
 const maxN=Math.max(...chosenRows.slice(0,75).map(r=>r.length),0);
 if(!chosenRows.length||maxN<4)throw Error('선택한 시트에서 표 형태의 데이터를 찾지 못했습니다.');
 const idx=chosenRows.slice(0,35).reduce((best,row,j)=>headersScore(row)>best.score?{i:j,score:headersScore(row)}:best,{i:0,score:-1}).i;
 const h=$('ex-header');h.innerHTML=chosenRows.slice(0,Math.min(35,chosenRows.length)).map((r,j)=>`<option value="${j}">${j+1}행 — ${safe(r.slice(0,6).map(trimCell).join(' | ').slice(0,105))}</option>`).join('');h.value=String(idx);chooseHeader(idx);
}
function chooseHeader(idx){
 headerRowIndex=idx;
 const head=chosenRows[idx]||[];const maxN=Math.min(90,Math.max(head.length,...chosenRows.slice(idx,idx+4).map(r=>r.length),0));
 columns=Array.from({length:maxN},(_,j)=>({idx:j,label:trimCell(head[j])||`열 ${j+1}`}));
 const names=columns.map(c=>tight(c.label));
 const picks={};const used=new Set();
 for(const k of ['reference','project','stat','head','description','amount','proposalAmount','date','proposalDate','paid','paidDate','status']){
  let j=names.findIndex((s,i)=>!used.has(i)&&CANDIDATES[k].some(a=>tight(a)===s));
  if(j<0)j=names.findIndex((s,i)=>!used.has(i)&&CANDIDATES[k].some(a=>tight(a).length>=3&&(s.includes(tight(a))||tight(a).includes(s)&&s.length>=3)));
  picks[k]=j;if(j>=0)used.add(j);
 }
 const list=$('ex-map-fields');list.innerHTML=DATA_FIELDS.map(k=>`<label class="ex-form-field"><span>${safe(FIELD_LABELS[k])}</span><select id="ex-field-${k}" aria-label="${safe(FIELD_LABELS[k])}"><option value="-1">사용 안 함</option>${columns.map(c=>`<option value="${c.idx}" ${c.idx===picks[k]?'selected':''}>${safe(c.label)} (${c.idx+1}열)</option>`).join('')}</select></label>`).join('');
 updatePreview();
}
function selectedColumns(){let p={};for(const k of DATA_FIELDS)p[k]=Number($('ex-field-'+k)?.value??-1);return p;}
function projectKey(project,rawStat,rawHead){
 const p=tight(project),ss=normalizeText(rawStat),hs=normalizeText(rawHead);
 if(!p||!ss)return {error:'세부사업 또는 통계목이 비어 있음'};
 let code=(ss.match(/(?<!\d)(\d{3})\s*[-‐–— ]\s*(\d{2})(?!\d)/)||[]);
 let c=code[1]?code[1]+'-'+code[2]:'';
 if(!c){let major=(hs.match(/(?<!\d)(\d{3})(?!\d)/)||[])[1];let minor=(ss.match(/^(\d{2})(?!\d)/)||[])[1];if(major&&minor)c=major+'-'+minor;}
 if(!c){ // Stat name is accepted only when unique within this project
  const filtered=BUDGET.filter(b=>tight(b.project)===p&&tight(b.stat.replace(/^\d+\s*/,''))===tight(ss.replace(/^\d+\s*/,'')));
  if(filtered.length===1)return {key:filtered[0].key};
  return {error:'통계목 코드 확인 필요'};
 }
 const matches=BUDGET.filter(b=>tight(b.project)===p&&b.code===c);
 if(matches.length===1)return {key:matches[0].key};
 return {error:matches.length?'예산 과목 중복':'현재 예산서에 없는 사업·통계목'};
}
function importRows(){
 const sel=selectedColumns();const missing=MUST.filter(k=>sel[k]<0);
 if(missing.length)throw Error('필수 열을 선택해 주세요: '+missing.map(k=>FIELD_LABELS[k]).join(', '));
 const rows=[],issues=[],skip=[];
 const body=chosenRows.slice(headerRowIndex+1);
 body.forEach((row,offset)=>{
  const index=headerRowIndex+offset+2;
  if(!row.some(v=>trimCell(v)!==''))return;
  const project=row[sel.project],stat=row[sel.stat],head=sel.head>=0?row[sel.head]:'';
  const description=trimCell(row[sel.description]),amount=integerOf(row[sel.amount]),dt=dateOf(row[sel.date]);
  if(!trimCell(project)&&!trimCell(stat)&&!description&&amount===null)return; // Footer/blank
  const found=projectKey(project,stat,head);
  if(found.error||amount===null||Math.abs(amount)>1e14||!description||!dt){issues.push({line:index,reason:found.error||(!dt?'날짜 형식 확인 필요':!description?'지출 적요 누락':'결의금액 확인 필요'),what:`${trimCell(project)} / ${trimCell(stat)} · ${description.slice(0,36)}`});return;}
  const ref=sel.reference>=0?trimCell(row[sel.reference]):'';
  const state=sel.status>=0?trimCell(row[sel.status]):null;
  const a=sel.proposalAmount>=0?integerOf(row[sel.proposalAmount]):null;
  const propdate=sel.proposalDate>=0?dateOf(row[sel.proposalDate]):null;
  rows.push({i:'',k:found.key,d:description,v:amount,a,dt,propdate,paid:paidState(row,sel),state,sourceRef:ref,sourceFileRow:index});
 });
 if(!rows.length)throw Error('연결 가능한 거래가 없습니다. 열 선택과 예산 과목을 확인해 주세요.');
 return {rows,issues,skipped:skip};
}
function identExact(r){return [r.k,normDesc(r.d),r.dt,r.v].join('|');}
function identApprox(r){return [r.k,normDesc(r.d),r.dt].join('|');}
function identRef(r){return String(r.sourceRef||'').trim()?`${r.k}|${tight(r.sourceRef)}`:'';}
function indexOfRows(rows,fn){const map=new Map();for(const r of rows){const k=fn(r);if(!k)continue;if(!map.has(k))map.set(k,[]);map.get(k).push(r);}return map;}
function identicalMain(a,b){return a.k===b.k&&normDesc(a.d)===normDesc(b.d)&&a.dt===b.dt&&a.v===b.v&&a.paid===b.paid&&a.state===b.state&&a.a===b.a;}
function checkDiff(original,latest){let fields=[];for(const k of ['k','d','v','a','dt','paid','state','propdate'])if(String(original[k]??'')!==String(latest[k]??''))fields.push(k);return fields;}
function stableUniqueTag(row){let s=identRef(row)||identExact(row);let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return 'import_'+(h>>>0).toString(36);}
function simulateUpdate(newRows){
 const base=EX_ROWS;const exMap=indexOfRows(base,identExact),approxMap=indexOfRows(base,identApprox),refMap=indexOfRows(base,identRef);
 const newRefs=indexOfRows(newRows,identRef),newExact=indexOfRows(newRows,identExact),newApprox=indexOfRows(newRows,identApprox);
 const consumed=new Set(),actions=[],ambiguous=[],updated=[],added=[],unchanged=[];
 const oldRefGlobal=indexOfRows(base,r=>tight(r.sourceRef||''));
 const warnings=[],usedIds=new Set(base.map(r=>r.i));
 const addAmbiguous=(r,reason)=>ambiguous.push({r,reason});
 for(const r of newRows){
  const ref=identRef(r),exact=identExact(r),app=identApprox(r);
  if(ref&&(newRefs.get(ref)||[]).length>1){addAmbiguous(r,'파일 안에서 결의번호가 중복됨');continue;}
  if(ref && (oldRefGlobal.get(tight(r.sourceRef))||[]).some(x=>x.k!==r.k)){addAmbiguous(r,'같은 결의번호가 다른 예산과목에 있음. 수동 확인 필요');continue;}
  // If duplicate descriptors exist without a strong ref, require user verification.
  if(!ref&&(newExact.get(exact)||[]).length>1){addAmbiguous(r,'같은 날짜·적요·금액이 중복되고 결의번호가 없음');continue;}
  let old=null;
  if(ref){const refs=refMap.get(ref)||[];if(refs.length>1){addAmbiguous(r,'기존 결의번호가 중복됨');continue;}if(refs.length===1)old=refs[0];}
  if(!old){const exacts=(exMap.get(exact)||[]).filter(x=>!consumed.has(x.i));
   if(exacts.length===1)old=exacts[0];else if(exacts.length>1){addAmbiguous(r,'기존에 동일 거래가 여러 건 있음');continue;}
  }
  if(!old){const approximates=(approxMap.get(app)||[]).filter(x=>!consumed.has(x.i));
   if(approximates.length===1 && (newApprox.get(app)||[]).length===1)old=approximates[0];
   else if(approximates.length>1||(newApprox.get(app)||[]).length>1){addAmbiguous(r,'금액 변경 여부를 안전하게 판별할 수 없음');continue;}
  }
  if(old){
   if(consumed.has(old.i)){addAmbiguous(r,'동일 기존 거래에 중복 연결 시도');continue;}
   if(ref&&old.sourceRef&&identRef(old)!==ref){addAmbiguous(r,'기존 결의번호가 달라서 자동 연결 불가');continue;}
   consumed.add(old.i);
   const next={...old,...r,i:old.i,a:r.a===null?old.a:r.a,paid:r.paid===null?old.paid:r.paid,state:r.state===null?old.state:r.state,propdate:r.propdate===null?old.propdate:r.propdate,sourceRef:r.sourceRef||old.sourceRef||'',sourceFileRow:undefined};
   const diff=checkDiff(old,next);
   if(diff.length){if(diff.some(f=>['v','k','d','dt'].includes(f))&&(S.executionShares||[]).some(x=>x.row===old.i))next.needsReview=true;updated.push({before:old,after:next,fields:diff});actions.push({kind:'change',r:next});}
   else {unchanged.push(old.i);if(!old.sourceRef&&r.sourceRef)actions.push({kind:'stamp',r:next});}
  }else{
   let id=stableUniqueTag(r),suffix=0;while(usedIds.has(id)){suffix++;id=stableUniqueTag(r)+'_'+suffix;}
   usedIds.add(id);const next={...r,i:id,a:r.a??r.v,paid:r.paid??false,state:r.state??'',propdate:r.propdate??'',sourceFileRow:undefined};
   added.push(next);actions.push({kind:'new',r:next});
  }
 }
 const missing=base.filter(r=>!consumed.has(r.i));
 const changedAssign=updated.filter(x=>x.fields.some(f=>['v','k','d','dt'].includes(f))&&S.executionShares?.some(s=>s.row===x.before.i));
 return {actions,ambiguous,updated,added,unchanged,missing,changedAssign,oldCount:base.length,baseAsOf:EX_SOURCE.asof,inputCount:newRows.length};
}
function latestDate(rows){return rows.reduce((best,r)=>r.dt>best?r.dt:best,'');}
function reveal(text,error=false){const el=$('ex-alert');el.textContent=text;el.classList.toggle('error',error);el.hidden=false;}
function updatePreview(){
 if(!chosenRows.length)return;
 const p=$('ex-raw-preview'),sel=selectedColumns();
 p.innerHTML=`<table><thead><tr>${columns.slice(0,12).map(c=>`<th>${safe(c.label)}</th>`).join('')}</tr></thead><tbody>${chosenRows.slice(headerRowIndex+1,headerRowIndex+5).map(row=>`<tr>${columns.slice(0,12).map(c=>`<td>${safe(trimCell(row[c.idx]).slice(0,75))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 $('ex-preview-meta').textContent=`${number(Math.max(0,chosenRows.length-headerRowIndex-1))}행 · 열 구성을 확인하고 [비교하기]를 누르세요.`;
 $('ex-preview').hidden=false;preview=null;compare=null;$('ex-result').hidden=true;
}
function displayCompare(){
 const result=$('ex-result');result.hidden=false;
 $('ex-summary').innerHTML=[['기존 유지',compare.unchanged.length],['신규',compare.added.length],['변경',compare.updated.length],['확인 필요',compare.ambiguous.length+preview.issues.length]].map(([label,count])=>`<div class="ex-kpi"><small>${label}</small><strong>${number(count)}건</strong></div>`).join('');
 const pieces=[];
 if(compare.missing.length)pieces.push(`새 파일에서 찾지 못한 기존 거래 ${number(compare.missing.length)}건은 삭제하지 않습니다.`);
 if(compare.ambiguous.length)pieces.push(`동일 거래인지 불확실한 ${number(compare.ambiguous.length)}건은 반영하지 않았습니다.`);
 if(preview.issues.length)pieces.push(`예산 과목·필수값 문제로 ${number(preview.issues.length)}행을 반영하지 않습니다.`);
 if(compare.changedAssign.length)pieces.push(`이미 예산에 연결한 거래 중 금액·사업·날짜 등이 바뀐 ${number(compare.changedAssign.length)}건은 연결 금액을 재확인해야 합니다.`);
 if(compare.added.length>30&&compare.added.length>compare.unchanged.length*3)pieces.push('신규가 유난히 많습니다. 기준일·사업·통계목·날짜 열을 다시 확인하세요. 다른 방식으로 추출한 동일 지출이 중복될 수 있습니다.');
 $('ex-result-notes').textContent=pieces.join(' ')||'확인되지 않은 충돌이 발견되지 않았습니다.';
 const issueList=[...preview.issues.map(i=>`엑셀 ${i.line}행: ${i.reason} — ${i.what}`),...compare.ambiguous.map(i=>`중복/불확실: ${i.reason} — ${i.r.d.slice(0,45)}`),...compare.changedAssign.map(i=>`연결 재확인: ${i.before.i} · ${i.after.d.slice(0,40)}`)];
 $('ex-issue-details').hidden=!issueList.length;
 $('ex-issue-list').textContent=issueList.slice(0,70).join('\n')+(issueList.length>70?`\n… 외 ${issueList.length-70}건`: '');
 const date=latestDate(preview.rows);const today=new Date();const d=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
 const asof=$('ex-asof');if(!asof.value)asof.value=EX_SOURCE.asof>date?EX_SOURCE.asof:date||d;
 const newDateRange=preview.rows.reduce((p,r)=>({min:!p.min||r.dt<p.min?r.dt:p.min,max:!p.max||r.dt>p.max?r.dt:p.max}),{min:'',max:''});
 $('ex-file-range').textContent=`업로드 파일의 거래일: ${newDateRange.min||'—'} ~ ${newDateRange.max||'—'}`;
 $('ex-commit').disabled=!(compare.added.length+compare.updated.length+compare.actions.filter(a=>a.kind==='stamp').length);
 $('ex-result').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function backupSource(){
 const snapshot={savedAt:new Date().toISOString(),source:{asof:EX_SOURCE.asof,rows:EX_ROWS.map(r=>({...r}))},decisions:{executionShares:structuredClone(S.executionShares||[]),executionIgnored:structuredClone(S.executionIgnored||[])}};
 localStorage.setItem(STORAGE_BACKUP,JSON.stringify(snapshot));
 return snapshot;
}
function applyComparison(){
 if(!isAdminOwner()){reveal('자료관리자만 집행자료를 업데이트할 수 있어요.',true);return;}
 if(!preview||!compare)return;
 const asof=$('ex-asof').value;
 if(!reportValidDate(asof)){reveal('올바른 자료 기준일을 선택해 주세요.',true);return;}
 if(asof<EX_SOURCE.asof && !confirm('현재 자료 기준일보다 이전 날짜입니다. 기존 자료를 유지하면서 거래만 비교 반영할까요?'))return;
 if(!confirm(`${number(compare.added.length)}건 신규 · ${number(compare.updated.length)}건 변경을 적용할까요?\n기존 연결·무시 기록은 유지하고 누락 거래는 삭제하지 않습니다.`))return;
 const prev=JSON.stringify({asof:EX_SOURCE.asof,rows:EX_ROWS});
 try{
  backupSource();
  const map=new Map(EX_ROWS.map(r=>[r.i,{...r}]));
  for(const action of compare.actions)map.set(action.r.i,action.r);
  const next={asof:asof>EX_SOURCE.asof?asof:EX_SOURCE.asof,rows:[...map.values()]};
  const snapshot=validateExecutionJson(next);
  localStorage.setItem(SOURCE_OVERRIDE_KEY,JSON.stringify(snapshot));
  EX_SOURCE.asof=snapshot.asof;EX_ROWS.splice(0,EX_ROWS.length,...snapshot.rows);
  rebuildExecutionIndexes();exPage=0;renderSourceStatus();renderDashboard();
  $('ex-current-date').textContent=padDate(EX_SOURCE.asof);$('ex-current-count').textContent=number(EX_ROWS.length)+'건';
  $('ex-undo').disabled=false;
  $('ex-commit').disabled=true;
  reveal(`업데이트 완료 · 신규 ${number(compare.added.length)}건, 변경 ${number(compare.updated.length)}건. 기존 처리기록을 보존했습니다.`,false);
  preview=null;compare=null;
 }catch(e){
  try{const old=JSON.parse(prev);EX_SOURCE.asof=old.asof;EX_ROWS.splice(0,EX_ROWS.length,...old.rows);rebuildExecutionIndexes();localStorage.setItem(SOURCE_OVERRIDE_KEY,prev);renderDashboard();}catch(_){}
  reveal('저장하지 못했습니다. 브라우저 저장공간을 확인하고 백업을 이용해 주세요. '+String(e.message||e),true);
 }
}
function undoLast(){if(!isAdminOwner()){reveal('자료관리자 전용 기능입니다.',true);return;}const raw=localStorage.getItem(STORAGE_BACKUP);if(!raw){reveal('복원할 직전 백업이 없습니다.',true);return;}
 if(!confirm('직전 업데이트 이전 집행자료와 연결·무시 기록으로 되돌릴까요?'))return;
 try{const item=JSON.parse(raw),src=validateExecutionJson(item.source);localStorage.setItem(SOURCE_OVERRIDE_KEY,JSON.stringify(src));EX_SOURCE.asof=src.asof;EX_ROWS.splice(0,EX_ROWS.length,...src.rows);rebuildExecutionIndexes();S.executionShares=item.decisions.executionShares||[];S.executionIgnored=item.decisions.executionIgnored||[];persist();localStorage.removeItem(STORAGE_BACKUP);$('ex-undo').disabled=true;renderSourceStatus();renderDashboard();$('ex-current-date').textContent=padDate(src.asof);$('ex-current-count').textContent=number(EX_ROWS.length)+'건';reveal('직전 자료로 복원했습니다.');
 }catch(e){reveal('복원 실패: '+String(e.message||e),true);}
}
function downloadBackup(){
 if(!isAdminOwner())return;
 const obj={note:'집행자료와 담당자별 지출 연결·무시 기록 백업',source:{asof:EX_SOURCE.asof,rows:EX_ROWS},decisions:{executionShares:S.executionShares||[],executionIgnored:S.executionIgnored||[]}};
 const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='내예산꾸러미_집행자료백업_'+EX_SOURCE.asof+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function parseCSV(text){
 let lines=[],row=[],word='',quote=false;
 const delim=(text.split(/\r?\n/).slice(0,5).join('\n').match(/\t/g)||[]).length>(text.split(/\r?\n/).slice(0,5).join('\n').match(/,/g)||[]).length?'\t':',';
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){word+='"';i++;}else quote=!quote;}
 else if(!quote&&c===delim){row.push(word);word='';}else if(!quote&&(c==='\r'||c==='\n')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(word);word='';if(row.some(x=>x.trim()))lines.push(row);row=[];}else word+=c;
 }
 row.push(word);if(row.some(x=>x.trim()))lines.push(row);return lines;
}
function parseXML(s){const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.querySelector('parsererror'))throw Error('엑셀 내부 XML을 읽을 수 없습니다.');return doc;}
function localNameElements(parent,name){return [...parent.getElementsByTagName('*')].filter(el=>el.localName===name);}
async function parseXlsx(file){
 if(typeof JSZip==='undefined')throw Error('엑셀 파일을 읽는 모듈이 준비되지 않았습니다.');
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 if(!zip.file('xl/workbook.xml'))throw Error('올바른 .xlsx 파일이 아닙니다. .xls 파일은 엑셀에서 .xlsx로 다시 저장해 주세요.');
 const workbook=parseXML(await zip.file('xl/workbook.xml').async('string'));
 const relFile=zip.file('xl/_rels/workbook.xml.rels');if(!relFile)throw Error('시트 연결정보를 찾을 수 없습니다.');
 const relDoc=parseXML(await relFile.async('string'));
 const rels=new Map(localNameElements(relDoc,'Relationship').map(e=>[e.getAttribute('Id'),e.getAttribute('Target')]));
 let strs=[];
 if(zip.file('xl/sharedStrings.xml')){const doc=parseXML(await zip.file('xl/sharedStrings.xml').async('string'));strs=localNameElements(doc,'si').map(si=>localNameElements(si,'t').map(t=>t.textContent).join(''));}
 const sheets=[];
 for(const sh of localNameElements(workbook,'sheet')){
  const id=sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  let target=rels.get(id);if(!target)continue;
  target=target.replace(/^\//,'').replace(/\\/g,'/');if(!target.startsWith('xl/'))target='xl/'+target;target=target.replace(/^xl\/\.\.\//,'');
  const filePart=zip.file(target);if(!filePart)continue;
  const doc=parseXML(await filePart.async('string'));
  const rows=[];
  let prev=0;
  for(const node of localNameElements(doc,'row')){
   const index=Number(node.getAttribute('r'))||prev+1;prev=index;
   if(index>100000)throw Error('행이 너무 많은 파일입니다. 조회 범위를 줄여 주세요.');
   let cells=[];
   for(const cell of [...node.children].filter(el=>el.localName==='c')){
    const addr=cell.getAttribute('r')||'';const letters=(addr.match(/^[A-Z]+/)||[])[0]||'';
    let col=0;for(const ch of letters)col=col*26+ch.charCodeAt(0)-64;col=Math.max(0,col-1);
    const type=cell.getAttribute('t');const val=localNameElements(cell,'v')[0]?.textContent;
    let parsed='';
    if(type==='inlineStr')parsed=localNameElements(cell,'t').map(n=>n.textContent).join('');
    else if(type==='s')parsed=strs[Number(val)]??'';
    else if(type==='b')parsed=val==='1';
    else if(type==='str'||type==='e')parsed=val||'';
    else if(val!==undefined&&val!==null)parsed=val!==''&&!Number.isNaN(Number(val))?Number(val):val;
    cells[col]=parsed;
   }
   if(cells.some(v=>v!==undefined&&String(v)!==''))rows.push(cells);
  }
  sheets.push({name:sh.getAttribute('name')||'시트',rows});
 }
 return sheets;
}
async function parseFile(file){
 if(!isAdminOwner())return;
 if(!file) return;
 try{
  $('ex-result').hidden=true;$('ex-preview').hidden=true;preview=null;compare=null;
  reveal('엑셀을 읽고 있습니다…');
  if(file.size>18*1024*1024)throw Error('파일 크기는 18MB 이하여야 합니다.');
  const type=file.name.toLowerCase();
  if(type.endsWith('.xlsx'))parsedSheets=await parseXlsx(file);
  else if(type.endsWith('.csv')||type.endsWith('.tsv')){
   const buf=await file.arrayBuffer();let text=new TextDecoder('utf-8').decode(buf);
   if((text.match(/\uFFFD/g)||[]).length>1)text=new TextDecoder('euc-kr').decode(buf);
   parsedSheets=[{name:'CSV / 텍스트',rows:parseCSV(text.replace(/^\uFEFF/,''))}];
  }else throw Error('지원 형식은 .xlsx 또는 .csv입니다. 오래된 .xls는 .xlsx로 변환해 주세요.');
  if(!parsedSheets.length)throw Error('표가 들어 있는 시트를 찾지 못했습니다.');
  uploadFile=file;discoverSheetRows();reveal(`파일을 읽었습니다: ${file.name}. 열을 확인한 후 비교를 실행하세요.`);
 }catch(e){reveal('파일을 읽을 수 없습니다: '+String(e.message||e),true);}
}
function runCompare(){if(!isAdminOwner())return;try{preview=importRows();compare=simulateUpdate(preview.rows);displayCompare();reveal(`비교 완료 · 신규 ${number(compare.added.length)}건, 변경 ${number(compare.updated.length)}건, 검토 필요 ${number(compare.ambiguous.length+preview.issues.length)}건.`);}
 catch(e){preview=null;compare=null;$('ex-result').hidden=true;reveal('비교할 수 없습니다: '+String(e.message||e),true);}}
function showAdminAccessNotice(){
 const team=teamFor(S.selectedOwner);
 $('admin-access-owner').textContent=team?`${team.name} 자료관리자: ${team.admin||'미지정'}`:'소속 팀 자료관리자가 지정되지 않았습니다.';
 $('admin-access-dialog').hidden=false;
 $('admin-access-dismiss').focus();
}
function closeAdminAccessNotice(){$('admin-access-dialog').hidden=true;}
$('admin-access-dismiss').addEventListener('click',closeAdminAccessNotice);
$('admin-access-switch').addEventListener('click',()=>{closeAdminAccessNotice();showProfileGate();});
$('admin-access-dialog').addEventListener('click',e=>{if(e.target.id==='admin-access-dialog')closeAdminAccessNotice();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('admin-access-dialog').hidden)closeAdminAccessNotice();});
function openModal(){
 if(!isAdminOwner()){syncAdminAccess();showAdminAccessNotice();return;}
 if(typeof closeGuide==='function'&&document.getElementById('guide-modal')?.classList.contains('show'))closeGuide();
 $('ex-modal').hidden=false;document.body.classList.add('ex-open');$('ex-current-date').textContent=padDate(EX_SOURCE.asof);$('ex-current-count').textContent=number(EX_ROWS.length)+'건';try{$('ex-undo').disabled=!localStorage.getItem(STORAGE_BACKUP);}catch(_){$('ex-undo').disabled=true;}$('side-import').classList.add('active');$('ex-close').focus();
}
function closeModal(){$('ex-modal').hidden=true;document.body.classList.remove('ex-open');$('side-import').classList.remove('active');}
$('side-import').addEventListener('click',openModal);$('ex-close').addEventListener('click',closeModal);
$('ex-modal').addEventListener('click',e=>{if(e.target.id==='ex-modal')closeModal();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ex-modal').hidden){closeModal();}});
$('ex-file').addEventListener('change',e=>parseFile(e.target.files?.[0]));
$('ex-sheet').addEventListener('change',e=>chooseSheet(Number(e.target.value)));
$('ex-header').addEventListener('change',e=>chooseHeader(Number(e.target.value)));
$('ex-map-fields').addEventListener('change',updatePreview);
$('ex-compare').addEventListener('click',runCompare);
$('ex-commit').addEventListener('click',applyComparison);
$('ex-undo').addEventListener('click',undoLast);
$('ex-backup').addEventListener('click',downloadBackup);
$('ex-guide-toggle').addEventListener('click',()=>{$('ex-guide').hidden=!$('ex-guide').hidden;});
syncAdminAccess();
// Changed monetary allocations remain linked but are flagged until explicitly rechecked.
// 집행 패널: 금액 변경으로 재확인이 필요한 건수를 안내문 앞에 붙인다.
after('renderExecutionPanel',()=>{
 const relevant=exBudgetRelevant();const ownedIds=new Set(mine().map(a=>a.id));
 const n=EX_ROWS.filter(r=>r.needsReview&&relevant.has(r.k)&&(S.executionShares||[]).some(x=>x.row===r.i&&ownedIds.has(x.allocId))).length;
 if(n){const note=$('ex-match-note');if(note)note.textContent=`⚠ 금액 등 변경으로 연결 금액 재확인 ${n}건 · ‘내 처리 내역’에서 확인하세요. `+note.textContent;}
});
// 집행건 버튼: 변경 확인이 필요한 건에 '변경 확인 완료' 버튼을 앞에 추가.
after('exRecordActions',(actions,r,handled,myShares,ignored)=>{
 if(handled&&r.needsReview&&!ignored&&myShares.length)return `<button type="button" class="ex-review-action" data-ex-recheck="${safe(r.i)}">변경 확인 완료</button>`+actions;
 return actions;
});
$('ex-records').addEventListener('click',e=>{
 const btn=e.target.closest('[data-ex-recheck]');if(!btn)return;
 e.stopImmediatePropagation();
 const r=EX_ID.get(btn.dataset.exRecheck);if(!r||!r.needsReview)return;
 const shares=(S.executionShares||[]).filter(x=>x.row===r.i);
 if(shares.reduce((n,x)=>n+Math.abs(x.amount),0)>Math.abs(exRecordAmount(r))){
  toast('연결 금액이 변경된 지출액을 초과합니다. 연결을 먼저 조정해 주세요.');return;
 }
 if(!confirm('변경된 거래의 연결 금액을 확인했나요? 확인 상태로 표시할까요?'))return;
 try{r.needsReview=false;localStorage.setItem(SOURCE_OVERRIDE_KEY,JSON.stringify({asof:EX_SOURCE.asof,rows:EX_ROWS}));renderDashboard();toast('변경된 연결 금액을 확인했어요.');}
 catch(err){r.needsReview=true;reveal('확인 상태를 저장하지 못했습니다.',true);}
},true);


// V38: Historical years are read-only. All owner allocation and editing state remains tied to 2026.
// v98 — historical statistical-category funding extracted from the original 2024/2025 budget PDFs.
// Array entries are [national (국/기/균), city (시)] in KRW.
// Unspecified remainder of a known historical budget is attributed to 군 for display.
const HISTORICAL_FUNDING={"2024":{"재가한센인생계비지원@@301-01":[4524000,4524000],"에이즈환자진료비@@307-01":[23000000,11500000],"에이즈예방관리사업@@201-01":[0,500000],"성병및에이즈진단시약구매@@307-01":[5070000,2535000],"방역소독@@201-01":[0,5000000],"방역소독@@206-01":[0,13000000],"방역소독@@405-01":[0,2000000],"주요감염병표본감시사업@@201-01":[400000,400000],"주요감염병표본감시사업@@301-14":[840000,840000],"코로나19환자격리치료비지원@@307-01":[10000000,5000000],"생물테러초동대응요원교육및훈련지원@@201-03":[1600000,800000],"보건소결핵관리사업@@101-04":[34391000,17195000],"보건소결핵관리사업@@201-01":[14703000,7353000],"보건소결핵관리사업@@307-01":[29182000,14592000],"코로나19검사양성자조사@@301-14":[2400000,0],"국가예방접종실시@@307-01":[1597988000,798994000],"예방접종등록관리지원@@101-04":[16455000,8227000],"코로나19예방접종실시@@307-01":[257038000,128519000],"임산부건강진단사업@@307-01":[0,7175000],"여성과어린이건강증진사업@@201-01":[0,4520000],"여성과어린이건강증진사업@@301-11":[0,750000],"여성과어린이건강증진사업@@301-14":[0,3000000],"풍진및기형아검사@@307-01":[0,8900000],"대상포진예방접종실시@@307-01":[0,32004000],"산모신생아건강관리지원(전환사업)@@307-05":[0,830434000],"산후조리비지원사업@@301-02":[0,450500000],"모자보건사업보조인력비@@101-04":[3500000,1750000],"난임부부지원(전환사업)@@307-01":[0,338925000],"표준모자보건수첩제작@@307-05":[0,700000],"청소년산모임신출산의료비지원@@307-05":[670000,335000],"고위험임산부의료비지원@@307-01":[50000000,25000000],"기저귀및조제분유지원@@307-05":[280000000,140000000],"냉동난자사용보조생식술지원@@307-01":[2000000,1000000],"임신사전건강관리지원@@307-01":[71715000,35858000],"미숙아및선천성이상아의료비지원@@307-01":[24000000,12000000],"선천성대사이상검사및환아관리@@307-01":[15981000,7990000],"난청조기진단@@307-01":[7699000,3849000],"국가암관리(암검진자치단체보조)@@201-01":[1000000,500000],"국가암관리(암검진자치단체보조)@@307-05":[155312000,77656000],"저소득시민건강검진사업@@307-01":[0,28000000],"일반건강검진사업@@307-05":[27744000,3468000],"영유아검진비지원@@307-05":[2080000,260000],"발달장애정밀검사비지원@@307-01":[2840000,355000],"의료수급자건강검진안내홍보비@@201-01":[1000000,125000],"방문건강관리사업Ⅰ@@101-04":[23607000,11804000],"방문건강관리사업Ⅰ@@201-01":[750000,375000],"방문건강관리사업Ⅰ@@307-01":[14454000,7226000],"AIIoT기반어르신건강관리사업@@101-04":[23607000,11804000],"AIIoT기반어르신건강관리사업@@201-01":[29628000,14813000],"AIIoT기반어르신건강관리사업@@201-02":[210000,105000],"AIIoT기반어르신건강관리사업@@307-01":[2073000,1037000],"방문건강관리사업Ⅱ@@201-01":[0,37130000],"방문건강관리사업Ⅱ@@301-11":[0,100000],"방문건강관리사업Ⅱ@@307-01":[0,10520000],"희귀난치성질환자의료비지원사업@@307-05":[195602000,97801000],"암환자의료비지원(전환사업)@@307-01":[0,115500000],"재가암환자관리사업(전환사업)@@307-01":[0,3150000]},"2025":{"재가한센인생계비지원@@301-01":[7170000,7171000],"에이즈환자진료비@@307-01":[21896000,10948000],"에이즈예방관리사업@@201-01":[0,950000],"에이즈예방관리사업@@301-14":[0,1050000],"성병및에이즈진단시약구매@@307-01":[5070000,2535000],"주요감염병표본감시사업@@201-01":[400000,400000],"주요감염병표본감시사업@@301-14":[840000,840000],"보건소결핵관리사업@@101-04":[34736000,17368000],"보건소결핵관리사업@@201-01":[13991000,6996000],"보건소결핵관리사업@@307-01":[23656000,11828000],"국가예방접종실시@@307-01":[1544660000,772330000],"예방접종등록관리지원@@101-04":[16948000,8475000],"코로나19예방접종실시@@307-01":[922710000,461355000],"대상포진예방접종실시@@307-01":[0,15120000],"임산부건강진단사업@@307-01":[0,5600000],"여성과어린이건강증진사업@@201-01":[0,4905000],"여성과어린이건강증진사업@@301-11":[0,795000],"여성과어린이건강증진사업@@301-14":[0,4150000],"풍진및기형아검사@@307-01":[0,9400000],"산모신생아건강관리지원(전환사업)@@308-13":[0,830434000],"산모신생아재가돌봄서비스지원@@301-02":[0,98450000],"산후조리비지원사업@@301-02":[0,459000000],"난임부부지원(전환사업)@@307-01":[0,392490000],"영구불임예상난자·정자냉동지원@@307-01":[2020000,1010000],"모자보건사업보조인력비@@101-04":[3500000,1750000],"표준모자보건수첩제작@@201-01":[0,950000],"청소년산모임신출산의료비지원@@308-13":[670000,335000],"고위험임산부의료비지원@@307-01":[34540000,17270000],"기저귀및조제분유지원@@308-13":[176000000,88000000],"임신사전건강관리지원@@307-01":[61522000,30761000],"미숙아및선천성이상아의료비지원@@307-01":[29000000,14500000],"선천성대사이상검사및환아관리@@307-01":[15000000,7500000],"난청조기진단@@307-01":[3235000,1617000],"국가암관리(암검진자치단체보조)@@201-01":[1000000,500000],"국가암관리(암검진자치단체보조)@@308-13":[149150000,74575000],"저소득시민건강검진사업@@307-01":[0,28000000],"일반건강검진사업@@308-13":[39222000,4903000],"의료수급자건강검진안내홍보비@@201-01":[1000000,125000],"영유아검진비지원@@308-13":[1464000,183000],"발달장애정밀검사비지원@@307-01":[2066000,258000],"방문건강관리사업Ⅰ@@101-04":[23957000,11979000],"방문건강관리사업Ⅰ@@201-01":[750000,375000],"방문건강관리사업Ⅰ@@307-01":[14104000,7051000],"AIIoT기반어르신건강관리사업@@201-01":[29628000,14813000],"AIIoT기반어르신건강관리사업@@201-02":[210000,105000],"AIIoT기반어르신건강관리사업@@307-01":[1723000,862000],"방문건강관리사업Ⅱ@@201-01":[0,25730000],"방문건강관리사업Ⅱ@@201-02":[0,1250000],"방문건강관리사업Ⅱ@@301-11":[0,100000],"방문건강관리사업Ⅱ@@307-01":[0,3620000],"희귀난치성질환자의료비지원사업@@308-13":[116428000,58214000],"암환자의료비지원(전환사업)@@307-01":[0,75000000],"재가암환자관리사업(전환사업)@@307-01":[0,3623000]}};
const HIST_SOURCE=JSON.parse(document.getElementById('historical-data').textContent);
const HIST_TEXT=(v)=>String(v??'').replace(/\s+/g,'').replace(/[‐‑–—]/g,'-');
function histCanonical(name){const v=HIST_TEXT(name);if(v==='방역소독'||v==='빈대방제대책비')return '방역소독';if(v==='영유아검진비지원')return '영유아 검진비 지원';if(v.startsWith('코로나19예방접종실시'))return '코로나19 예방접종 실시';if(v.startsWith('생물테러초동대응요원교육및훈련지원'))return '생물테러초동대응요원 교육 및 훈련지원';return name;}
const histCanonKey=(name)=>HIST_TEXT(histCanonical(name));
const HIST_YEARS=['2024','2025','2026'];
const histFmt=n=>{const sign=n<0?'−':'',v=Math.abs(n);if(v>=1e8)return sign+(v/1e8).toLocaleString('ko-KR',{maximumFractionDigits:2})+'억 원';if(v>=1e4)return sign+(v/1e4).toLocaleString('ko-KR',{maximumFractionDigits:1})+'만 원';return sign+v.toLocaleString('ko-KR')+'원';};
let histSelectedYear='2026',histProjectOpen=null,histSearch='',histCutoffs={'2024':'','2025':''},histStatItem=null,histMonth=null,histLedgerPage=0,histDetailFocus=null,histProjectChoice='';
const HIST_SOURCE_BY_YEAR={};
function histBuild(y){const h=HIST_SOURCE[y];const projectMap=new Map();
 function getP(name){let key=histCanonKey(name);if(!projectMap.has(key))projectMap.set(key,{key,name:histCanonical(name),budget:0,transactions:[],stats:new Map(),unmapped:false});return projectMap.get(key);}
 for(const p of h.projects){getP(p.canonical||p.name).budget+=p.amount;}
 for(const stat of h.stats){const p=getP(stat.canonical||stat.project);let key=HIST_TEXT(stat.name);let g=p.stats.get(key);if(!g){g={key,code:stat.code,name:stat.name,budget:0,transactions:[],isMissing:false};p.stats.set(key,g);}g.budget+=stat.amount;}
 for(const t of h.transactions){const p=getP(t.canonical||t.project);if(!t.refund){p.transactions.push(t);const key=HIST_TEXT(t.stat);let g=p.stats.get(key);if(!g){g={key,name:t.stat,code:'—',budget:0,transactions:[],isMissing:true};p.stats.set(key,g);p.unmapped=true;}g.transactions.push(t);}}
 HIST_SOURCE_BY_YEAR[y]=[...projectMap.values()].sort((a,b)=>b.budget-a.budget||a.name.localeCompare(b.name,'ko'));
}
for(const y of ['2024','2025'])histBuild(y);

// V39: compare the current user's *selected* program + statistical category
// against prior years' department-wide history. Do not infer historical owners.
function histLookupProject(y,projectName){
 const key=histCanonKey(projectName);
 return (HIST_SOURCE_BY_YEAR[y]||[]).find(p=>p.key===key)||null;
}
function pastProject(y,projectName){
 const p=histLookupProject(y,projectName);
 return p?{present:true,budget:p.budget,spent:histSum(histDateFiltered(p.transactions,y))}:{present:false,budget:0,spent:0};
}
function pastStat(y,projectName,code,statName){
 const p=histLookupProject(y,projectName);
 if(!p)return {present:false,budget:0,spent:0};
 const stats=[...p.stats.values()];
 let matched=stats.filter(g=>g.code===code);
 let fallback=false;
 if(!matched.length){
  // A classification may have moved to another code. Only match by name when unique.
  const sameName=stats.filter(g=>HIST_TEXT(g.name)===HIST_TEXT(statName));
  if(sameName.length===1){matched=sameName;fallback=true;}
 }
 if(!matched.length)return {present:false,budget:0,spent:0};
 return {present:true,budget:matched.reduce((a,g)=>a+g.budget,0),spent:matched.reduce((a,g)=>a+histSum(histDateFiltered(g.transactions,y)),0),fallback};
}
function currentComparison(projectName,code=''){
 const budgets=BUDGET.filter(b=>histCanonKey(b.project)===histCanonKey(projectName)&&(!code||b.code===code));
 if(!budgets.length)return {present:false,budget:0,spent:0};
 const keys=new Set(budgets.map(b=>b.key));
 const spent=EX_ROWS.reduce((total,r)=>total+(keys.has(r.k)&&!String(r.d||'').includes('반납')&&reportRowIncluded(r)?exRecordAmount(r):0),0);
 return {present:true,budget:budgets.reduce((a,b)=>a+b.won,0),spent};
}
function buildComparison(projectName,code,statName){
 const stat=!!code;
 const data=['2024','2025'].map(y=>({year:y,...(stat?pastStat(y,projectName,code,statName):pastProject(y,projectName))}));
 data.push({year:'2026',...currentComparison(projectName,code)});
 const label=stat?'통계목':'세부사업';
 const rows=data.map(r=>{
  const pct=r.present&&r.budget>0?100*r.spent/r.budget:null;
  const displayRate=pct===null?'—':pct.toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
  const width=pct===null?0:Math.max(0,Math.min(100,pct));
  return `<article class="hist-year ${r.year==='2026'?'current':''}" aria-label="${r.year}년 ${label} 비교"><div class="hist-year-top"><b>${r.year}</b><strong>${displayRate}</strong></div><div class="hist-percent-track" role="progressbar" aria-label="${r.year}년 예산 대비 결의율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0,Math.min(100,pct||0)).toFixed(1)}"><span style="width:${width}%"></span></div><div class="hist-moneyline"><span>예산액</span><strong>${r.present?histFmt(r.budget):'—'}</strong></div><div class="hist-moneyline"><span>${r.year==='2026'?'조회 지출':'결의액'}</span><strong>${r.present?histFmt(r.spent):'—'}</strong></div>${!r.present?'<div class="hist-no-year">이 연도에는 대응 사업·과목이 없습니다.</div>':r.fallback?'<div class="hist-no-year">통계목 이름 기준 연결 · 코드 확인 필요</div>':''}</article>`;
 }).join('');
 return `<section class="hist-comparison" aria-label="${label} 3개년 집행률·예산 비교"><div class="hist-header"><h3>${label} 3개년 예산·집행 추이</h3><span class="hist-range">2024 — 2026</span></div><div class="hist-grid">${rows}</div><details class="hist-note"><summary>ⓘ 연도별 집계 기준</summary><p>2024·2025년은 당시 담당자와 무관한 <b>부서 전체 ${label} 예산</b>과 반납을 제외한 결의액(과목경정 순액 포함)입니다. 2026년은 <b>같은 ${label}의 부서 전체 예산</b>과 ${esc(reportAsOfDate||EX_SOURCE.asof)}까지 지급정보가 확인된 결의액(반납 적요 제외)을 보여 줍니다. 위의 2026년 개인 관리 예산 카드와 범위가 다를 수 있습니다. 예산 집행 기준이 연도별로 달라 공식 집행률 비교가 아닙니다.</p></details></section>`;
}
// v40: The comparison-by-cards was superseded by a compact fiscal-year selector
// in project and statistic drilldowns. Leave the separate history dashboard intact.
// (v39 에 있던 빈 덮어쓰기 2개는 아무 일도 하지 않아 제거함)

const histDateFiltered=(rows,y,cutoff='')=>rows.filter(r=>r.date&&r.date.startsWith(y)&&(!cutoff||r.date<=cutoff));
const histSum=rows=>rows.reduce((sum,r)=>sum+r.amount,0);
const histProjectBudget=(y,key)=>HIST_SOURCE_BY_YEAR[y].find(p=>p.key===key)?.budget||0;
const histProjectSpent=(y,key)=>{const p=HIST_SOURCE_BY_YEAR[y].find(p=>p.key===key);return p?histSum(histDateFiltered(p.transactions,y)):0;};
const histTotalSpent=(y,cutoff='')=>histSum(histDateFiltered(HIST_SOURCE[y].transactions.filter(r=>!r.refund),y,cutoff));
function hist2026Totals(key=''){
 const relevant=key?BUDGET.filter(b=>histCanonKey(b.project)===key):BUDGET;
 const budget=relevant.reduce((n,b)=>n+b.won,0);const keys=new Set(relevant.map(b=>b.key));
 let spent=0;for(const r of EX_ROWS){if(!keys.has(r.k)||String(r.d||'').includes('반납')||!reportRowIncluded(r))continue;spent+=exRecordAmount(r);}
 return {budget,spent};
}
function histYearTotals(y,key=''){
 if(y==='2026')return hist2026Totals(key);
 if(!key)return {budget:HIST_SOURCE[y].budgetTotal,spent:histTotalSpent(y)};
 return {budget:histProjectBudget(y,key),spent:histProjectSpent(y,key)};
}
function histCompareHTML(key='',title='최근 3개년 예산·결의 추이'){
 const all=HIST_YEARS.map(y=>({year:y,...histYearTotals(y,key)}));const max=Math.max(1,...all.flatMap(x=>[x.budget,Math.abs(x.spent)]));
 return `<div class="hist-compare-header"><strong>${esc(title)}</strong><span class="hist-compare-legend"><span><i></i>예산액</span><span><i class="spent"></i>${key?'집행/결의액':'결의/집행액'}</span></span></div>`+all.map(a=>`<div class="hist-compare-year ${a.year===histSelectedYear?'current':''}"><b class="year-label">${a.year}</b><div class="hist-bar-stack"><div class="hist-bar-track"><span style="width:${Math.max(0,a.budget/max*100).toFixed(2)}%"></span></div><div class="hist-bar-track spent"><span style="width:${Math.max(0,Math.abs(a.spent)/max*100).toFixed(2)}%"></span></div></div><div class="hist-year-total">${histFmt(a.budget)}<small>집행 ${histFmt(a.spent)}</small></div></div>`).join('')+`<div class="hist-compare-caption">2024·2025: 연간 결의액(반납 제외·과목경정 순액) / 2026: ${esc(reportAsOfDate||EX_SOURCE.asof)} 기준 지출액(확인 지급액 + 미확인 품의액, 반납 적요 제외). 집계 기준이 달라 비교용 참고 수치입니다.</div>`;
}
/* v100: Side-by-side upright columns in the current dashboard only.
   Historical-year detail comparators retain their original horizontal layout. */
function histCompareVertical(key='',title='최근 3개년 부서 예산·집행 추이'){
 const all=HIST_YEARS.map(year=>({year,...histYearTotals(year,key)}));
 const max=Math.max(1,...all.flatMap(d=>[Math.max(0,d.budget),Math.abs(d.spent)]));
 const compareDescription=all.map(d=>`${d.year}년 예산 ${histFmt(d.budget)}, 집행 ${histFmt(d.spent)}`).join(' / ');
 return `<div class="hist-compare-header"><strong>${esc(title)}</strong><span class="hist-compare-legend"><span><i></i>예산액</span><span><i class="spent"></i>${key?'집행/결의액':'결의/집행액'}</span></span></div>`+
 `<div class="insight-hist-v-grid" role="group" aria-label="${esc(compareDescription)}">`+
 all.map(d=>{
  const bH=Math.max(0,d.budget)/max*100, eH=Math.abs(d.spent)/max*100;
  return `<div class="insight-hist-v-year ${d.year===histSelectedYear?'current':''}">
   <div class="insight-hist-v-bars">
    <span class="insight-hist-v-col budget" style="height:${bH.toFixed(3)}%" role="img" aria-label="${d.year}년 예산 ${esc(histFmt(d.budget))}" title="예산 ${esc(histFmt(d.budget))}"></span>
    <span class="insight-hist-v-col spent" style="height:${eH.toFixed(3)}%" role="img" aria-label="${d.year}년 지출 ${esc(histFmt(d.spent))}" title="지출 ${esc(histFmt(d.spent))}"></span>
   </div>
   <div class="insight-hist-v-numbers" aria-label="${d.year}년 예산액 ${esc(histFmt(d.budget))}, 결의·집행액 ${esc(histFmt(d.spent))}"><span class="hist-v-budget-value">${histFmt(d.budget)}</span><span class="hist-v-spent-value">${histFmt(d.spent)}</span></div>
   <strong class="insight-hist-v-label">${d.year}년</strong>
  </div>`;
 }).join('')+`</div><div class="hist-compare-caption">2024·2025: 연간 결의액(반납 제외·과목경정 순액) / 2026: ${esc(reportAsOfDate||EX_SOURCE.asof)} 기준 지출액(확인 지급액 + 미확인 품의액, 반납 적요 제외). 집계 기준이 달라 비교용 참고 수치입니다.</div>`;
}
function histRenderCurrentComparison(){const box=byId('hist-current-bars'), sel=byId('hist-current-project');if(!box||!sel)return;
 const names=new Map();for(const y of ['2024','2025'])for(const p of HIST_SOURCE_BY_YEAR[y])names.set(p.key,p.name);
 for(const b of BUDGET)names.set(histCanonKey(b.project),histCanonical(b.project));
 const options=[...names.entries()].sort((a,b)=>a[1].localeCompare(b[1],'ko'));
 const val=sel.value||histProjectChoice;
 sel.innerHTML='<option value="">부서 전체</option>'+options.map(([k,n])=>`<option value="${esc(k)}">${esc(n)}</option>`).join('');
 if(options.some(([k])=>k===val)){sel.value=val;histProjectChoice=val;}else{sel.value='';histProjectChoice='';}
 const chosenName=histProjectChoice?(options.find(([k])=>k===histProjectChoice)?.[1]||'부서 전체'):'부서 전체';
 box.innerHTML=histCompareVertical(histProjectChoice,chosenName+'(2024년 - 2026년)');
}
function histRenderYear(){const y=histSelectedYear;if(y==='2026')return;const h=HIST_SOURCE[y];
 const list=HIST_SOURCE_BY_YEAR[y],cutoff=histCutoffs[y]||'',spent=histTotalSpent(y,cutoff),budget=h.budgetTotal;
 byId('hist-title').textContent=`${y}년 예산·집행현황`;byId('hist-source').textContent=`${h.budgetSource} · 건강관리과 전체 · ${h.transactions.length.toLocaleString('ko-KR')}건 자료`;
 byId('hist-budget').textContent=histFmt(budget);byId('hist-spent').textContent=histFmt(spent);byId('hist-balance').textContent=histFmt(budget-spent);byId('hist-rate').textContent=(spent/budget*100).toFixed(1)+'%';
 const input=byId('hist-cutoff');input.min=y+'-01-01';input.max=y+'-12-31';input.value=cutoff;
 byId('history-compare').innerHTML=histCompareHTML('','최근 3개년 부서 예산·집행 추이');
 const term=HIST_TEXT(histSearch).toLowerCase();
 const shown=list.filter(p=>!term||HIST_TEXT(p.name).toLowerCase().includes(term)||[...p.stats.values()].some(x=>HIST_TEXT(x.name).toLowerCase().includes(term)));
 byId('history-projects').innerHTML=shown.length?shown.map(p=>{const open=histProjectOpen===p.key,tx=histDateFiltered(p.transactions,y,cutoff),spent=histSum(tx),stats=[...p.stats.values()].sort((a,b)=>b.budget-a.budget),extra=stats.filter(x=>x.isMissing).length;
 return `<article class="hist-project ${open?'open':''}"><button type="button" class="hist-project-toggle" data-hist-project="${esc(p.key)}" aria-expanded="${open}"><span class="hist-project-title"><strong>${esc(p.name)}</strong><small>${stats.length}개 통계목${extra?' · 예산서 대응 확인 필요':''}</small></span><span class="hist-project-amount"><b>${histFmt(p.budget)}</b><small>결의액 ${histFmt(spent)}</small></span><span class="hist-project-chevron" aria-hidden="true">›</span></button>${open?`<div class="hist-stat-list"><div class="hist-compare">${histCompareHTML(p.key,esc(p.name)+' · 3개년 비교')}</div>${stats.map(g=>{const trans=histDateFiltered(g.transactions,y,cutoff);return `<button type="button" class="hist-stat-row" data-hist-stat="${esc(p.key)}|${esc(g.key)}"><span class="hist-stat-label"><strong>${esc(g.code)} ${esc(g.name)}</strong><small>${g.isMissing?'⚠ 예산서 대응 미확인':'통계목 상세 보기'}</small></span><span class="hist-stat-value">${histFmt(g.budget)}<small>결의액 ${histFmt(histSum(trans))}</small></span><span class="arrow" aria-hidden="true">›</span></button>`;}).join('')}</div>`:''}</article>`;}).join(''):'<div class="hist-empty">검색 결과가 없습니다.</div>';
}
function histSelectYear(y){if(!HIST_YEARS.includes(String(y)))return;histSelectedYear=String(y);histProjectOpen=null;histStatItem=null;histMonth=null;histLedgerPage=0;histSearch='';
 byId('fiscal-year').value=histSelectedYear;byId('hist-search').value='';document.body.classList.toggle('history-year',y!=='2026');
 if(y!=='2026'){
  if(dashboardView!=='home')setMainView('home');
  byId('history-view').hidden=false;histRenderYear();
 }else{byId('history-view').hidden=true;renderDashboard();}
 window.scrollTo({top:0,behavior:'instant'});
}
function histOpenDetail(key,statKey){const p=HIST_SOURCE_BY_YEAR[histSelectedYear]?.find(p=>p.key===key);const g=p?.stats.get(statKey);if(!g)return;histStatItem={project:p,stat:g};histMonth=null;histLedgerPage=0;histRenderDetail();byId('history-detail').hidden=false;byId('hist-detail-close').focus();}
function histCloseDetail(){byId('history-detail').hidden=true;histStatItem=null;}
function histRenderDetail(){if(!histStatItem)return;const y=histSelectedYear,{project:p,stat:g}=histStatItem,cutoff=histCutoffs[y]||'';
 const tx=histDateFiltered(g.transactions,y,cutoff).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));const spent=histSum(tx);const months=Array(12).fill(0);for(const t of tx)months[Number(t.date.slice(5,7))-1]+=t.amount;const max=Math.max(1,...months.map(Math.abs));
 const filtered=histMonth===null?tx:tx.filter(t=>Number(t.date.slice(5,7))===histMonth);const pages=Math.max(1,Math.ceil(filtered.length/12));histLedgerPage=Math.min(histLedgerPage,pages-1);const rows=filtered.slice(histLedgerPage*12,(histLedgerPage+1)*12);
 byId('hist-detail-crumb').textContent=p.name+' · '+y+'년';byId('hist-detail-title').textContent=g.code+' '+g.name;
 byId('hist-detail-body').innerHTML=`<div class="hist-detail-kpis"><div class="hist-detail-kpi"><span>통계목 예산</span><strong>${histFmt(g.budget)}</strong></div><div class="hist-detail-kpi"><span>반납 제외 결의액</span><strong>${histFmt(spent)}</strong></div><div class="hist-detail-kpi"><span>잔액(차액)</span><strong>${histFmt(g.budget-spent)}</strong></div><div class="hist-detail-kpi"><span>예산 대비 결의율</span><strong>${g.budget?(100*spent/g.budget).toFixed(1)+'%':'—'}</strong></div></div>${g.isMissing?'<p style="font-size:12px;color:#a96923">⚠ 해당 지출이 제공된 예산서의 통계목과 대응되지 않아 예산액은 0원으로 남겼습니다.</p>':''}<div class="hist-detail-section-title">월별 지출현황</div><div class="hist-month-grid">${months.map((a,i)=>`<button type="button" class="hist-month ${histMonth===i+1?'selected':''}" data-hist-month="${i+1}" title="${i+1}월 결의액 ${histFmt(a)}"><span class="hist-month-tower"><i class="${a<0?'negative':''}" style="height:${Math.abs(a)>0?Math.max(4,Math.round(Math.abs(a)/max*100)):2}%"></i></span><span class="hist-month-label">${i+1}월</span><span class="hist-month-money">${histFmt(a).replace(' 원','')}</span></button>`).join('')}</div><div class="hist-ledger-title"><strong>건별 결의내역 · ${filtered.length.toLocaleString('ko-KR')}건</strong>${histMonth!==null?'<button data-hist-month="all">전체 월 보기</button>':''}</div><div class="hist-ledger">${rows.length?rows.map(t=>`<div class="hist-ledger-row"><span class="date">${esc(t.date)}</span><span class="detail">${esc(t.desc)}<small>${esc(t.kind||'결의확정')}</small></span><span class="amount">${histFmt(t.amount)}</span></div>`).join(''):'<div class="hist-empty">해당 월의 집행내역이 없습니다.</div>'}</div>${pages>1?`<div class="hist-ledger-pager"><button type="button" data-hist-page="prev" ${histLedgerPage===0?'disabled':''}>이전</button><span>${histLedgerPage+1} / ${pages}쪽</span><button type="button" data-hist-page="next" ${histLedgerPage===pages-1?'disabled':''}>다음</button></div>`:''}<p class="hist-footnote">반납으로 식별된 거래는 분석에서 제외했으며, 과목경정은 음수·양수를 그대로 반영했습니다. 표시된 날짜는 결의승인일이며 공식 지급일이 아닐 수 있습니다.</p>`;
}
byId('fiscal-year').addEventListener('change',e=>histSelectYear(e.target.value));
// Editing the latest source always returns to 2026 before opening its panel.
for(const id of ['side-execution','side-import'])byId(id)?.addEventListener('click',()=>{if(id==='side-import'&&window.ULJU_DEMO_ENABLED)return;if(histSelectedYear!=='2026')histSelectYear('2026');},true);
byId('hist-current-project').addEventListener('change',e=>{histProjectChoice=e.target.value;histRenderCurrentComparison();});
byId('hist-cutoff').addEventListener('change',e=>{const y=histSelectedYear;let v=e.target.value;if(v&&(v<y+'-01-01'||v>y+'-12-31')){toast('해당 회계연도 안의 날짜를 선택해 주세요.');return;}histCutoffs[y]=v;histRenderYear();if(histStatItem)histRenderDetail();});
byId('hist-all').addEventListener('click',()=>{histCutoffs[histSelectedYear]='';histRenderYear();});
byId('hist-search').addEventListener('input',e=>{histSearch=e.target.value;histRenderYear();});
byId('history-projects').addEventListener('click',e=>{const stat=e.target.closest('[data-hist-stat]');if(stat){const ix=stat.dataset.histStat.indexOf('|');histOpenDetail(stat.dataset.histStat.slice(0,ix),stat.dataset.histStat.slice(ix+1));return;}const project=e.target.closest('[data-hist-project]');if(project){const key=project.dataset.histProject;histProjectOpen=histProjectOpen===key?null:key;histRenderYear();}});
byId('hist-detail-close').addEventListener('click',histCloseDetail);
byId('history-detail').addEventListener('click',e=>{if(e.target.closest('[data-hist-close]'))histCloseDetail();const month=e.target.closest('[data-hist-month]');if(month){histMonth=month.dataset.histMonth==='all'?null:Number(month.dataset.histMonth);histLedgerPage=0;histRenderDetail();}const page=e.target.closest('[data-hist-page]');if(page){histLedgerPage=Math.max(0,histLedgerPage+(page.dataset.histPage==='next'?1:-1));histRenderDetail();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!byId('history-detail').hidden)histCloseDetail();});
// Home remains the only year-aware view; editing functions safely return to the current year.
// 과년도 조회 중 화면을 바꾸면 2026 으로 되돌리고, 홈으로 오면 과년도 화면을 다시 그린다.
before('setMainView',view=>{if(view!=='home'&&histSelectedYear!=='2026')histSelectYear('2026');});
after('setMainView',(_r,view)=>{if(view==='home'&&histSelectedYear!=='2026')histRenderYear();});
after('renderDashboard',()=>{histRenderCurrentComparison();});
// Prepopulate latest 2026 comparison without touching persisted user data.
histRenderCurrentComparison();


// v40: Choose one of 2024, 2025, or 2026 in the existing project / statistic dialogs.
// Historical rows are read-only and are matched by canonical project + statistic code.
// No past staff ownership is inferred and no fiscal source or allocation is modified.
const LEDGER_YEARS=[2026,2025,2024];
const yearSelect=(attr,year)=>`<select ${attr} aria-label="월별 집행현황 회계연도">${LEDGER_YEARS.map(y=>`<option value="${y}" ${y===year?'selected':''}>${y}년</option>`).join('')}</select>`;
function statHistory(y,projectName,code,statName){
 const p=histLookupProject(String(y),projectName);
 if(!p)return {present:false,budget:0,spent:0,entries:[],fallback:false};
 const stats=[...p.stats.values()];
 let found=stats.filter(g=>g.code===code),fallback=false;
 if(!found.length){
  const sameName=stats.filter(g=>HIST_TEXT(g.name)===HIST_TEXT(statName));
  if(sameName.length===1){found=sameName;fallback=true;}
 }
 if(!found.length)return {present:false,budget:0,spent:0,entries:[],fallback:false};
 const entries=histDateFiltered(found.flatMap(g=>g.transactions),String(y)).map(t=>({
  id:t.id,date:t.date||'',desc:t.desc||'(적요 없음)',amount:Number(t.amount)||0,paid:true,kind:t.kind||'결의확정'
 })).sort((a,b)=>b.date.localeCompare(a.date)||String(b.id).localeCompare(String(a.id)));
 return {present:true,budget:found.reduce((total,g)=>total+g.budget,0),spent:entries.reduce((total,r)=>total+r.amount,0),entries,fallback};
}
function historyStatDetail(project,g,y){
 const data=statHistory(y,project.name,g.code,g.statName);
 const monthly=Array(12).fill(0);
 for(const r of data.entries){const m=statMonthOf(r.date);if(m)monthly[m-1]+=r.amount;}

 const shown=sortStatRows(data.entries.filter(r=>statLedgerMonth===null||statMonthOf(r.date)===statLedgerMonth));
 const pages=Math.max(1,Math.ceil(shown.length/STAT_LEDGER_PAGE_SIZE));
 statLedgerPage=Math.max(0,Math.min(statLedgerPage,pages-1));
 const items=shown.slice(statLedgerPage*STAT_LEDGER_PAGE_SIZE,(statLedgerPage+1)*STAT_LEDGER_PAGE_SIZE);
 const shownTotal=shown.reduce((sum,r)=>sum+r.amount,0);
 const rate=data.present&&data.budget>0?100*data.spent/data.budget:null;
 const pct=rate===null?0:Math.max(0,Math.min(100,rate));
 byId('simple-modal-eyebrow').textContent='';
 byId('simple-modal').classList.add('stat-detail');
 byId('simple-modal-title').innerHTML=`<button type="button" class="stat-title-back" data-stat-back aria-label="${esc(project.name)}의 통계목 목록으로 돌아가기" title="통계목 목록으로"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="27" height="27" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M15 19 8 12l7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`+statCodeBadge(g.code,'',g.statName)+' <span class="share-stat-name-with-avatars">'+esc(g.statName)+sharedAvatarHTML(sharedOwnerNames(g))+'</span>';
 const action=byId('simple-execution-from-modal');
 action.textContent='과거 자료 · 조회 전용';action.disabled=true;action.title='과거 회계연도 자료는 조회만 가능합니다.';
 const monthChart=monthLineChart(monthly,y,'결의액');
 const fmtValue=(n)=>data.present?displayBudget(n):'—';
 const emptyMessage=data.present?'선택한 기간에 해당 통계목의 결의내역이 없습니다.':'해당 연도에 연결되는 세부사업·통계목 자료가 없습니다.';
 byId('simple-modal-body').innerHTML=`
  
  <div class="stat-report-panel"><div class="stat-fiscal-choice"><label for="stat-year">조회연도</label>${yearSelect('id="stat-year" data-project-stat-year',y)}</div><p class="hist-history-intro"><span class="hist-historical-tag">${y}년 · 과거 부서 전체</span> 담당자 구분 없이 동일 사업·통계목의 결의내역을 보여줍니다.</p></div>
  <div class="stat-kpis stat-kpis-grid" aria-label="${y}년 통계목 예산·결의·차액·집행률">
   <div class="stat-kpi"><span>${y}년 통계목 예산</span><strong>${data.present?esc(money(data.budget)):'—'}</strong></div>
   <div class="stat-kpi stat-spent"><span>반납 제외 결의액</span><strong>${data.present?esc(money(data.spent)):'—'}</strong></div>
   <div class="stat-kpi"><span>예산·결의 차액</span><strong>${data.present?esc(money(data.budget-data.spent)):'—'}</strong></div>
   <div class="stat-kpi stat-rate"><span>예산 대비 결의율</span><strong>${rate===null?'—':rate.toFixed(1)+'%'}</strong><div class="stat-progress" role="progressbar" aria-label="${y}년 예산 대비 결의율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(1)}"><span style="width:${pct.toFixed(1)}%"></span></div></div>
  </div>
  ${data.fallback?'<p class="stat-attention">ⓘ 이 연도의 통계목 코드는 다르지만 명칭이 같아 연결했습니다. 코드 확인이 필요합니다.</p>':''}
  <section class="stat-section" aria-label="${y}년 월별 지출 그래프">
   <div class="stat-section-head"><h3>월별 지출현황</h3><label class="ui-month-year-label" for="ui-month-year-history">회계연도 ${yearSelect('id="ui-month-year-history" class="ui-month-year" data-project-stat-year',y)}</label></div>
   <p class="stat-section-sub">${y}년 반납 제외 결의액 · 점을 누르면 해당 월을, 다시 누르면 전체 월을 조회합니다.</p>
   ${monthChart}
  </section>
  <section class="stat-section" aria-label="${y}년 건별 지출 내역">
   <div class="stat-section-head"><h3>건별 집행내역</h3><div class="ui-stat-header-actions"><span class="stat-month-summary">${y}년${statLedgerMonth===null?' 전체':' '+statLedgerMonth+'월'} · ${fmt(shown.length)}건</span></div></div>
   <div class="stat-ledger"><div class="stat-ledger-heading">${sortHeading('date','결의일자')}<span>지출 적요</span>${sortHeading('amount','결의금액')}</div>
   ${items.length?items.map(r=>`<div class="stat-ledger-item"><span class="stat-ledger-date">${esc(r.date)}</span><span class="stat-ledger-description">${esc(r.desc)}</span><span class="stat-ledger-money">${esc(money(r.amount))}</span></div>`).join(''):`<div class="stat-ledger-empty">${emptyMessage}</div>`}
   </div>
   ${shown.length>STAT_LEDGER_PAGE_SIZE?`<div class="stat-ledger-pager"><button type="button" data-stat-page="prev" ${statLedgerPage===0?'disabled':''}>이전</button><span>${statLedgerPage+1} / ${pages}쪽</span><button type="button" data-stat-page="next" ${statLedgerPage>=pages-1?'disabled':''}>다음</button></div>`:''}
  </section>
  <details class="hist-history-note"><summary>ⓘ 집계 기준</summary><p>2024·2025년은 당시 담당자와 관계없이 부서 전체의 동일 세부사업·통계목 기준입니다. 반납 거래는 제외했고, 과목경정 금액은 부호대로 반영했습니다. 기록된 결의일자는 실제 지급일과 다를 수 있습니다. 과거 자료는 조회 전용이며 회계연도별 집행률은 참고값입니다.</p></details>`;
}
// 통계목 상세: 과년도(2024/2025)를 보는 중이면 과년도 상세를 대신 그린다.
around('fillSimpleStatDetail',(base,project,g)=>{
 if(!g.isDemo&&(statLedgerYear===2024||statLedgerYear===2025)){
  historyStatDetail(project,g,statLedgerYear);return;
 }
 base(project,g);
 // The original v28 selector contains only source years. Display the requested three years.
 const select=byId('simple-modal-body').querySelector('[data-stat-year]');
 if(select){select.outerHTML=yearSelect('class="stat-year-select" data-stat-year',2026);}
});
// v98 — use the historical project/stat match already established for budget and spending.
// The mini donut follows the same three-color drawing and integer rounding as the 2026 donut.
function historicalFundingDonut(year,project,g,past){
 if(!past.present||!(Number(past.budget)>0)){
  return `<span class="funding-mini-donut" style="background:#E4EDF9" role="img" aria-label="해당 연도 통계목 없음" title="해당 연도 통계목 없음"><span class="funding-mini-donut-hole" aria-hidden="true"></span><span class="funding-mini-donut-tip">해당 연도 통계목 없음</span></span>`;
 }
 const histProject=histLookupProject(String(year),project.name);
 const stats=histProject?[...histProject.stats.values()]:[];
 let found=stats.filter(item=>item.code===g.code);
 if(!found.length){const sameName=stats.filter(item=>HIST_TEXT(item.name)===HIST_TEXT(g.statName));if(sameName.length===1)found=sameName;}
 const funding={national:0,city:0};
 for(const item of found){
  const key=histProject.key+'@@'+item.code;
  const source=HISTORICAL_FUNDING[String(year)]?.[key]||[0,0];
  funding.national+=source[0]||0;
  funding.city+=source[1]||0;
 }
 return projectFundingDonut({fundingHistorical:true,groups:[{amount:past.budget,fundingNational:funding.national,fundingCity:funding.city}]});
}
// 세부사업 상세: 조회연도 선택 UI 를 붙이고, 과년도면 과거 자료로 바꿔 보여준다.
after('fillSimpleDetail',(_r,project)=>{
 if(simpleStatKey!==null)return;
 const y=LEDGER_YEARS.includes(statLedgerYear)?statLedgerYear:2026;
 const body=byId('simple-modal-body');
 const existing=body.querySelector('.stat-report-panel');
 if(existing)existing.insertAdjacentHTML('afterbegin',`<div class="stat-fiscal-choice"><label for="stat-project-year">조회연도</label>${yearSelect('id="stat-project-year" data-project-stat-year',y)}</div>`);
 if(y===2026||dashboardSample)return;
 const data=pastProject(String(y),project.name);
 byId('simple-modal-eyebrow').textContent=y+'년 세부사업 조회';
 const action=byId('simple-execution-from-modal');action.textContent='과거 자료 · 조회 전용';action.disabled=true;
 if(existing)existing.innerHTML=`<div class="stat-fiscal-choice"><label for="stat-project-year">조회연도</label>${yearSelect('id="stat-project-year" data-project-stat-year',y)}</div><p class="hist-history-intro">${y}년 부서 전체 예산·결의액 기준 · 과거 자료는 수정할 수 없습니다.</p>`;
 const cards=body.querySelectorAll('.simple-detail-summary .simple-detail-card');
 if(cards.length>=3){
  cards[0].innerHTML=`<span>${y}년 예산</span><strong>${data.present?money(data.budget):'—'}</strong>`;
  cards[1].innerHTML=`<span>반납 제외 결의액</span><strong>${data.present?money(data.spent):'—'}</strong>`;
  cards[2].innerHTML=`<span>예산·결의 차액</span><strong>${data.present?money(data.budget-data.spent):'—'}</strong>`;
 }
 const note=body.querySelector('.simple-detail-note');
 if(note)note.textContent=data.present?'2026년 현재 내가 관리하는 통계목 중 동일한 과목을 찾아 보여줍니다. 통계목을 누르면 월별·건별 지출내역을 볼 수 있어요.':'해당 연도에 대응하는 세부사업이 없습니다. 통계목별 자료도 확인할 수 있습니다.';
 for(const g of project.groups){
  const row=[...body.querySelectorAll('[data-simple-stat]')].find(el=>el.dataset.simpleStat===g.key);
  if(!row)continue;
  const past=statHistory(y,project.name,g.code,g.statName);
  const value=row.querySelector('.simple-detail-item-value');
  if(value)value.textContent=past.present?money(past.budget):'—';
  const pastRate=past.present&&past.budget>0?Math.max(0,100*past.spent/past.budget):0;
  const bar=row.querySelector('.simple-project-progress');
  if(bar){bar.setAttribute('aria-label',`결의율 ${pastRate.toFixed(1)}%`);bar.setAttribute('aria-valuenow',Math.min(100,pastRate).toFixed(1));}
  const fill=row.querySelector('.simple-project-progress-fill');
  if(fill)fill.style.width=Math.min(100,pastRate)+'%';
  const rateText=row.querySelector('.simple-project-progress-value');
  if(rateText){rateText.textContent=past.present?pastRate.toFixed(1)+'%':'—';rateText.style.color=pastRate>=60?'#FFFFFF':'#183E72';}
  const mini=row.querySelector('.funding-mini-donut');
  if(mini)mini.outerHTML=historicalFundingDonut(y,project,g,past);
 }
});
byId('simple-modal-body').addEventListener('change',e=>{
 if(!e.target.matches('[data-stat-year]'))return;
 // The original v28 handler retains a previously selected month. Reset the
 // month when moving across years, and handle the event only once.
 e.stopImmediatePropagation();
 const year=Number(e.target.value);
 if(!LEDGER_YEARS.includes(year))return;
 statLedgerYear=year;statLedgerMonth=null;statLedgerPage=0;
 rerenderSimpleOpenDetail();
},true);
byId('simple-modal-body').addEventListener('change',e=>{
 if(!e.target.matches('[data-project-stat-year]'))return;
 const year=Number(e.target.value);
 if(!LEDGER_YEARS.includes(year))return;
 // Keep the same on-screen position of the monthly chart when its year changes.
 const monthYearControl=e.target.classList.contains('ui-month-year');
 const scroller=monthYearControl?byId('simple-modal').querySelector('.simple-dialog'):null;
 const priorSection=monthYearControl?e.target.closest('.stat-section'):null;
 const priorTop=priorSection?.getBoundingClientRect().top;
 const priorScrollTop=scroller?.scrollTop||0;
 const priorWindowTop=window.scrollY;
 statLedgerYear=year;statLedgerMonth=null;statLedgerPage=0;
 rerenderSimpleOpenDetail();
 if(scroller&&priorTop!==undefined){
  const currentSection=byId('simple-modal-body').querySelector('.stat-section[aria-label*="월별"]');
  if(currentSection){
   const fixedScrollTop=Math.max(0,scroller.scrollTop+currentSection.getBoundingClientRect().top-priorTop);
   scroller.scrollTop=fixedScrollTop;
   // Stabilize after scroll anchoring and the replaced select have settled.
   requestAnimationFrame(()=>{if(!byId('simple-modal').hidden)scroller.scrollTop=fixedScrollTop;});
  }
  if(window.scrollY!==priorWindowTop)window.scrollTo({top:priorWindowTop,behavior:'instant'});
 }
});

// V41 — Forecast reservations, safe matching to already imported 2026 expenditure.
// Planning information is user-owned, independent of fiscal source transactions.
const PLAN_MATCH_STOP=new Set(['지급','비용','사업','내역','금액','집행','결의','관련','예산','구입비','지출','일반','대상','2026','2025','위탁']);
S.spendingPlans=Array.isArray(S.spendingPlans)?S.spendingPlans:[];
let planEditorId=null,planMatchId=null,planMatchRow=null,planMatchAlloc=null,planCandidateOpen=new Set();
function planAll(){S.spendingPlans=Array.isArray(S.spendingPlans)?S.spendingPlans:[];return S.spendingPlans;}
function planOwned(p){return p&&p.owner===S.selectedOwner&&S.allocs.some(a=>a.id===p.allocId&&a.owner===S.selectedOwner);}
function planForGroup(g){return planAll().filter(p=>p.owner===S.selectedOwner&&g.items.some(x=>x.alloc?.id===p.allocId));}
function planUsedRows(){return new Set(planAll().filter(p=>p.linkedRow).map(p=>String(p.linkedRow)+'::'+String(p.allocId)));}
function planLinkValid(p){
 if(!p.linkedRow)return false;
 const a=S.allocs.find(x=>x.id===p.allocId&&x.owner===p.owner);
 const r=EX_ID.get(p.linkedRow);
 if(!a||!r||!r.paid||r.k!==a.key||r.v<=0)return false;
 return exRecordSharesForAllocation(r,a)>0;
}
function planReserved(p){return planLinkValid(p)?0:Number(p.amount)||0;}
function planAvailableForGroup(g){return g.amount-g.spent-planForGroup(g).reduce((n,p)=>n+planReserved(p),0);}
function planWords(v){return [...new Set(String(v||'').replace(/\d{4}년|\d+월|[()[\]{}.,\-/]/g,' ').split(/\s+/).map(s=>s.trim()).filter(s=>s.length>1&&!PLAN_MATCH_STOP.has(s)))];}
function planScore(p,r){
 const amount=Math.abs(Number(r.v)||0),target=Number(p.amount)||0;
 if(!amount||!target)return -Infinity;
 const diff=Math.abs(amount-target)/Math.max(amount,target);
 const tokens=planWords(p.title);const desc=String(r.d||'');
 const overlap=tokens.filter(t=>desc.includes(t));
 const sameMonth=String(r.dt||r.propdate||'').slice(0,7)===String(p.date||'').slice(0,7);
 const days=Math.abs((new Date(r.dt+'T00:00:00')-new Date(p.date+'T00:00:00'))/86400000);
 // Recommending needs substantial overlap or a genuinely close financial/date match.
 if(!overlap.length&&!(diff<=.10&&days<=31))return -Infinity;
 return overlap.length*38+(overlap.length===tokens.length&&tokens.length?12:0)+(diff<=.05?30:diff<=.2?17:diff<=.4?6:0)+(sameMonth?16:Number.isFinite(days)&&days<=45?5:0)-Math.min(30,diff*23);
}
function planCandidates(p){
 const a=S.allocs.find(x=>x.id===p.allocId&&x.owner===S.selectedOwner);
 if(!a)return [];
 const linked=planUsedRows(),ignored=exIgnoredRows();
 return exPerCategory(a.key).filter(r=>r.paid&&r.v>0&&!r.needsReview&&!ignored.has(r.i)&&!linked.has(r.i+'::'+a.id)&&
  (exRecordSharesForAllocation(r,a)>0||(!exIsAuto(r)&&exRemainingForRecord(r)>0)))
  .map(r=>({r,score:planScore(p,r)})).filter(x=>Number.isFinite(x.score)&&x.score>0)
  .sort((x,y)=>y.score-x.score||String(y.r.dt).localeCompare(String(x.r.dt))).slice(0,6);
}
// v108: Responsive 3D budget block using live reservation / execution values.
// A zero reserved amount creates a two-piece block (spent + available).
// v109: one reservation => one block, multiple reservations => proportionally split
// within a single gray booked region; hover/focus shows each plan's details.
// v110 — one hit region spans both top and front of each physical segment.
function planBudgetGraphic(group,reserved,available,plans=[]){
 const total=Math.max(0,Number(group.amount)||0);
 const spent=Math.max(0,Number(group.spent)||0);
 const booked=Math.max(0,Number(reserved)||0);
 const free=Math.max(0,Number(available)||0);
 const pct=n=>total>0?100*n/total:0;
 const spentW=total>0?Math.min(100,pct(spent)):0;
 const bookedW=total>0?Math.min(Math.max(0,100-spentW),pct(booked)):0;
 const freeW=total>0?Math.max(0,100-spentW-bookedW):100;
 const fmtPercent=n=>(Math.round(pct(n)*10)/10).toLocaleString('ko-KR',{maximumFractionDigits:1})+'%';
 const slices=plans.filter(p=>planReserved(p)>0);
 const parts=[
  {cls:'spent',label:'집행액',value:spent,width:spentW,pct:fmtPercent(spent)},
  ...(booked>0?[{cls:'booked',label:'예정금액',value:booked,width:bookedW,pct:fmtPercent(booked)}]:[]),
  {cls:'free',label:'가용금액',value:free,width:freeW,pct:fmtPercent(free)}
 ];
 const hitAreas=[];
 let offset=0;
 const facePart=(item,face)=>{
  const baseWidth=item.width;
  if(item.cls==='booked'&&slices.length){
   let partOffset=offset;
   const split=slices.map((p,index)=>{
    const amount=planReserved(p);
    const share=booked>0?100*amount/booked:0;
    const w=baseWidth*share/100;
    const id='reservation-'+index;
    const info=`${p.title}\n예정금액 ${money(amount)} · 내 관리예산의 ${fmtPercent(amount)}${String(p.note||'').trim()?'\n메모: '+String(p.note).trim():''}`;
    if(face==='front')hitAreas.push({id,start:partOffset,width:w,info});
    partOffset+=w;
    return `<div class="plan-booked-slice" data-prism-face="${id}" style="width:${share.toFixed(6)}%"></div>`;
   }).join('');
   if(face==='front')offset+=baseWidth;
   return `<div class="plan-portion plan-booked plan-booked-group" style="width:${baseWidth.toFixed(4)}%">${split}${face==='front'&&baseWidth>=19?'<span class="plan-portion-name plan-booked-label" aria-hidden="true">예정금액</span>':''}</div>`;
  }
  const id=item.cls;
  if(face==='front'){
   hitAreas.push({id,start:offset,width:baseWidth,info:`${item.label} · ${money(item.value)} (${item.pct})`});
   offset+=baseWidth;
  }
  return `<div class="plan-portion plan-${item.cls}" data-prism-face="${id}" style="width:${baseWidth.toFixed(4)}%">${face==='front'&&baseWidth>=19?`<span class="plan-portion-name">${item.label}</span>`:''}</div>`;
 };
 const top=parts.map(p=>facePart(p,'top')).join('');
 const front=parts.map(p=>facePart(p,'front')).join('');
 const hits=hitAreas.filter(h=>h.width>0).map(h=>`<div class="prism-hit" tabindex="0" role="img" data-prism-slice="${esc(h.id)}" data-tip-data="${esc(h.info)}" aria-label="${esc(h.info)}" style="left:${h.start.toFixed(6)}%;width:${h.width.toFixed(6)}%"></div>`).join('');
 return `<div class="plan-budget-graphic" aria-label="내 관리 예산 사용현황">
  <div class="plan-graphic-heading"><strong>예산 사용 비율</strong></div>
  <div class="plan-prism-wrap">
   <div class="plan-prism" role="group" aria-label="${parts.map(p=>`${p.label} ${money(p.value)} ${p.pct}`).join(', ')}">
    <div class="plan-prism-top" aria-hidden="true">${top}</div>
    <div class="plan-prism-front" aria-hidden="true">${front}</div>
    <div class="prism-hits">${hits}</div>
   </div>
  </div>
  <div class="plan-budget-legend" style="--v108-cols:${parts.length}" aria-label="예산 구간별 금액과 비율">
   ${parts.map(p=>`<div class="plan-legend-part"><span class="plan-legend-label"><i class="plan-swatch plan-${p.cls}" aria-hidden="true"></i>${p.label} <span class="ui-legend-inline-pct">(${p.pct})</span></span><strong>${esc(money(p.value))}</strong></div>`).join('')}
  </div>
  <p class="plan-graphic-note plan-graphic-help"><b>집행액</b> 연결·확정된 지출 합계 · <b>예정금액</b> 사용계획으로 미리 잡아 둔 금액 · <b>가용금액</b> 집행·예정 후 남은 관리예산</p>
  ${total<=0?'<p class="plan-graphic-note">내 관리예산이 없어 비율을 계산할 수 없습니다.</p>':''}
  ${spent+booked>total&&total>0?'<p class="plan-graphic-note is-over">집행액과 예정금액의 합계가 관리예산을 초과했습니다. 초과 금액은 아래 숫자로 확인할 수 있습니다.</p>':''}
 </div>`;
}
function planRenderPanel(project,g){
 const plans=planForGroup(g).sort((a,b)=>String(a.createdAt||a.id).localeCompare(String(b.createdAt||b.id)));
 const reserved=plans.reduce((n,p)=>n+planReserved(p),0),available=planAvailableForGroup(g);
 const matched=plans.filter(planLinkValid).length;
 return `<section class="plan-section" id="plan-section" aria-label="예산 사용계획">
  <div class="plan-title-row"><div><h3>예산 사용계획 <span class="plan-count">${plans.length}건</span></h3></div><button type="button" class="plan-primary" data-plan-add="${esc(g.key)}">계획 추가</button></div>
  <div class="plan-summary">
   <div><small>확인 집행</small><strong>${esc(money(g.spent))}</strong></div>
   <div><small>사용 예정</small><strong class="plan-amber">${esc(money(reserved))}</strong></div>
   <div><small>계획 후 가용</small><strong class="${available<0?'plan-red':'plan-green'}">${esc(money(available))}</strong></div>
  </div>
  ${available<0?'<p class="plan-warning">⚠ 계획 금액이 확인된 잔액을 초과했습니다. 금액을 다시 확인하세요.</p>':''}
  ${planBudgetGraphic(g,reserved,available,plans)}
  ${plans.length?`<div class="plan-items">${plans.map(p=>{
    const done=planLinkValid(p),orphan=!!p.linkedRow&&!done;
    const a=S.allocs.find(x=>x.id===p.allocId),r=EX_ID.get(p.linkedRow);
    return `<article class="plan-item plan-booked-item ${done?'plan-done':''}">
     <div class="plan-item-top"><div class="plan-item-main"><span class="plan-status ${done?'done':orphan?'attention':'ready'}">${done?(r?.needsReview?'집행 연결 · 거래 변경 확인':'집행 연결 완료'):orphan?'연결 재확인 필요':'사용 예정'}</span><strong>${esc(p.title)}</strong></div><div class="plan-item-money">${esc(money(Number(p.amount)||0))}${done?`<small>실제 ${esc(money(exRecordSharesForAllocation(r,a)))}</small>`:''}</div></div>
     <div class="plan-memo note-field"><label for="plan-note-${esc(p.id)}">사용 메모</label><div class="note-tools" role="toolbar" aria-label="사용 메모 서식"><button type="button" data-note-format="bold" title="굵게" aria-label="굵게"><b>B</b></button><button type="button" data-note-format="italic" title="기울임" aria-label="기울임"><i>I</i></button><button type="button" data-note-format="underline" title="밑줄" aria-label="밑줄"><u>U</u></button><button type="button" data-note-format="strikeThrough" title="취소선" aria-label="취소선"><s>S</s></button></div><div id="plan-note-${esc(p.id)}" class="note-rich-editor" contenteditable="true" role="textbox" aria-multiline="true" data-plan-note="${esc(p.id)}" aria-label="사용계획 메모" data-placeholder="사용계획과 협의사항을 입력하세요">${noteDisplay(p)}</div><span class="plan-note-status" aria-live="polite"></span></div>
     ${done?`<p class="plan-linked">✓ ${esc(r.dt||r.propdate||'')} · ${esc(r.d||'결의내역')} (${esc(money(exRecordSharesForAllocation(r,a)))})</p>`:''}
     ${orphan?'<p class="plan-warning">연결한 지출이 변경·삭제되었거나 지급 미확인 상태입니다. 사용 예정액을 다시 예약해 두었습니다.</p>':''}${done&&r?.needsReview?'<p class="plan-warning">연결한 거래에 변경 사항이 있어 집행내역 연결 화면에서 금액을 확인해 주세요. 실제 집행액은 중복 차감하지 않습니다.</p>':''}
     <div class="plan-actions">${!done?`<button type="button" data-plan-edit="${esc(p.id)}">수정</button>`:`<button type="button" data-plan-unmatch="${esc(p.id)}">계획 연결 해제</button>`}<button type="button" data-plan-delete="${esc(p.id)}">삭제</button></div>
    </article>`;
   }).join('')}</div>`:'<div class="plan-empty">아직 사용계획이 없어요. 금액과 목적을 미리 예약해 보세요.</div>'}
  <p class="plan-fine">ⓘ 사용 예정액은 실제 집행액에 더하지 않습니다.</p>
 </section>`;
}
function planInjectIntoCurrent(project,g){
 if(g.isDemo||Number(statLedgerYear)!==2026)return;
 const target=byId('simple-modal-body')?.querySelector('.stat-section');
 if(!target)return;
 target.insertAdjacentHTML('beforebegin',planRenderPanel(project,g));
}
// 사용계획: 통계목 상세에 예약 현황을 넣는다.
after('fillSimpleStatDetail',(_r,project,g)=>{planInjectIntoCurrent(project,g);});
function planRefresh(){
 renderDashboard();
 if(simpleProjectName&&!byId('simple-modal').hidden)rerenderSimpleOpenDetail();
}
function planOpenEditor(id=null){
 const group=groupDashboardByProject(viewDashboardRows()).find(p=>p.name===simpleProjectName)?.groups.find(g=>g.key===simpleStatKey);
 if(!group||dashboardSample||Number(statLedgerYear)!==2026){toast('2026년 내 관리 예산에서만 사용계획을 등록할 수 있어요.');return;}
 const existing=id?planAll().find(p=>p.id===id&&planOwned(p)&&group.items.some(row=>row.alloc?.id===p.allocId)):null;
 if(id&&!existing)return;
 if(existing&&planLinkValid(existing)){toast('완료된 계획은 연결을 해제한 후 수정할 수 있어요.');return;}
 planEditorId=existing?.id||null;
 byId('plan-edit-title').textContent=existing?'사용계획 수정':'사용계획 추가';
 const sel=byId('plan-edit-alloc');sel.innerHTML=group.items.filter(row=>row.alloc).map(row=>`<option value="${esc(row.alloc.id)}">${esc(row.label||group.statName)} (${displayBudget(row.amount)})</option>`).join('');
 // 내 예산 항목 선택란은 화면에서 숨김: 수정 시엔 기존 항목, 추가 시엔 이 통계목에서 금액이 가장 큰 내 항목에 자동 연결
 const biggest=group.items.filter(row=>row.alloc).sort((x,y)=>(Number(y.amount)||0)-(Number(x.amount)||0))[0];
 sel.value=existing?.allocId||biggest?.alloc?.id||sel.options[0]?.value||'';
 byId('plan-edit-name').value=existing?.title||'';
 byId('plan-edit-amount').value=existing?Number(existing.amount).toLocaleString('ko-KR'):'';
 byId('plan-edit-note').innerHTML=noteDisplay(existing);
 byId('plan-edit-error').textContent='';
 byId('plan-edit-dialog').hidden=false;byId('plan-edit-name').focus();
}
function planCloseEditor(){byId('plan-edit-dialog').hidden=true;planEditorId=null;}
function planSave(e){e.preventDefault();
 const a=S.allocs.find(x=>x.id===byId('plan-edit-alloc').value&&x.owner===S.selectedOwner);
 const group=groupDashboardByProject(viewDashboardRows()).find(p=>p.name===simpleProjectName)?.groups.find(g=>g.key===simpleStatKey);
 const title=byId('plan-edit-name').value.trim(),noteEl=byId('plan-edit-note'),note=plainNote(noteEl),noteHtml=noteClean(noteEl.innerHTML),amount=Number(String(byId('plan-edit-amount').value).replace(/[^0-9]/g,''));
 const err=byId('plan-edit-error');
 if(!group||!a||a.key!==group.key){err.textContent='연결할 예산을 다시 선택해 주세요.';return;}
 if(!title||title.length>80){err.textContent='사용 목적은 1~80자로 입력해 주세요.';return;}
 if(!Number.isSafeInteger(amount)||amount<=0){err.textContent='양의 정수 금액(원)을 입력해 주세요.';return;}
 const current=planAll().find(p=>p.id===planEditorId&&planOwned(p));
 const balance=group.amount-group.spent-planForGroup(group).filter(p=>p.id!==planEditorId).reduce((sum,p)=>sum+planReserved(p),0);
 if(amount>balance&&!confirm(`계획한 금액이 현재 가용 예산 ${money(balance)}을 초과합니다. 초과 계획으로 등록할까요?`))return;
 if(current){if(planLinkValid(current)){err.textContent='완료된 계획은 수정할 수 없습니다.';return;}Object.assign(current,{title,date:'',note,noteHtml,amount,allocId:a.id,linkedRow:null,linkedAt:null});}
 else planAll().push({id:uid(),owner:S.selectedOwner,allocId:a.id,title,date:'',note,noteHtml,amount,linkedRow:null,linkedAt:null,createdAt:new Date().toISOString()});
 persist();planCloseEditor();planRefresh();toast('예산 사용계획을 저장했어요.');
}
function planDelete(id){const p=planAll().find(x=>x.id===id&&planOwned(x));if(!p)return;
 if(!confirm('이 사용계획을 삭제할까요? 실제 지출내역과 예산 연결은 삭제되지 않습니다.'))return;
 S.spendingPlans=S.spendingPlans.filter(x=>x.id!==id);planCandidateOpen.delete(id);persist();planRefresh();toast('사용계획을 삭제했어요.');
}
function planUnmatch(id){const p=planAll().find(x=>x.id===id&&planOwned(x));if(!p)return;
 if(!confirm('계획과 지출의 연결을 해제할까요? 기존 실제 지출액은 그대로 유지하고 예정액이 다시 예약됩니다.'))return;
 p.linkedRow=null;p.linkedAt=null;persist();planRefresh();toast('계획 연결만 해제했어요. 실제 지출은 유지됩니다.');
}
function planOpenMatch(id,rowId){
 const p=planAll().find(x=>x.id===id&&planOwned(x)),a=S.allocs.find(x=>x.id===p?.allocId),r=EX_ID.get(rowId);
 if(!p||!a||!r||!planCandidates(p).some(x=>x.r.i===rowId)){toast('현재 연결할 수 없는 거래입니다. 목록을 다시 확인해 주세요.');planRefresh();return;}
 planMatchId=id;planMatchRow=rowId;planMatchAlloc=a.id;
 const credited=exRecordSharesForAllocation(r,a),remain=exRemainingForRecord(r);
 const willAllocate=credited<=0&&!exIsAuto(r);
 byId('plan-match-title').textContent=p.title;
 byId('plan-match-detail').textContent=`${r.dt||r.propdate||''} · ${r.d} · 결의액 ${money(r.v)}`;
 byId('plan-match-note').textContent=willAllocate?'이 지출을 내 예산에 연결하고 사용계획을 완료합니다. 확정 이후 실제 집행액은 기존 집계 방식대로 한 번만 반영됩니다.':'이미 내 예산에 반영된 지출입니다. 집행액은 추가하지 않고 계획 예약만 해제합니다.';
 const input=byId('plan-match-amount'),holder=byId('plan-match-entry');holder.hidden=!willAllocate;
 input.value=String(willAllocate?Math.min(remain,p.amount):Math.max(0,credited));input.max=String(remain);
 byId('plan-match-error').textContent='';byId('plan-match-dialog').hidden=false;
 if(willAllocate)input.focus();else byId('plan-match-yes').focus();
}
function planCloseMatch(){byId('plan-match-dialog').hidden=true;planMatchId=null;planMatchRow=null;planMatchAlloc=null;}
function planCommitMatch(){
 const p=planAll().find(x=>x.id===planMatchId&&planOwned(x)),a=S.allocs.find(x=>x.id===planMatchAlloc&&x.owner===S.selectedOwner),r=EX_ID.get(planMatchRow);
 const error=byId('plan-match-error');
 if(!p||!a||p.allocId!==a.id||!r||!r.paid||r.v<=0||r.needsReview||r.k!==a.key||planUsedRows().has(r.i+'::'+a.id)){error.textContent='거래 또는 예산 상태가 변경됐습니다. 다시 확인해 주세요.';return;}
 if(planLinkValid(p)){error.textContent='이미 완료한 계획입니다.';return;}
 if(exIgnoredRows().has(r.i)){error.textContent='내 지출이 아니라고 무시한 거래는 연결할 수 없습니다.';return;}
 const credited=exRecordSharesForAllocation(r,a);
 if(credited<=0){
  if(exIsAuto(r)){error.textContent='자동 연결 예산과 일치하지 않습니다.';return;}
  const n=Number(byId('plan-match-amount').value),rem=exRemainingForRecord(r);
  if(!Number.isSafeInteger(n)||n<=0||n>rem){error.textContent='남은 결의금액 내에서 연결할 금액을 입력해 주세요.';return;}
  // Reserve safely before writing the new plan link. The source row is not modified.
  exShares().push({id:uid(),row:r.i,allocId:a.id,amount:n});
 }
 p.linkedRow=r.i;p.linkedAt=new Date().toISOString();
 persist();planCloseMatch();planCandidateOpen.delete(p.id);planRefresh();toast('실제 지출과 연결했어요. 사용 예정액은 해제되고 지출은 한 번만 반영됩니다.');
}
byId('simple-modal-body').addEventListener('click',e=>{
 const add=e.target.closest('[data-plan-add]'),edit=e.target.closest('[data-plan-edit]'),del=e.target.closest('[data-plan-delete]'),unmatch=e.target.closest('[data-plan-unmatch]'),suggest=e.target.closest('[data-plan-suggest]'),pick=e.target.closest('[data-plan-pick]');
 if(add){planOpenEditor();return;}if(edit){planOpenEditor(edit.dataset.planEdit);return;}
 if(del){planDelete(del.dataset.planDelete);return;}if(unmatch){planUnmatch(unmatch.dataset.planUnmatch);return;}
 if(suggest){const id=suggest.dataset.planSuggest; if(planCandidateOpen.has(id))planCandidateOpen.delete(id);else planCandidateOpen.add(id);rerenderSimpleOpenDetail();return;}
 if(pick){planOpenMatch(pick.dataset.planPick,pick.dataset.planRow);return;}
});
// v114: Rich text memo persistence on blur (keeps legacy plain note for matching/tooltips).
byId('simple-modal-body').addEventListener('focusout',e=>{
 const input=e.target.closest('[data-plan-note]');if(!input)return;
 const p=planAll().find(item=>item.id===input.dataset.planNote&&planOwned(item));
 if(!p)return;
 p.note=plainNote(input);
 p.noteHtml=noteClean(input.innerHTML);
 persist();
 const status=input.closest('.plan-memo')?.querySelector('.plan-note-status');
 if(status)status.textContent='저장됨';
});
// v109: Floating hover tooltip remains readable even on narrow reservation slices.
const tipData=document.createElement('div');tipData.id='plan-tooltip';tipData.hidden=true;document.body.appendChild(tipData);
function tipMove(x,y){
 const w=Math.min(310,Math.max(180,window.innerWidth-24));
 tipData.style.maxWidth=w+'px';
 tipData.style.left=Math.max(12,Math.min(x+13,window.innerWidth-w-12))+'px';
 tipData.style.top=Math.max(12,Math.min(y+16,window.innerHeight-tipData.offsetHeight-12))+'px';
}
function prismSetActive(item,on){
 if(!item?.classList?.contains('prism-hit'))return;
 const prism=item.closest('.plan-prism');if(!prism)return;
 const id=item.dataset.prismSlice;
 prism.querySelectorAll('[data-prism-face]').forEach(part=>part.classList.toggle('prism-face-hover',on&&part.dataset.prismFace===id));
}
byId('simple-modal-body').addEventListener('pointerover',e=>{
 const item=e.target.closest('[data-tip-data]');if(!item)return;
 prismSetActive(item,true);
 tipData.textContent=item.dataset.tipData;tipData.hidden=false;tipMove(e.clientX,e.clientY);
});
byId('simple-modal-body').addEventListener('pointermove',e=>{
 if(!tipData.hidden&&e.target.closest('[data-tip-data]'))tipMove(e.clientX,e.clientY);
});
byId('simple-modal-body').addEventListener('pointerout',e=>{
 const item=e.target.closest('[data-tip-data]');if(item&&!item.contains(e.relatedTarget)){tipData.hidden=true;prismSetActive(item,false);}
});
byId('simple-modal-body').addEventListener('focusin',e=>{
 const item=e.target.closest('[data-tip-data]');if(!item)return;
 tipData.textContent=item.dataset.tipData;tipData.hidden=false;prismSetActive(item,true);
 const r=item.getBoundingClientRect();tipMove(r.left+r.width/2,r.bottom);
});
byId('simple-modal-body').addEventListener('focusout',e=>{
 const item=e.target.closest('[data-tip-data]');if(item){tipData.hidden=true;prismSetActive(item,false);}
});
byId('plan-edit-form').addEventListener('submit',planSave);
// 예약 금액: 입력 중 천 단위 쉼표 자동 표시
byId('plan-edit-amount').addEventListener('input',e=>{const el=e.target;const digits=el.value.replace(/[^0-9]/g,'').replace(/^0+(?=\d)/,'');el.value=digits?Number(digits).toLocaleString('ko-KR'):'';});
byId('plan-edit-cancel').addEventListener('click',planCloseEditor);
byId('plan-edit-x').addEventListener('click',planCloseEditor);
byId('plan-match-form').addEventListener('submit',e=>{e.preventDefault();planCommitMatch();});
byId('plan-match-cancel').addEventListener('click',planCloseMatch);
byId('plan-match-x').addEventListener('click',planCloseMatch);
for(const id of ['plan-edit-dialog','plan-match-dialog'])byId(id).addEventListener('click',e=>{if(e.target.id===id){if(id==='plan-edit-dialog')planCloseEditor();else planCloseMatch();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!byId('plan-match-dialog').hidden)planCloseMatch();else if(!byId('plan-edit-dialog').hidden)planCloseEditor();}});

// Surface suggested matches before the user opens the statistic details.
function planUpdateDashboardHints(){
 const projects=groupDashboardByProject(viewDashboardRows());
 for(const [i,project] of projects.entries()){
  const row=byId('simple-projects')?.querySelector(`[data-simple-project="${i}"]`);
  if(!row||dashboardSample)continue;
  const plans=project.groups.flatMap(planForGroup);
  const waiting=plans.filter(p=>!planLinkValid(p));
  const suggestions=waiting.filter(p=>planCandidates(p).length).length;
  if(!plans.length)continue;
  const label=row.querySelector('.simple-project-code');
  if(!label)continue;
  label.insertAdjacentHTML('beforeend',` <span class="plan-mini-hint ${suggestions?'suggest':''}">사용계획 ${plans.length}건${suggestions?' · 지출 연결 추천 '+suggestions+'건':''}</span>`);
 }
}
after('renderSimpleDashboard',()=>{planUpdateDashboardHints();});

/* v103 — full source PDF of 34 pages (offline) and code-specific reading guide. */
const GUIDE_CODE_GUIDANCE={"101-03":{"summary":"공무직(무기계약)근로자보수는 예산에 정한 목적에 맞춰 지급하는 인건비입니다. 직무 성격·자격·노임단가 등을 고려한 지급기준과 청사관리 인력 고용 제한에 유의해야 합니다.","pages":[2]},"101-04":{"summary":"기간제근로자의 임금·수당과 필요한 법정부담금·퇴직금 등을 집행하는 인건비입니다. 고용기준과 노임단가를 확인하고 최저임금 미만 지급을 피해야 합니다.","pages":[2,3]},"201-01":{"summary":"인쇄·소모품 구입·소규모 용역 등 일반수용비와 교육비, 운영수당, 피복비, 급량비, 임차료 등에 사용하는 사무관리비입니다. 자산취득비 등 다른 비목에 해당하는 경비와 구분하고 절감 원칙을 적용합니다.","pages":[4,5,6,7]},"201-02":{"summary":"전화·우편 등 공공요금과 제세, 연료비, 시설장비 유지보수, 차량·선박 관련 운영비에 사용하는 경비입니다. 단순 유지보수와 자산취득·시설공사를 구별해 집행해야 합니다.","pages":[8,9]},"201-03":{"summary":"지방자치단체가 직접 주관하는 행사의 홍보물·시설 임차·강사료 등 운영경비입니다. 초청인사 식비·행사 기념품이나 직원 연찬회 경비 등은 이 비목에서 집행할 수 없다는 점에 유의해야 합니다.","pages":[10]},"202-01":{"summary":"공무 목적의 국내출장에 필요한 여비입니다. 자치단체 여비 조례와 관련 기준에 따라 정산하고, 숙박비·운임 등의 증빙서류를 확인해야 합니다.","pages":[11,12]},"203-03":{"summary":"시책 추진과 관련한 공적인 업무추진경비입니다. 연간 집행계획과 사용 목적·대상 등의 증빙을 갖추고 현금 사용 제한 및 업무추진비 공통사항을 따라야 합니다.","pages":[14,15,16,17,18]},"203-04":{"summary":"과·담당관실 등 부서 형태 조직의 기본 운영에 필요한 소규모 경비를 충당하는 업무추진비입니다. 관련 공통 집행기준과 부서운영 요건을 확인해야 합니다.","pages":[14,15,16,18,19]},"301-01":{"summary":"국고보조재원으로 지급하는 사회보장적수혜금입니다. 수급자의 정당한 수령 자격을 확인하고, 사업부서가 아닌 회계부서에서 투명하게 집행해야 합니다.","pages":[25]},"301-02":{"summary":"취약계층 지원을 위한 지방재원 사회보장적수혜금입니다. 수급자의 정당한 수령 자격을 확인하고, 사업부서가 아닌 회계부서에서 투명하게 집행해야 합니다.","pages":[25]},"301-11":{"summary":"행사·교육 등에 참여하는 민간인의 식비·교통비·숙박비 등 실비를 지원하는 경비입니다. 매식비 기준과 공무원 여비규정 등을 준용하고, 교통·숙박 지원 시 일비는 지급하지 않습니다.","pages":[25,27]},"301-14":{"summary":"법령이나 조례에 근거해 민간인에게 반대급부 성격의 보상금·물품 등을 지급하는 경비입니다. 신고보상금 등을 부적절하게 집행하지 않도록 지급근거와 운영 적정성을 확인해야 합니다.","pages":[25,27]},"307-05":{"summary":"민간에 사업을 위탁할 때 지급하는 위탁경비입니다. 수탁자 선정과 계약 이행 시 법령·조례의 절차를 따르고, 비용 산정 및 필요한 사후정산 기준을 확인해야 합니다.","pages":[29]},"405-01":{"summary":"자동차·컴퓨터·집기 등 자산과 물품을 취득하기 위한 예산입니다. 소모성 운영비와 구분하고 내용연수가 남은 물품을 단순히 신형으로 교체하지 않도록 주의해야 합니다.","pages":[33]},"206-01":{"summary":"방역사업에 필요한 살충제·살균제 등 약품과 소모재료를 구입하는 재료비입니다. 이 예산의 실제 지출에는 방역용 유류도 포함되어 있습니다. 사업에 필요한 물품인지와 구입 수량의 적정성을 확인하세요.","pages":[8],"source":"자료 연결: 예산서·집행내역의 「재료비」 및 PDF 8쪽 관련 유의사항 · PDF에 206-01 개별 기준 없음"},"307-01":{"summary":"의료 및 회복비는 예방접종·진료·검사·치료 지원과 관련된 의료비, 의약품 및 소모품 등에 사용하는 예산입니다. 실제 사업과 의료지원 목적에 맞는 지출인지, 대상과 지급 근거를 확인하는 것이 중요합니다.","pages":[29],"source":"자료 연결: 예산서·집행내역의 「의료 및 회복비」 및 PDF 29쪽 「민간이전(307목)」 · PDF에 307-01 개별 기준 없음"},"308-13":{"summary":"공기관 등에 대한 경상적 위탁사업비는 지방자치단체가 수행할 경상적 사업을 공기관에 위탁·대행하는 데 드는 경비입니다. 첨부 PDF 30쪽에는 동일 명칭이 308-11로 기재되어 있으며, 사업비 정산은 민간이전(307목)의 예를 따르도록 안내합니다.","pages":[30,29],"source":"관련 원문: PDF 30쪽 308-11 「공기관등에 대한 경상적 위탁사업비」(동일 명칭, 코드 상이), 29쪽 307목 정산 규정"},"802-01":{"summary":"국고보조사업이 끝난 뒤 정산 결과에 따라 사용하지 않은 국비 보조금과 발생 이자 등을 국가에 반납하기 위한 예산입니다. 반납 대상 재원·금액·이자를 확인하고 사업별 정산 결과와 반납 고지에 맞춰 처리해야 합니다.","pages":[29],"source":"자료 연결: 예산서·집행내역의 「국고보조금반환금」 및 PDF 29쪽 보조금 반납 관련 설명 · PDF에 802-01 개별 기준 없음"},"802-02":{"summary":"시·도비 보조사업 정산 후 남은 시·도비 보조금과 발생 이자 등을 해당 광역자치단체에 반납하기 위한 예산입니다. 국비 반환금과 구분하고 재원별 정산액·이자 및 반납 고지의 내용을 확인해야 합니다.","pages":[29],"source":"자료 연결: 예산서·집행내역의 「시·도비보조금반환금」 및 PDF 29쪽 보조금 반납 관련 설명 · PDF에 802-02 개별 기준 없음"}};
const GUIDE_PAGE_COUNT=34;
let pdfObjectUrl=null, guideCurrentPage=1, guideMode='pdf', guideLastFocus=null;
function makeGuidePdfUrl(){
 if(pdfObjectUrl)return pdfObjectUrl;
 const encoded=document.getElementById('guide-reference-pdf').textContent.trim();
 const raw=atob(encoded);const bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 pdfObjectUrl=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
 return pdfObjectUrl;
}
function guidePanel(g){
 const code=String(g.code||'').trim().replace(/\s/g,'');
 const rec=GUIDE_CODE_GUIDANCE[code];
 const summary=rec?rec.summary:'첨부한 「세출예산 성질별 분류에 따른 집행기준」에는 이 통계목 코드의 개별 집행기준이 수록되어 있지 않습니다. 정확한 집행 범위는 해당 과목의 별도 운영기준에서 확인해 주세요.';
 const badgeColor=statColorFor(code);
 return `<section class="guide-nature" style="--stat-badge-color:${badgeColor}" aria-label="통계목 성질 및 집행기준 안내">
 <div class="guide-nature-top"><div class="guide-nature-heading"><h3>통계목 성질 및 집행기준</h3>
 <div class="guide-nature-stat">${statCodeBadge(code,'guide-nature-code',g.statName||'')}<strong class="guide-nature-name">${esc(g.statName||'통계목')}</strong></div></div>
 <button type="button" class="guide-nature-open" data-guide-open="${esc(code)}" data-guide-name="${esc(g.statName||'')}" aria-label="${esc(code)} 통계목 집행기준 상세보기">상세보기</button></div>
 <p class="${rec?'':'guide-missing'}">${esc(summary)}</p><div class="guide-nature-references"><small class="guide-nature-basis">「지방자치단체 회계관리에 관한 훈령」 [별표 2] 세출예산 성질별 분류에 따른 집행기준</small><small class="guide-nature-basis">「지방자치단체 예산편성 운영기준」 [별표 11] 세출예산 성질별 분류(목그룹 ․ 편성목 ․ 통계목)</small></div></section>`;
}
function insertGuide(g){
 const body=byId('simple-modal-body');if(!body)return;
 const before=body.querySelector('#plan-section')||body.querySelector('.stat-section');
 if(before)before.insertAdjacentHTML('beforebegin',guidePanel(g));
 const open=body.querySelector('.guide-nature-open');
 if(open)open.addEventListener('click',event=>{
  event.preventDefault();event.stopPropagation();
  openReader(open.dataset.guideOpen,open.dataset.guideName||'',open);
 });
}
// 집행기준 가이드 삽입
after('fillSimpleStatDetail',(_r,project,g)=>{insertGuide(g);});
/* v3.3 — 통계목 상세의 산출내역 카드. 접힌 상태는 ◎ 요약, 펼치면 회차 탭 + 고정 높이 스크롤 트리. */
/* 통계목 상세에는 현재 담당자가 실제로 담은 산출내역만 표시한다.
   통계목 전체를 담은 경우에는 전체 산출내역을, 상위 산출내역을 담은 경우에는
   그 하위 항목까지 표시한다. 다른 담당자의 선택은 포함하지 않는다. */
function calcOwnedDetails(g,b){
 const details=Array.isArray(b?.details)?b.details:[];
 if(!details.length||g.isDemo)return details;
 const selected=new Set(),stack=[];
 for(const item of g.items||[]){
  const a=item.alloc;
  if(!a||a.owner!==S.selectedOwner||!(Number(a.amount)>0))continue;
  const region=REGION.get(markedId(a));
  if(!region||region.budget!==g.key)continue;
  if(region.type==='stat')return details;
  if(region.type==='detail')stack.push(canonDetail(region.id));
 }
 while(stack.length){
  const id=stack.pop();
  if(selected.has(id))continue;
  selected.add(id);
  for(const child of CANON_CHILDREN.get(id)||[])stack.push(child);
 }
 const indices=new Set(DETAILS.filter(r=>r.budget===g.key&&selected.has(canonDetail(r.id))).map(r=>r.didx));
 return details.filter((_,i)=>indices.has(i));
}
function calcPanel(g){
 const b=g&&g.key?MAP.get(g.key):null;
 const details=calcOwnedDetails(g,b);
 if(!details.length)return '';
 const phases=[...new Set(details.map(d=>d.phase||'본예산'))];
 const fmt=n=>new Intl.NumberFormat('ko-KR').format(Math.round((n||0)/1000))+'천원';
 const tops=details.filter(d=>d.type==='◎');
 const summary=(tops.length?tops:details).slice(0,4).map(d=>`<span class="calc-sum-item"><span>${esc(d.name)}</span><b>${fmt(d.won)}</b></span>`).join('')+((tops.length?tops:details).length>4?`<span class="calc-sum-more">외 ${(tops.length?tops:details).length-4}건</span>`:'');
 const depth={'◎':0,'○':1,'。':2,'-':3};
 const tree=p=>{
  const rows=details.filter(d=>(d.phase||'본예산')===p);
  const minDepth=Math.min(...rows.map(d=>depth[d.type]??1));
  return rows.map(d=>`<div class="calc-row d${Math.max(0,(depth[d.type]??1)-minDepth)}"><span class="calc-mark">${esc(d.type)}</span><span class="calc-name">${esc(d.name)}</span>${d.calc?`<span class="calc-calc">${esc(d.calc)}</span>`:''}<b class="calc-amt">${fmt(d.won)}</b></div>`).join('');
 };
 const panels=phases.map((p,i)=>`<div class="calc-phase" data-calc-phase="${esc(p)}" ${i?'hidden':''}>${tree(p)}</div>`).join('');
 const tabs=phases.length>1?`<div class="calc-tabs" role="tablist">${phases.map((p,i)=>`<button type="button" role="tab" class="calc-tab${i?'':' is-active'}" aria-selected="${i?'false':'true'}" data-calc-tab="${esc(p)}">${esc(p)}</button>`).join('')}</div>`:'';
 const pages=[...new Set(details.map(d=>d.page).filter(Boolean))].join('·');
 return `<section class="calc-nature" aria-label="내 산출내역">
  <div class="calc-top"><div class="calc-heading"><h3>산출내역</h3><small>예산서 ${esc(String(pages||b.page||''))}쪽 · ${g.isDemo?'': '내가 담은 '}${details.length}줄 · 단위 천원</small></div>
   <button type="button" class="calc-toggle" aria-expanded="false">펼치기</button></div>
  <div class="calc-summary">${summary}</div>
  <div class="calc-body" hidden>${tabs}${panels}</div>
 </section>`;
}
function insertCalcPanel(g){
 const body=byId('simple-modal-body');if(!body)return;
 const html=calcPanel(g);if(!html)return;
 const guide=body.querySelector('.guide-nature');
 const before=body.querySelector('#plan-section')||body.querySelector('.stat-section');
 if(guide)guide.insertAdjacentHTML('afterend',html);else if(before)before.insertAdjacentHTML('beforebegin',html);else return;
 const sec=body.querySelector('.calc-nature');
 sec.querySelector('.calc-toggle').addEventListener('click',ev=>{
  const btn=ev.currentTarget,open=btn.getAttribute('aria-expanded')!=='true';
  btn.setAttribute('aria-expanded',open?'true':'false');btn.textContent=open?'접기':'펼치기';
  sec.querySelector('.calc-body').hidden=!open;sec.querySelector('.calc-summary').hidden=open;sec.classList.toggle('is-open',open);
 });
 sec.querySelectorAll('[data-calc-tab]').forEach(t=>t.addEventListener('click',()=>{
  sec.querySelectorAll('[data-calc-tab]').forEach(x=>{const on=x===t;x.classList.toggle('is-active',on);x.setAttribute('aria-selected',on?'true':'false');});
  sec.querySelectorAll('[data-calc-phase]').forEach(p=>{p.hidden=p.dataset.calcPhase!==t.dataset.calcTab;});
 }));
}
after('fillSimpleStatDetail',(_r,project,g)=>{insertCalcPanel(g);});

function renderGuidePage(){
 guideCurrentPage=Math.min(GUIDE_PAGE_COUNT,Math.max(1,Number(guideCurrentPage)||1));
 document.getElementById('guide-reference-page').value=guideCurrentPage;
 const iframe=document.getElementById('guide-reference-frame');
 const text=document.getElementById('guide-reference-text');
 iframe.hidden=guideMode!=='pdf';text.hidden=guideMode!=='text';
 document.querySelectorAll('[data-guide-mode]').forEach(btn=>{
   const selected=btn.dataset.guideMode===guideMode;
   btn.classList.toggle('is-active',selected);btn.setAttribute('aria-pressed',selected?'true':'false');
 });
 if(guideMode==='pdf'){
  const uri=makeGuidePdfUrl()+'#page='+guideCurrentPage+'&view=FitH';
  if(iframe.src!==uri)iframe.src=uri;
 }else{
  const all=JSON.parse(document.getElementById('guide-reference-pages').textContent);
  text.querySelector('.guide-reference-page-title').textContent='[별표 2] 원문 · '+guideCurrentPage+' / '+GUIDE_PAGE_COUNT+'쪽';
  document.getElementById('guide-reference-page-contents').textContent=all[guideCurrentPage-1]||'';
  text.scrollTop=0;
 }
}
function openReader(code,name,trigger){
 const entry=GUIDE_CODE_GUIDANCE[code];
 guideCurrentPage=entry?.pages[0]||1;
 guideMode='pdf';
 guideLastFocus=trigger||null;
 document.getElementById('guide-reference-title').textContent=code+' '+name+' · 집행기준 원문';
 document.getElementById('guide-reference-subtitle').textContent=entry?.source?entry.source+' · 첨부 원문 총 34쪽':entry?'관련 기준 '+entry.pages.join(', ')+'쪽부터 · 첨부 원문 총 34쪽':'첨부 자료에는 해당 코드의 개별 기준이 없습니다 · 원문 총 34쪽';
 document.getElementById('guide-reference-overlay').hidden=false;
 renderGuidePage();
 document.querySelector('[data-guide-close]').focus();
}
function closeGuideReader(){
 const root=document.getElementById('guide-reference-overlay');if(root.hidden)return;
 root.hidden=true;
 document.getElementById('guide-reference-frame').removeAttribute('src');
 if(guideLastFocus?.isConnected)guideLastFocus.focus();
}
document.addEventListener('click',event=>{
 const open=event.target.closest('[data-guide-open]');
 if(open){event.preventDefault();openReader(open.dataset.guideOpen,open.dataset.guideName||'',open);return;}
 const root=document.getElementById('guide-reference-overlay');if(root.hidden)return;
 if(event.target===root||event.target.closest('[data-guide-close]')){closeGuideReader();return;}
 const mode=event.target.closest('[data-guide-mode]');if(mode){guideMode=mode.dataset.guideMode;renderGuidePage();return;}
 if(event.target.closest('[data-guide-page-prev]')){guideCurrentPage--;renderGuidePage();return;}
 if(event.target.closest('[data-guide-page-next]')){guideCurrentPage++;renderGuidePage();return;}
 if(event.target.closest('[data-guide-page-go]')){guideCurrentPage=Number(document.getElementById('guide-reference-page').value);renderGuidePage();return;}
 if(event.target.closest('[data-guide-new-tab]')){window.open(makeGuidePdfUrl()+'#page='+guideCurrentPage,'_blank','noopener');return;}
});
document.getElementById('guide-reference-page').addEventListener('keydown',event=>{
 if(event.key==='Enter'){guideCurrentPage=Number(event.currentTarget.value);renderGuidePage();}
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!document.getElementById('guide-reference-overlay').hidden){event.preventDefault();closeGuideReader();}
});


/* v114 — shared budget-planning overlays and safe rich-text memos. */
function noteClean(raw){
 const source=new DOMParser().parseFromString('<div>'+String(raw||'')+'</div>','text/html').body.firstElementChild;
 if(!source)return '';
 const clean=node=>{
  if(node.nodeType===Node.TEXT_NODE)return esc(node.nodeValue||'');
  if(node.nodeType!==Node.ELEMENT_NODE)return '';
  const tag=node.tagName.toLowerCase();
  if(['script','style','iframe','object','template','svg','img','form'].includes(tag))return '';
  if(tag==='br')return '<br>';
  const inner=[...node.childNodes].map(clean).join('');
  const allowed={b:'strong',strong:'strong',i:'em',em:'em',u:'u',s:'s',strike:'s',del:'s',div:'div',p:'div'};
  // Highlight feature removed: keep the note text but unwrap old <mark> tags.
  let output=allowed[tag];
  if(tag==='span'){
    if(node.style.fontWeight==='bold'||Number(node.style.fontWeight)>=600)output='strong';
    else if(node.style.fontStyle==='italic')output='em';
    else if(node.style.textDecoration.includes('underline'))output='u';
    else if(node.style.textDecoration.includes('line-through'))output='s';
  }
  return output?'<'+output+'>'+inner+'</'+output+'>':inner;
 };
 return [...source.childNodes].map(clean).join('');
}
function noteDisplay(p){
 if(!p)return '';
 return p.noteHtml?noteClean(p.noteHtml):esc(p.note||'').replace(/\n/g,'<br>');
}
function plainNote(el){return String(el.innerText||'').replace(/\u00a0/g,' ').trim().slice(0,1200);}
function handleToolbar(event){
 const button=event.target.closest('[data-note-format]');if(!button)return;
 const field=button.closest('.note-field');
 const editor=field?.querySelector('.note-rich-editor');
 if(!editor)return;
 event.preventDefault();
 editor.focus({preventScroll:true});
 const command=button.dataset.noteFormat;
 // Only bold, italic, underline and strike-through are supported.
 if(!['bold','italic','underline','strikeThrough'].includes(command))return;
 document.execCommand(command,false,null);
 editor.dispatchEvent(new Event('input',{bubbles:true}));
}
// Keep caret/selection intact when toolbar controls are clicked or tapped.
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('.note-tools button'))e.preventDefault();
});
document.addEventListener('click',handleToolbar);
document.addEventListener('paste',e=>{
 const editor=e.target.closest('.note-rich-editor');if(!editor||!e.clipboardData)return;
 e.preventDefault();
 const html=e.clipboardData.getData('text/html');
 const text=e.clipboardData.getData('text/plain');
 if(html)document.execCommand('insertHTML',false,noteClean(html));
 else document.execCommand('insertText',false,text);
});
document.addEventListener('drop',e=>{if(e.target.closest('.note-rich-editor'))e.preventDefault();});
document.addEventListener('input',e=>{
 const editor=e.target.closest('.note-rich-editor');if(!editor)return;
 const field=editor.closest('.note-field');
 const status=field?.querySelector('.plan-note-status');
 if(status)status.textContent='수정 중';
});
function bookedForGroup(g){
 if(!g||g.isDemo)return 0;
 return planForGroup(g).reduce((sum,p)=>sum+Math.max(0,planReserved(p)),0);
}
function paintBar(el,spent,amount,booked){
 if(!el)return;
 // v116: One complete slate-gray underlay (spent + booked), with the existing
 // blue execution fill above it. No separate floating segment can overlap the blue.
 el.querySelectorAll(':scope > .note-reservation-fill, :scope > .plan-reservation-underlay').forEach(node=>node.remove());
 if(!(amount>0&&booked>0))return;
 const spentPct=Math.max(0,Math.min(100,100*Math.max(0,spent)/amount));
 const bookedPct=100*Math.max(0,booked)/amount;
 const combinedPct=Math.min(100,spentPct+bookedPct);
 if(combinedPct-spentPct<0.03)return;
 const underlay=document.createElement('span');
 underlay.className='plan-reservation-underlay';
 underlay.style.width=combinedPct.toFixed(5)+'%';
 const tooltip='사용 예정 '+money(booked)+' · 관리예산의 '+bookedPct.toLocaleString('ko-KR',{maximumFractionDigits:1})+'%';
 underlay.title=tooltip;
 underlay.setAttribute('aria-label',tooltip);
 underlay.setAttribute('data-note-reserved',String(booked));
 // The existing spent fill stays on top: only the exposed gray portion is hoverable.
 el.insertBefore(underlay,el.firstChild);
}
function paintDashboard(){
 const projects=groupDashboardByProject(viewDashboardRows());
 let reserved=0;
 for(const p of projects)for(const g of p.groups)reserved+=bookedForGroup(g);
 const allRows=viewDashboardRows();
 paintBar(byId('simple-bar')?.parentElement,
   allRows.reduce((n,row)=>n+row.spent,0),allRows.reduce((n,row)=>n+row.amount,0),reserved);
 for(let i=0;i<projects.length;i++){
  const p=projects[i],item=byId('simple-projects')?.querySelector(`[data-simple-project="${i}"]`);
  if(!item)continue;
  paintBar(item.querySelector('.simple-project-progress'),p.spent,p.amount,
    p.groups.reduce((n,g)=>n+bookedForGroup(g),0));
 }
}
function paintDetails(project){
 if(!project)return;
 const container=byId('simple-modal-body');
 if(simpleStatKey!==null){
  const g=project.groups.find(g=>g.key===simpleStatKey);
  // Historical figures are read-only: never mix current reservations into past years.
  if(!g||statLedgerYear!==2026)return;
  paintBar(container.querySelector('.stat-kpi.stat-rate .stat-progress'),g.spent,g.amount,bookedForGroup(g));
  return;
 }
 if(statLedgerYear!==null&&statLedgerYear!==2026)return;
 const yearPicker=container.querySelector('[data-project-year]');
 if(yearPicker&&Number(yearPicker.value)!==2026)return;
 for(const g of project.groups){
  const row=[...container.querySelectorAll('[data-simple-stat]')].find(x=>x.dataset.simpleStat===g.key);
  if(row)paintBar(row.querySelector('.simple-project-progress'),g.spent,g.amount,bookedForGroup(g));
 }
}
// 메모·예약 표시 덧칠
after('renderSimpleDashboard',()=>{paintDashboard();});
after('fillSimpleDetail',(_r,project)=>{paintDetails(project);});

// Refresh the dashboard once when opening v41. Existing allocations / expense records are intact.
renderDashboard();

})();
