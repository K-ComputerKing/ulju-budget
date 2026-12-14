
'use strict';
const BUDGET=JSON.parse(document.getElementById('budget-data').textContent);
const PAGES=JSON.parse(document.getElementById('page-data').textContent);
const IMAGES=JSON.parse(document.getElementById('vector-data').textContent);
const PHASE_BANDS=JSON.parse(document.getElementById('phase-data').textContent);
const FISCAL_BANDS=JSON.parse(document.getElementById('fiscal-band-data').textContent);
const FUNDING=JSON.parse(document.getElementById('funding-data').textContent);
// v89 — reconciled by the source budget's stat amount; unlisted sources remain unclassified.
const BUDGET_FUNDING=JSON.parse(document.getElementById('budget-funding-data').textContent)||{};
const OWNER_PALETTE=['#347cc7','#ad69c8','#e18a61','#2ca88b','#bb9a31','#7e8eaf'];
const DEFAULT_AVATARS=['🐻','🦊','🐧','🐱','🐸','🐯'];
const AVAILABLE_AVATARS=['🐻','🦊','🐧','🐱','🐸','🐯','🦉','🐨','🐼','🐰','🦋','🌻'];
const ownerColor=name=>OWNER_PALETTE[Math.max(0,S.owners.indexOf(name))%OWNER_PALETTE.length];
const MAP=new Map(BUDGET.map(x=>[x.key,x]));
const GROUPS=JSON.parse(document.getElementById('group-data').textContent);
const DETAIL_CHILDREN=JSON.parse(document.getElementById('child-data').textContent);
const REGION=new Map(PAGES.flatMap(x=>x.map(z=>[z.id,z])));
const ANCHOR=new Map(PAGES.flatMap(x=>x.filter(z=>z.type==='stat').map(z=>[z.budget,z.id])));
// A supplementary budget revises an existing line. This links its printed
// appearances, not the fiscal line's amount to another year or another project.
const DETAILS=PAGES.flatMap(p=>p.filter(r=>r.type==='detail'));
const AMEND_CANON=new Map(), AMEND_GROUPS=new Map();
const normalizeBudgetTitle=s=>String(s||'').replace(/\s+/g,' ').trim();
const amendmentOrder=phase=>phase==='본예산'?0:(Number((String(phase).match(/추경\s*(\d+)회/)||[])[1])||-1);
const potentialAmendments=new Map();
for(const r of DETAILS){const k=[r.budget,r.marker,normalizeBudgetTitle(r.title)].join('||');if(!potentialAmendments.has(k))potentialAmendments.set(k,[]);potentialAmendments.get(k).push(r);}
for(const variants of potentialAmendments.values()){
  if(new Set(variants.map(r=>r.phase)).size<2)continue;
  // The same phase can contain an old item's cancellation (0) and
  // reclassification (+amount). Both are one latest-phase adjustment.
  const ordered=variants.slice().sort((a,b)=>amendmentOrder(a.phase)-amendmentOrder(b.phase)||a.page-b.page||a.y-b.y);
  const key=ordered[0].id;
  const latestOrder=Math.max(...ordered.map(r=>amendmentOrder(r.phase)));
  const current=ordered.filter(r=>amendmentOrder(r.phase)===latestOrder);
  const total=current.reduce((sum,r)=>sum+Number(r.amount||0),0);
  const info={key,ids:ordered.map(r=>r.id),rows:ordered,phase:current[0].phase,amount:total,initial:ordered.find(r=>r.phase==='본예산')?.amount??null,revision:current.length>1};
  AMEND_GROUPS.set(key,info);
  for(const r of ordered)AMEND_CANON.set(r.id,key);
}
const canonDetail=id=>AMEND_CANON.get(id)||id;
const amendmentInfo=id=>AMEND_GROUPS.get(canonDetail(id));
const linkedDetailIds=id=>amendmentInfo(id)?.ids||[id];
const latestDetailAmount=id=>amendmentInfo(id)?.amount??REGION.get(id)?.amount??0;
const lastDetailPhase=id=>amendmentInfo(id)?.phase??REGION.get(id)?.phase??'';
// Use canonical IDs for all future selections; migrate saved older selections.
const DETAIL_PARENTS=new Map();
for(const [p,children] of Object.entries(DETAIL_CHILDREN))for(const c of children){const child=canonDetail(c);if(!DETAIL_PARENTS.has(child))DETAIL_PARENTS.set(child,new Set());DETAIL_PARENTS.get(child).add(canonDetail(p));}

// V16: Every selectable budget line is represented by canonical terminal
// 산출내역 IDs. Parents are derived views, not separately summed selections.
// The budget revision alias (AMEND_CANON) is resolved before building this DAG.
const CANON_CHILDREN=new Map(), STAT_DETAIL_NODES=new Map(), NODE_LEAVES=new Map(), STAT_LEAVES=new Map();
for(const r of DETAILS){
 const id=canonDetail(r.id);
 if(!CANON_CHILDREN.has(id))CANON_CHILDREN.set(id,new Set());
 if(!STAT_DETAIL_NODES.has(r.budget))STAT_DETAIL_NODES.set(r.budget,new Set());
 STAT_DETAIL_NODES.get(r.budget).add(id);
}
for(const [rawParent,rawChildren] of Object.entries(DETAIL_CHILDREN)){
 const parent=canonDetail(rawParent), children=CANON_CHILDREN.get(parent);
 if(!children)continue;
 for(const rawChild of rawChildren){
  const child=canonDetail(rawChild);
  if(parent!==child && CANON_CHILDREN.has(child) && REGION.get(parent)?.budget===REGION.get(child)?.budget)children.add(child);
 }
}
function descendantLeaves(id,stack=new Set()){
 if(NODE_LEAVES.has(id))return NODE_LEAVES.get(id);
 // Defensive cycle guard for imperfect source-document grouping.
 if(stack.has(id))return new Set([id]);
 stack.add(id);
 const result=new Set(),children=CANON_CHILDREN.get(id)||new Set();
 for(const child of children)for(const leaf of descendantLeaves(child,stack))result.add(leaf);
 if(!result.size)result.add(id);
 stack.delete(id);NODE_LEAVES.set(id,result);return result;
}
for(const [budget,nodes] of STAT_DETAIL_NODES){
 const all=new Set();for(const id of nodes)for(const leaf of descendantLeaves(id))all.add(leaf);
 STAT_LEAVES.set(budget,all);
}

const DEPT_SUFFIX=window.ULJU_DEPT_SUFFIX||'';
const KEY='ulju-wallet-pdf-highlighter-2026-v4'+DEPT_SUFFIX+(window.ULJU_DEMO_ENABLED?'-demo':'');
const fmt=n=>new Intl.NumberFormat('ko-KR').format(n||0);
const money=n=>fmt(n)+'원';
const abbrev=n=>{const neg=n<0?'-':'';n=Math.abs(n);return neg+(n>=100000000?fmt(Math.round(n/1000000)/100)+'억원':n>=10000?fmt(Math.round(n/100)/100)+'만원':money(n))};
// Unit-aware totals retain exact won values below as a cross-check.
const formatBudgetTotal=n=>{const unit=S.amountUnit==='백만원'?'백만원':'천원',scale=unit==='백만원'?1000000:1000;return new Intl.NumberFormat('ko-KR',{maximumFractionDigits:unit==='백만원'?6:3}).format((n||0)/scale)+unit;};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Card-only project-name preview: at most 13 Unicode characters; full name remains in native hover tooltip.
function expenseProjectLabel(raw){
 const full=String(raw||'세부사업 확인');
 const chars=Array.from(full);
 const clipped=chars.length>13;
 const shown=clipped?chars.slice(0,13).join('')+'…':full;
 return `<span class="rq-project${clipped?' is-truncated':''}" title="${esc(full)}" aria-label="${esc(full)}">${esc(shown)}</span>`;
}

const APP_VERSION='3.3.94 · 시연';
const fresh=()=>({version:8,draftKeys:[],draftDetails:[],draftsByOwner:{},owners:['나','담당자 B','담당자 C'],profileIcons:{'나':'🐻','담당자 B':'🦊','담당자 C':'🐧'},selectedOwner:'나',adminOwner:'나',teams:[{id:'team-main',name:'질병관리팀',members:['나','담당자 B','담당자 C'],admin:'나'}],amountUnit:'천원',allocs:[],history:[],spendingEntries:[],executionShares:[],executionIgnored:[],spendingPlans:[]});
let S=fresh();
try{
 let d=JSON.parse(localStorage.getItem(KEY)||'null');
 if(!d&&!DEPT_SUFFIX){const v=JSON.parse(localStorage.getItem('ulju-wallet-pdf-highlighter-2026-v3')||localStorage.getItem('ulju-wallet-2026-v1')||'null');if(v?.allocs&&Array.isArray(v.allocs)){d={...v,version:4,draftKeys:[],draftDetails:[]}}}
 if(d&&Array.isArray(d.allocs)&&Array.isArray(d.owners)&&d.owners.includes(d.selectedOwner)){S=d;S.spendingEntries=Array.isArray(d.spendingEntries)?d.spendingEntries:[];S.spendingPlans=Array.isArray(d.spendingPlans)?d.spendingPlans:[];S.draftKeys=Array.isArray(d.draftKeys)?d.draftKeys:[];S.draftDetails=Array.isArray(d.draftDetails)?[...new Set(d.draftDetails.map(canonDetail))]:[];S.amountUnit=d.amountUnit==='백만원'?'백만원':'천원';}
 }catch(e){}
S.draftsByOwner=S.draftsByOwner&&typeof S.draftsByOwner==='object'?S.draftsByOwner:{};
S.profileIcons=S.profileIcons&&typeof S.profileIcons==='object'?S.profileIcons:{};
// Older or partially migrated department saves may lack these collections.
S.history=Array.isArray(S.history)?S.history:[];
S.executionShares=Array.isArray(S.executionShares)?S.executionShares:[];
S.spendingPlans=Array.isArray(S.spendingPlans)?S.spendingPlans:[];
S.adminOwner=typeof S.adminOwner==='string'&&S.owners.includes(S.adminOwner)?S.adminOwner:(S.owners.includes('나')?'나':S.owners[0]);

// 예산서 회차: 번들 제목("2026년도 추경 3회 성립전 5차 …")에서 표시 문구를 만든다. (코드에 고정하지 않음)
const EDITION_TITLE=String(window.ULJU_DEPT_META?.title||'');
function editionLabelFromTitle(t){
 const y=(t.match(/(\d{4})\s*년/)||[])[1], r=(t.match(/추경\s*(\d+)\s*회/)||[])[1], s=(t.match(/성립전\s*(\d+)\s*차/)||[])[1];
 if(!y)return t||'예산서';
 let out=y+'년 '+(r?'제'+r+'회 추경':'본예산'); if(s)out+=' · 성립전 '+s+'차'; return out;
}
const BUDGET_SOURCE_EDITION=editionLabelFromTitle(EDITION_TITLE);
// ---------- 3. 예산서 회차 보존 ----------
// 추경 등으로 예산서 데이터가 교체되어도 (1) 이전 회차의 과목·금액을 브라우저에 보관하고
// (2) 현재 예산서에 없는 과목에 담긴 배분·집행연결·사용계획은 지우지 않고 '이전 회차 과목'으로 유지한다.
const EDITIONS_KEY='ulju-budget-editions'+DEPT_SUFFIX+(window.ULJU_DEMO_ENABLED?'-demo':'');
let BUDGET_EDITIONS=[];
try{BUDGET_EDITIONS=JSON.parse(localStorage.getItem(EDITIONS_KEY)||'[]');if(!Array.isArray(BUDGET_EDITIONS))BUDGET_EDITIONS=[];}catch(e){BUDGET_EDITIONS=[];}
(function archiveEdition(){
 const compact=BUDGET.map(x=>({key:x.key,project:x.project,head:x.head,stat:x.stat,code:x.code,won:x.won,previousWon:x.previousWon,policy:x.policy,unit:x.unit,page:x.page}));
 const idx=BUDGET_EDITIONS.findIndex(e=>e&&e.title===EDITION_TITLE);
 const today=new Date().toISOString().slice(0,10);
 if(idx>=0){BUDGET_EDITIONS[idx]={...BUDGET_EDITIONS[idx],label:BUDGET_SOURCE_EDITION,budget:compact};}
 else BUDGET_EDITIONS.push({title:EDITION_TITLE,label:BUDGET_SOURCE_EDITION,savedAt:today,budget:compact});
 while(BUDGET_EDITIONS.length>8)BUDGET_EDITIONS.shift();
 try{localStorage.setItem(EDITIONS_KEY,JSON.stringify(BUDGET_EDITIONS));}catch(e){}
})();
const CURRENT_EDITION_INDEX=BUDGET_EDITIONS.findIndex(e=>e&&e.title===EDITION_TITLE);
const STALE_KEYS=new Set();
for(const a of S.allocs){
 if(!a||typeof a.key!=='string'||MAP.has(a.key))continue;
 let src=null;
 for(let i=BUDGET_EDITIONS.length-1;i>=0&&!src;i--){src=(BUDGET_EDITIONS[i].budget||[]).find(b=>b.key===a.key)||null;}
 const [project,code]=a.key.split('@@');
 MAP.set(a.key,{...(src||{key:a.key,project:project||a.key,head:'',stat:code||'',code:code||'',won:a.amount,previousWon:0,policy:'',unit:''}),details:[],stale:true,page:src?.page||1,row:0,hasRevision:false});
 STALE_KEYS.add(a.key);
}
const isStaleKey=key=>STALE_KEYS.has(key);

function normalizeTeams(){
 const existing=Array.isArray(S.teams)?S.teams:[];
 const owners=Array.isArray(S.owners)?S.owners:[];
 const seenIds=new Set(),seenOwners=new Set(),teams=[];
 for(const raw of existing){
  if(!raw||typeof raw!=='object')continue;
  let id=typeof raw.id==='string'&&raw.id.trim()?raw.id.trim():`team-${teams.length+1}`;
  while(seenIds.has(id))id+=`-${teams.length+1}`;
  seenIds.add(id);
  const members=[];
  for(const member of Array.isArray(raw.members)?raw.members:[]){
   if(owners.includes(member)&&!seenOwners.has(member)){members.push(member);seenOwners.add(member);}
  }
  const name=String(raw.name||`팀 ${teams.length+1}`).trim().slice(0,30)||`팀 ${teams.length+1}`;
  teams.push({id,name,members,admin:members.includes(raw.admin)?raw.admin:(members[0]||null)});
 }
 if(!teams.length)teams.push({id:'team-main',name:'질병관리팀',members:[],admin:null});
 for(const owner of owners)if(!seenOwners.has(owner))teams[0].members.push(owner);
 for(const team of teams){
  if(!team.members.includes(team.admin))team.admin=team.members[0]||null;
 }
 // Legacy single administrator is kept when upgrading v34, and later mirrored for old backup clients.
 if(!existing.length && owners.includes(S.adminOwner)){const primary=teams.find(t=>t.members.includes(S.adminOwner));if(primary)primary.admin=S.adminOwner;}
 S.teams=teams;
 S.adminOwner=teams[0]?.admin||owners[0]||null;
}
function teamFor(owner){return (S.teams||[]).find(team=>team.members.includes(owner))||null;}
function teamById(id){return (S.teams||[]).find(team=>team.id===id)||null;}
function teamNameFor(owner){return teamFor(owner)?.name||'소속 팀 없음';}
function refreshCurrentTeamLabels(){
 const teamName=teamNameFor(S.selectedOwner);
 document.querySelectorAll('.dash-team-name').forEach(el=>el.textContent=teamName);
 document.querySelectorAll('#dashboard-home .dash-chip').forEach(el=>el.textContent=teamName+' · 공유 예산함');
 const brandTeam=document.querySelector('.brand p');if(brandTeam)brandTeam.textContent=teamName+' · 공유 예산관리';
}

normalizeTeams();
S.executionIgnored=Array.isArray(S.executionIgnored)?S.executionIgnored.filter(x=>x&&typeof x.row==='string'&&typeof x.owner==='string'):[];
const avatarFor=owner=>S.profileIcons[owner]||DEFAULT_AVATARS[Math.max(0,S.owners.indexOf(owner))%DEFAULT_AVATARS.length];
const profileTiny=owner=>`<span class="profile-pill-avatar" style="--member-color:${ownerColor(owner)}" aria-hidden="true">${esc(avatarFor(owner))}</span>`;
for(const a of S.allocs){if(typeof a.locked!=='boolean')a.locked=true;}
// Preserve old saved draft selections, including parent-detail selections.
// Convert them once to terminal selections and collapse completely chosen
// statistics into S.draftKeys. No committed allocations are modified.
// Migrate saved draft selections only after selection helpers have initialized.
const byId=id=>document.getElementById(id);
const now=()=>new Date().toLocaleString('ko-KR');
const uid=()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10);
const used=key=>S.allocs.filter(a=>a.key===key).reduce((t,a)=>t+a.amount,0);
const rest=key=>Math.max(0,MAP.get(key).won-used(key));
// When several owners share one statistic, only the aggregate unallocated amount controls selection.
const prismFullyAllocated=key=>MAP.has(key)&&rest(key)<=0;
// v3.3.58: Avoid TDZ ReferenceError when reopening a profile that has saved draft keys/details.
// Keep existing saved data intact; normalize selections only after helpers are ready.
normalizeDraftSelection();
// 한 산출내역(세부내역) 줄에 담긴 배분 합계(모든 담당자). 같은 항목의 추경 경정 버전도 함께 센다.
const detailAllocated=id=>{const canon=canonDetail(id);return S.allocs.filter(a=>{const m=markedId(a);return REGION.get(m)?.type==='detail'&&canonDetail(m)===canon;}).reduce((t,a)=>t+a.amount,0);};
// 줄 금액(최종 경정액)이 전부 배분되었으면 그 줄은 더 이상 선택할 수 없다. 통계목에 남은 금액은 다른 줄에서 선택한다.
const detailFullyAllocated=id=>{const latest=latestDetailAmount(id);return latest>0&&detailAllocated(id)>=latest;};
// 전액 배분된 산출내역의 하위 줄(◎ 아래 ○ 등)도 함께 잠근다.
function fullyAllocatedDetailSet(){const out=new Set();for(const a of S.allocs){const id=markedId(a);if(REGION.get(id)?.type!=='detail'||!detailFullyAllocated(id))continue;out.add(canonDetail(id));for(const v of linkedDetailIds(id))for(const ch of DETAIL_CHILDREN[v]||[])out.add(canonDetail(ch));}return out;}
const mine=()=>S.allocs.filter(a=>a.owner===S.selectedOwner);
const addHistory=(label,msg)=>S.history.unshift({id:uid(),date:now(),kind:label,message:msg});
let pg=0,lastVisitedPage=0,picked=null,drawer=false,dialog=null,bulk=false,bulkItems=[];
function toast(msg){
 const t=byId('toast');t.textContent=msg;
 // Appearance only: never label an error or a warning as a successful save.
 t.classList.toggle('ulju-saved',/(?:저장했어요|저장되었습니다|등록을 완료했어요|반영했어요|연결했어요|담았어요|추가했어요|백업을 복원했어요)/.test(String(msg)));
 if(t.classList.contains('on')){t.classList.remove('on');void t.offsetWidth;}
 t.classList.add('on');clearTimeout(toast.timer);
 toast.timer=setTimeout(()=>t.classList.remove('on'),2700);
}
function persist(){try{S.draftsByOwner[S.selectedOwner]={keys:[...S.draftKeys],details:[...S.draftDetails]};const text=JSON.stringify(S);localStorage.setItem(KEY,text);storageAfterSave(text.length)}catch(e){storageSaveFailed(e)}}
// ---- 저장 안전장치 ----
// 브라우저 저장소(localStorage)는 보통 5MB 한도. 실패를 작은 알림으로 넘기면 작업 내용이 조용히 사라진다.
const STORAGE_LIMIT_BYTES=5*1024*1024, STORAGE_WARN_RATIO=0.8, BACKUP_REMIND_DAYS=7, LAST_BACKUP_KEY='ulju-wallet-last-backup-at'+DEPT_SUFFIX;
let storageFailedOnce=false;
function storageAfterSave(bytes){
 const ratio=bytes/STORAGE_LIMIT_BYTES;
 if(ratio>=STORAGE_WARN_RATIO&&!storageAfterSave.warned){storageAfterSave.warned=true;noticeBarMessage('저장 공간이 '+Math.round(ratio*100)+'% 찼어요. 지금 백업 파일을 내려받아 두세요.','warn');}
}
function storageSaveFailed(e){
 if(storageFailedOnce)return;storageFailedOnce=true;
 const box=document.createElement('div');box.id='storage-fail-dialog';box.setAttribute('role','alertdialog');
 box.innerHTML='<div class="storage-fail-card"><h2>⚠ 브라우저에 저장하지 못했어요</h2><p>지금 화면의 작업 내용이 저장되지 않고 있습니다. 창을 닫기 전에 <b>백업 파일을 내려받아</b> 주세요.</p><p class="storage-fail-reason"></p><div class="storage-fail-actions"><button type="button" id="storage-fail-backup">백업 파일 내려받기</button><button type="button" id="storage-fail-close">알겠어요 (계속 작업)</button></div></div>';
 box.querySelector('.storage-fail-reason').textContent='원인: '+(e&&e.name==='QuotaExceededError'?'저장 공간 부족 (5MB 한도)':(e&&e.message)||'알 수 없음');
 document.body.appendChild(box);
 box.querySelector('#storage-fail-backup').addEventListener('click',()=>exportJson());
 box.querySelector('#storage-fail-close').addEventListener('click',()=>{box.remove();storageFailedOnce=false;});
}
function backupReminderCheck(){
 try{
  if(!(S.allocs||[]).length)return;
  const last=Number(localStorage.getItem(LAST_BACKUP_KEY)||0),days=(Date.now()-last)/86400000;
  if(!last)noticeBarMessage('아직 백업 파일을 만든 적이 없어요. 예산함 메뉴에서 "백업"을 한 번 눌러 두세요.','info');
  else if(days>BACKUP_REMIND_DAYS)noticeBarMessage('마지막 백업이 '+Math.floor(days)+'일 전이에요. 백업 파일을 새로 내려받아 두세요.','info');
 }catch(_){}
}
function markedId(a){return REGION.has(a.regionId)?a.regionId:ANCHOR.get(a.key)}
function counts(){byId('mycount').textContent=mine().length;byId('ownerlabel').textContent=S.selectedOwner;byId('selectedcount').textContent=S.allocs.length;byId('currentpage').value=String(pg+1);byId('currentpage-bottom').value=String(pg+1);byId('pagefoot').textContent=String(pg+1);byId('prevbtn').disabled=pg===0;byId('prevbtn-bottom').disabled=pg===0;byId('nextbtn').disabled=pg===IMAGES.length-1;byId('nextbtn-bottom').disabled=pg===IMAGES.length-1}

function leafBudget(id){return REGION.get(id)?.budget;}
function normalizeDraftSelection(){
 const full=new Set((S.draftKeys||[]).filter(k=>MAP.has(k)&&!prismFullyAllocated(k)));
 const chosen=new Set();
 for(const raw of S.draftDetails||[]){
  const id=canonDetail(raw),row=REGION.get(id);
  if(!row||row.type!=='detail'||full.has(row.budget)||prismFullyAllocated(row.budget))continue;
  for(const leaf of (NODE_LEAVES.get(id)||[id]))chosen.add(leaf);
 }
 for(const [key,all] of STAT_LEAVES){
  if(full.has(key)||!all.size)continue;
  if([...all].every(id=>chosen.has(id))){full.add(key);for(const id of all)chosen.delete(id);}
 }
 S.draftKeys=[...full];
 S.draftDetails=[...chosen].filter(id=>!full.has(leafBudget(id)));
}
function selectedLeaves(key){
 const all=STAT_LEAVES.get(key)||new Set();
 if(S.draftKeys.includes(key))return new Set(all);
 return new Set(S.draftDetails.filter(id=>leafBudget(id)===key));
}
function selectionOfLeaves(key,target){
 if(!target||!target.size)return '';
 const selected=selectedLeaves(key);
 let n=0;for(const id of target)if(selected.has(id))n++;
 return n===target.size?'draft':n?'partial':'';
}
function statDraftState(key){return selectionOfLeaves(key,STAT_LEAVES.get(key));}
function setBudgetLeaves(key,selected){
 const all=STAT_LEAVES.get(key)||new Set();
 S.draftKeys=S.draftKeys.filter(k=>k!==key);
 S.draftDetails=S.draftDetails.filter(id=>leafBudget(id)!==key);
 if(!selected.size)return;
 if(all.size&&[...all].every(id=>selected.has(id)))S.draftKeys.push(key);
 else for(const id of selected)if(all.has(id))S.draftDetails.push(id);
}
function markedDraft(r){
 if(r.type==='group'){
  const keys=GROUPS[r.groupId]?.keys||[];
  const states=keys.map(statDraftState);
  return states.length&&states.every(s=>s==='draft')?'draft':states.some(Boolean)?'partial':'';
 }
 if(r.type==='stat')return statDraftState(r.budget);
 return selectionOfLeaves(r.budget,NODE_LEAVES.get(canonDetail(r.id)));
}
function updateBulkBar(){
 const full=S.draftKeys.length,details=S.draftDetails.length,count=full+details;
 byId('bulk-status').textContent='형광펜으로 담을 예산을 표시해보세요.';
 byId('bulk-substatus').textContent=count?'여러 페이지의 선택이 모아져 있어요. 금액은 담기 전 확인합니다.':'상위 항목을 누르면 하위 전부 선택 · 여러 쪽 선택 유지';
 byId('open-bulk').disabled=count===0;
 updateAmountSidebar();
}
// V9: ink follows each row's *real available vertical span*. Variable-height
// details include wrapped descriptions/formulas; adjacent rows meet exactly.
function inkBottom(rows,i){
 const r=rows[i], next=rows.slice(i+1).find(x=>x.y>r.y+0.1);
 const gap=next?next.y-r.y:Infinity;
 if(r.type==='detail'){
  // Normal 1-line rows have ~14.7 pt separation; two lines ~23.5 pt.
  // Wider gaps include funding sub-lines or section breaks: bound those so
  // the highlight does not run through unrelated empty table space.
  if(gap<=31.0) return Math.min(841.89,next.y);
  const titleLines=(r.title.match(/\n/g)||[]).length+1;
  return Math.min(841.89,r.y+Math.min(41,Math.max(r.h,titleLines*9.0+11,24)));
 }
 if(gap<=18.0) return Math.min(841.89,next.y);
 return Math.min(841.89,r.y+r.h);
}
function inkPath(rects){
 // One compound SVG path per color = union of subpaths. Because all subpaths
 // wind the same way, translucent ink is composited ONCE even when rectangles
 // overlap (including parent+child or neighboring rows).
 return rects.map(a=>`M${a.x.toFixed(2)} ${a.y.toFixed(2)}h${a.w.toFixed(2)}v${a.h.toFixed(2)}h${(-a.w).toFixed(2)}Z`).join('');
}
function isClickableRegion(r){return r.type!=='group'||r.level==='project'||r.level==='head';}
// Work with the same candidates used by the batch drawer; cap by each
// statistical-item residual to avoid counting parent/child duplicates.
function chosenAmountSummary(){
 const items=batchCandidates(),perStat=new Map();
 for(const a of items)perStat.set(a.key,(perStat.get(a.key)||0)+Number(a.amount||0));
 let total=0,hasCapped=false;
 for(const [key,raw] of perStat){const available=rest(key);total+=Math.min(raw,available);if(raw>available)hasCapped=true;}
 return {total,count:items.length,hasCapped};
}
const formatSidebarThousands=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:3}).format((n||0)/1000)+'천원';
function updateAmountSidebar(){  const c=chosenAmountSummary(),confirmed=mine();
 const confirmedSum=confirmed.reduce((sum,a)=>sum+a.amount,0);
 byId('selected-total').textContent=formatSidebarThousands(c.total);
 byId('selected-total-exact').textContent=money(c.total);
 byId('selected-item-count').textContent=`선택 중인 관리 후보 ${c.count}건 · 전체 페이지 합계`;
 byId('confirmed-total').textContent=formatSidebarThousands(confirmedSum);
 byId('confirmed-total-exact').textContent=money(confirmedSum);
 byId('confirmed-item-count').textContent=`${S.selectedOwner}의 관리 항목 ${confirmed.length}건`;
 byId('selected-cap-notice').hidden=!c.hasCapped;
}
function confirmedOwnersForRegion(r){
 if(r.type==='group'){
  const keys=GROUPS[r.groupId]?.keys||[];
  if(!keys.length)return [];
  return S.owners.filter(owner=>keys.every(key=>S.allocs.filter(a=>a.owner===owner&&a.key===key).reduce((n,a)=>n+a.amount,0)===MAP.get(key).won));
 }
 if(r.type==='stat')return S.owners.filter(owner=>S.allocs.some(a=>a.owner===owner&&a.key===r.budget));
 if(r.type!=='detail')return [];
 // 하위 산출내역(잎)이 전부 — 담당자가 누구든 — 담겨 있으면 그 담당자들의 합집합을 돌려준다.
 // (한 사람이 통째로 담은 경우도, 여러 사람이 나눠 담은 경우도 상위 ◎ 줄을 색칠할 수 있게.)
 const canonical=canonDetail(r.id), target=NODE_LEAVES.get(canonical)||new Set([canonical]);
 const coveredBy=new Map();
 for(const a of S.allocs){
  if(a.key!==r.budget)continue;
  const alloc=REGION.get(a.regionId);if(!alloc)continue;
  let cover=null;
  if(alloc.type==='stat')cover=target;
  else if(alloc.type==='detail')cover=NODE_LEAVES.get(canonDetail(alloc.id))||new Set([canonDetail(alloc.id)]);
  if(!cover)continue;
  for(const id of target)if(cover.has(id)){if(!coveredBy.has(id))coveredBy.set(id,new Set());coveredBy.get(id).add(a.owner);}
 }
 if([...target].some(id=>!coveredBy.has(id)))return [];
 const union=new Set();for(const s of coveredBy.values())for(const o of s)union.add(o);
 return S.owners.filter(o=>union.has(o));
}
function detailOwnerWeights(owners,r){
 const canonical=canonDetail(r.id), target=NODE_LEAVES.get(canonical)||new Set([canonical]);
 return owners.map(owner=>{let w=0;
  for(const a of S.allocs){if(a.owner!==owner||a.key!==r.budget)continue;const alloc=REGION.get(a.regionId);if(!alloc)continue;
   const cover=alloc.type==='stat'?target:(NODE_LEAVES.get(canonDetail(alloc.id))||new Set([canonDetail(alloc.id)]));
   if([...target].some(id=>cover.has(id)))w+=Math.max(0,Number(a.amount)||0);}
  return Math.max(1,w);});
}
function ownerRowWeight(owner,r){
 const matching=S.allocs.filter(a=>a.owner===owner&&(r.budget?a.key===r.budget:(r.type==='group'&&GROUPS[r.groupId]?.keys.includes(a.key))));
 return Math.max(1,matching.reduce((sum,a)=>sum+a.amount,0));
}
const SHARED_PAINT='\u0000shared';
function pushSharedPaint(shapes,shape,owners,weights){
 if(owners.length===1){if(!shapes.has(owners[0]))shapes.set(owners[0],[]);shapes.get(owners[0]).push({...shape});return;}
 if(!shapes.has(SHARED_PAINT))shapes.set(SHARED_PAINT,[]);
 shapes.get(SHARED_PAINT).push({shape:{...shape},owners:[...owners],weights:[...weights]});
}
// 공동 담당자 통계목은 담당자 색을 가로 그라데이션(배분 비율 순)으로 칠한다.
function drawColoredCommit(shape,r,shapes){
 const owners=confirmedOwnersForRegion(r);
 if(!owners.length)return owners;
 const weights=r.type==='detail'?detailOwnerWeights(owners,r):owners.map(owner=>Math.max(1,ownerRowWeight(owner,r)));
 pushSharedPaint(shapes,shape,owners,weights);
 return owners;
}
function sharedFillSvg(entries){
 let defs='',paths='';
 entries.forEach((e,n)=>{
  const total=e.weights.reduce((a,b)=>a+b,0)||1;let acc=0;const stops=[];
  e.owners.forEach((owner,i)=>{const mid=(acc+e.weights[i]/2)/total;acc+=e.weights[i];stops.push(`<stop offset="${(mid*100).toFixed(2)}%" stop-color="${ownerColor(owner)}"/>`);});
  const id='shared-grad-'+n;
  defs+=`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${ownerColor(e.owners[0])}"/>${stops.join('')}<stop offset="100%" stop-color="${ownerColor(e.owners[e.owners.length-1])}"/></linearGradient>`;
  paths+=`<rect x="${e.shape.x}" y="${e.shape.y}" width="${e.shape.w}" height="${e.shape.h}" fill="url(#${id})" fill-opacity=".3"/>`;
 });
 return defs?`<defs>${defs}</defs>${paths}`:'';
}
function renderTeamLegend(){
  const el=byId('team-legend');
  el.innerHTML=S.owners.map(owner=>{
   const n=S.allocs.filter(a=>a.owner===owner).length, sum=S.allocs.filter(a=>a.owner===owner).reduce((t,a)=>t+a.amount,0);
   return `<button type="button" class="member-chip member-click ${owner===S.selectedOwner?'current':''}" data-team-profile="${esc(owner)}" title="${esc(owner)} · ${money(sum)}">${profileTiny(owner)}${esc(owner)} ${n?('🔒 '+n):'· 0'}</button>`;
  }).join('');
  const pick=byId('account-switch');pick.innerHTML=S.owners.map(n=>`<option value="${esc(n)}" ${n===S.selectedOwner?'selected':''}>${esc(n)}</option>`).join('');
  byId('current-profile-avatar').textContent=avatarFor(S.selectedOwner);
  byId('current-profile-avatar').style.setProperty('--member-color',ownerColor(S.selectedOwner));
  byId('current-profile-name').textContent=S.selectedOwner;
}
function switchOwner(owner){
  if(owner===S.selectedOwner||!S.owners.includes(owner))return;
  const wasAdmin=isAdminOwner();
  S.draftsByOwner[S.selectedOwner]={keys:[...S.draftKeys],details:[...S.draftDetails]};
  S.selectedOwner=owner;
  const draft=S.draftsByOwner[owner]||{keys:[],details:[]};
  S.draftKeys=[...(draft.keys||[])];S.draftDetails=[...(draft.details||[])];normalizeDraftSelection();
  persist();showDrawer(false);renderPage();syncAdminAccess();toast(`${owner}의 예산 선택 화면으로 전환했어요. `);
}
// Local Netflix-like profile chooser. This is a demonstrator, not authentication.
let profileIconChoice='🐻', profileEditOwner=null, profileAddTeamId=null, draggedOwner=null;
function renderProfileGate(){
 normalizeTeams();
 const grid=byId('profile-cards'),picker=byId('profile-picker-cards');
 grid.classList.add('profile-group-stack');picker.classList.add('profile-group-stack');
 picker.innerHTML=S.teams.map(team=>`<section class="profile-group" aria-label="${esc(team.name)} 팀"><div class="profile-group-header"><div class="profile-group-heading"><strong>${esc(team.name)}</strong></div></div><div class="profile-cards" style="--pick-gap:${Math.max(6,Math.min(28,36-Math.max(0,team.members.length-2)*5))}px;--pick-gap-mobile:${Math.max(3,10-Math.max(0,team.members.length-2)*2)}px">${team.members.length?team.members.map(owner=>`<div class="profile-card-wrap"><button type="button" class="profile-card" data-choose-profile="${esc(owner)}" title="${esc(owner)} 프로필 열기"><span class="profile-picture" style="--avatar-color:${ownerColor(owner)}">${esc(avatarFor(owner))}</span><span class="profile-card-name">${esc(owner)}</span>${owner===team.admin?'<small class="profile-admin-badge">🔑 자료관리자</small>':''}</button></div>`).join(''):'<div class="profile-team-empty">팀원이 없습니다</div>'}</div></section>`).join('');
 grid.innerHTML=S.teams.map((team,teamIdx)=>{
  const options=team.members.map(owner=>`<option value="${esc(owner)}" ${owner===team.admin?'selected':''}>${esc(owner)}</option>`).join('');
  return `<section class="profile-group" data-team-id="${esc(team.id)}" aria-label="${esc(team.name)} 팀">
   <div class="profile-group-header"><div class="profile-group-heading" draggable="true" data-team-drag="${esc(team.id)}" tabindex="0" role="button" aria-label="${esc(team.name)} 팀 위치 이동" title="드래그하여 팀 순서 바꾸기"><span class="profile-group-icon" aria-hidden="true">▦</span><div><strong>${esc(team.name)}</strong><small>팀 헤더를 끌면 팀 순서가 변경됩니다</small></div></div>
   <div class="profile-group-tools"><label class="profile-group-admin">🔑 자료관리자 <select data-team-admin="${esc(team.id)}" aria-label="${esc(team.name)} 자료관리자 선택" ${!team.members.length?'disabled':''}>${options||'<option value="">팀원 없음</option>'}</select></label>
   <button type="button" class="profile-icon-button" data-team-rename="${esc(team.id)}" aria-label="${esc(team.name)} 팀 이름 변경" title="팀 이름 변경">✎</button>
   <button type="button" class="profile-icon-button" data-team-delete="${esc(team.id)}" title="빈 팀 삭제" aria-label="${esc(team.name)} 빈 팀 삭제" ${team.members.length||S.teams.length===1?'disabled':''}>×</button></div></div>
   <div class="profile-cards" data-team-members="${esc(team.id)}">${team.members.length?team.members.map(owner=>`<div class="profile-card-wrap" draggable="true" tabindex="0" role="button" aria-label="${esc(owner)} 프로필 편집 또는 드래그 이동" data-drag-owner="${esc(owner)}" title="드래그해 위치 이동 · 클릭해 프로필 변경"><button type="button" class="profile-card" tabindex="-1" data-edit-profile="${esc(owner)}"><span class="profile-picture" style="--avatar-color:${ownerColor(owner)}">${esc(avatarFor(owner))}</span><span class="profile-card-name">${esc(owner)}</span>${owner===team.admin?'<small class="profile-admin-badge">🔑 자료관리자</small>':''}</button><button type="button" class="profile-delete profile-card-delete" data-profile-delete="${esc(owner)}" title="${esc(owner)} 사용자 삭제" aria-label="${esc(owner)} 사용자 삭제" ${S.owners.length<=1?'disabled':''}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"/></svg></button></div>`).join(''):'<div class="profile-team-empty">여기로 사용자를 끌어오세요</div>'}</div></section>`;
 }).join('');
 refreshCurrentTeamLabels();
}
function showProfileGate(){byId('profile-manager').hidden=true;renderProfileGate();byId('profile-gate').classList.add('show');byId('profile-create').classList.remove('show');byId('profile-create').dataset.mode='';byId('profile-team-add').hidden=true;}
function openProfileManager(){renderProfileGate();byId('profile-manager').hidden=false;byId('profile-manage-close').focus();}
function closeProfileManager(){byId('profile-create').classList.remove('show');byId('profile-team-add').hidden=true;byId('profile-manager').hidden=true;renderProfileGate();byId('profile-manage-open').focus();}
function pickProfile(owner){if(!S.owners.includes(owner))return;byId('profile-manager').hidden=true;byId('profile-gate').classList.remove('show');if(owner!==S.selectedOwner)switchOwner(owner);else{persist();renderPage();}syncAdminAccess();renderSourceStatus();refreshCurrentTeamLabels();window.scrollTo(0,0);}
function showProfileEditor(mode='add', owner=null, teamId=null){
 if(byId('profile-manager').hidden)openProfileManager();
 profileEditOwner=mode==='edit'?(owner&&S.owners.includes(owner)?owner:S.selectedOwner):null;
 profileIconChoice=profileEditOwner?avatarFor(profileEditOwner):AVAILABLE_AVATARS[(S.owners.length+2)%AVAILABLE_AVATARS.length];
 profileAddTeamId=teamId||teamFor(profileEditOwner||S.selectedOwner)?.id||S.teams[0]?.id;
 byId('profile-create').classList.add('show');byId('profile-create').dataset.mode=mode;
 byId('profile-new-name').value=profileEditOwner||'';byId('profile-new-name').disabled=false;
 byId('profile-create-save').textContent=mode==='edit'?'프로필 저장':'담당자 추가';
  const deleteBtn=byId('profile-delete');deleteBtn.hidden=!profileEditOwner;deleteBtn.disabled=S.owners.length<=1;
 renderAvatarChoices();byId('profile-new-name').focus();byId('profile-new-name').select();
}
function renderAvatarChoices(){byId('profile-icon-choices').innerHTML=AVAILABLE_AVATARS.map(icon=>`<button type="button" class="profile-icon-choice ${icon===profileIconChoice?'active':''}" data-avatar-choice="${icon}" aria-label="${icon} 프로필 아이콘" aria-pressed="${icon===profileIconChoice}">${icon}</button>`).join('');}
function renameProfile(oldName,newName){
 if(oldName===newName)return;
 // Ownership is keyed by profile name in this local-only demo. Preserve allocations,
 // profile icon, and uncommitted selections when changing the display name.
 const idx=S.owners.indexOf(oldName);
 if(idx<0)throw Error('담당자를 찾을 수 없습니다.');
 if(S.selectedOwner===oldName){S.draftsByOwner[oldName]={keys:[...S.draftKeys],details:[...S.draftDetails]};}
 S.owners[idx]=newName;
 if(S.adminOwner===oldName)S.adminOwner=newName;
 for(const team of S.teams){team.members=team.members.map(o=>o===oldName?newName:o);if(team.admin===oldName)team.admin=newName;}
 if(Object.prototype.hasOwnProperty.call(S.draftsByOwner,oldName)){
  S.draftsByOwner[newName]=S.draftsByOwner[oldName];delete S.draftsByOwner[oldName];
 }
 if(Object.prototype.hasOwnProperty.call(S.profileIcons,oldName)){
  S.profileIcons[newName]=S.profileIcons[oldName];delete S.profileIcons[oldName];
 }
 for(const a of S.allocs){if(a.owner===oldName)a.owner=newName;}
 for(const x of S.executionIgnored||[]){if(x.owner===oldName)x.owner=newName;}
 if(S.selectedOwner===oldName)S.selectedOwner=newName;
}
function saveTeamChanges(msg){
 normalizeTeams();
 addHistory('팀 관리',msg);
 persist();renderProfileGate();syncAdminAccess();refreshCurrentTeamLabels();
}
function moveMemberToTeam(owner,targetId,beforeOwner=null){
 const old=teamFor(owner),target=teamById(targetId);
 if(!old||!target)return false;
 if(old.id===target.id){
  if(beforeOwner===owner)return false;
  const from=old.members.indexOf(owner);
  if(from<0)return false;
  if(!beforeOwner){if(from===old.members.length-1)return false;old.members.splice(from,1);old.members.push(owner);return true;}
  const to=old.members.indexOf(beforeOwner);
  if(to<0||from===to)return false;
  old.members.splice(from,1);old.members.splice(old.members.indexOf(beforeOwner),0,owner);
  return true;
 }
 old.members=old.members.filter(x=>x!==owner);
 if(old.admin===owner)old.admin=old.members[0]||null;
 const at=beforeOwner?target.members.indexOf(beforeOwner):-1;
 if(at>=0)target.members.splice(at,0,owner);else target.members.push(owner);
 if(!target.admin)target.admin=owner;
 return true;
}
function moveMemberStep(owner,direction){
 const team=teamFor(owner);if(!team)return;
 const i=team.members.indexOf(owner),j=i+direction;
 if(j<0||j>=team.members.length)return;
 [team.members[i],team.members[j]]=[team.members[j],team.members[i]];
 saveTeamChanges(`${team.name} · ${owner} 순서 변경`);
}
function moveTeamStep(id,direction){
 const i=S.teams.findIndex(t=>t.id===id),j=i+direction;
 if(i<0||j<0||j>=S.teams.length)return;
 [S.teams[i],S.teams[j]]=[S.teams[j],S.teams[i]];
 saveTeamChanges('팀 순서 변경');
}
function createTeam(name){
 name=String(name||'').trim();
 if(!name||name.length>30){toast('팀 이름은 1~30자로 입력해 주세요.');return;}
 if(S.teams.some(t=>t.name===name)){toast('같은 이름의 팀이 있습니다.');return;}
 const id='team_'+uid();
 S.teams.push({id,name,members:[],admin:null});
 saveTeamChanges(`${name} 추가`);
 byId('profile-team-add').hidden=true;
 toast(`${name} 팀을 만들었어요. 팀원을 추가하면 관리자를 지정할 수 있습니다.`);
}
/* v120 — removing a profile frees its budget allocations and removes only that person's own records.
 * The source execution Excel rows and other people's allocations are never changed. */
function deleteProfile(owner){
 if(!S.owners.includes(owner))return;
 if(S.owners.length<=1){toast('마지막 남은 사용자는 삭제할 수 없습니다.');return;}
 const owned=S.allocs.filter(a=>a.owner===owner);
 const ids=new Set(owned.map(a=>a.id));
 const plans=(S.spendingPlans||[]).filter(p=>p.owner===owner||ids.has(p.allocId));
 const entries=(S.spendingEntries||[]).filter(e=>ids.has(e.allocId));
 const linked=(S.executionShares||[]).filter(x=>ids.has(x.allocId));
 const typed=prompt(`'${owner}' 사용자를 삭제할까요?\n\n해당 사용자의 예산 배분 ${owned.length}건, 사용계획 ${plans.length}건, 수기 지출 ${entries.length}건, 집행 연결 ${linked.length}건도 함께 삭제됩니다.\n다른 사용자의 예산과 엑셀 원본 지출자료는 유지됩니다.\n\n삭제를 진행하려면 사용자 이름 '${owner}'을(를) 정확히 입력하세요.`, '');
 if(typed===null)return;
 if(typed.trim()!==owner){toast('이름이 일치하지 않아 삭제하지 않았어요.');return;}
 // Keep a valid current profile while migrating its draft selection.
 if(S.selectedOwner===owner){
  S.selectedOwner=S.owners.find(o=>o!==owner);
  const nextDraft=S.draftsByOwner[S.selectedOwner]||{keys:[],details:[]};
  S.draftKeys=[...(nextDraft.keys||[])];S.draftDetails=[...(nextDraft.details||[])];
 }
 S.owners=S.owners.filter(o=>o!==owner);
 S.allocs=S.allocs.filter(a=>a.owner!==owner);
 S.spendingEntries=(S.spendingEntries||[]).filter(e=>!ids.has(e.allocId));
 S.executionShares=(S.executionShares||[]).filter(x=>!ids.has(x.allocId));
 S.executionIgnored=(S.executionIgnored||[]).filter(x=>x.owner!==owner);
 S.spendingPlans=(S.spendingPlans||[]).filter(p=>p.owner!==owner&&!ids.has(p.allocId));
 delete S.draftsByOwner[owner];delete S.profileIcons[owner];
 for(const team of S.teams){
  team.members=team.members.filter(n=>n!==owner);
  if(team.admin===owner)team.admin=team.members[0]||null;
 }
 normalizeTeams();
 normalizeDraftSelection();
 addHistory('사용자 삭제',`${owner} · 배분 ${owned.length}건, 계획 ${plans.length}건, 지출연결 ${linked.length}건 정리`);
 persist();
 byId('profile-create').classList.remove('show');
 profileEditOwner=null;
 renderProfileGate();renderPage();syncAdminAccess();refreshCurrentTeamLabels();
 toast(`${owner} 사용자를 삭제했어요.`);
}
function saveProfileChanges(){
 const name=byId('profile-new-name').value.trim();
 if(!name||name.length>30){toast('담당자 이름은 1~30자로 입력해 주세요.');return;}
 if(S.owners.some(o=>o===name&&o!==profileEditOwner)){toast('동일한 담당자 이름이 이미 등록되어 있어요.');return;}
 const editing=!!profileEditOwner;
 const targetTeam=teamById(profileAddTeamId)||S.teams[0];if(!targetTeam){toast('소속 팀을 확인해 주세요.');return;}
 if(editing){
  const old=profileEditOwner;
  renameProfile(old,name);
  S.profileIcons[name]=profileIconChoice;
  addHistory('프로필 변경',`${old} → ${name} · 프로필 정보 변경`);
 }else{
  S.owners.push(name);S.profileIcons[name]=profileIconChoice;targetTeam.members.push(name);if(!targetTeam.admin)targetTeam.admin=name;addHistory('담당자 추가',name);
 }
 persist();renderProfileGate();renderPage();syncAdminAccess();byId('profile-create').classList.remove('show');
 if(editing){toast('담당자 이름과 아이콘을 저장했어요. 기존 예산도 유지돼요.');}
 else{toast('사용자를 추가했어요. 다른 팀으로 옮기려면 카드를 끌어주세요.');}
}

// Phase subtotal and fiscal source lines are visual children of selected budgets.
// The printed lines are display-only; they never enter the budget amount total.
const DETAIL_BY_PHASE=new Map();
for(const row of DETAILS){const k=row.budget+'||'+row.phase;if(!DETAIL_BY_PHASE.has(k))DETAIL_BY_PHASE.set(k,[]);DETAIL_BY_PHASE.get(k).push(row);}
function phaseDisplayState(key,phase){
 const statState=statDraftState(key);
 if(statState==='draft')return 'draft';
 const rows=DETAIL_BY_PHASE.get(key+'||'+phase)||[];
 return rows.some(r=>markedDraft(r)==='draft')?'draft':rows.some(r=>markedDraft(r)==='partial')?'partial':'';
}
function phaseOwnerState(key,phase){
 const rows=DETAIL_BY_PHASE.get(key+'||'+phase)||[];
 const owners=new Set();
 for(const r of rows)for(const owner of confirmedOwnersForRegion(r))owners.add(owner);
 // Some budgets have phase summaries but no separately parsed child row.
 if(!rows.length)for(const owner of confirmedOwnersForRegion({type:'stat',budget:key}))owners.add(owner);
 return [...owners];
}
function paintFiscalBand(shape,state,owners,paintedDraft,paintedOwners){
 if(state==='draft'){paintedDraft.push(shape);return;}
 if(!owners?.length)return;
 pushSharedPaint(paintedOwners,shape,owners,owners.map(()=>1));
}

// v68 — Search text already present in the original 50 vector budget pages.
// No PDF OCR, network call, allocation changes, or alteration of source pages.
let findRows=null, findHits=[], findActive=-1, findQuery='', findTimer=0;
function findNormalize(value){
 return String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('ko-KR');
}
function findBuildIndex(){
 if(findRows)return;
 const parser=new DOMParser();
 findRows=IMAGES.map((svg,page)=>{
  const doc=parser.parseFromString(svg,'image/svg+xml');
  return Array.from(doc.querySelectorAll('text')).map((node,textIndex)=>({
   page,textIndex,text:node.textContent||'',normalized:findNormalize(node.textContent)
  }));
 });
}
function findStatus(){
 const label=byId('find-status');
 const count=findHits.length;
 label.classList.toggle('find-no-match',!!findQuery && !count);
 label.textContent=!findQuery?IMAGES.length+'쪽 전체 검색':!count?'검색 결과 없음':`${findActive+1} / ${count}건 · ${findHits[findActive].page+1}쪽`;
 byId('find-prev').disabled=!count;
 byId('find-next').disabled=!count;
}
function findPaintPage(){
 const svg=byId('paper').querySelector('svg.budget-sheet-svg');
 if(!svg)return;
 const old=svg.querySelector('.find-layer');
 if(old)old.remove();
 if(!findQuery||!findHits.length)return;
 const matches=[];
 for(let i=0;i<findHits.length;i++){
  if(findHits[i].page===pg)matches.push({hit:findHits[i],active:i===findActive});
 }
 if(!matches.length)return;
 const svgNS='http://www.w3.org/2000/svg';
 const layer=document.createElementNS(svgNS,'g');
 layer.setAttribute('class','find-layer');
 layer.setAttribute('aria-hidden','true');
 const nodes=svg.querySelectorAll('text');
 for(const {hit,active} of matches){
  const text=nodes[hit.textIndex];if(!text)continue;
  let bbox;
  try{bbox=text.getBBox()}catch(_){continue}
  if(!bbox||bbox.width<=0||bbox.height<=0)continue;
  const rect=document.createElementNS(svgNS,'rect');
  rect.setAttribute('x',Math.max(0,bbox.x-1.8));
  rect.setAttribute('y',bbox.y-1.4);
  rect.setAttribute('width',bbox.width+3.6);
  rect.setAttribute('height',bbox.height+2.8);
  rect.setAttribute('rx','2');
  rect.setAttribute('fill',active?'#d7eaff':'#b4d7ff');
  rect.setAttribute('fill-opacity',active?'0.37':'0.19');
  rect.setAttribute('stroke',active?'#0750bf':'#268afa');
  rect.setAttribute('stroke-width',active?'1.8':'0.75');
  layer.appendChild(rect);
 }
 svg.appendChild(layer);
}
function findFocus(){
 if(findActive<0||!findHits.length)return;
 const match=findHits[findActive];
 if(match.page!==pg)goPage(match.page);
 else findPaintPage();
 findStatus();
 requestAnimationFrame(()=>{
  const text=byId('paper').querySelectorAll('svg.budget-sheet-svg text')[match.textIndex];
  if(text && typeof text.scrollIntoView==='function')text.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
 });
}
function findApply(){
 clearTimeout(findTimer);
 const term=findNormalize(byId('find-input').value);
 if(term===findQuery)return;
 findQuery=term;
 findHits=[];findActive=-1;
 if(term){
  findBuildIndex();
  for(const pageRows of findRows)for(const row of pageRows){
   if(row.normalized.includes(term))findHits.push(row);
  }
  if(findHits.length){
   const i=findHits.findIndex(r=>r.page>=pg);
   findActive=i>=0?i:0;
  }
 }
 findStatus();
 if(findActive>=0)findFocus();
 else findPaintPage();
}
function findStep(delta){
 findApply();
 if(!findHits.length)return;
 findActive=(findActive+delta+findHits.length)%findHits.length;
 findFocus();
}

function renderPage(){
 normalizeDraftSelection();
 counts();updateBulkBar();renderTeamLegend();renderDashboard();const paper=byId('paper');
 const mineAlloc=S.allocs.filter(a=>a.owner===S.selectedOwner);
 const selectedKeyMine=new Set(mineAlloc.map(a=>a.key));
 const fullMine=new Set(mineAlloc.filter(a=>REGION.get(markedId(a))?.type==='stat').map(a=>a.key));
 const ancestorCommitted=new Set();
 for(const a of mineAlloc){const id=markedId(a),canonical=canonDetail(id);ancestorCommitted.add(canonical);
   for(const version of linkedDetailIds(id))for(const ch of DETAIL_CHILDREN[version]||[])ancestorCommitted.add(canonDetail(ch));}
 const fullDetails=fullyAllocatedDetailSet();
 const rows=PAGES[pg].filter(r=>!r.header).slice().sort((a,b)=>a.y-b.y||a.x-b.x);
 const paintedDraft=[],paintedOwners=new Map();
 const visualRows=rows.map(r=>{
  const state=markedDraft(r);
  let already=false,partialAlready=false;
  if(r.type==='group'){
   const keys=GROUPS[r.groupId].keys;
   already=keys.length>0&&keys.every(prismFullyAllocated);
   partialAlready=!already&&keys.some(key=>used(key)>0);
  }else if(r.type==='stat'){
   already=prismFullyAllocated(r.budget);
   partialAlready=!already&&used(r.budget)>0;
  }else{
   already=prismFullyAllocated(r.budget)||fullMine.has(r.budget)||ancestorCommitted.has(canonDetail(r.id))||fullDetails.has(canonDetail(r.id));
   partialAlready=!already&&used(r.budget)>0;
  }
  return {r,state,already,partialAlready};
 });
 const buttons=visualRows.map(({r,state,already,partialAlready},i)=>{
  let bottom=inkBottom(rows,i);
  const next=visualRows.slice(i+1).find(v=>v.r.y>r.y+0.1);
  if(next && next.r.y-r.y<=36.0 && (
     (state==='draft' && next.state==='draft') ||
     (already && next.already && state!=='draft' && next.state!=='draft')
  )) bottom=Math.max(bottom,next.r.y);
  const shape={x:r.x,y:r.y,w:r.w,h:Math.max(1,bottom-r.y)};
  if(state==='draft')paintedDraft.push(shape);
  else drawColoredCommit(shape,r,paintedOwners);
  if(!isClickableRegion(r))return '';
  const keys=r.type==='group'?(GROUPS[r.groupId]?.keys||[]):[r.budget];
  const fullyAllocated=keys.length>0&&keys.every(prismFullyAllocated);
  const detailFull=r.type==='detail'&&!fullyAllocated&&fullDetails.has(canonDetail(r.id));
  const mineDone=r.type==='detail'&&already&&!fullyAllocated&&!detailFull;
  const locked=fullyAllocated||mineDone||detailFull;
  const remainHint=r.type==='stat'&&partialAlready?' · 일부 배분됨, 남은 '+money(rest(r.budget))+' 선택 가능':'';
  const label=fullyAllocated?'전액 확정 · 추가 선택 불가':detailFull?'이 줄 금액 전액 배분됨 · 선택 불가':mineDone?'이미 담긴 산출내역 · 예산함에서 변경':r.type==='group'?r.level+' 전체 선택/해제':r.type==='stat'?'통계목 선택/해제'+remainHint:'산출내역 선택/해제';
  return `<button type="button" data-region="${r.id}" class="hotspot ${r.type==='group'?'groupregion level-'+r.level:''} ${state} ${already?'marked':''} ${partialAlready?'partiallymarked':''} ${locked?'prism-committed':''}" ${locked?'disabled aria-disabled="true"':''} title="${esc(r.title).replace(/\n/g,' ')} · ${label}" style="left:${(100*r.x/595.28).toFixed(3)}%;top:${(100*r.y/841.89).toFixed(3)}%;width:${(100*r.w/595.28).toFixed(3)}%;height:${(100*Math.max(1,bottom-r.y)/841.89).toFixed(3)}%" aria-pressed="${state==='draft'}" aria-label="${esc(r.title).replace(/\n/g,' ')} ${label}"></button>`;
 });
 // Highlight the original budget's phase subtotals as part of the selected
 // item (본예산/추경), including resource rows in between.
 for(const h of PHASE_BANDS[pg]){
  const state=phaseDisplayState(h.key,h.phase);
  const owners=state==='draft'?[]:phaseOwnerState(h.key,h.phase);
  const shape={x:86.2,y:h.y,w:293.8,h:14.8};
  paintFiscalBand(shape,state,owners,paintedDraft,paintedOwners);
 }
 for(const fund of FISCAL_BANDS[pg]){
  let state='',owners=[];
  if(fund.type==='phase'){
   state=phaseDisplayState(fund.key,fund.phase);
   if(state!=='draft')owners=phaseOwnerState(fund.key,fund.phase);
  }else{
   const r=fund.id?REGION.get(fund.id):fund.key?{type:'stat',budget:fund.key}:null;
   if(!r)continue;
   state=markedDraft(r);
   if(state!=='draft')owners=confirmedOwnersForRegion(r);
  }
  paintFiscalBand({x:281,y:fund.y,w:100,h:14.9},state,owners,paintedDraft,paintedOwners);
 }
 const fills=[...paintedOwners.entries()].filter(([owner])=>owner!==SHARED_PAINT).map(([owner,rects])=>`<path d="${inkPath(rects)}" fill="${ownerColor(owner)}" fill-opacity=".25" fill-rule="nonzero"/>`).join('')+sharedFillSvg(paintedOwners.get(SHARED_PAINT)||[]);
 const ink=`<svg class="highlight-layer" viewBox="0 0 595.28 841.89" preserveAspectRatio="none" aria-hidden="true">${fills}<path d="${inkPath(paintedDraft)}" fill="rgba(255,217,57,.43)" fill-rule="nonzero"/></svg>`;
  // Profile avatars make ownership visually explicit. They stay entirely
  // inside the blank page margin, leaving amounts and existing hit geometry intact.
  // 프로필 아이콘 — 통계목 줄에 담당자 전원을 한 번만 표시(+n 축약 없음).
  // 산출내역 줄에는 그 줄의 담당자 구성이 통계목 전체와 다를 때(예: 공동 통계목인데 이 줄은 한 사람만)에만 표시해
  // 같은 아이콘이 줄마다 반복되는 일을 막는다. 색은 형광펜 색과 동일하므로 구분이 유지된다.
  const statOwnersOnPage=new Map();
  const stamps=visualRows.filter(v=>v.r.type==='stat'||(v.r.type==='detail'&&S.allocs.some(a=>a.key===v.r.budget&&REGION.get(markedId(a))?.type==='detail'&&canonDetail(markedId(a))===canonDetail(v.r.id)))).map(({r})=>{
    const owners=confirmedOwnersForRegion(r);if(!owners.length)return '';
    const sig=owners.slice().sort().join('|');
    if(r.type==='stat'){statOwnersOnPage.set(r.budget,sig);}
    else{
      const statSig=statOwnersOnPage.has(r.budget)?statOwnersOnPage.get(r.budget):confirmedOwnersForRegion({type:'stat',budget:r.budget}).slice().sort().join('|');
      if(statSig===sig)return '';
    }
    const summary=owners.map(owner=>`${owner} : ${money(S.allocs.filter(a=>a.owner===owner&&a.key===r.budget).reduce((t,a)=>t+a.amount,0))}`).join(' / ');
    const name=esc(summary);
    const icons=owners.map(owner=>`<button type="button" class="owner-avatar-mini" data-pdf-profile="${esc(owner)}" style="--member-color:${ownerColor(owner)}" title="${esc(owner)} · 내 예산 현황 보기" aria-label="${esc(owner)} 내 예산 현황 보기">${esc(avatarFor(owner))}</button>`).join('');
    return `<div role="group" class="budget-owner-avatars ${r.type==='detail'?'is-detail':''}" data-owner-info="${name}" style="right:${(100*8/595.28).toFixed(3)}%;top:${(100*(r.y+0.3)/841.89).toFixed(3)}%" title="🔒 관리 예산 확정 · ${name}" aria-label="관리 예산 확정: ${name}">${icons}<span class="owner-mini-lock" aria-hidden="true">🔒</span></div>`;
  }).join('');
  paper.innerHTML=IMAGES[pg]+ink+buttons.join('')+stamps;
 findPaintPage();
 byId('pagepicked').textContent=`이 페이지 선택 ${rows.filter(r=>isClickableRegion(r)&&markedDraft(r)==='draft').length}곳`;
}

function toggleDraft(id){
 const r=REGION.get(id);if(!r||!isClickableRegion(r))return;
 if(r.type!=='group'&&prismFullyAllocated(r.budget)){
  toast('모든 담당자의 배분 합계가 통계목 예산 전액에 도달하여 추가 선택할 수 없습니다.');return;
 }
 if(r.type==='detail'&&fullyAllocatedDetailSet().has(canonDetail(r.id))){
  toast('이 산출내역 줄의 금액이 이미 전액 배분되어 선택할 수 없습니다. 통계목의 남은 금액은 다른 줄에서 선택해 주세요.');return;
 }

 if(r.type==='group'){
  const keys=(GROUPS[r.groupId]?.keys||[]).filter(k=>!prismFullyAllocated(k));
  if(!keys.length){toast('이 사업에는 남은 미배분 예산이 없습니다.');return;}
  const full=keys.every(k=>statDraftState(k)==='draft');
  const keySet=new Set(keys);
  S.draftKeys=S.draftKeys.filter(k=>!keySet.has(k));
  S.draftDetails=S.draftDetails.filter(d=>!keySet.has(leafBudget(d)));
  if(!full)S.draftKeys.push(...keys);
 }else if(r.type==='stat'){
  const full=statDraftState(r.budget)==='draft';
  setBudgetLeaves(r.budget,full?new Set():new Set(STAT_LEAVES.get(r.budget)||[]));
 }else{
  // A clicked child of a fully checked parent is the sole exclusion.
  // Remaining siblings stay marked. If the missing leaf is clicked again,
  // its complete branch is restored and ancestors auto-check themselves.
  const target=NODE_LEAVES.get(canonDetail(id))||new Set([canonDetail(id)]);
  const chosen=selectedLeaves(r.budget);
  const fullyChosen=[...target].every(leaf=>chosen.has(leaf));
  for(const leaf of target){if(fullyChosen)chosen.delete(leaf);else chosen.add(leaf);}
  setBudgetLeaves(r.budget,chosen);
 }
 persist();renderPage();
}

function goPage(num){if(!Number.isInteger(num)||num<0||num>=IMAGES.length){toast('1~'+IMAGES.length+'쪽 중에서 선택해 주세요.');return}if(num===pg)return;lastVisitedPage=pg;pg=num;picked=null;closeEditor();renderPage();window.scrollTo(0,0)}
function editorOpen(regionId){const r=REGION.get(regionId);if(!r)return;picked=regionId;const b=MAP.get(r.budget);const rem=rest(r.budget);
 const isStat=r.type==='stat',latest=isStat?r.amount:latestDetailAmount(r.id),lineLeft=isStat?rem:Math.max(0,latest-detailAllocated(r.id)),seed=isStat?rem:Math.min(lineLeft,rem);
 const revision=!isStat?amendmentInfo(r.id):null;
 byId('editor-overline').textContent=isStat?'통계목 선택':'산출내역 선택';
 byId('editor-title').textContent=r.title.replace(/\s+/g,' ');
 byId('editor-crumb').textContent=b.policy+' / '+b.unit+' / '+b.project+' / '+b.head+' / '+b.stat;
 byId('editor-showamount').textContent=r.amount===null?'표시액 없음':money(isStat?r.amount:latest);
 byId('editor-caption').textContent=isStat?'통계목 최종 예산액':revision?`동일 산출항목의 ${revision.phase} 경정액`:'산출내역 표시액 (참고용)';
 byId('editor-total').textContent=abbrev(b.won);byId('editor-remain').textContent=abbrev(rem);
 byId('entry-label').value=isStat?b.stat.replace(/^\d{2}\s*/,''):r.title.replace(/\s+/g,' ');
 byId('entry-amount').value=seed>=0?String(seed):'';byId('entry-amount').max=isStat?rem:Math.min(rem,lineLeft);byId('entry-amount').disabled=rem===0||(!isStat&&lineLeft<=0);
 byId('entry-owner').innerHTML=`<option value="${esc(S.selectedOwner)}">${esc(S.selectedOwner)}</option>`;byId('entry-owner').disabled=true;
 byId('editor-note').textContent=revision?`본예산 ${money(revision.initial??0)} → ${revision.phase} ${money(revision.amount)}. 동일 명칭은 연결되며 금액은 최종 경정액을 사용합니다. 공식 배분·집행은 아닙니다.`:!isStat?'표시된 산출내역은 관리용 참고금액입니다. 통계목 최종액 한도 내에서만 선택할 수 있습니다.':b.hasRevision?'추경으로 변경된 예산입니다. 통계목의 최종 기준액 안에서만 관리 금액을 배분합니다.':'관리용 금액을 나누는 기능이며 공식 예산 배정·집행을 의미하지 않습니다.';
 byId('entry-submit').disabled=rem===0||(!isStat&&lineLeft<=0);byId('entry-submit').textContent=latest===0&&!isStat?'최종 경정액 0원 · 담기 불가':rem===0?'모두 배분된 예산입니다':(!isStat&&lineLeft<=0)?'이 줄 금액 전액 배분됨':'형광펜 표시하고 내 예산에 담기';
 byId('editor').classList.add('show');renderPage();
}
function closeEditor(){picked=null;byId('editor').classList.remove('show');const el=byId('paper').querySelector('.picked');if(el)el.classList.remove('picked')}
function addPick(){if(!picked)return;const r=REGION.get(picked),b=MAP.get(r.budget),name=byId('entry-label').value.trim(),owner=byId('entry-owner').value,amt=Number(byId('entry-amount').value);
 if(!name){toast('관리 항목 이름을 입력해 주세요.');return}
 if(!S.owners.includes(owner)){toast('담당자를 선택해 주세요.');return}
 if(!Number.isSafeInteger(amt)||amt<=0||amt>rest(b.key)||(r.type==='detail'&&amt>latestDetailAmount(r.id))){toast('금액은 최종 경정액과 통계목 미배분액 이하의 양의 정수로 입력해 주세요.');return}
 S.allocs.push({id:uid(),key:b.key,owner:S.selectedOwner,locked:true,label:name,amount:amt,memo:r.type==='detail'?`${lastDetailPhase(r.id)} 최종 경정 · ${r.page}쪽 산출내역 참고`:'',regionId:r.type==='detail'?canonDetail(r.id):r.id});
 addHistory('내 예산 담기',`${owner} · ${name} · ${money(amt)} · ${b.project}`);persist();closeEditor();renderPage();toast('형광펜 표시와 내 예산 등록을 완료했어요.');
}

function batchCandidates(){
 const rows=[];
 for(const key of S.draftKeys){
  const b=MAP.get(key),rem=rest(key);if(!b||rem<=0)continue;
  rows.push({id:'stat:'+key,key,regionId:ANCHOR.get(key),label:b.project+' · '+b.stat,amount:rem,cap:rem,detail:false});
 }
 const partialKeys=[...new Set(S.draftDetails.map(leafBudget))].filter(k=>k&&!S.draftKeys.includes(k));
 for(const key of partialKeys){
  const b=MAP.get(key),rem=rest(key);if(!b||rem<=0)continue;
  const picked=new Set(S.draftDetails.filter(id=>leafBudget(id)===key));
  const covered=new Set(),selectedNodes=[];
  const nodes=[...(STAT_DETAIL_NODES.get(key)||[])];
  const candidates=nodes.filter(id=>{
   const desc=NODE_LEAVES.get(id)||new Set();
   return desc.size>1&&[...desc].every(leaf=>picked.has(leaf));
  }).sort((a,b)=>NODE_LEAVES.get(b).size-NODE_LEAVES.get(a).size);
  for(const id of candidates){
   const leaves=NODE_LEAVES.get(id);
   if([...leaves].some(leaf=>covered.has(leaf)))continue;
   const sum=[...leaves].reduce((t,leaf)=>t+Math.max(0,latestDetailAmount(leaf)),0);
   const parentAmount=Math.max(0,latestDetailAmount(id));
   if(Math.abs(sum-parentAmount)>1000)continue; // do not consolidate ambiguous 산출기초
   selectedNodes.push(id);for(const leaf of leaves)covered.add(leaf);
  }
  for(const leaf of picked)if(!covered.has(leaf))selectedNodes.push(leaf);
  selectedNodes.sort((a,b)=>{
   const aa=REGION.get(a),bb=REGION.get(b);
   return (aa?.page||0)-(bb?.page||0)||(aa?.y||0)-(bb?.y||0);
  });
  for(const id of selectedNodes){
   const r=REGION.get(id);if(!r)continue;
   const cap=Math.min(Math.max(0,latestDetailAmount(id)),rem);
   if(cap<=0)continue;
   rows.push({id:'detail:'+id,key,regionId:id,label:r.title,amount:cap,cap,detail:true,phase:lastDetailPhase(id),revised:!!amendmentInfo(id)});
  }
 }
 return rows;
}
/* v79 — group selected 산출내역 by their real (project + statistic) key.
   Keep the original detail references so the existing budget allocations and links survive. */
function groupBulkCandidates(rows){
 const groups=new Map();
 for(const row of rows){
  let group=groups.get(row.key);
  if(!group){
   const b=MAP.get(row.key);
   group={id:'group:'+row.key,key:row.key,regionId:row.regionId,
    label:(b?.project||'')+' · '+(b?.stat||''),detail:false,amount:0,
    cap:rest(row.key),members:[],selectedSum:0};
   groups.set(row.key,group);
  }
  // The selected detail's final/revised figure is a reference for the initial input.
  // It does NOT limit a user's editable allocation; the statistic's remaining budget does.
  const referenceAmount=row.detail
   ?Math.max(0,Number(latestDetailAmount(row.regionId))||0)
   :Math.max(0,Number(row.amount)||0);
  group.members.push({...row,referenceAmount});
  group.amount+=referenceAmount;group.selectedSum+=referenceAmount;
  group.detail=group.detail||row.detail;
 }
 for(const g of groups.values()){if(g.amount>g.cap){g.clamped=g.amount;g.amount=g.cap;}}
 return [...groups.values()];
}
function showBulk(open=true){bulk=open;byId('bulkmodal').classList.toggle('show',open);byId('veil').classList.toggle('show',open||drawer||!!dialog);if(!open)return;
 closeEditor();bulkItems=groupBulkCandidates(batchCandidates());byId('bulk-owner').innerHTML=`<option value="${esc(S.selectedOwner)}">${esc(avatarFor(S.selectedOwner))} ${esc(S.selectedOwner)}</option>`;byId('bulk-owner').disabled=true;renderBulkItems();
}
// v75: fixed statistical category palette (the 19 codes found in the 2026 budget).
const BULK_STAT_COLORS={
 '101-03':'#E58F7C','101-04':'#F0A38A',
 '201-01':'#5D7CAC','201-02':'#6D93C9','201-03':'#7A8CF2',
 '202-01':'#4FA7A3','203-03':'#8C6BCB','203-04':'#A182D1',
 '206-01':'#77A95F','301-01':'#F3B64C','301-02':'#F6C768',
 '301-11':'#F0B36A','301-14':'#EFA15A','307-01':'#E0B23F',
 '307-05':'#C58ACF','308-13':'#6F8FB8','405-01':'#9C8A63',
 '802-01':'#8E98A6','802-02':'#A0A9B5'
};
// v94 — consistent white-on-category-color code badges across all budget/expense views.
// 19종 밖의 코드는 편성목(앞 3자리) 계열 색에서 통계목(뒤 2자리)별로 명도를 달리해 자동 생성한다.
const STAT_HEAD_HUES={'101':14,'201':218,'202':176,'203':262,'204':290,'205':30,'206':100,'207':200,'301':40,'302':48,'303':330,'304':345,'305':352,'306':24,'307':300,'308':212,'309':230,'401':150,'402':130,'403':205,'404':240,'405':60,'406':80,'501':190,'601':170,'701':0,'702':10,'704':20,'801':210,'802':215};
function statColorFor(code){
 if(BULK_STAT_COLORS[code])return BULK_STAT_COLORS[code];
 const m=/^(\d{3})-(\d{2})$/.exec(code);if(!m)return '#5D7CAC';
 const hue=STAT_HEAD_HUES[m[1]]??((Number(m[1])*37)%360), n=Number(m[2]);
 const sat=m[1]>='801'?12:46, light=32+(n%6)*6, h2=(hue+(n%4)*6)%360;
 return `hsl(${h2} ${sat}% ${light}%)`;
}
function statCodeBadge(code,extraClass='',statName=''){
 const normalized=String(code||'—').trim().replace(/^(\d{3})\s*[-–]\s*(\d{2})$/,'$1-$2');
 const color=statColorFor(normalized);
 return `<span class="onsalim-stat-badge${extraClass?' '+extraClass:''}" style="--stat-badge-color:${color}" title="${esc(normalized+(statName?' '+statName:''))}" aria-label="통계목 ${esc(normalized+(statName?' '+statName:''))}">${esc(normalized)}</span>`;
}

const bulkCommaValue=n=>Number(n).toLocaleString('ko-KR',{maximumFractionDigits:0});
/* v77: draw the entire statistical-category budget across one actual input field.
   Existing allocations are grouped by owner, including prior allocations by this owner.
   Multiple draft lines of the same category share one proposed total to avoid double counting. */
function bulkPieSlice(cx,cy,r,a0,a1,fill,extra=''){
 if(a1-a0>=Math.PI*2-1e-6)return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
 const x0=cx+r*Math.cos(a0),y0=cy+r*Math.sin(a0),x1=cx+r*Math.cos(a1),y1=cy+r*Math.sin(a1),big=(a1-a0)>Math.PI?1:0;
 return `<path d="M${cx},${cy} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${big} 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${fill}" ${extra}/>`;
}
/* 통계목 전체 예산 원그래프: 기배분 고유색, 이번 담기 고유색 + 미세한 광택, 미배분 회색. */
function updateBulkProgress(){
 const totals=new Map();
 for(const a of bulkItems)totals.set(a.key,(totals.get(a.key)||0)+Math.max(0,Number(a.amount)||0));
 const list=byId('bulk-list');
 for(let i=0;i<bulkItems.length;i++){
  const a=bulkItems[i],b=MAP.get(a.key);
  const pie=list.querySelector(`[data-pie-i="${i}"]`),legend=list.querySelector(`[data-legend-i="${i}"]`);
  if(!b||!pie)continue;
  const total=Math.max(0,Number(b.won)||0);
  const previouslyUsed=Math.max(0,used(a.key));
  const newValue=totals.get(a.key)||0;
  const available=Math.max(0,total-previouslyUsed);
  const remaining=Math.max(0,available-newValue);
  const byOwner=new Map();
  for(const al of S.allocs){if(al.key!==a.key)continue;byOwner.set(al.owner,(byOwner.get(al.owner)||0)+Math.max(0,Number(al.amount)||0));}
  const slices=[...byOwner.entries()].filter(([,n])=>n>0).sort((x,y)=>y[1]-x[1]).map(([owner,n])=>({owner,n,color:ownerColor(owner),kind:'used'}));
  if(newValue>0)slices.push({owner:S.selectedOwner,n:Math.min(newValue,available),color:ownerColor(S.selectedOwner),kind:'new'});
  if(remaining>0)slices.push({owner:'',n:remaining,color:'#cfd5de',kind:'free'});
  const sum=slices.reduce((t,s)=>t+s.n,0)||1;
  let ang=-Math.PI/2,paths='',icons='';const cx=60,cy=60,r=54;
  const glossId='bulk-gloss-'+i;
  slices.forEach(s=>{
   const span=s.n/sum*Math.PI*2,a1=ang+span;
   // The new selection is fully saturated; only this wedge gets a gentle translucent sheen.
   paths+=bulkPieSlice(cx,cy,r,ang,a1,s.color,'stroke="#fff" stroke-width="1.5"');
   if(s.kind==='new')paths+=bulkPieSlice(cx,cy,r,ang,a1,`url(#${glossId})`,'stroke="none" pointer-events="none"');
   if(s.kind!=='free'&&span>0.28){const mid=ang+span/2,rr=r*0.62;
    icons+=`<text x="${(cx+rr*Math.cos(mid)).toFixed(1)}" y="${(cy+rr*Math.sin(mid)+5).toFixed(1)}" text-anchor="middle" font-size="15">${esc(avatarFor(s.owner))}</text>`;}
   ang=a1;
  });
  pie.innerHTML=`<defs><linearGradient id="${glossId}" x1="0%" y1="0%" x2="85%" y2="100%"><stop offset="0%" stop-color="#fff" stop-opacity=".38"/><stop offset="32%" stop-color="#fff" stop-opacity=".18"/><stop offset="59%" stop-color="#fff" stop-opacity=".025"/><stop offset="100%" stop-color="#17345d" stop-opacity=".13"/></linearGradient></defs><circle cx="${cx}" cy="${cy}" r="${r+1}" fill="#eef2f7"/>${paths}${icons}`;
  pie.setAttribute('aria-label',`총 예산 ${money(total)} 중 기배분 ${money(previouslyUsed)}, 이번 담기 ${money(newValue)}, 미배분 ${money(remaining)}`);
  if(legend)legend.innerHTML=slices.map(s=>{
   const pct=(s.n/sum*100).toFixed(0);
   const name=s.kind==='free'?'미배분':s.kind==='new'?`${esc(s.owner)} · 이번 담기`:`${esc(s.owner)}`;
   return `<span class="bulk-legend-item${s.kind==='new'?' is-new':''}"><i style="--c:${s.color}"></i>${s.kind!=='free'?`<em>${esc(avatarFor(s.owner))}</em>`:''}${name} <b>${money(s.n)}</b><small>${pct}%</small></span>`;
  }).join('');
  const invalid=newValue>available||Math.max(0,Number(a.amount)||0)>a.cap;
  const field=list.querySelector(`[data-i="${i}"]`);
  if(field)field.classList.toggle('is-over',invalid);
  const avail=list.querySelector(`[data-avail-i="${i}"]`);
  if(avail)avail.textContent=`배분 가능액 ${money(available)} · 담은 뒤 남는 금액 ${money(remaining)}`;
 }
}
function renderBulkItems(){
 const list=byId('bulk-list');list.innerHTML=bulkItems.length?bulkItems.map((a,i)=>{
  const b=MAP.get(a.key),r=REGION.get(a.regionId);
  const code=String(b.code||'').replace(/^(\d{3})\s*[-–]\s*(\d{2})$/,'$1-$2');
  const stat=String(b.stat||'').replace(/^\d{2}\s*/,'').trim();
  const title=b.project;
  // Each selected detail is listed once, with its source reference amount.
  // The right-hand allocation amount remains editable separately from this breakdown.
  const details=a.members.filter(m=>m.detail);
  const detailSum=details.reduce((sum,m)=>sum+m.referenceAmount,0);
  const detailRows=details.length?`<div class="bulk-detail-breakdown" aria-label="선택한 산출내역과 금액">
      <div class="bulk-detail-heading">선택 산출내역 · ${details.length}개</div>
      ${details.map(m=>`<div class="bulk-detail-row"><span>${esc(String(m.label).replace(/\s+/g,' '))}</span><b>${money(m.referenceAmount)}</b></div>`).join('')}
      <div class="bulk-detail-total"><span>계</span><strong>${money(detailSum)}</strong></div>
    </div>`:'';
  return `<div class="bulkitem" data-i="${i}">
    <div class="bulkitem-info">
      <span class="bulkitem-title">${esc(title)}</span>
      <div class="bulkitem-stat">${statCodeBadge(code,'bulkitem-code',stat)}<span class="bulkitem-stat-name">${esc(stat)}</span></div>
    </div>
    <div class="bulkitem-amount">
      <div class="bulk-pie-row">
        <svg class="bulk-pie" data-pie-i="${i}" viewBox="0 0 120 120" role="img" aria-label="통계목 배분 현황 원그래프"></svg>
        <div class="bulk-pie-side">
          <label class="bulkitem-moneyline">
            <input data-i="${i}" aria-label="${esc(a.label)} 배분액" type="text" inputmode="numeric" pattern="[0-9,]*" autocomplete="off" maxlength="22" value="${bulkCommaValue(a.amount)}">
            <span class="bulkitem-won">원</span>
          </label>
          <div class="bulk-pie-legend" data-legend-i="${i}" aria-label="담당자별 배분 현황"></div>
          <span class="bulkitem-available" data-avail-i="${i}">배분 가능액 ${money(rest(a.key))}</span>
          <span class="bulk-clamp-note" data-clamp-i="${i}"></span>
        </div>
      </div>
    </div>
    <button type="button" class="delitem" data-remove="${i}" aria-label="선택 목록에서 제거" title="이 항목 제외"></button>
    ${detailRows}
  </div>`;
 }).join(''):'<div class="empty">담을 수 있는 미배분 예산이 없어요.<br>이미 배분된 항목을 선택했다면 해제하거나 다른 항목을 선택해 주세요.</div>';
 bulkItems.forEach((a,i)=>{const n=list.querySelector(`[data-clamp-i="${i}"]`);if(n)n.textContent=a.clamped?`선택한 산출내역 합계 ${money(a.clamped)}이 배분 가능액을 넘어 가능액으로 맞췄어요. 필요하면 금액을 줄여 입력하세요.`:'';});
 byId('bulk-count').textContent=bulkItems.length+'개 항목';byId('bulk-error').textContent='';updateBulkProgress();validateBulk();
}
function validateBulk(){
 let errors=[],sum=0,byKey=new Map();
 for(const a of bulkItems){let n=Number(a.amount);if(!Number.isSafeInteger(n)||n<=0)errors.push(`「${a.label}」의 금액을 확인해 주세요.`);
  else{sum+=n;byKey.set(a.key,(byKey.get(a.key)||0)+n);if(n>rest(a.key))errors.push(`「${a.label}」이 해당 통계목 미배분액을 넘었습니다.`)}
 }
 for(const [key,n] of byKey)if(n>rest(key))errors.push(`「${MAP.get(key).project} / ${MAP.get(key).stat}」에서 선택 금액의 합계가 미배분액을 초과했습니다.`);
 byId('bulk-sum').textContent=money(sum);byId('bulk-valid-count').textContent=bulkItems.length+'개 항목';byId('bulk-error').textContent=[...new Set(errors)].slice(0,3).join('\n');byId('bulk-confirm').disabled=!bulkItems.length||!!errors.length;
 return !errors.length&&bulkItems.length>0;
}
function commitBulk(){if(!validateBulk())return;const owner=byId('bulk-owner').value;if(!S.owners.includes(owner))return;
 // Commit each original selected detail, preserving its region link. If the user edits
 // the grouped amount, split it proportionally to the displayed detail reference amounts.
 // The total committed is always exactly the amount entered for that statistic.
 for(const group of bulkItems){
  const members=group.members,weights=members.map(m=>Math.max(0,m.referenceAmount));
  const weightTotal=weights.reduce((v,w)=>v+w,0);
  let assigned=0;
  for(let j=0;j<members.length;j++){
   const a=members[j],r=REGION.get(a.regionId),b=MAP.get(a.key);
   const portion=j===members.length-1?Number(group.amount)-assigned:
    Math.floor(Number(group.amount)*(weightTotal?weights[j]/weightTotal:1/members.length));
   assigned+=portion;
   if(portion<=0)continue;
   S.allocs.push({id:uid(),key:a.key,owner:S.selectedOwner,locked:true,
    label:a.label,amount:portion,
    memo:a.detail?`${r?.phase||''} · ${r?.page||b.page}쪽 산출내역 참고`:'',regionId:a.regionId});
  }
 }
 addHistory('일괄 담기',`${owner} · ${bulkItems.length}개 관리항목 · ${money(bulkItems.reduce((v,a)=>v+Number(a.amount),0))}`);
 S.draftKeys=[];S.draftDetails=[];dashboardSample=false;normalizeDraftSelection();persist();showBulk(false);renderPage();toast(`${bulkItems.length}개 예산을 내 예산함에 담았어요.`);bulkItems=[];
}
function clearDraft(){if(!S.draftKeys.length&&!S.draftDetails.length)return;S.draftKeys=[];S.draftDetails=[];persist();renderPage();toast('형광펜 선택을 비웠어요.')}

function showDrawer(on=true){drawer=on;byId('veil').classList.toggle('show',on);byId('drawer').classList.toggle('show',on);if(on){closeEditor();renderDrawer()}}
function renderDrawer(){byId('drawer-summary').textContent=money(mine().reduce((t,a)=>t+a.amount,0));byId('drawer-info').textContent=mine().length+'개 관리 항목 · 확정 시 다른 담당자 편집 불가';
 byId('drawer-owner').innerHTML=S.owners.map(n=>`<option value="${esc(n)}" ${n===S.selectedOwner?'selected':''}>${esc(n)}</option>`).join('');
  byId('drawer-list').innerHTML=`<div class="drawer-class-hint">통계목 코드는 편성목 3자리 + 통계목 2자리예요. 예: <strong>201-01</strong> · 사무관리비</div>`+(mine().length?mine().map(a=>{let b=MAP.get(a.key),locked=a.locked!==false;return `<article class="alloc ${locked?'locked':''}"><div class="allocmeta">${esc(b.project)}${b.stale?'<span class="stale-badge" title="현재 예산서에 없는 과목 · 이전 회차 기준으로 유지">이전 회차 과목</span>':''}<span class="lock-status">${locked?'🔒 확정·잠금':'🔓 임시 잠금 해제'}</span></div><div class="alloc-classification"><span class="budget-code">${esc(b.code)}</span><span>${esc(b.stat.replace(/^\d+\s*/,''))}</span></div><h3>${esc(a.label)}</h3><b>${money(a.amount)}</b><div class="allocactions"><button data-act="goto" data-id="${a.id}">📄 원문 위치</button><button data-act="${locked?'unlock':'lock'}" data-id="${a.id}">${locked?'🔓 수정 허용':'🔒 다시 확정'}</button><button data-act="split" data-id="${a.id}" ${locked?'disabled':''}>✂ 나누기</button><button data-act="transfer" data-id="${a.id}" ${locked?'disabled':''}>↔ 이관</button><button class="red" data-act="release" data-id="${a.id}" ${locked?'disabled':''}>담기 해제</button></div></article>`}).join(''):'<div class="empty"><span>✍️</span>아직 내 예산이 없어요.<br>예산서에서 형광펜으로 표시한 후 한꺼번에 확정해보세요.</div>');
}

function openDialog(mode,id){dialog={mode,id};const a=S.allocs.find(v=>v.id===id);const owners=S.owners.filter(n=>n!==(a?.owner));let body='',label='';
 if(mode==='add-owner'){label='담당자 추가';body=`<div class="formfield"><label>표시할 이름</label><input id="dialog-name" placeholder="예: 담당자 D" maxlength="40"></div>`}
 else if(!a)return;
 else if(mode==='split') {label='관리 예산 나누기';body=`<p>현재 ${money(a.amount)}에서 일부 금액을 새 관리 항목으로 나눕니다. 총 관리액은 변하지 않아요.</p><div class="formfield"><label>떼어낼 금액 (원)</label><input type="number" id="dialog-amount" min="1" max="${a.amount-1}" value="${Math.floor(a.amount/2)}"></div><div class="formfield"><label>새 항목 이름</label><input id="dialog-name" value="${esc(a.label+' (분할)')}"></div>`}
 else if(mode==='transfer') {label='다른 담당자에게 관리분 이관';body=`<p>${esc(a.owner)}의 관리금액 ${money(a.amount)}을 전부 또는 일부 넘깁니다.</p><div class="formfield"><label>받을 담당자</label><select id="dialog-owner">${owners.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></div><div class="formfield"><label>이관할 금액 (원)</label><input type="number" id="dialog-amount" min="1" max="${a.amount}" value="${a.amount}"></div>`}
 else if(mode==='release'){label='담기 해제';body=`<p>「${esc(a.label)}」 ${money(a.amount)}을 내 예산에서 제거하고 미배분으로 되돌릴까요? 원본 예산서 금액에는 영향이 없습니다.</p>`}
 else return;
 byId('dialog-title').textContent=label;byId('dialog-content').innerHTML=body;byId('dialog-fail').textContent='';byId('veil').classList.add('show');byId('dialog').classList.add('show');
}
function closeDialog(){dialog=null;byId('dialog').classList.remove('show');if(!drawer)byId('veil').classList.remove('show')}
function doDialog(){if(!dialog)return;const {mode,id}=dialog,a=S.allocs.find(v=>v.id===id);let amount=Number(byId('dialog-amount')?.value||0),name=byId('dialog-name')?.value?.trim()||'';
 const fail=x=>byId('dialog-fail').textContent=x;
 if(mode!=='add-owner'&&(!a||a.owner!==S.selectedOwner||a.locked!==false))return fail('다른 담당자 예산 또는 잠긴 예산은 수정할 수 없습니다.');
 if(mode==='add-owner'){if(!name||name.length>40)return fail('1~40자로 입력해 주세요.');if(S.owners.includes(name))return fail('이미 등록된 담당자예요.');S.owners.push(name);S.profileIcons[name]=DEFAULT_AVATARS[(S.owners.length-1)%DEFAULT_AVATARS.length];S.draftsByOwner[S.selectedOwner]={keys:[...S.draftKeys],details:[...S.draftDetails]};S.selectedOwner=name;S.draftKeys=[];S.draftDetails=[];addHistory('담당자 추가',name)}
 else if(mode==='split'){if(!a)return fail('관리 항목을 찾을 수 없습니다.');if(!Number.isSafeInteger(amount)||amount<=0||amount>=a.amount)return fail('현재 금액보다 작은 양의 정수를 입력하세요.');if(!name)return fail('새 관리 항목 이름을 입력해 주세요.');a.amount-=amount;S.allocs.push({...a,id:uid(),label:name,amount,locked:false});addHistory('관리분 분할',`${a.owner} · ${money(amount)} 분할`)}
 else if(mode==='transfer'){if(!a)return fail('관리 항목을 찾을 수 없습니다.');const owner=byId('dialog-owner')?.value;if(!owner||owner===a.owner||!S.owners.includes(owner))return fail('받을 담당자를 확인해 주세요.');if(!Number.isSafeInteger(amount)||amount<=0||amount>a.amount)return fail('유효한 이관 금액을 입력해 주세요.');const from=a.owner;if(amount===a.amount){a.owner=owner}else{a.amount-=amount;S.allocs.push({...a,id:uid(),amount,owner,locked:true})}addHistory('담당자 이관',`${from} → ${owner} · ${money(amount)}`)}
 else if(mode==='release'){if(!a)return fail('항목을 찾을 수 없습니다.');S.allocs=S.allocs.filter(v=>v.id!==a.id);addHistory('담기 해제',`${a.label} · ${money(a.amount)}`)}
 persist();closeDialog();renderDrawer();renderPage();toast('관리 내역을 반영했어요.');
}
function saveFile(name,text,mime='application/json'){const blob=new Blob([text],{type:mime+';charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportJson(){saveFile('내예산_형광펜_백업.json',JSON.stringify(S,null,2));try{localStorage.setItem(LAST_BACKUP_KEY,String(Date.now()))}catch(_){}noticeBarMessage('')}
function csv(){let rows=[['담당자','정책사업','단위사업','세부사업','편성목','통계목','관리항목명','관리금액(원)','PDF쪽']];for(const a of S.allocs){const b=MAP.get(a.key),r=REGION.get(markedId(a));rows.push([a.owner,b.policy,b.unit,b.project,b.head,b.stat,a.label,a.amount,r?.page||b.page])}saveFile('내예산_꾸러미_관리표.csv','\ufeff'+rows.map(r=>r.map(s=>'"'+String(s??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv')}
// 백업 JSON(또는 시연 데이터)을 검증하고 현재 상태로 적용한다. 형식이 틀리면 예외를 던진다.
function applyBackup(d){if(!d||!Array.isArray(d.allocs)||!Array.isArray(d.owners)||!d.owners.includes(d.selectedOwner))throw Error('형식이 맞지 않습니다.');const total=new Map();for(const a of d.allocs){if(!MAP.has(a.key)||!d.owners.includes(a.owner)||!Number.isSafeInteger(a.amount)||a.amount<=0||typeof a.label!=='string')throw Error('손상된 관리 항목이 있습니다.');total.set(a.key,(total.get(a.key)||0)+a.amount)}for(const [k,n] of total)if(n>MAP.get(k).won)throw Error('원본 통계목보다 배분이 많습니다.');S={version:8,owners:d.owners,adminOwner:d.owners.includes(d.adminOwner)?d.adminOwner:(d.owners.includes('나')?'나':d.owners[0]),teams:Array.isArray(d.teams)?d.teams:[],profileIcons:d.profileIcons&&typeof d.profileIcons==='object'?d.profileIcons:{},selectedOwner:d.selectedOwner,allocs:d.allocs.map(a=>({...a,locked:a.locked!==false})),history:Array.isArray(d.history)?d.history:[],amountUnit:d.amountUnit==='백만원'?'백만원':'천원',draftKeys:[],draftDetails:[],draftsByOwner:{},spendingEntries:Array.isArray(d.spendingEntries)?d.spendingEntries:[],executionShares:Array.isArray(d.executionShares)?d.executionShares:[],executionIgnored:Array.isArray(d.executionIgnored)?d.executionIgnored.filter(x=>x&&typeof x.row==='string'&&typeof x.owner==='string'&&d.owners.includes(x.owner)):[],spendingPlans:Array.isArray(d.spendingPlans)?d.spendingPlans:[]};dashboardSample=false;normalizeTeams();persist();renderDrawer();renderPage();renderProfileGate();syncAdminAccess();}
function importJson(file){if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const d=JSON.parse(reader.result);applyBackup(d);toast('백업을 복원했어요.')}catch(e){toast('가져오기 오류: '+e.message)}};reader.readAsText(file,'utf-8')}


// V21: dashboard is the normal landing screen; the PDF highlighter is a secondary menu.
let dashboardView='home';
let dashboardSample = false; // visually labelled fictional sample; never persisted.
// The date filter changes the report view, never the source expense records or budget allocations.
const REPORT_DATE_STORAGE_KEY='ulju-wallet-report-asof-v29'+DEPT_SUFFIX+(window.ULJU_DEMO_ENABLED?'-demo':'');
function reportValidDate(v){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v||'')))return false;
 const d=new Date(v+'T12:00:00');return !Number.isNaN(d.valueOf())&&`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`===v;
}
let reportAsOfDate=(()=>{try{const v=localStorage.getItem(REPORT_DATE_STORAGE_KEY);return reportValidDate(v)?v:null;}catch(_){return null;}})();
function reportEffectiveDate(){
 const sourceDate=reportValidDate(EX_SOURCE.asof)?EX_SOURCE.asof:'';
 if(!sourceDate)return reportAsOfDate;
 if(!reportAsOfDate||reportAsOfDate>sourceDate)reportAsOfDate=sourceDate;
 return reportAsOfDate;
}
function setDashboardDate(){
 const el=byId('report-date');
 if(!el)return;
 const last=reportValidDate(EX_SOURCE.asof)?EX_SOURCE.asof:'';
 const selected=reportEffectiveDate();
 el.value=selected||last;
 const calendar=byId('report-date-calendar');
 if(calendar){calendar.max=last;calendar.value=selected||last;}
 el.title=last?'조회 가능한 마지막 집행현황 기준일: '+reportLabel(last):'집행현황 기준일';
}
/* v92: typed dates are committed only when complete. The native date control keeps the calendar and maximum date. */
function parseReportDate(raw){
 const value=String(raw||'').trim();
 let m=value.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
 if(!m)m=value.match(/^(\d{4})(\d{2})(\d{2})$/);
 if(!m)return '';
 const iso=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
 return reportValidDate(iso)?iso:'';
}
function commitReportDate(){
 const el=byId('report-date');
 const iso=parseReportDate(el.value);
 if(!iso){toast('기준일을 연도-월-일 형식으로 입력해 주세요.');setDashboardDate();return;}
 if(reportValidDate(EX_SOURCE.asof)&&iso>EX_SOURCE.asof){toast('마지막 집행현황 기준일 이후는 조회할 수 없습니다.');setDashboardDate();return;}
 reportSetDate(iso);
 setDashboardDate();
}
function reportRowDate(r){
 const primary=String(r.dt||''),secondary=String(r.propdate||'');
 return reportValidDate(primary)?primary:reportValidDate(secondary)?secondary:'';
}
function reportRowIncluded(r){if(!reportAsOfDate)return true;const d=reportRowDate(r);return !!d&&d<=reportAsOfDate;}
function reportLabel(date){return date?date.replaceAll('-','.')+'.':'전체 기간';}
function reportPendingRows(){return exProfilePendingRows().filter(reportRowIncluded);}
function reportSetDate(date){
 const value=String(date||'')||(reportValidDate(EX_SOURCE.asof)?EX_SOURCE.asof:'');
 if(value&&!reportValidDate(value)){toast('올바른 기준일을 선택해 주세요.');return;}
 if(value&&reportValidDate(EX_SOURCE.asof)&&value>EX_SOURCE.asof){toast('마지막 집행현황 기준일 이후는 조회할 수 없습니다.');setDashboardDate();return;}
 if(reportAsOfDate===value||(!reportAsOfDate&&!value)){renderSimpleDashboard();return;}
 reportAsOfDate=value||null;
 try{if(reportAsOfDate)localStorage.setItem(REPORT_DATE_STORAGE_KEY,reportAsOfDate);else localStorage.removeItem(REPORT_DATE_STORAGE_KEY);}catch(_){}
 statLedgerYear=null;statLedgerMonth=null;statLedgerPage=0;
 renderDashboard();
 toast(reportAsOfDate?reportLabel(reportAsOfDate)+'까지 누적 집행현황으로 변경했어요.':'전체 기간의 집행현황을 표시해요.');
}
function reportIsAfterSource(){return !!(reportAsOfDate&&reportValidDate(EX_SOURCE.asof)&&reportAsOfDate>EX_SOURCE.asof);}
function reportWarningText(){
 return reportIsAfterSource()?`⚠ 선택한 기준일(${reportLabel(reportAsOfDate)})은 현재 보유 집행자료 기준일(${reportLabel(EX_SOURCE.asof)}) 이후입니다. 신규 자료를 반영하지 않았다면 실제 집행액과 다를 수 있습니다.`:'';
}
function displayBudget(n){return formatBudgetTotal(n)}
function ownEntrySum(id){return (S.spendingEntries||[]).filter(e=>e.allocId===id).reduce((sum,e)=>sum+e.amount,0)}
function viewDashboardRows(){
 return mine().map(a=>{const b=MAP.get(a.key),source=exSpentForAllocation(a.id);return {id:a.id,code:b?.code||'—',project:b?.project||'사업명 확인',label:a.label||b?.stat,amount:a.amount,spent:source.paid+source.pending,hasSpending:source.n>0,sourcePending:source.pending,autoSource:source.auto,isDemo:false,alloc:a}});
}
// V24: Only the dashboard presentation is grouped; each underlying allocation
// and every imported spending record remains a separate record.
const dashExpandedGroupDetails=new Set();
function groupDashboardByProject(rows){
 const projects=new Map();
 for(const row of rows){
  const projectName=row.project||'세부사업 확인';
  if(!projects.has(projectName))projects.set(projectName,{name:projectName,groups:new Map(),amount:0,spent:0,hasSpending:false});
  const proj=projects.get(projectName);
  const key=row.alloc?.key||('demo::'+projectName+'::'+row.code);
  if(!proj.groups.has(key)){
   const b=row.alloc?MAP.get(row.alloc.key):null;
   proj.groups.set(key,{key,project:projectName,code:row.code,statName:b?.stat?.replace(/^\d+\s*/, '')||row.label||'통계목',budgetWon:b?.won??row.amount,amount:0,spent:0,hasSpending:false,pending:false,items:[],isDemo:!!row.isDemo,others:[],remaining:0});
  }
  const g=proj.groups.get(key);
  g.amount+=row.amount;g.spent+=row.spent;g.hasSpending ||= row.hasSpending;g.pending ||= !row.hasSpending;
  g.items.push(row);
  proj.amount+=row.amount;proj.spent+=row.spent;proj.hasSpending ||= row.hasSpending;
 }
 for(const proj of projects.values()){
  proj.groups=[...proj.groups.values()];
  for(const g of proj.groups){
   if(!g.isDemo){
    g.others=S.allocs.filter(a=>a.key===g.key&&a.owner!==S.selectedOwner);
    const allocated=S.allocs.filter(a=>a.key===g.key).reduce((n,a)=>n+a.amount,0);
    g.remaining=Math.max(0,g.budgetWon-allocated);
   }
  }
 }
 return [...projects.values()];
}
function renderGroupedDashboard(rows){
 const projects=groupDashboardByProject(rows);
 return projects.map(proj=>{
  const projectHasAll=proj.groups.every(g=>g.hasSpending);
  return `<section class="dash-project-group" aria-label="${esc(proj.name)} 예산 현황">
   <div class="dash-project-head"><div><div class="dash-project-name"><span class="dash-project-icon" aria-hidden="true">▣</span>${esc(proj.name)}</div><div class="dash-project-sub">${proj.groups.length}개 통계목 · ${proj.groups.reduce((n,g)=>n+g.items.length,0)}개 관리내역</div></div>
   <div class="dash-project-total"><span>내 관리 예산 합계</span><strong>${displayBudget(proj.amount)}</strong></div></div>
   <div class="dash-project-rows">${proj.groups.map(g=>{
    const pct=g.hasSpending&&g.amount>0?100*g.spent/g.amount:null;
    const otherByOwner=new Map();
    for(const a of g.others)otherByOwner.set(a.owner,(otherByOwner.get(a.owner)||0)+a.amount);
    const otherTotal=g.others.reduce((sum,a)=>sum+a.amount,0);
    const isShared=otherTotal>0;
    const labels=g.items.length>1?`관리내역 ${g.items.length}개`:'관리내역 1개';
    const sharedTags=isShared?[...otherByOwner].map(([name,amount])=>`<span class="dash-coowner-tag" title="${esc(name)} 담당 ${displayBudget(amount)}"><span class="dash-coowner-avatar" style="--avatar-color:${ownerColor(name)}">${esc(avatarFor(name))}</span>${esc(name)} ${displayBudget(amount)}</span>`).join(''):'';
    const isExpanded=dashExpandedGroupDetails.has(g.key);
    return `<div class="dash-stat-row"><div class="dash-stat-main"><div class="dash-stat-title">${statCodeBadge(g.code,'dash-code',g.statName)}${esc(g.statName)}</div><div class="dash-stat-caption">${labels}${g.isDemo?' · 가상 시연자료':''}</div>
    ${isShared?`<div class="dash-sharing-info"><span class="dash-coowner-tag">함께 관리 중</span>${sharedTags}</div>`:''}
    ${!g.isDemo?`<div class="dash-collection-foot">이 통계목 전체 ${displayBudget(g.budgetWon)} 중 내 몫 ${displayBudget(g.amount)}${g.remaining>0?' · 미배분 '+displayBudget(g.remaining):''}</div>`:''}
    </div><div><div class="dash-stat-money">${displayBudget(g.amount)} <span>${pct===null?'· 집행 확인 필요':'· '+pct.toFixed(1)+'% 참고'}</span></div><div class="dash-track"><i style="width:${Math.max(0,Math.min(100,pct||0))}%"></i></div>
    <div class="dash-stat-foot">${g.hasSpending?`집행 ${displayBudget(g.spent)} · 잔액 ${displayBudget(g.amount-g.spent)}${g.pending?' · 일부 확인 필요':''}`:'미확인 지출을 연결해 주세요.'}${isShared?' · 다른 담당자 집행액 제외':''}</div></div>
    <div class="dash-stat-actions"><button type="button" class="dash-mini-action" data-dash-key="${esc(g.key)}" ${g.isDemo?'disabled title="가상 시연자료"':''}>${g.isDemo?'예시':'지출 보기'}</button><button type="button" class="dash-stat-expand" data-dash-expand="${esc(g.key)}" aria-expanded="${isExpanded}">${isExpanded?'접기':'상세'}</button></div>
    ${isExpanded?`<div class="dash-detail-lines">${g.items.map(row=>`<div class="dash-detail-line"><span>${esc(row.label)}</span><strong>${displayBudget(row.amount)}</strong></div>`).join('')}</div>`:''}
    </div>`;
   }).join('')}</div></section>`;
 }).join('');
}
function renderDashboard(){
 if(!byId('dash-budget-rows'))return;
 S.spendingEntries=Array.isArray(S.spendingEntries)?S.spendingEntries:[];
 const own=mine();const rows=viewDashboardRows();
 const total=rows.reduce((n,r)=>n+r.amount,0), spent=rows.reduce((n,r)=>n+r.spent,0);
 const hasSpend=dashboardSample||rows.some(r=>r.hasSpending);
 const balance=total-spent,pct=hasSpend&&total>0?100*spent/total:null;
 byId('dash-owner-name').textContent=S.selectedOwner;byId('dash-hero-owner').textContent=S.selectedOwner;
 byId('dash-current-user').textContent=S.selectedOwner;
 byId('dash-current-avatar').textContent=avatarFor(S.selectedOwner);
 byId('dash-current-avatar').style.setProperty('--avatar-color',ownerColor(S.selectedOwner));
 byId('dash-main-total').textContent=displayBudget(total);
 byId('dash-total-caption').textContent=dashboardSample?'2026년 · 가상 예시':'2026년 · 내 예산함 기준';
 byId('dash-paid').textContent=hasSpend?displayBudget(spent):'—';
 byId('dash-paid-foot').textContent=dashboardSample?'가상 집행액':'지출액 기준 · 조회자료';
 byId('dash-left').textContent=hasSpend?displayBudget(balance):'—';
 byId('dash-left-foot').textContent=hasSpend?'관리용 참고 잔액':'지출을 연결하면 계산';
 byId('dash-item-count').textContent=rows.length+'건';
 byId('dash-count-foot').textContent=dashboardSample?'가상 관리 항목':'확정된 관리 항목';
 byId('dash-rate-num').textContent=pct===null?'—':(pct.toFixed(1)+'%');
 byId('dash-rate-ring').style.setProperty('--dashpct',(pct===null?0:Math.max(0,Math.min(100,pct))).toFixed(2)+'%');
 byId('dash-rate-status').textContent=dashboardSample?'시연용 집행률':pct===null?'집행 귀속 확인 필요':pct>100?'배분액 초과 확인':'지급정보 기준 참고 집행률';
 byId('dash-rate-description').innerHTML=dashboardSample?'가상 예시 화면입니다.':pct===null?'내 예산에 연결할 지출을 확인해 주세요.':'연결된 지출 기준으로 자동 계산합니다.';

 
 byId('dash-open-spend').disabled=false;byId('dash-open-spend').title='집행현황 연결 기능을 이용해 주세요. 기존 수기 기록은 보존되지만 자동 합산하지 않습니다.';byId('dash-open-spend').textContent='집행현황 보기';
 const grouped=groupDashboardByProject(rows);
 byId('dash-item-count').textContent=grouped.reduce((n,p)=>n+p.groups.length,0)+'개';
 byId('dash-count-foot').textContent=dashboardSample?'가상 통계목':'통계목 기준 · '+rows.length+'개 관리내역';
 byId('dash-budget-rows').innerHTML=rows.length?renderGroupedDashboard(rows):`<div class="dash-empty"><strong>아직 담은 예산이 없어요.</strong>예산서에서 내 담당 항목을 형광펜으로 선택해 확정하면 이곳에 자동으로 나타납니다.<div style="margin-top:12px"><button class="dash-outline-btn" data-dash-go-picker>예산 선택하러 가기</button></div></div>`;
 const ledger=byId('dash-ledger');
 if(dashboardSample){ledger.hidden=true;ledger.innerHTML='';}else{
  const related=S.spendingEntries.filter(x=>own.some(a=>a.id===x.allocId)).slice().reverse().slice(0,5);
  ledger.hidden=true;
  ledger.innerHTML=related.length?`<div style="color:#7790ac;font-size:12px;font-weight:800;margin-bottom:5px">최근 수기 집행 기록</div>`+related.map(e=>{
   const a=own.find(a=>a.id===e.allocId);return `<div class="dash-entry"><span>${esc(e.date||'')} · ${esc(e.desc||'')} <span style="color:#9aafc1">(${esc(a?.label||'항목')})</span></span><span style="white-space:nowrap;font-weight:800;color:#365b81">${displayBudget(e.amount)} <button data-dash-delete="${esc(e.id)}" title="기록 삭제">삭제</button></span></div>`;
  }).join(''):'';
 }
 renderExecutionPanel();
 const people=S.owners.map(owner=>({owner,items:S.allocs.filter(a=>a.owner===owner)}));
 byId('dash-team-people').innerHTML=people.map(p=>{const total=p.items.reduce((sum,a)=>sum+a.amount,0);return `<div class="dash-person"><span class="dash-person-badge" style="--avatar-color:${ownerColor(p.owner)}">${esc(avatarFor(p.owner))}</span><span style="min-width:0"><strong>${esc(p.owner)}${p.owner===S.selectedOwner?' · 나':''}</strong><small>${displayBudget(total)} · ${p.items.length}개 항목</small></span></div>`}).join('');
}
let budgetSubview='personal';
function syncBudgetSubmenu(){
 const inBudget=dashboardView==='home';
 const shared=inBudget&&budgetSubview==='shared',brief=inBudget&&budgetSubview==='brief';
 byId('side-home').classList.toggle('active',inBudget&&!shared&&!brief);
 byId('side-brief').classList.toggle('active',brief);
 byId('department-brief').hidden=!brief;
 byId('side-shared').classList.toggle('active',shared);
 const panel=byId('dashboard-home');
 panel.classList.toggle('shared-budget-active',shared);
 panel.classList.toggle('brief-active',brief);
 byId('shared-budget-view').hidden=!shared;
}
function setBudgetSubview(view){
 // Switching to the individual or shared view never changes allocations or saved data.
 if(dashboardView!=='home')setMainView('home');
 else {byId('review-quick').classList.remove('full-mode');byId('dashboard-home').classList.remove('show-execution');}
 budgetSubview=view==='shared'?'shared':view==='brief'?'brief':'personal';
 syncBudgetSubmenu();
 if(budgetSubview==='shared')renderSharedBudgetView();
 if(budgetSubview==='brief')window.renderDepartmentBrief?.();
 window.scrollTo({top:0,behavior:'instant'});
}
function setMainView(view){
 dashboardView=view==='select'?'select':'home';
 budgetSubview='personal';
 byId('main-workspace').classList.toggle('dashboard-mode',dashboardView==='home');
 byId('side-highlight').classList.toggle('active',dashboardView==='select');
 syncBudgetSubmenu();
 if(dashboardView==='home'){closeEditor();renderDashboard();}else{renderPage();}
 window.scrollTo({top:0,behavior:'instant'});
}
function openDashboardSpend(id){
 if(dashboardSample){toast('시연 예시에서는 집행내역을 수정할 수 없어요.');return;}
 const own=mine();if(!own.length){toast('먼저 예산서에서 내 예산을 담아 주세요.');return;}
 byId('dash-spend-budget').innerHTML=own.map(a=>{const b=MAP.get(a.key);return `<option value="${esc(a.id)}">${esc(b?.code||'')} · ${esc(a.label)} (${displayBudget(a.amount)})</option>`;}).join('');
 if(id&&own.some(a=>a.id===id))byId('dash-spend-budget').value=id;
 {const now=new Date(),localDate=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;byId('dash-spend-date').value=localDate;}
 byId('dash-spend-amount').value='';byId('dash-spend-desc').value='';byId('dash-spend-error').textContent='';
 byId('dash-spend-modal').classList.add('open');
}
function saveDashboardSpend(){
 const allocId=byId('dash-spend-budget').value,a=mine().find(a=>a.id===allocId);
 const amount=Number(byId('dash-spend-amount').value),date=byId('dash-spend-date').value,desc=byId('dash-spend-desc').value.trim();
 if(!a)return byId('dash-spend-error').textContent='내 예산 항목을 다시 확인해 주세요.';
 if(!Number.isSafeInteger(amount)||amount<=0)return byId('dash-spend-error').textContent='양의 정수 금액을 입력해 주세요.';
 if(!date||!desc)return byId('dash-spend-error').textContent='날짜와 지출 내용을 입력해 주세요.';
 S.spendingEntries.push({id:uid(),allocId,amount,date,desc,source:'manual'});
 persist();byId('dash-spend-modal').classList.remove('open');renderDashboard();toast('내 예산의 수기 집행 기록에 반영했어요.');
}
byId('side-home').addEventListener('click',()=>setMainView('home'));
byId('side-shared').addEventListener('click',()=>setBudgetSubview('shared'));
byId('shared-budget-content').addEventListener('click',toggleSharedBudgetSection);
byId('shared-budget-content').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-shared-calc]')){e.preventDefault();toggleSharedBudgetSection(e);}});
byId('brand-home').addEventListener('click',()=>byId('side-home').click());
byId('dash-go-picker').addEventListener('click',()=>setMainView('select'));
byId('dash-open-wallet').addEventListener('click',()=>showDrawer(true));
byId('dash-user-switch').addEventListener('click',showProfileGate);byId('dash-edit-profile').addEventListener('click',()=>{showProfileGate();showProfileEditor('edit',S.selectedOwner);});
byId('dash-profiles').addEventListener('click',showProfileGate);

byId('dash-open-spend').addEventListener('click',showSimpleExecution);
byId('dash-budget-rows').addEventListener('click',e=>{
 const toggle=e.target.closest('[data-dash-expand]');
 if(toggle){const key=toggle.dataset.dashExpand;if(dashExpandedGroupDetails.has(key))dashExpandedGroupDetails.delete(key);else dashExpandedGroupDetails.add(key);renderDashboard();return;}
 const button=e.target.closest('[data-dash-key]');
 if(button&&!dashboardSample){const key=button.dataset.dashKey;renderDashboard();const filter=byId('ex-budget-filter');if(filter&&[...exBudgetRelevant()].includes(key)){filter.value=key;exPage=0;renderExecutionPanel();}showSimpleExecution();return;}
 const g=e.target.closest('[data-dash-go-picker]');if(g)setMainView('select');
});
byId('dash-ledger').addEventListener('click',e=>{const b=e.target.closest('[data-dash-delete]');if(!b)return;const entry=S.spendingEntries.find(x=>x.id===b.dataset.dashDelete);if(!entry||!mine().some(a=>a.id===entry.allocId))return;if(confirm('이 수기 집행 기록을 삭제할까요?')){S.spendingEntries=S.spendingEntries.filter(x=>x.id!==entry.id);persist();renderDashboard();}});
byId('dash-spend-cancel').addEventListener('click',()=>byId('dash-spend-modal').classList.remove('open'));
byId('dash-spend-modal').addEventListener('click',e=>{if(e.target.id==='dash-spend-modal')e.currentTarget.classList.remove('open');});
byId('dash-spend-form').addEventListener('submit',e=>{e.preventDefault();saveDashboardSpend();});


// V22: Read-only source snapshot; manual allocation changes only a local mapping, not the source file.
const EX_SOURCE=JSON.parse(document.getElementById('execution-data').textContent);
const EX_ROWS=EX_SOURCE.rows;
const EX_GROUPS=new Map();const EX_ID=new Map();
for(const r of EX_ROWS){EX_ID.set(r.i,r);if(!EX_GROUPS.has(r.k))EX_GROUPS.set(r.k,[]);EX_GROUPS.get(r.k).push(r);}
let exPage=0,exModalRecord=null,exModalAllowMore=false;
function exShares(){S.executionShares=(Array.isArray(S.executionShares)?S.executionShares:[]).filter(x=>{const r=EX_ID.get(x.row);return r&&S.allocs.some(a=>a.id===x.allocId&&a.key===r.k)&&Number.isSafeInteger(x.amount);});return S.executionShares;}
function exPerCategory(key){return EX_GROUPS.get(key)||[];}
function exFullOwner(key){
 const b=MAP.get(key),allocs=S.allocs.filter(a=>a.key===key);
 return b&&allocs.length===1&&allocs[0].amount===b.won?allocs[0].id:null;
}
// One accounting convention throughout this app: confirmed -> paid total (v), unconfirmed -> proposed total (a).
// Preserve the imported source rows; do not infer a missing paid amount from its proposal.
function exRecordAmount(r){const value=r.paid?r.v:r.a;return Number.isFinite(Number(value))?Number(value):0;}
// Read-only presentation of the stage recorded in source execution data.
// A missing payment flag means "not verified"; it does NOT establish that a payment is overdue.
// Similarly, proposal/filing dates alone do not prove a completed commitment (원인행위).
function executionStageInfo(record){
 if(!record)return {label:'단계 확인 필요',kind:'unknown',detail:'원본 지출자료를 찾지 못했습니다.'};
 const state=String(record.state??'').trim();
 const desc=String(record.d??'');
 const amount=exRecordAmount(record);
 const adjustment=amount<0||/반납|감액|과목경정|환입/.test(desc);
 let kind='unknown',label='단계 확인 필요';
 if(adjustment){kind='adjustment';label='반납·조정';}
 else if(/취소|반려|삭제|무효/.test(state)){kind='adjustment';label='취소·반려';}
 else if(record.paid===true&&/작성중|등록완료/.test(state)){kind='unknown';label='상태 확인 필요';}
 else if(record.paid===true){kind='paid';label='지급 확인';}
 else if(/작성중/.test(state)){kind='draft';label='작성 중';}
 else if(/품의/.test(state)){kind='draft';label='품의 단계';}
 else if(/원인행위/.test(state)){kind='progress';label='원인행위';}
 else if(/결의확정/.test(state)){kind='progress';label='결의 확정';}
 else if(/등록완료/.test(state)){kind='progress';label='결의 등록';}
 else if(state){kind='unknown';label='상태 확인 필요';}
 const detail=`원본 결의상태: ${state||'미기재'} · 지급정보: ${record.paid===true?'확인': '미확인'} · 발의일자: ${record.propdate||'미기재'} · 결의일자: ${record.dt||'미기재'} · 집행자료 기준: ${EX_SOURCE.asof||'미기재'}${adjustment?' · 반납/조정 건은 일반 미지급 점검 대상과 구분':''}`;
 return {kind,label,detail};
}
function renderExecutionStageIndicator(record){
 const info=executionStageInfo(record);
 
 const explanation=`${info.label} · ${info.detail}`;
 return `<span class="ex-stage ex-stage-${info.kind}" title="${esc(explanation)}" aria-label="${esc(explanation)}"><span class="ex-stage-dot" aria-hidden="true"></span><span>${esc(info.label)}</span></span>`;
}

function exAssignedForRecord(r){return exShares().filter(s=>s.row===r.i).reduce((n,s)=>n+s.amount,0);}
function exRemainingForRecord(r){return Math.max(0,Math.abs(exRecordAmount(r))-exShares().filter(s=>s.row===r.i).reduce((n,s)=>n+Math.abs(s.amount),0));}
function exRecordSharesForAllocation(r,allocation){
 if(exFullOwner(r.k)===allocation.id)return exRecordAmount(r);
 const shares=exShares().filter(s=>s.row===r.i);
 const minePart=shares.filter(s=>s.allocId===allocation.id).reduce((n,s)=>n+s.amount,0);
 if(minePart)return minePart;
 return 0;
}
function exSpentForAllocation(allocId){
 const a=S.allocs.find(x=>x.id===allocId);if(!a)return {paid:0,pending:0,n:0,auto:false,manual:false};
 let paid=0,pending=0,n=0;const auto=exFullOwner(a.key)===a.id;
 for(const r of exPerCategory(a.key)){
   if(!reportRowIncluded(r))continue;
   const v=exRecordSharesForAllocation(r,a);if(!v)continue;
   if(r.paid)paid+=v;else pending+=v;n++;
 }
 return {paid,pending,n,auto,manual:exShares().some(s=>s.allocId===allocId)};
}
function exBudgetRelevant(){return new Set(mine().map(a=>a.key));}
function exSourceSummary(){let k=exBudgetRelevant(),paid=0,n=0,pending=0;for(const key of k){for(const r of exPerCategory(key)){if(r.paid){paid+=exRecordAmount(r);n++;}else pending+=exRecordAmount(r);}}return {paid,n,pending};}
function exStatusForAllocation(a){return exSpentForAllocation(a.id);}
// The decision is personal to a team profile. Ignore records never mutate fiscal source data.
function exMyAssignedRows(){
 const myIds=new Set(mine().map(a=>a.id));
 return new Set(exShares().filter(x=>myIds.has(x.allocId)).map(x=>x.row));
}
function exIgnoredRows(){return new Set((S.executionIgnored||[]).filter(x=>x.owner===S.selectedOwner).map(x=>x.row));}
function exIsAuto(r){return !!exFullOwner(r.k);}
// 이미 다른 담당자가 일부라도 연결한 지출은 새 담당자의 자동 매칭 후보에서 제외한다.
// 지출 원본과 기존 부분 연결 금액은 그대로 보존한다.
function exLinkedByOtherOwner(owner,shares=exShares()){
 const ownersByAllocation=new Map(S.allocs.map(a=>[a.id,a.owner]));
 return new Set(shares.filter(x=>Number(x.amount)!==0&&ownersByAllocation.has(x.allocId)&&ownersByAllocation.get(x.allocId)!==owner).map(x=>x.row));
}
function exProfilePendingRows(){
 const relevant=exBudgetRelevant(),mineLinked=exMyAssignedRows(),ignored=exIgnoredRows();
 const otherLinked=exLinkedByOtherOwner(S.selectedOwner);
 return EX_ROWS.filter(r=>relevant.has(r.k)&&!exIsAuto(r)&&exRemainingForRecord(r)>0&&!mineLinked.has(r.i)&&!ignored.has(r.i)&&!otherLinked.has(r.i));
}
function exProfileHandledRows(){
 const relevant=exBudgetRelevant(),mineLinked=exMyAssignedRows(),ignored=exIgnoredRows();
 return EX_ROWS.filter(r=>relevant.has(r.k)&&!exIsAuto(r)&&(mineLinked.has(r.i)||ignored.has(r.i)));
}
function exProfileNeedsReview(){
 const pending=exProfilePendingRows();
 return {pendingPaid:pending.filter(r=>r.paid).length,missing:pending.filter(r=>!r.paid).length};
}
let exListMode='review';
const exFullChecked=new Set(); // v87 temporary page selection, never persisted
function exSetListMode(mode){exListMode=mode==='handled'?'handled':'review';exPage=0;exFullChecked.clear();renderExecutionPanel();}
function exRecordActions(r,handled,myShares,ignored){
 const check='<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 10 4 4 8-8"/></svg>';
 const cross='<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5 15 15M15 5 5 15"/></svg>';
 // v88: identical two-button appearance for pending and completed rows.
 // The grey button shows the already completed action; the other button can change the decision.
 const linked=handled&&!ignored&&myShares.length>0;
 const linkDisabled=linked?' disabled aria-label="이미 내 예산에 연결한 지출" title="연결 완료"':'';
 const ignoreDisabled=handled&&ignored?' disabled aria-label="이미 무시한 지출" title="무시 완료"':'';
 const linkTarget=handled&&ignored?'data-ex-change-link':'data-ex-assign';
 const ignoreTarget=linked?'data-ex-change-ignore':'data-ex-ignore';
 return `<button type="button" class="rq-link${linked?' rq-done-disabled':''}" ${linkTarget}="${esc(r.i)}"${linkDisabled}>${check}<span>연결</span></button><button type="button" class="rq-ignore${handled&&ignored?' rq-done-disabled':''}" ${ignoreTarget}="${esc(r.i)}"${ignoreDisabled}>${cross}<span>무시</span></button>`;
}
function renderExecutionPanel(){
 const panel=byId('execution-panel');if(!panel)return;
 const relevant=exBudgetRelevant(),pending=exProfilePendingRows(),handled=exProfileHandledRows(),ignored=exIgnoredRows();
 const review=exProfileNeedsReview();
 byId('ex-review-count').textContent=fmt(pending.length)+'건';
 byId('ex-missing-count').textContent=fmt(review.missing)+'건';
 byId('ex-ignored-count').textContent=fmt(handled.length)+'건';
 byId('ex-tab-review').classList.toggle('active',exListMode==='review');
 byId('ex-tab-review').setAttribute('aria-pressed',String(exListMode==='review'));
 byId('ex-tab-processed').classList.toggle('active',exListMode==='handled');
 byId('ex-tab-processed').setAttribute('aria-pressed',String(exListMode==='handled'));
 const sel=byId('ex-budget-filter'),keep=sel.value;
 const options=[...relevant].map(k=>MAP.get(k)).filter(Boolean).sort((a,b)=>a.project.localeCompare(b.project,'ko'));
 const signature=options.map(b=>b.key).join('::');
 if(sel.dataset.budgetSignature!==signature){sel.innerHTML='<option value="">내 예산 전체</option>'+options.map(b=>`<option value="${esc(b.key)}">${esc(b.project)} · ${esc(b.code)}</option>`).join('');sel.dataset.budgetSignature=signature;sel.value=relevant.has(keep)?keep:'';}
 const state=byId('ex-state-filter').value,term=byId('ex-search').value.trim().toLowerCase();
 const eligible=exListMode==='review'?pending:handled;
 const filtered=eligible.filter(r=>(!sel.value||sel.value===r.k)&&(state==='all'||(state==='paid')===r.paid)&&(!term||(r.d||'').toLowerCase().includes(term)||(MAP.get(r.k)?.project||'').toLowerCase().includes(term)));
 filtered.sort((a,b)=>String(b.dt||b.propdate||'').localeCompare(String(a.dt||a.propdate||''))||String(b.i).localeCompare(String(a.i)));
 const pageSize=10,totalPages=Math.max(1,Math.ceil(filtered.length/pageSize));exPage=Math.max(0,Math.min(totalPages-1,exPage));
 byId('ex-page-label').textContent=`총 ${fmt(filtered.length)}건`;
 byId('ex-page-total').textContent=`/ ${totalPages}쪽`;
 const exPageInput=byId('ex-page-input');exPageInput.max=String(totalPages);
 // Don't overwrite a currently edited page number until the user commits it.
 if(document.activeElement!==exPageInput)exPageInput.value=String(exPage+1);
 byId('ex-first').disabled=byId('ex-prev').disabled=exPage===0;
 byId('ex-last').disabled=byId('ex-next').disabled=exPage>=totalPages-1;
 const pageRows=filtered.slice(exPage*pageSize,(exPage+1)*pageSize);
 const pendingIds=new Set(pending.map(r=>r.i));
 for(const id of exFullChecked)if(!pendingIds.has(id))exFullChecked.delete(id);
 const reviewMode=exListMode==='review';
 const pagePending=pageRows.filter(r=>pendingIds.has(r.i));
 const chosenOnPage=pagePending.filter(r=>exFullChecked.has(r.i)).length;
 const batchToolbar=byId('ex-batch-toolbar');batchToolbar.hidden=!reviewMode;
 if(reviewMode){
  byId('ex-selected-count').textContent=fmt(exFullChecked.size)+'건 선택';
  byId('ex-batch-link').disabled=!exFullChecked.size;
  byId('ex-batch-ignore').disabled=!exFullChecked.size;
  const checkAll=byId('ex-select-all');checkAll.checked=pagePending.length>0&&chosenOnPage===pagePending.length;
  checkAll.indeterminate=chosenOnPage>0&&chosenOnPage<pagePending.length;
 }

 byId('ex-records').innerHTML=pageRows.length?pageRows.map(r=>{
  const b=MAP.get(r.k),myShares=exShares().filter(s=>s.row===r.i&&mine().some(a=>a.id===s.allocId)),remain=exRemainingForRecord(r);
  const isIgnored=ignored.has(r.i);
  const statName=String(b?.stat||'').replace(/^\s*(?:\d{3}-\d{2}|\d{2})\s*/,'').trim();
  // v88: completed items use the same project/stat → expense name → amount layout.
  // Do not show a separate handling-history/status/date line.
  const extra=exListMode==='review'&&remain!==Math.abs(exRecordAmount(r))?`<small class="rq-processed-note">남은 연결 가능액 ${money(remain)}</small>`:'';
 const selectBox=reviewMode?`<label class="ex-row-select" title="지출 선택"><input type="checkbox" data-ex-check="${esc(r.i)}" aria-label="${esc(r.d)} 선택" ${exFullChecked.has(r.i)?'checked':''}></label>`:'';
 return `<div class="review-quick-item ex-unified-item ${reviewMode?'ex-with-check':''}${Math.abs(exRecordAmount(r))>=1e8?' large-amount':''}">${selectBox}<div class="rq-record-info"><div class="rq-budget">${expenseProjectLabel(b?.project||'세부사업 확인')}<span class="rq-stat">${statCodeBadge(b?.code,'rq-stat-code',statName)}${esc(statName||'통계목 확인')}</span></div><b class="rq-expense-name"><span class="ex-expense-text">${esc(r.d)}</span>${renderExecutionStageIndicator(r)}</b>${extra}</div><span class="rq-amount">${money(exRecordAmount(r))}</span><span class="rq-actions">${exRecordActions(r,exListMode==='handled',myShares,isIgnored)}</span></div>`;
 }).join(''):!relevant.size?'<div class="ex-empty">아직 내 예산이 없어요. 먼저 예산을 담아 주세요.</div>':exListMode==='review'&&!sel.value&&state==='all'&&!term?'<div class="ex-empty">✓ 지금 확인할 지출이 없습니다.<br>모든 연결·무시 처리 내역은 ‘확인 완료 지출’에서 다시 볼 수 있어요.</div>':'<div class="ex-empty">이 조건에 해당하는 지출이 없습니다. 예산·상태·검색 조건을 변경해 보세요.</div>';
}
// v87: one-click bulk linkage, no allocation-picker or amount dialog.
let rqBulkLinkActive=false,rqBulkLinkCommitting=false;
function rqStartBulkLink(ids){
 let done=0;
 for(const id of ids)if(exConnectDirect(id,false,true))done++;
 if(done){persist();renderDashboard();}
 toast(done===ids.length?`${done}건을 내 예산에 연결했어요.`:`${done}건 연결, ${ids.length-done}건은 연결되지 않았어요.`);
}
function exIgnore(id){
 const r=EX_ID.get(id);if(!r||!exBudgetRelevant().has(r.k)||!exProfilePendingRows().some(x=>x.i===id)){toast('이미 처리된 지출이거나 내 검토 대상이 아닙니다.');return;}
 S.executionIgnored=Array.isArray(S.executionIgnored)?S.executionIgnored:[];
 S.executionIgnored.push({row:id,owner:S.selectedOwner,at:now()});
 persist();renderDashboard();toast('내 지출이 아닌 건으로 무시했어요. 처리 내역에서 복구할 수 있어요.');
}
function exRestore(id){
 if(!exIgnoredRows().has(id))return;
 S.executionIgnored=S.executionIgnored.filter(x=>!(x.row===id&&x.owner===S.selectedOwner));
 persist();renderDashboard();toast('무시를 취소했어요. 확인 필요한 지출에 다시 표시됩니다.');
}
// v87: one-click expense linkage to an owned allocation of the same statistical category.
// Deterministic choice: description match, then available budget, then allocation order.
function exConnectDirect(id,allowMore=false,quiet=false){
 const r=EX_ID.get(id);if(!r)return false;
 const own=mine().filter(a=>a.key===r.k),rem=exRemainingForRecord(r);
 if(!own.length||!Number.isSafeInteger(rem)||rem<=0||exIsAuto(r)||exIgnoredRows().has(r.i)||(!allowMore&&exMyAssignedRows().has(r.i))||(allowMore&&!exMyAssignedRows().has(r.i))){
  if(!quiet)toast('연결할 수 있는 내 예산 또는 남은 지출액이 없어요.');return false;
 }
 const clean=t=>String(t||'').replace(/\s+/g,'').replace(/[\[\]()·ㆍ.,:_\-]/g,'').toLowerCase();
 const d=clean(r.d);
 const scored=own.map((a,index)=>{
  const label=clean(a.label);
  let match=0;
  if(label&&d){if(d.includes(label))match=1000+label.length;else{
   const words=String(a.label||'').split(/[\s()·,/_-]+/).filter(w=>w.length>=2);
   match=words.reduce((n,w)=>n+(d.includes(clean(w))?clean(w).length:0),0);
  }}
  const spent=exSpentForAllocation(a.id);const available=a.amount-Math.abs(spent.paid+spent.pending);
  return {a,index,match,available};
 }).sort((x,y)=>y.match-x.match || Number(y.available>=rem)-Number(x.available>=rem) || y.available-x.available || x.index-y.index);
 const target=scored[0].a;
 exShares().push({id:uid(),row:r.i,allocId:target.id,amount:Math.sign(exRecordAmount(r)||1)*rem});
 if(!quiet){persist();renderDashboard();toast(`'${target.label}'에 ${money(rem)}을 연결했어요.`);}
 return true;
}
// v88: allow decisions to be corrected directly in the same two-button layout.
// Never modify another owner's allocation or the imported fiscal data.
function exChangeIgnoredToLinked(id){
 const r=EX_ID.get(id);
 if(!r||!exIgnoredRows().has(id)||exMyAssignedRows().has(id))return;
 const former=S.executionIgnored;
 S.executionIgnored=former.filter(x=>!(x.row===id&&x.owner===S.selectedOwner));
 if(exConnectDirect(id,false,true)){
  persist();renderDashboard();toast('무시를 취소하고 내 예산에 연결했어요.');
 }else{
  S.executionIgnored=former;
  toast('연결 가능한 내 예산 또는 남은 지출액이 없어요. 무시 상태를 유지합니다.');
 }
}
function exChangeLinkedToIgnored(id){
 const r=EX_ID.get(id);
 if(!r||!exMyAssignedRows().has(id)||exIgnoredRows().has(id))return;
 if(!confirm('이미 연결한 내 예산을 해제하고 이 지출을 무시할까요?'))return;
 const mineIds=new Set(mine().map(a=>a.id));
 S.executionShares=exShares().filter(s=>!(s.row===id&&mineIds.has(s.allocId)));
 S.executionIgnored=Array.isArray(S.executionIgnored)?S.executionIgnored:[];
 S.executionIgnored.push({row:id,owner:S.selectedOwner,at:now()});
 persist();renderDashboard();toast('내 연결을 해제하고 무시 상태로 변경했어요.');
}
function exHandleRecordClick(e){
 const assign=e.target.closest('[data-ex-assign]'),changeLink=e.target.closest('[data-ex-change-link]'),changeIgnore=e.target.closest('[data-ex-change-ignore]'),more=e.target.closest('[data-ex-assign-more]'),ignore=e.target.closest('[data-ex-ignore]'),restore=e.target.closest('[data-ex-restore]'),release=e.target.closest('[data-ex-release]');
 if(assign)exConnectDirect(assign.dataset.exAssign);
 else if(changeLink)exChangeIgnoredToLinked(changeLink.dataset.exChangeLink);
 else if(changeIgnore)exChangeLinkedToIgnored(changeIgnore.dataset.exChangeIgnore);
 else if(more)exConnectDirect(more.dataset.exAssignMore,true);
 else if(ignore)exIgnore(ignore.dataset.exIgnore);
 else if(restore)exRestore(restore.dataset.exRestore);
 else if(release)exRelease(release.dataset.exRelease);
}
function exOpenAssign(id,allowMore=false){
 const r=EX_ID.get(id);if(!r)return;
 const own=mine().filter(a=>a.key===r.k),remain=exRemainingForRecord(r);
 if(!own.length||remain<=0||exIsAuto(r)||exIgnoredRows().has(r.i)||(!allowMore&&exMyAssignedRows().has(r.i))||(allowMore&&!exMyAssignedRows().has(r.i))){toast('이미 처리되었거나 검토할 수 없는 지출입니다.');return;}
 exModalAllowMore=allowMore;exModalRecord=r.i;
 byId('ex-modal-desc').textContent=`${r.d} · 지출액 ${money(exRecordAmount(r))}`;
 byId('ex-modal-alloc').innerHTML=own.map(a=>`<option value="${esc(a.id)}">${esc(a.label)} (${displayBudget(a.amount)})</option>`).join('');
 byId('ex-modal-amount').value=String(remain);byId('ex-modal-amount').max=String(remain);byId('ex-modal-error').textContent='';
 byId('ex-assign-modal').classList.add('open');
}
function exCloseAssign(){exModalRecord=null;exModalAllowMore=false;byId('ex-assign-modal').classList.remove('open');}
function exCommitAssign(){
 const r=EX_ID.get(exModalRecord);if(!r)return;
 const alloc=S.allocs.find(a=>a.id===byId('ex-modal-alloc').value&&a.owner===S.selectedOwner&&a.key===r.k);
 const n=Number(byId('ex-modal-amount').value),rem=exRemainingForRecord(r);
 if(!alloc||exIsAuto(r)||exIgnoredRows().has(r.i)||(!exModalAllowMore&&exMyAssignedRows().has(r.i))){byId('ex-modal-error').textContent='내 예산 또는 이미 처리된 건인지 확인해 주세요.';return;}
 if(!Number.isSafeInteger(n)||n<=0||n>rem){byId('ex-modal-error').textContent='남은 지출액 이하의 양의 정수를 입력해 주세요.';return;}
 exShares().push({id:uid(),row:r.i,allocId:alloc.id,amount:Math.sign(exRecordAmount(r)||1)*n});
 persist();exCloseAssign();renderDashboard();toast('집행현황의 내 관리분에 연결했어요.');
}
function exRelease(id){
 const share=exShares().find(s=>s.id===id),alloc=S.allocs.find(a=>a.id===share?.allocId);
 if(!share||alloc?.owner!==S.selectedOwner)return;
 S.executionShares=S.executionShares.filter(s=>s.id!==id);persist();renderDashboard();toast('내 연결을 해제했어요.');
}
byId('ex-budget-filter').addEventListener('change',()=>{exPage=0;renderExecutionPanel();});
byId('ex-state-filter').addEventListener('change',()=>{exPage=0;renderExecutionPanel();});
byId('ex-search').addEventListener('input',()=>{exPage=0;renderExecutionPanel();});
byId('ex-first').addEventListener('click',()=>{exPage=0;renderExecutionPanel();});
byId('ex-prev').addEventListener('click',()=>{exPage--;renderExecutionPanel();});
byId('ex-next').addEventListener('click',()=>{exPage++;renderExecutionPanel();});
byId('ex-last').addEventListener('click',()=>{exPage=Number(byId('ex-page-input').max)-1;renderExecutionPanel();});
function exCommitPageInput(){
 const input=byId('ex-page-input'),max=Number(input.max)||1,desired=Number(input.value);
 if(Number.isInteger(desired)&&desired>=1&&desired<=max)exPage=desired-1;
 input.blur();renderExecutionPanel();
}
byId('ex-page-input').addEventListener('change',exCommitPageInput);
byId('ex-page-input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();exCommitPageInput();}});
byId('ex-records').addEventListener('click',exHandleRecordClick);
byId('ex-records').addEventListener('change',e=>{
 const input=e.target.closest('[data-ex-check]');if(!input)return;
 if(input.checked)exFullChecked.add(input.dataset.exCheck);else exFullChecked.delete(input.dataset.exCheck);
 renderExecutionPanel();
});
byId('ex-select-all').addEventListener('change',e=>{
 const sel=byId('ex-budget-filter').value,term=byId('ex-search').value.trim().toLowerCase();
 const rows=exProfilePendingRows().filter(r=>(!sel||sel===r.k)&&(!term||(r.d||'').toLowerCase().includes(term)||(MAP.get(r.k)?.project||'').toLowerCase().includes(term)));
 rows.sort((a,b)=>String(b.dt||b.propdate||'').localeCompare(String(a.dt||a.propdate||''))||String(b.i).localeCompare(String(a.i)));
 const pageRows=rows.slice(exPage*10,exPage*10+10);
 pageRows.forEach(r=>e.target.checked?exFullChecked.add(r.i):exFullChecked.delete(r.i));
 renderExecutionPanel();
});
byId('ex-batch-link').addEventListener('click',()=>{
 const valid=new Set(exProfilePendingRows().map(r=>r.i));
 const ids=[...exFullChecked].filter(id=>valid.has(id));if(!ids.length)return;
 exFullChecked.clear();rqStartBulkLink(ids);
});
byId('ex-batch-ignore').addEventListener('click',()=>{
 const valid=new Set(exProfilePendingRows().map(r=>r.i));
 const ids=[...exFullChecked].filter(id=>valid.has(id));if(!ids.length)return;
 if(!confirm(`${ids.length}건을 내 지출이 아닌 건으로 일괄 무시할까요?`))return;
 S.executionIgnored=Array.isArray(S.executionIgnored)?S.executionIgnored:[];
 ids.forEach(id=>S.executionIgnored.push({row:id,owner:S.selectedOwner,at:now()}));
 exFullChecked.clear();persist();renderDashboard();toast(`${ids.length}건을 무시했어요.`);
});
byId('ex-tab-review').addEventListener('click',()=>exSetListMode('review'));
byId('ex-tab-processed').addEventListener('click',()=>exSetListMode('handled'));
byId('ex-modal-cancel').addEventListener('click',exCloseAssign);
byId('ex-modal-confirm').addEventListener('click',exCommitAssign);
byId('ex-assign-modal').addEventListener('click',e=>{if(e.target.id==='ex-assign-modal')exCloseAssign();});

// Team profile screen and owner badges (local-browser demonstration only).
byId('profile-picker-cards').addEventListener('click',e=>{const b=e.target.closest('[data-choose-profile]');if(b)pickProfile(b.dataset.chooseProfile);});
byId('profile-cards').addEventListener('click',e=>{
 if(Date.now()<profileSuppressClickUntil)return;
   const deleteUser=e.target.closest('[data-profile-delete]');
  if(deleteUser){e.stopPropagation();deleteProfile(deleteUser.dataset.profileDelete);return;}
const renameTeam=e.target.closest('[data-team-rename]');if(renameTeam){const team=teamById(renameTeam.dataset.teamRename);if(!team)return;const name=prompt('변경할 팀 이름을 입력해 주세요.',team.name)?.trim();if(name===undefined||name===team.name)return;if(!name||name.length>30||S.teams.some(t=>t!==team&&t.name===name)){toast('팀 이름을 확인해 주세요.');return;}team.name=name;saveTeamChanges(`팀 이름 변경: ${name}`);return;}
 const deleteTeam=e.target.closest('[data-team-delete]');if(deleteTeam){const team=teamById(deleteTeam.dataset.teamDelete);if(!team||team.members.length||S.teams.length===1)return;if(confirm(`빈 팀 '${team.name}'을 삭제할까요?`)){S.teams=S.teams.filter(t=>t!==team);saveTeamChanges(`${team.name} 삭제`);}return;}
 const edit=e.target.closest('[data-edit-profile]');if(edit){showProfileEditor('edit',edit.dataset.editProfile);return;}
 const wrap=e.target.closest('[data-drag-owner]');if(wrap){showProfileEditor('edit',wrap.dataset.dragOwner);return;}
});
byId('profile-delete').addEventListener('click',()=>{if(profileEditOwner)deleteProfile(profileEditOwner);});
byId('profile-cards').addEventListener('dragstart',e=>{if(e.target.closest('[data-profile-delete]'))e.preventDefault();},true);
byId('profile-cards').addEventListener('change',e=>{
 const role=e.target.closest('[data-team-admin]');if(role){const team=teamById(role.dataset.teamAdmin),next=role.value;if(!team||!team.members.includes(next)||team.admin===next)return;const previous=team.admin;team.admin=next;saveTeamChanges(`${team.name}: ${previous||'없음'} → ${next} 관리자`);toast(`${team.name} 자료관리자는 ${next}입니다.`);}
});
let draggedTeam=null,profileSuppressClickUntil=0;
function clearDragFeedback(){byId('profile-cards').querySelectorAll('.dragover,.dragging,.dropbefore,.dropafter').forEach(el=>el.classList.remove('dragover','dragging','dropbefore','dropafter'));}
function moveTeamBefore(sourceId,targetId,after=false){const from=S.teams.findIndex(t=>t.id===sourceId),to=S.teams.findIndex(t=>t.id===targetId);if(from<0||to<0||from===to)return false;const [team]=S.teams.splice(from,1);S.teams.splice(S.teams.findIndex(t=>t.id===targetId)+(after?1:0),0,team);return true;}
function placeDraggedAt(target,owner,teamId){
 const section=target?.closest('[data-team-id]');if(!section)return false;
 const before=target.closest('[data-drag-owner]')?.dataset.dragOwner||null;
 if(moveMemberToTeam(owner,section.dataset.teamId,before)){saveTeamChanges(`${owner} 팀/위치 변경`);toast('위치를 변경했어요.');return true;}
 return false;
}
byId('profile-cards').addEventListener('dragstart',e=>{
 const header=e.target.closest('[data-team-drag]');if(header){draggedTeam=header.dataset.teamDrag;draggedOwner=null;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','team:'+draggedTeam);header.classList.add('dragging');return;}
 const wrap=e.target.closest('[data-drag-owner]');if(!wrap)return;draggedOwner=wrap.dataset.dragOwner;draggedTeam=null;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',draggedOwner);wrap.classList.add('dragging');
});
byId('profile-cards').addEventListener('dragover',e=>{
 if(!draggedOwner&&!draggedTeam)return;
 const target=e.target.closest('[data-team-id]');if(!target)return;
 e.preventDefault();e.dataTransfer.dropEffect='move';
 clearDragFeedback();
 target.classList.add('dragover');
 if(draggedTeam)target.classList.add('dropbefore');
 else{const wrap=e.target.closest('[data-drag-owner]');if(wrap&&wrap.dataset.dragOwner!==draggedOwner)wrap.classList.add('dropbefore');}
});
byId('profile-cards').addEventListener('drop',e=>{
 const target=e.target.closest('[data-team-id]');if(!target||(!draggedOwner&&!draggedTeam))return;e.preventDefault();
 const owner=draggedOwner,team=draggedTeam;draggedOwner=null;draggedTeam=null;clearDragFeedback();profileSuppressClickUntil=Date.now()+330;
 if(team){const bounds=target.getBoundingClientRect(),after=e.clientY>bounds.top+bounds.height/2;if(moveTeamBefore(team,target.dataset.teamId,after)){saveTeamChanges('팀 순서 변경');toast('팀 순서를 변경했어요.');}else renderProfileGate();return;}
 if(!placeDraggedAt(e.target,owner,target.dataset.teamId))renderProfileGate();
});
byId('profile-cards').addEventListener('dragend',()=>{draggedOwner=null;draggedTeam=null;clearDragFeedback();});
// Keyboard access: arrows reorder team members; up/down move between teams.
byId('profile-cards').addEventListener('keydown',e=>{
 const wrap=e.target.closest('[data-drag-owner]'),head=e.target.closest('[data-team-drag]');
 if(head&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();moveTeamStep(head.dataset.teamDrag,e.key==='ArrowUp'?-1:1);const next=byId('profile-cards').querySelector(`[data-team-drag="${CSS.escape(head.dataset.teamDrag)}"]`);next?.focus();return;}
 if(!wrap||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'].includes(e.key))return;
 e.preventDefault();const owner=wrap.dataset.dragOwner,team=teamFor(owner);if(!team)return;
 if(e.key==='Enter'){showProfileEditor('edit',owner);return;}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){moveMemberStep(owner,e.key==='ArrowLeft'?-1:1);}
 else{const idx=S.teams.findIndex(t=>t.id===team.id),dest=S.teams[idx+(e.key==='ArrowUp'?-1:1)];if(dest&&moveMemberToTeam(owner,dest.id))saveTeamChanges(`${owner} 팀 이동`);}
 const next=[...byId('profile-cards').querySelectorAll('[data-drag-owner]')].find(x=>x.dataset.dragOwner===owner);next?.focus();
});
// Mobile: long press a card to drag across or within teams; avoids accidental scroll gestures.
let profileTouchPending=null,profileTouchActive=null,profileTouchTimer=null,profileTouchGhost=null;
function touchDragCleanup(){clearTimeout(profileTouchTimer);profileTouchPending=null;profileTouchActive=null;profileTouchGhost?.remove();profileTouchGhost=null;clearDragFeedback();}
byId('profile-cards').addEventListener('touchstart',e=>{
 if(e.touches.length!==1)return;const wrap=e.target.closest('[data-drag-owner]');if(!wrap||e.target.closest('button')&&!e.target.closest('[data-edit-profile]'))return;
 const t=e.touches[0];profileTouchPending={owner:wrap.dataset.dragOwner,x:t.clientX,y:t.clientY,wrap};
 clearTimeout(profileTouchTimer);profileTouchTimer=setTimeout(()=>{if(!profileTouchPending)return;profileTouchActive=profileTouchPending;profileTouchGhost=wrap.cloneNode(true);profileTouchGhost.classList.add('profile-touch-ghost');profileTouchGhost.removeAttribute('draggable');profileTouchGhost.style.width=wrap.offsetWidth+'px';document.body.appendChild(profileTouchGhost);profileTouchGhost.style.left=profileTouchActive.x+'px';profileTouchGhost.style.top=profileTouchActive.y+'px';wrap.classList.add('dragging');},360);
},{passive:true});
byId('profile-cards').addEventListener('touchmove',e=>{
 const t=e.touches[0];if(!t||!profileTouchPending)return;
 if(!profileTouchActive){if(Math.hypot(t.clientX-profileTouchPending.x,t.clientY-profileTouchPending.y)>10)touchDragCleanup();return;}
 e.preventDefault();profileTouchGhost.style.left=t.clientX+'px';profileTouchGhost.style.top=t.clientY+'px';clearDragFeedback();
 const under=document.elementFromPoint(t.clientX,t.clientY);const team=under?.closest('[data-team-id]');if(team){team.classList.add('dragover');const wrap=under.closest('[data-drag-owner]');if(wrap&&wrap.dataset.dragOwner!==profileTouchActive.owner)wrap.classList.add('dropbefore');}
},{passive:false});
byId('profile-cards').addEventListener('touchend',e=>{
 if(!profileTouchActive){touchDragCleanup();return;}
 e.preventDefault();const t=e.changedTouches[0],under=document.elementFromPoint(t.clientX,t.clientY),owner=profileTouchActive.owner;
 profileSuppressClickUntil=Date.now()+450;touchDragCleanup();if(!under||!placeDraggedAt(under,owner))renderProfileGate();
},{passive:false});
byId('profile-cards').addEventListener('touchcancel',touchDragCleanup,{passive:true});
byId('profile-add-open').addEventListener('click',()=>showProfileEditor('add'));
byId('profile-manage-open').addEventListener('click',openProfileManager);
byId('profile-manage-close').addEventListener('click',closeProfileManager);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!byId('profile-manager').hidden){if(byId('profile-create').classList.contains('show'))byId('profile-create').classList.remove('show');else closeProfileManager();}});
byId('profile-team-add-open').addEventListener('click',()=>{const box=byId('profile-team-add');box.hidden=!box.hidden;if(!box.hidden){byId('profile-team-new-name').value='';byId('profile-team-new-name').focus();}});
byId('profile-team-create').addEventListener('click',()=>createTeam(byId('profile-team-new-name').value));
byId('profile-team-new-name').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();createTeam(e.target.value);}});
byId('profile-team-cancel').addEventListener('click',()=>byId('profile-team-add').hidden=true);
byId('profile-create-cancel').addEventListener('click',()=>byId('profile-create').classList.remove('show'));
byId('profile-create-save').addEventListener('click',saveProfileChanges);
byId('profile-icon-choices').addEventListener('click',e=>{const b=e.target.closest('[data-avatar-choice]');if(b){profileIconChoice=b.dataset.avatarChoice;renderAvatarChoices();}});
byId('open-profile-picker').addEventListener('click',showProfileGate);
byId('side-team').addEventListener('click',showProfileGate);
byId('team-legend').addEventListener('click',e=>{if(e.target.closest('[data-team-profile]'))showProfileGate();});
byId('side-highlight').addEventListener('click',()=>{showDrawer(false);setMainView('select');});

byId('side-recent').addEventListener('click',()=>{setMainView('select');goPage(lastVisitedPage);document.querySelector('#paper').scrollIntoView({behavior:'smooth',block:'center'});});
byId('prevbtn').addEventListener('click',()=>goPage(pg-1));byId('nextbtn').addEventListener('click',()=>goPage(pg+1));
byId('currentpage').addEventListener('change',e=>goPage(Number(e.target.value)-1));
byId('pagefirst').addEventListener('click',()=>goPage(0));byId('pagelast').addEventListener('click',()=>goPage(49));
byId('prevbtn-bottom').addEventListener('click',()=>goPage(pg-1));byId('nextbtn-bottom').addEventListener('click',()=>goPage(pg+1));
byId('currentpage-bottom').addEventListener('change',e=>goPage(Number(e.target.value)-1));
byId('pagefirst-bottom').addEventListener('click',()=>goPage(0));byId('pagelast-bottom').addEventListener('click',()=>goPage(IMAGES.length-1));
byId('paper').addEventListener('click',e=>{
 const profile=e.target.closest('[data-pdf-profile]');
 if(profile){e.preventDefault();e.stopPropagation();const owner=profile.dataset.pdfProfile;if(!S.owners.includes(owner))return;pickProfile(owner);byId('side-home').click();toast(`${owner}의 내 예산 현황으로 이동했어요.`);return;}
 const stamp=e.target.closest('[data-owner-info]');if(stamp){toast('🔒 담당자 확정 예산 · '+stamp.dataset.ownerInfo);return;}
 let r=e.target.closest('[data-region]');if(r)toggleDraft(r.dataset.region);
});
byId('editor-close').addEventListener('click',closeEditor);
byId('entry-submit').addEventListener('click',addPick);
byId('entry-all').addEventListener('click',()=>{if(picked)byId('entry-amount').value=rest(REGION.get(picked).budget)});
byId('entry-half').addEventListener('click',()=>{if(picked)byId('entry-amount').value=Math.floor(rest(REGION.get(picked).budget)*.5)});
byId('open-wallet').addEventListener('click',()=>showDrawer(true));byId('drawer-close').addEventListener('click',()=>showDrawer(false));
byId('veil').addEventListener('click',()=>{showBulk(false);closeDialog();showDrawer(false)});
byId('drawer-owner').addEventListener('change',e=>switchOwner(e.target.value));
byId('account-switch').addEventListener('change',e=>switchOwner(e.target.value));
byId('add-owner').addEventListener('click',()=>openDialog('add-owner'));
byId('drawer-list').addEventListener('click',e=>{let b=e.target.closest('[data-act]');if(!b)return;const id=b.dataset.id,a=S.allocs.find(x=>x.id===id);if(!a||a.owner!==S.selectedOwner)return;if(b.dataset.act==='unlock'||b.dataset.act==='lock'){a.locked=b.dataset.act==='lock';addHistory(a.locked?'관리분 재확정':'수정 허용',`${a.owner} · ${a.label}`);persist();renderDrawer();renderPage();toast(a.locked?'내 예산을 다시 확정·잠금했어요.':'현재 담당자에게만 수정이 허용됐어요.');return;}if(b.dataset.act==='goto'){const r=REGION.get(markedId(a));showDrawer(false);goPage((r?.page||MAP.get(a.key).page)-1);editorOpen(markedId(a))}else openDialog(b.dataset.act,id)});
byId('dialog-close').addEventListener('click',closeDialog);byId('dialog-cancel').addEventListener('click',closeDialog);byId('dialog-ok').addEventListener('click',doDialog);
byId('export-json').addEventListener('click',exportJson);byId('export-csv').addEventListener('click',csv);
byId('import-json').addEventListener('click',()=>byId('file-restore').click());byId('file-restore').addEventListener('change',e=>{importJson(e.target.files?.[0]);e.target.value=''})
window.addEventListener('keydown',e=>{if(e.key==='Escape'){showBulk(false);closeDialog();showDrawer(false);closeEditor()}else if(!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!drawer&&!dialog&&!bulk&&dashboardView==='select'){if(e.key==='ArrowLeft')goPage(Math.max(0,pg-1));if(e.key==='ArrowRight')goPage(Math.min(IMAGES.length-1,pg+1))}});

byId('amount-unit').value=S.amountUnit;
byId('amount-unit').addEventListener('change',e=>{S.amountUnit=e.target.value==='백만원'?'백만원':'천원';persist();updateAmountSidebar();});
byId('open-bulk').addEventListener('click',()=>showBulk(true));
byId('clear-draft').addEventListener('click',clearDraft);
byId('bulk-close').addEventListener('click',()=>showBulk(false));
byId('bulk-cancel').addEventListener('click',()=>showBulk(false));
byId('bulk-confirm').addEventListener('click',commitBulk);
byId('bulk-list').addEventListener('input',e=>{
 if(!e.target.matches('input[data-i]'))return;
 const input=e.target, index=Number(input.dataset.i), item=bulkItems[index];
 if(!item)return;
 // Keep the caret near the same digit even when separators are added or removed.
 const caret=input.selectionStart??input.value.length;
 const digitsBefore=input.value.slice(0,caret).replace(/\D/g,'').length;
 const raw=input.value.replace(/\D/g,'').slice(0,16);
 const formatted=raw?Number(raw).toLocaleString('ko-KR') : '';
 input.value=formatted;
 let pos=0,seen=0;
 while(pos<formatted.length&&seen<digitsBefore){if(/\d/.test(formatted[pos]))seen++;pos++;}
 input.setSelectionRange(pos,pos);
 item.amount=raw?Number(raw):0;
 updateBulkProgress();
 validateBulk();
});
byId('bulk-list').addEventListener('click',e=>{
 const btn=e.target.closest('[data-remove]');if(!btn)return;
 const removed=bulkItems[Number(btn.dataset.remove)];if(!removed)return;
 const previousAmounts=new Map(bulkItems.map(item=>[item.id,item.amount]));
  // Remove every selected 산출내역 in this statistical category, not just its first row.
  setBudgetLeaves(removed.key,new Set());
  persist();renderPage();
  bulkItems=groupBulkCandidates(batchCandidates()).map(item=>
   ({...item,amount:previousAmounts.has(item.id)?previousAmounts.get(item.id):item.amount}));
 renderBulkItems();
});

// V25 — Source freshness and admin demonstration. This is a browser-local demo,
// not access control and not a replacement for the official finance system.
const SOURCE_OVERRIDE_KEY='ulju-budget-v25-execution-json-override'+DEPT_SUFFIX+(window.ULJU_DEMO_ENABLED?'-demo':'');
function isAdminOwner(){return teamFor(S.selectedOwner)?.admin===S.selectedOwner;}
function syncAdminAccess(){
 const el=byId('side-import');if(!el)return;
 const allowed=isAdminOwner();
 const role=byId('share-side-role');if(role){role.textContent=allowed?'(자료관리자)':'(담당자)';role.parentElement?.classList.toggle('role-admin',allowed);}
 // An aria-disabled button is still focusable and clickable to explain WHY access is restricted.
 // Native disabled=true would prevent the explanatory click handler from running.
 el.hidden=false;
 el.disabled=false;
 el.classList.toggle('access-locked',!allowed);
 el.setAttribute('aria-disabled',String(!allowed));
 el.setAttribute('aria-label',allowed?'집행자료 업데이트':'집행자료 업데이트 (자료관리자 전용)');
 el.title=allowed?'누적 엑셀 업데이트':'자료관리자만 이용할 수 있습니다';
 // This is UI separation in a local-only HTML demo, not protected authentication.
 if(!allowed){
  const modal=byId('ex-modal');if(modal&&!modal.hidden){modal.hidden=true;document.body.classList.remove('ex-open');}
  el.classList.remove('active');
 }
}
const padDate=(v)=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?String(v).replaceAll('-','.')+'.':String(v||'기준일 미상');
function renderSourceStatus(){
 setDashboardDate();
 document.querySelectorAll('[data-snapshot-budget]').forEach(e=>e.textContent=BUDGET_SOURCE_EDITION);
 document.querySelectorAll('[data-snapshot-execution]').forEach(e=>e.textContent=padDate(EX_SOURCE.asof));
 const budgetChoice=byId('budget-snapshot-select'), executionChoice=byId('execution-snapshot-select');
 for(const sel of [budgetChoice,byId('dash-budget-snapshot-select')]){
  if(!sel)continue;
   const visibleEditions=BUDGET_EDITIONS.map((e,i)=>({e,i})).filter(({i})=>!window.ULJU_DEMO_ENABLED||window.ULJU_DEMO_BUDGET_CURRENT||i===CURRENT_EDITION_INDEX);
   sel.innerHTML=visibleEditions.map(({e,i})=>`<option value="${i}"${i===CURRENT_EDITION_INDEX?' selected':''}>${esc(e.label)}${i===CURRENT_EDITION_INDEX?' (현재)':' · '+esc(e.savedAt||'')+' 보관'}</option>`).join('');
   sel.value=String(CURRENT_EDITION_INDEX);
   sel.title=visibleEditions.length>1?'이전 회차를 고르면 현재 예산서와 과목별 금액을 비교합니다':'불러온 예산서 회차 (새 회차를 불러오면 이전 회차가 자동 보관됩니다)';
  if(!sel.dataset.editionBound){sel.dataset.editionBound='1';sel.addEventListener('change',()=>{const i=Number(sel.value);if(i!==CURRENT_EDITION_INDEX)openEditionCompare(i);sel.value=String(CURRENT_EDITION_INDEX);});}
 }
 if(executionChoice) executionChoice.options[0].textContent=padDate(EX_SOURCE.asof);
 syncAdminAccess();

}

function openEditionCompare(index){
 const prev=BUDGET_EDITIONS[index];if(!prev)return;
 const prevMap=new Map((prev.budget||[]).map(b=>[b.key,b]));
 const myKeys=[...new Set(S.allocs.filter(a=>a.owner===S.selectedOwner).map(a=>a.key))];
 const keys=myKeys.length?myKeys:[...new Set([...prevMap.keys(),...BUDGET.map(b=>b.key)])];
 const rows=keys.map(key=>{const now=MAP.get(key),old=prevMap.get(key);const nowWon=now&&!now.stale?now.won:null,oldWon=old?old.won:null;const b=now||old||{project:key.split('@@')[0],stat:key.split('@@')[1]||'',code:key.split('@@')[1]||''};
  return {key,project:b.project,stat:String(b.stat||'').replace(/^\d{2}\s*/,''),code:b.code,oldWon,nowWon,diff:(nowWon??0)-(oldWon??0)};}).filter(r=>r.oldWon!==null||r.nowWon!==null)
  .sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff)||a.project.localeCompare(b.project,'ko'));
 const changed=rows.filter(r=>r.diff!==0).length;
 const cell=v=>v===null?'<span class="edition-none">과목 없음</span>':money(v);
 const html=`<div class="edition-compare" role="dialog" aria-modal="true" aria-label="예산서 회차 비교"><div class="edition-compare-box">
  <div class="editor-head"><div><h2>예산서 회차 비교</h2><p>${esc(prev.label)} (${esc(prev.savedAt||'')} 보관) → <b>${esc(BUDGET_SOURCE_EDITION)} (현재)</b> · ${myKeys.length?'내 관리 과목 '+rows.length+'개':'전체 과목 '+rows.length+'개'} 중 변동 ${changed}개</p></div><button type="button" class="closex" data-edition-close aria-label="닫기">×</button></div>
  <div class="edition-compare-scroll"><table class="edition-table"><thead><tr><th>사업</th><th>통계목</th><th>${esc(prev.label)}</th><th>현재</th><th>증감</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="${r.diff?'changed':''}"><td>${esc(r.project)}</td><td>${statCodeBadge(r.code,'',r.stat)} ${esc(r.stat)}</td><td>${cell(r.oldWon)}</td><td>${cell(r.nowWon)}</td><td class="${r.diff>0?'up':r.diff<0?'down':''}">${r.diff?(r.diff>0?'+':'')+money(r.diff):'—'}</td></tr>`).join('')||'<tr><td colspan="5">비교할 과목이 없습니다.</td></tr>'}
  </tbody></table></div>
  <p class="edition-compare-note">이전 회차 자료는 과목·금액만 이 브라우저에 보관됩니다(예산서 원문 화면은 현재 회차만). 담당자 배분·집행 연결·사용계획은 회차가 바뀌어도 삭제되지 않으며, 현재 예산서에 없는 과목은 <b>이전 회차 과목</b> 표시와 함께 유지됩니다.</p>
 </div></div>`;
 document.querySelectorAll('.edition-compare').forEach(e=>e.remove());
 document.body.insertAdjacentHTML('beforeend',html);
 const wrap=document.body.lastElementChild;
 wrap.addEventListener('click',e=>{if(e.target===wrap||e.target.closest('[data-edition-close]'))wrap.remove();});
 document.addEventListener('keydown',function esc_(e){if(e.key==='Escape'){wrap.remove();document.removeEventListener('keydown',esc_);}});
}
function rebuildExecutionIndexes(){
 EX_ID.clear();EX_GROUPS.clear();
 for(const r of EX_ROWS){EX_ID.set(r.i,r);if(!EX_GROUPS.has(r.k))EX_GROUPS.set(r.k,[]);EX_GROUPS.get(r.k).push(r);}
}
function validateExecutionJson(src){
 if(!src||typeof src!=='object'||!/^\d{4}-\d{2}-\d{2}$/.test(src.asof||'')||!Array.isArray(src.rows))throw Error('asof(YYYY-MM-DD)와 rows 배열이 필요합니다.');
 if(src.rows.length===0||src.rows.length>50000)throw Error('행 수는 1~50,000건 사이여야 합니다.');
 const seen=new Set();const cleaned=[];
 for(const [index,item] of src.rows.entries()){
  if(!item||typeof item!=='object'||!item.k||!MAP.has(item.k)||item.i===undefined||item.i===null||!Number.isSafeInteger(Number(item.v))||Math.abs(Number(item.v))>1e14)throw Error(`${index+1}번째 집행자료의 사업·통계목, 번호 또는 금액이 올바르지 않습니다.`);
  const i=String(item.i);if(seen.has(i))throw Error('중복된 집행자료 번호가 있습니다: '+i);seen.add(i);
  cleaned.push({...item,i,k:String(item.k),d:String(item.d||''),v:Number(item.v),a:Number.isFinite(Number(item.a))?Number(item.a):Number(item.v),dt:String(item.dt||''),paid:item.paid===true,state:String(item.state||'')});
 }
 return {asof:src.asof,rows:cleaned};
}
function useExecutionSnapshot(p,save=false,resetDecisions=true){
 const snapshot=validateExecutionJson(p);
 if(save){localStorage.setItem(SOURCE_OVERRIDE_KEY,JSON.stringify(snapshot));}
 EX_SOURCE.asof=snapshot.asof;EX_ROWS.splice(0,EX_ROWS.length,...snapshot.rows);
 // A newly imported snapshot becomes the dashboard's default reporting cutoff.
 if(save){reportAsOfDate=snapshot.asof;try{localStorage.setItem(REPORT_DATE_STORAGE_KEY,reportAsOfDate);}catch(_){}}
 rebuildExecutionIndexes();
 if(resetDecisions){S.executionShares=[];S.executionIgnored=[];}
 persist();exPage=0;exListMode='review';renderSourceStatus();renderDashboard();
}
// v3.3.57: On startup, restore the data only. Full UI rendering and saving
// must wait for initial state declarations and event wiring to complete.
// Never erase a stored expense snapshot merely because restoration/rendering failed.
try{
 const stored=window.ULJU_DEMO_ENABLED?null:localStorage.getItem(SOURCE_OVERRIDE_KEY);
 if(stored){
  const snapshot=validateExecutionJson(JSON.parse(stored));
  EX_SOURCE.asof=snapshot.asof;
  EX_ROWS.splice(0,EX_ROWS.length,...snapshot.rows);
  rebuildExecutionIndexes();
 }
}catch(e){console.warn('Stored execution snapshot could not be loaded; original storage was preserved:',e);}
renderSourceStatus();

// Keep the team chooser available even if a saved department record breaks
// the budget renderer. A view error must not prevent switching departments.
renderProfileGate();refreshCurrentTeamLabels();
try{renderPage();renderDashboard();}
catch(startError){
 console.error('울주온살림 초기 예산 화면 렌더링 실패 (저장 데이터는 유지됨):',startError);
 noticeBarMessage('예산 화면을 불러오는 중 오류가 발생했습니다. 데이터를 초기화하지 말고 콘솔 오류를 확인해 주세요.','warn');
}

// V28 extends the V27 review-first dashboard. Existing fiscal records and save keys are unchanged.
let simpleProjectName=null;
let reviewQuickExpanded=false; // v84 — collapsed by default (maximum three rows)
const reviewQuickChecked=new Set(); // v85 — temporary bulk selection, never persisted
let simpleStatKey=null;
let statLedgerMonth=null; // null = every month
let statLedgerYear=null;
let statLedgerPage=0;
const STAT_LEDGER_PAGE_SIZE=12;

// Internal follow-up only: display explicitly matched, unpaid expenses as of the report snapshot.
// Neither a missing payment date nor the recorded age constitutes a statutory overdue finding.
const STALLED_DAYS_KEY='ulju-expense-followup-days'+DEPT_SUFFIX;
let stalledExpanded=false;
let stalledDays=(()=>{
 try{const value=Number(localStorage.getItem(STALLED_DAYS_KEY));return [7,14,30,60].includes(value)?value:7;}
 catch(_){return 7;}
})();
function expenseFollowUpRows(){
 const asof=reportEffectiveDate()||EX_SOURCE.asof;
 if(!reportValidDate(asof)||dashboardSample)return {asof:'',rows:[],undated:0};
 const mineAlloc=mine();
 if(!mineAlloc.length)return {asof,rows:[],undated:0};
 // Match only this owner's explicit links, or the existing 100%-owned auto-link rule.
 const myAllocIds=new Set(mineAlloc.map(a=>a.id));
 const linkedIds=new Set(exShares().filter(sh=>myAllocIds.has(sh.allocId)&&Number(sh.amount)!==0).map(sh=>sh.row));
 const autoKeys=new Set(mineAlloc.filter(a=>exFullOwner(a.key)===a.id).map(a=>a.key));
 const rows=[],refDate=new Date(asof+'T12:00:00').getTime();
 let undated=0;
 for(const r of EX_ROWS){
  if(!linkedIds.has(r.i)&&!autoKeys.has(r.k))continue;
  if(r.paid===true||exRecordAmount(r)<=0)continue;
  const stage=executionStageInfo(r);
  if(stage.kind==='adjustment'||!['draft','progress','unknown'].includes(stage.kind))continue;
  const a=reportValidDate(String(r.propdate||''))?r.propdate:'';
  const d=reportValidDate(String(r.dt||''))?r.dt:'';
  const date=a&&d?(a>d?a:d):(d||a);
  if(!date){undated++;continue;}
  const days=Math.floor((refDate-new Date(date+'T12:00:00').getTime())/86400000);
  if(days<stalledDays)continue;
  rows.push({record:r,days,date,stage});
 }
 rows.sort((a,b)=>b.days-a.days||String(b.record.i).localeCompare(String(a.record.i)));
 return {asof,rows,undated};
}
function renderStalledExpenseAlerts(){
 const card=byId('stalled-expense-card');if(!card)return;
 const {asof,rows,undated}=expenseFollowUpRows();
 const count=byId('stalled-count'),help=byId('stalled-help'),items=byId('stalled-items'),more=byId('stalled-expand');
 byId('stalled-days').value=String(stalledDays);
 count.textContent=rows.length+'건';count.classList.toggle('is-none',!rows.length);
 help.textContent='';
 if(!rows.length){items.innerHTML='<div class="stalled-empty">점검할 지출이 없습니다.</div>';more.hidden=true;}
 else{
  const visible=stalledExpanded?rows:rows.slice(0,3);
  items.innerHTML=visible.map(({record:r,days,date,stage})=>{
   const b=MAP.get(r.k);
   const dot=stage.kind==='draft'?' is-draft':stage.kind==='unknown'?' is-unknown':'';
   const amount=exRecordAmount(r);
    const statName=String(b?.stat||'').replace(/^\s*(?:\d{3}-\d{2}|\d{2})\s*/,'').trim();
    return `<div class="review-quick-item stalled-item${Math.abs(amount)>=1e8?' large-amount':''}"><div class="rq-record-info"><div class="rq-budget">${expenseProjectLabel(b?.project||'세부사업 확인')}<span class="rq-stat">${statCodeBadge(b?.code,'rq-stat-code',statName)}<span class="stalled-stat-name">${esc(statName||'통계목 확인')}</span></span></div><b class="rq-expense-name"><span class="ex-expense-text">${esc(r.d||'적요 없음')}</span>${renderExecutionStageIndicator(r)}</b></div><span class="rq-amount stalled-money">${money(amount)}</span><span class="stalled-tail"><small class="stalled-context">발의·결의 기록일(${esc(date)})로부터</small><span class="stalled-age${days>=30?' is-long':''}">${days}일 경과</span></span></div>`;
  }).join('');
  more.hidden=rows.length<=3;more.textContent=stalledExpanded?'간단히 보기':`전체 보기 (${rows.length}건)`;more.setAttribute('aria-expanded',String(stalledExpanded));
 }
 byId('stalled-foot').textContent=`발의·결의 기록일로부터의 경과일이며 실제 처리 지연이나 법정기한 초과를 뜻하지 않습니다.${undated?' 날짜 미기재 '+undated+'건은 기간 점검에서 제외했습니다.':''} 원본 집행자료를 갱신하면 다시 판정합니다.`;
}
byId('stalled-days').addEventListener('change',e=>{
 const value=Number(e.target.value);if(![7,14,30,60].includes(value))return;
 stalledDays=value;stalledExpanded=false;
 try{localStorage.setItem(STALLED_DAYS_KEY,String(value));}catch(_){}
 renderStalledExpenseAlerts();
});
byId('stalled-expand').addEventListener('click',()=>{stalledExpanded=!stalledExpanded;renderStalledExpenseAlerts();});

function renderReviewQuick(){
 const title=byId('review-quick-title');if(!title)return;
 const pending=exProfilePendingRows(),own=mine();
 const description=byId('review-quick-description'),preview=byId('review-quick-items'),done=byId('review-quick-done'),action=byId('review-quick-open'),expand=byId('review-quick-expand');
 const titleBase='미확인 지출&nbsp;&nbsp;';
 const reviewCard=byId('review-quick');
 const fullMode=reviewCard.classList.contains('full-mode');
 reviewCard.classList.toggle('rq-zero-state',!pending.length);
 done.hidden=true;
 action.textContent=fullMode?'간단히 보기':'전체 보기';
 action.setAttribute('aria-expanded',String(fullMode));
 const bulk=byId('rq-batch-toolbar'),allCheck=byId('rq-select-all');
 bulk.hidden=true;
 expand.hidden=true; // The requested neutral completion copy replaces the old duplicate done banner.
 if(!own.length){
  title.innerHTML=titleBase+'<strong class="rq-zero">-</strong>';
  description.textContent='내 예산을 먼저 담아 주세요.';
  preview.innerHTML='';return;
 }
 if(!pending.length){
  title.innerHTML=titleBase+'<strong class="rq-zero">-</strong>';
  description.textContent='매칭 확인이 필요한 지출이 없습니다.';
  preview.innerHTML='';return;
 }
 title.innerHTML=titleBase+`<strong class="rq-pending-count">${fmt(pending.length)}건</strong>`;
  description.textContent='';
 const sorted=pending.slice().sort((a,b)=>String(b.dt||b.propdate||'').localeCompare(String(a.dt||a.propdate||''))||String(b.i).localeCompare(String(a.i)));
 const valid=new Set(sorted.map(r=>r.i));
 for(const id of reviewQuickChecked)if(!valid.has(id))reviewQuickChecked.delete(id);
 const showChecks=reviewQuickExpanded&&sorted.length>3;
 if(!showChecks)reviewQuickChecked.clear();
 const rows=showChecks?sorted:sorted.slice(0,3);
 bulk.hidden=!showChecks;
 if(showChecks){
  const count=reviewQuickChecked.size;
  byId('rq-selected-count').textContent=fmt(count)+'건 선택';
  byId('rq-batch-link').disabled=!count;
  byId('rq-batch-ignore').disabled=!count;
  allCheck.checked=count===sorted.length;
  allCheck.indeterminate=count>0&&count<sorted.length;
 }
 expand.hidden=sorted.length<=3;
 expand.setAttribute('aria-expanded',String(reviewQuickExpanded));
 expand.setAttribute('aria-label',reviewQuickExpanded?'확인할 지출 목록 접기':'확인할 지출 목록 펼치기');
 expand.querySelector('span').textContent=reviewQuickExpanded?'접기':'펼치기';
 preview.innerHTML=rows.map(r=>{
  const b=MAP.get(r.k);
  const statName=String(b?.stat||'').replace(/^\s*(?:\d{3}-\d{2}|\d{2})\s*/,'').trim();
  const checkIcon='<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 10 4 4 8-8"/></svg>';
  const xIcon='<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5 15 15M15 5 5 15"/></svg>';
  const check=showChecks?`<label class="rq-row-select" title="지출 선택"><input type="checkbox" data-rq-check="${esc(r.i)}" aria-label="${esc(r.d)} 선택" ${reviewQuickChecked.has(r.i)?'checked':''}></label>`:'';
  return `<div class="review-quick-item ${showChecks?'rq-with-check':''}${Math.abs(exRecordAmount(r))>=1e8?' large-amount':''}">${check}<div class="rq-record-info"><div class="rq-budget">${expenseProjectLabel(b?.project||'세부사업 확인')}<span class="rq-stat">${statCodeBadge(b?.code,'rq-stat-code',statName)}${esc(statName||'통계목 확인')}</span></div><b class="rq-expense-name"><span class="ex-expense-text">${esc(r.d)}</span>${renderExecutionStageIndicator(r)}</b></div><span class="rq-amount">${money(exRecordAmount(r))}</span><span class="rq-actions"><button type="button" class="rq-link" data-ex-assign="${esc(r.i)}">${checkIcon}<span>연결</span></button><button type="button" class="rq-ignore" data-ex-ignore="${esc(r.i)}" title="이 프로필의 확인 목록에서만 제외">${xIcon}<span>무시</span></button></span></div>`;
 }).join('');
}
function openReviewFromQuick(){
 if(byId('review-quick').classList.contains('full-mode')){returnToBudget();return;}
 exSetListMode(exProfilePendingRows().length?'review':'handled');
 showSimpleExecution();
}
byId('review-quick-open').addEventListener('click',openReviewFromQuick);
byId('review-quick-expand').addEventListener('click',()=>{
 reviewQuickExpanded=!reviewQuickExpanded;
 if(!reviewQuickExpanded)reviewQuickChecked.clear();
 renderReviewQuick();
});
byId('review-quick-items').addEventListener('click',exHandleRecordClick);
byId('review-quick-items').addEventListener('change',e=>{
 const checkbox=e.target.closest('[data-rq-check]');if(!checkbox)return;
 if(checkbox.checked)reviewQuickChecked.add(checkbox.dataset.rqCheck);
 else reviewQuickChecked.delete(checkbox.dataset.rqCheck);
 renderReviewQuick();
});
byId('rq-select-all').addEventListener('change',e=>{
 reviewQuickChecked.clear();
 if(e.target.checked)exProfilePendingRows().forEach(r=>reviewQuickChecked.add(r.i));
 renderReviewQuick();
});
byId('rq-batch-ignore').addEventListener('click',()=>{
 const valid=new Set(exProfilePendingRows().map(r=>r.i));
 const ids=[...reviewQuickChecked].filter(id=>valid.has(id));
 if(!reviewQuickExpanded||!ids.length)return;
 if(!confirm(`${ids.length}건을 '내 지출 아님'으로 일괄 무시할까요?\n원본 지출이나 다른 담당자의 목록은 변경되지 않습니다.`))return;
 S.executionIgnored=Array.isArray(S.executionIgnored)?S.executionIgnored:[];
 ids.forEach(id=>S.executionIgnored.push({row:id,owner:S.selectedOwner,at:now()}));
 reviewQuickChecked.clear();persist();renderDashboard();
 toast(`${ids.length}건을 내 확인 목록에서 무시했어요.`);
});
byId('rq-batch-link').addEventListener('click',()=>{
 const valid=new Set(exProfilePendingRows().map(r=>r.i));
 const ids=[...reviewQuickChecked].filter(id=>valid.has(id));
 if(!reviewQuickExpanded||!ids.length)return;
 reviewQuickChecked.clear();renderReviewQuick();
 rqStartBulkLink(ids);
});
// v89: Funding portions are read from actual resource sub-rows in the source budget.
// 국·기·균 denote national and national-fund sources; 시 city; 군 county.
// Where the PDF does not enumerate the source for a statistic, show it as unknown.
function renderFundingCard(){
 const el=byId('funding-pie'),legend=byId('funding-legend');
 if(!el||!legend)return;
 const colors=['#F2C94C','#3579D7','#AFB8C5'];
 const labels=['국비성','시비','군비'];
 const amounts=[0,0,0];
 const selected=dashboardSample?[]:mine();
 for(const a of selected){
  const allocated=Math.max(0,Number(a.amount)||0);
  if(!allocated)continue;
  const b=MAP.get(a.key),src=BUDGET_FUNDING[a.key];
  // 재원 구분이 없는 금액은 모두 군비로 간주 (표시용 계산 기준).
  if(!b||!(Number(b.won)>0)||!src){amounts[2]+=allocated;continue;}
  const fraction=allocated/Number(b.won);
  let national=Math.max(0,((src['국']||0)+(src['기']||0)+(src['균']||0))*fraction);
  let provincial=Math.max(0,(src['시']||0)*fraction);
  // 명시 재원이 배분액보다 커지는 예외에서도 합계 100%를 유지한다.
  if(national+provincial>allocated){
   const scale=allocated/(national+provincial);
   national*=scale;provincial*=scale;
  }
  amounts[0]+=national;
  amounts[1]+=provincial;
  amounts[2]+=Math.max(0,allocated-national-provincial);
 }
 const sum=amounts.reduce((n,v)=>n+v,0);
 if(!sum){
  el.style.background='#e5ebf3';
  el.setAttribute('aria-label','내 예산의 재원 비율 표시 전');
  legend.innerHTML='<span class="funding-empty">내 예산을 담으면 표시돼요.</span>';
  return;
 }
 // 소수점 없이 표시하되 반올림 오차로 세 비율의 합이 99·101%가 되지 않도록 보정.
 const exact=amounts.map(v=>100*v/sum);
 const percentages=exact.map(v=>Math.floor(v));
 let remaining=100-percentages.reduce((a,b)=>a+b,0);
 const order=exact.map((v,i)=>({i,fraction:v-Math.floor(v)})).sort((a,b)=>b.fraction-a.fraction);
 for(let k=0;k<remaining;k++)percentages[order[k%order.length].i]++;
 let cursor=0;
 const pieces=amounts.flatMap((amount,i)=>{
  if(!amount)return [];
  const start=cursor;cursor+=100*amount/sum;
  return [colors[i]+' '+start.toFixed(5)+'% '+cursor.toFixed(5)+'%'];
 });
 el.style.background='conic-gradient('+pieces.join(',')+')';
 el.setAttribute('aria-label',labels.filter((_,i)=>amounts[i]>0).map(label=>label+' '+percentages[labels.indexOf(label)]+'%').join(', '));
 legend.innerHTML=labels.flatMap((label,i)=>amounts[i]>0?['<div class="funding-fund-row"><span class="funding-fund-dot" style="background:'+colors[i]+'"></span><span class="funding-fund-name">'+label+'</span><b>'+percentages[i]+'%</b></div>']:[]).join('');
}
/* v95: Match the main funding donut's actual allocated-budget proportions per project.
   National includes 국/기/균, city includes 시, and amounts lacking a stated source
   are attributed to 군 for display, as requested in v90. No stored values change. */
function projectFundingDonut(proj){
 const colors=['#F2C94C','#3579D7','#AFB8C5'];
 const labels=['국비성','시비','군비'];
 if(dashboardSample){
  return `<span class="funding-mini-donut" role="img" aria-label="시연 자료는 재원별 비율을 표시하지 않습니다" title="시연 자료 · 재원별 비율 없음"><span class="funding-mini-donut-hole" aria-hidden="true"></span><span class="funding-mini-donut-tip">시연 자료 · 재원별 비율 없음</span></span>`;
 }
 const amounts=[0,0,0];
 for(const g of proj.groups){
  const allocated=Math.max(0,Number(g.amount)||0);
  if(!allocated)continue;
  if(proj.fundingHistorical){
   let nat=Math.max(0,Number(g.fundingNational)||0),city=Math.max(0,Number(g.fundingCity)||0);
   if(nat+city>allocated){const k=allocated/(nat+city);nat*=k;city*=k;}
   amounts[0]+=nat;amounts[1]+=city;amounts[2]+=Math.max(0,allocated-nat-city);
   continue;
  }
  const b=MAP.get(g.key),src=BUDGET_FUNDING[g.key];
  if(!b||!(Number(b.won)>0)||!src){amounts[2]+=allocated;continue;}
  const fraction=allocated/Number(b.won);
  let national=Math.max(0,((src['국']||0)+(src['기']||0)+(src['균']||0))*fraction);
  let provincial=Math.max(0,(src['시']||0)*fraction);
  if(national+provincial>allocated){const scale=allocated/(national+provincial);national*=scale;provincial*=scale;}
  amounts[0]+=national;
  amounts[1]+=provincial;
  amounts[2]+=Math.max(0,allocated-national-provincial);
 }
 const sum=amounts.reduce((a,b)=>a+b,0);
 if(!sum){
  return `<span class="funding-mini-donut" role="img" aria-label="재원별 비율 정보 없음" title="재원별 비율 정보 없음"><span class="funding-mini-donut-hole" aria-hidden="true"></span><span class="funding-mini-donut-tip">재원별 비율 정보 없음</span></span>`;
 }
 // Match the main dashboard pie's largest-remainder integer rounding to 100%.
 const exact=amounts.map(v=>100*v/sum);
 const percentages=exact.map(v=>Math.floor(v));
 const remaining=100-percentages.reduce((a,b)=>a+b,0);
 const order=exact.map((v,i)=>({i,frac:v-Math.floor(v)})).sort((a,b)=>b.frac-a.frac);
 for(let k=0;k<remaining;k++)percentages[order[k%order.length].i]++;
 let cursor=0;
 const slices=[];
 amounts.forEach((amount,i)=>{
  if(amount<=0)return;
  const start=cursor;cursor+=100*amount/sum;
  slices.push(`${colors[i]} ${start.toFixed(5)}% ${cursor.toFixed(5)}%`);
 });
 const parts=labels.flatMap((label,i)=>amounts[i]>0?[{label,pct:percentages[i],color:colors[i]}]:[]);
 const summary=parts.map(p=>`${p.label} ${p.pct}%`).join(' · ');
 const tooltip=parts.map(p=>`<span class="funding-mini-donut-tip-row"><span class="funding-mini-donut-tip-label"><i class="funding-mini-donut-tip-dot" style="background:${p.color}"></i>${p.label}</span><b class="funding-mini-donut-tip-val">${p.pct}%</b></span>`).join('');
 return `<span class="funding-mini-donut" style="background:conic-gradient(${slices.join(',')})" role="img" aria-label="재원 비율: ${summary}" title="${summary}"><span class="funding-mini-donut-hole" aria-hidden="true"></span><span class="funding-mini-donut-tip" aria-hidden="true">${tooltip}</span></span>`;
}

/* v117: share indicators reflect actual confirmed allocations of the SAME budget/statistical key. */
function sharedOwnerNames(g){
 const mineHere=(g.items||[]).some(r=>r.alloc&&r.alloc.owner===S.selectedOwner&&Number(r.alloc.amount)>0);
 if(!mineHere)return [];
 const others=[...new Set((g.others||[]).filter(a=>Number(a.amount)>0&&a.owner!==S.selectedOwner).map(a=>a.owner))];
 return others.length?[S.selectedOwner,...others]:[];
}
function sharedAvatarHTML(names){
 if(!names||names.length<2)return '';
 const label=names.join(', ')+'님과 공유중';
 return `<span class="share-sharing-avatars" title="${esc(label)}" aria-label="${esc(label)}">${names.map(name=>`<span class="share-sharing-animal" style="--v117-animal-color:${ownerColor(name)}" title="${esc(name)}님과 공유중">${esc(avatarFor(name))}</span>`).join('')}</span>`;
}
function projectSharedNames(proj){
 const others=[...new Set((proj.groups||[]).flatMap(g=>sharedOwnerNames(g).slice(1)))];
 return others.length?[S.selectedOwner,...others]:[];
}

// 공동 예산: 실제 내역 중 현재 담당자와 다른 담당자가 함께 배분받은 통계목만 표시.
// 통계목 전체 집행액은 원본 집행자료(담당자 매칭 여부와 무관)를 기준으로 한다.
// 담당자별 집행액은 기존 지출 연결/귀속 처리 결과만 사용하며, 미연결 건을 임의 배분하지 않는다.
function sharedBudgetCandidates(){
 const ownKeys=new Set(S.allocs.filter(a=>a.owner===S.selectedOwner&&Number(a.amount)>0).map(a=>a.key));
 const byKey=new Map();
 for(const a of S.allocs){
  if(!ownKeys.has(a.key)||Number(a.amount)<=0||!MAP.has(a.key))continue;
  if(!byKey.has(a.key))byKey.set(a.key,new Set());
  byKey.get(a.key).add(a.owner);
 }
 return [...byKey].filter(([,names])=>names.size>=2).map(([key])=>MAP.get(key))
  .sort((a,b)=>(a.project||'').localeCompare(b.project||'','ko')||(a.code||'').localeCompare(b.code||'','ko'));
}
function sharedBudgetWon(n){return new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0}).format(Math.round(Number(n)||0))+'원';}
const sharedExpandedStats=new Set();
function sharedBudgetPercent(n,d){return d>0?Math.max(0,n/d*100):0;}
function sharedBudgetIcon(owner){
 return `<span class="shared-budget-small-avatar" style="--member-color:${ownerColor(owner)}" title="${esc(owner)}">${esc(avatarFor(owner))}</span>`;
}
function sharedBudgetOwnerNames(b){
 const own=new Set(S.allocs.filter(a=>a.key===b.key&&Number(a.amount)>0).map(a=>a.owner));
 return S.owners.filter(owner=>own.has(owner));
}
function sharedBudgetSource(b){
 const records=exPerCategory(b.key).filter(reportRowIncluded);
 return {records,executed:records.reduce((sum,r)=>sum+exRecordAmount(r),0)};
}
// The original source is not assigned to a person unless that person linked the expense.
function sharedBudgetReviewCount(owner,b,records,shares){
 const ids=new Set(S.allocs.filter(a=>a.key===b.key&&a.owner===owner&&Number(a.amount)>0).map(a=>a.id));
 const linked=new Set(shares.filter(x=>ids.has(x.allocId)).map(x=>x.row));
 const otherLinked=exLinkedByOtherOwner(owner,shares);
 const ignored=new Set((S.executionIgnored||[]).filter(x=>x.owner===owner).map(x=>x.row));
 return records.filter(r=>!exIsAuto(r)&&exRemainingForRecord(r)>0&&!linked.has(r.i)&&!ignored.has(r.i)&&!otherLinked.has(r.i)).length;
}
// Same region/descendant selection as the individual budget's calcOwnedDetails,
// but parameterized by owner rather than the currently selected profile.
function sharedBudgetOwnedDetails(b,ownerAllocations){
 const all=Array.isArray(b.details)?b.details:[];
 if(!ownerAllocations)return all;
 const selected=new Set(),stack=[];
 for(const a of ownerAllocations){
  const region=REGION.get(markedId(a));
  if(!region||region.budget!==b.key)continue;
  if(region.type==='stat')return all;
  if(region.type==='detail')stack.push(canonDetail(region.id));
 }
 while(stack.length){
  const id=stack.pop();if(selected.has(id))continue;selected.add(id);
  for(const child of CANON_CHILDREN.get(id)||[])stack.push(child);
 }
 const indices=new Set(DETAILS.filter(r=>r.budget===b.key&&selected.has(canonDetail(r.id))).map(r=>r.didx));
 return all.filter((_,i)=>indices.has(i));
}
// Use the same white calc-phase / calc-row table as the individual statistic detail.
function sharedBudgetCalcTable(b,ownerAllocations,explicitDetails){
 const details=Array.isArray(explicitDetails)?explicitDetails:sharedBudgetOwnedDetails(b,ownerAllocations);
 if(!details.length)return '<div class="shared-budget-calc-empty">산출내역 없음</div>';
 const phases=[...new Set(details.map(d=>d.phase||'본예산'))];
 const depth={'◎':0,'○':1,'。':2,'-':3};
 const fmt=n=>new Intl.NumberFormat('ko-KR').format(Math.round((Number(n)||0)/1000))+'천원';
 return phases.map(phase=>{
  const rows=details.filter(d=>(d.phase||'본예산')===phase);
  const minDepth=Math.min(...rows.map(d=>depth[d.type]??1));
  return `${phases.length>1?`<div class="shared-budget-calc-phase-label">${esc(phase)}</div>`:''}<div class="calc-phase">${rows.map(d=>`<div class="calc-row d${Math.max(0,(depth[d.type]??1)-minDepth)}"><span class="calc-mark">${esc(d.type||'')}</span><span class="calc-name">${esc(d.name||'')}</span>${d.calc?`<span class="calc-calc">${esc(d.calc)}</span>`:''}<b class="calc-amt">${fmt(d.won)}</b></div>`).join('')}</div>`;
 }).join('');
}
function sharedBudgetValue(b,amount,ownerAllocations,ariaLabel){
 return `<div class="shared-budget-budget-cell" tabindex="0" role="button" aria-label="${esc(ariaLabel)} 산출내역" aria-expanded="false" data-shared-calc>
   <strong class="shared-budget-budget-amount">${sharedBudgetWon(amount)}</strong><span class="shared-budget-info" aria-hidden="true">ⓘ</span>
   <div class="shared-budget-calc-popup" role="tooltip">${sharedBudgetCalcTable(b,ownerAllocations)}</div>
  </div>`;
}
// v3.3.50: 미배분 ⓘ uses the SAME original calc rows as an owner's ⓘ.
// Omit rows already selected by ANY owner (including descendants and revision aliases).
// A flat/stat-level allocation has no source-line identity; never fabricate a remainder list.
function sharedBudgetUnallocatedValue(b,total,allocated,allocations){
 const unallocated=Math.max(0,total-allocated);
 const hasUndifferentiatedAllocation=allocations.some(a=>{
   const region=REGION.get(markedId(a));
   return !region||region.budget!==b.key||region.type==='stat';
 });
 let calcRows='';
 if(hasUndifferentiatedAllocation){
   calcRows='<div class="shared-budget-calc-empty">통계목 단위로 배분된 금액이 있어, 미선택 산출내역을 항목별로 특정할 수 없습니다.</div>';
 }else{
   const selected=new Set(sharedBudgetOwnedDetails(b,allocations));
   const unselected=(Array.isArray(b.details)?b.details:[]).filter(d=>!selected.has(d));
   calcRows=unselected.length?sharedBudgetCalcTable(b,[],unselected):'<div class="shared-budget-calc-empty">미선택 산출내역이 없습니다.</div>';
 }
 return `<div class="shared-budget-budget-cell" tabindex="0" role="button" aria-label="미배분액 ${esc(sharedBudgetWon(unallocated))} 미선택 산출내역" aria-expanded="false" data-shared-calc>
   <strong class="shared-budget-budget-amount">${sharedBudgetWon(unallocated)}</strong><span class="shared-budget-info" aria-hidden="true">ⓘ</span>
   <div class="shared-budget-calc-popup shared-budget-unallocated-popup" role="tooltip">${calcRows}</div>
  </div>`;
}
function sharedBudgetProgress(rate,overall=false,color=''){
 const shown=Math.min(100,Math.max(0,rate));
 const orange=color.toLowerCase()==='#e18a61';
 return `<span class="shared-budget-bar-percent${(overall||shown>=50)?' on-dark':''}${overall?'':' is-owner'}${orange?' on-orange':''}">${rate.toFixed(1)}%</span>`;
}
function sharedBudgetStatDetail(b){
 const allocations=S.allocs.filter(a=>a.key===b.key&&Number(a.amount)>0);
 const owners=sharedBudgetOwnerNames(b);
 const total=Math.max(0,Number(b.won)||0);
 const allocated=allocations.reduce((n,a)=>n+Math.max(0,Number(a.amount)||0),0);
 const unallocated=Math.max(0,total-allocated);
 const {records}=sharedBudgetSource(b);
 const shares=exShares();
 return `<div class="shared-budget-card">
    ${owners.map(owner=>{
      const ownAlloc=allocations.filter(a=>a.owner===owner);
      const ownBudget=ownAlloc.reduce((sum,a)=>sum+Math.max(0,Number(a.amount)||0),0);
      const ownSpend=ownAlloc.reduce((sum,a)=>{const r=exSpentForAllocation(a.id);return sum+r.paid+r.pending;},0);
      const width=Math.min(100,sharedBudgetPercent(ownBudget,total));
      const ratio=sharedBudgetPercent(ownSpend,ownBudget);
      const pendingCount=sharedBudgetReviewCount(owner,b,records,shares);
      const status=pendingCount?`매칭 확인 필요 ${pendingCount}건`:!records.length?'원본 지출 없음':ownSpend===0?'집행 0원 · 검토 완료':'매칭 검토 완료';
      const statusKind=pendingCount?'review':!records.length?'none':'clear';
      return `<div class="shared-budget-row">
       <div class="shared-budget-avatar" style="--member-color:${ownerColor(owner)}" title="${esc(owner)}">${esc(avatarFor(owner))}</div>
       <div class="shared-budget-person" title="${esc(owner)}"><span class="shared-budget-person-name">${esc(owner)}</span></div>
       <div class="shared-budget-review-cell"><i class="shared-budget-review-light ${statusKind}" aria-label="${esc(status)}" title="${esc(status)}"></i></div>
       <div class="shared-budget-track shared-budget-owner-track" role="progressbar" aria-valuenow="${Math.min(100,ratio).toFixed(1)}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(owner)} 집행률 ${ratio.toFixed(1)}% · 집행액 ${sharedBudgetWon(ownSpend)}"><div class="shared-budget-owner-allocation" style="width:${width.toFixed(2)}%;--member-color:${ownerColor(owner)}"><span class="shared-budget-owner-spent" style="width:${Math.min(100,ratio).toFixed(2)}%"></span>${sharedBudgetProgress(ratio,false,ownerColor(owner))}</div><span class="shared-budget-spend-tooltip" role="tooltip">집행액 ${sharedBudgetWon(ownSpend)}</span></div>
       ${sharedBudgetValue(b,ownBudget,ownAlloc,owner+' 배분예산')}
      </div>`;
    }).join('')}
    ${unallocated>0?`<div class="shared-budget-row shared-budget-unallocated"><div class="shared-budget-avatar shared-budget-unallocated-avatar" aria-hidden="true">미</div><div class="shared-budget-person">미배분</div><span class="shared-budget-review-cell" aria-hidden="true"></span><div class="shared-budget-track"><div class="shared-budget-unallocated-fill" style="width:${Math.min(100,sharedBudgetPercent(unallocated,total)).toFixed(2)}%"></div></div>${sharedBudgetUnallocatedValue(b,total,allocated,allocations)}</div>`:''}
  </div>`;
}
function renderSharedBudgetView(){
 const panel=byId('shared-budget-content'),count=byId('shared-budget-count');
 if(!panel||!count)return;
 const candidates=sharedBudgetCandidates();
 count.textContent=`공동 통계목 ${candidates.length}개`;
 if(!candidates.length){panel.innerHTML='<div class="shared-budget-empty">함께 관리하는 통계목이 없습니다.</div>';return;}
 panel.innerHTML=candidates.map((b,i)=>{
  const open=sharedExpandedStats.has(b.key),source=sharedBudgetSource(b);
  const total=Math.max(0,Number(b.won)||0),pct=sharedBudgetPercent(source.executed,total),clamped=Math.min(100,pct);
  const owners=sharedBudgetOwnerNames(b),statId=`shared-stat-${i}`;
  const statName=String(b.stat||'').replace(/^\d+\s*/,'');
  return `<section class="shared-budget-stat-section">
    <div class="shared-budget-stat-heading">
      <button type="button" class="shared-budget-stat-toggle" data-shared-stat="${esc(b.key)}" aria-expanded="${open}" aria-controls="${statId}">
        <span class="shared-budget-stat-main"><span class="shared-budget-project-name">${esc(b.project||'')}</span>
          <span class="shared-budget-stat-line">${statCodeBadge(b.code,'simple-project-stat-badge',statName)}<span class="shared-budget-stat-name">${esc(statName)}</span><span class="shared-budget-small-avatars">${owners.map(sharedBudgetIcon).join('')}</span></span>
        </span>
        <span class="shared-budget-stat-preview" role="progressbar" aria-valuenow="${clamped.toFixed(1)}" aria-valuemin="0" aria-valuemax="100" aria-label="통계목 전체 집행률 ${pct.toFixed(1)}% · 집행액 ${sharedBudgetWon(source.executed)}"><span class="shared-budget-preview-fill" style="width:${clamped.toFixed(2)}%"></span>${sharedBudgetProgress(pct,true)}<span class="shared-budget-spend-tooltip" role="tooltip">집행액 ${sharedBudgetWon(source.executed)}</span></span>
        <span class="shared-budget-chevron" aria-hidden="true"><svg viewBox="0 0 20 20" focusable="false"><path d="${open?'M4 12l6-6 6 6':'M4 8l6 6 6-6'}"/></svg></span>
      </button>
      ${sharedBudgetValue(b,total,null,'통계목 전체 예산')}
    </div>
    <div id="${statId}" class="shared-budget-stat-body" ${open?'':'hidden'}>${open?sharedBudgetStatDetail(b):''}</div>
  </section>`;
 }).join('');
}
/* v3.3.52: Shared-only accordion with guarded animation. The profile picker,
   data initialization and other navigation/event handlers are kept from v3.3.50. */
function animateSharedSectionSafely(body, opening, content){
 if(!body)return;
 try{
   if(body._uljuExpand){
     body._uljuExpand.onfinish=null;
     body._uljuExpand.cancel();
     body._uljuExpand=null;
   }
   const start=body.hidden?0:body.getBoundingClientRect().height;
   if(opening){body.innerHTML=content;body.hidden=false;}
   const end=opening?body.scrollHeight:0;
   const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   if(reduce||typeof body.animate!=='function'){
     if(!opening){body.hidden=true;body.innerHTML='';}
     body.style.removeProperty('height');body.style.removeProperty('overflow');
     return;
   }
   body.style.overflow='hidden';
   const a=body.animate([
      {height:start+'px',opacity:opening?.4:1},
      {height:end+'px',opacity:opening?1:.4}
   ],{duration:500,easing:'cubic-bezier(.22,.61,.36,1)'});
   body._uljuExpand=a;
   a.onfinish=()=>{
     if(body._uljuExpand!==a)return;
     body._uljuExpand=null;
     body.style.removeProperty('height');body.style.removeProperty('overflow');
     if(!opening){body.hidden=true;body.innerHTML='';}
   };
 }catch(err){
   console.warn('공동예산 펼침 효과 생략:',err);
   body._uljuExpand=null;
   body.style.removeProperty('height');body.style.removeProperty('overflow');
   if(opening){body.innerHTML=content;body.hidden=false;}
   else {body.hidden=true;body.innerHTML='';}
 }
}
function toggleSharedBudgetSection(event){
 const calc=event.target.closest('[data-shared-calc]');
 if(calc){
   const opened=!calc.classList.contains('is-open');
   byId('shared-budget-content').querySelectorAll('[data-shared-calc].is-open').forEach(el=>{el.classList.remove('is-open');el.setAttribute('aria-expanded','false');});
   calc.classList.toggle('is-open',opened);calc.setAttribute('aria-expanded',String(opened));
   return;
 }
 const btn=event.target.closest('button[data-shared-stat]');
 if(!btn)return;
 const key=btn.dataset.sharedStat;
 const body=byId(btn.getAttribute('aria-controls'));
 if(!body)return;
 const opening=!sharedExpandedStats.has(key);
 if(opening)sharedExpandedStats.add(key);else sharedExpandedStats.delete(key);
 btn.setAttribute('aria-expanded',String(opening));
 const arrow=btn.querySelector('.shared-budget-chevron path');
 if(arrow)arrow.setAttribute('d',opening?'M4 12l6-6 6 6':'M4 8l6 6 6-6');
 const b=MAP.get(key);
 animateSharedSectionSafely(body,opening,b?sharedBudgetStatDetail(b):'');
}
function renderSimpleDashboard(){
 if(budgetSubview==='shared')renderSharedBudgetView();
 if(budgetSubview==='brief')window.renderDepartmentBrief?.();
 renderReviewQuick();
 renderStalledExpenseAlerts();
 const root=byId('simple-overview');if(!root)return;
 const rows=viewDashboardRows();
 const groups=groupDashboardByProject(rows);
 const total=rows.reduce((n,r)=>n+r.amount,0);
 const spent=rows.reduce((n,r)=>n+r.spent,0);
  const allConnected=dashboardSample||(rows.length>0&&reportPendingRows().length===0);
 const hasAny=rows.some(r=>r.hasSpending)||allConnected;
  const moneyFmt=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0}).format(Math.round((n||0)/1000))+'천원';
  setDashboardDate();
  byId('simple-total').textContent=moneyFmt(total);
 renderFundingCard();
 byId('simple-rate').textContent=total>0&&hasAny?(100*spent/total).toFixed(1)+'%':'—';
 byId('simple-balance').textContent=allConnected?moneyFmt(total-spent):'—';
 byId('simple-rate-caption').textContent='';
 byId('simple-balance-caption').textContent=dashboardSample?'가상 참고 잔액':allConnected?(reportAsOfDate?'기준일 대상 검토 완료':'검토 완료'):'미확인 지출 연결 후 확인';
 byId('simple-rate-mark').hidden=allConnected||!rows.length;
 byId('simple-bar').style.width=total>0&&hasAny?Math.min(100,Math.max(0,100*spent/total))+'%':'0%';
 
 const box=byId('simple-projects');
 box.innerHTML=groups.length?groups.map((proj,i)=>{
  // v93: each statistical code appears only once, in the same 19-code palette as the bulk-confirm modal.
  const uniqueStats=[...new Map(proj.groups.map(g=>[String(g.code||'—').trim(),g])).values()];
  const badges=uniqueStats.map(g=>statCodeBadge(g.code,'simple-project-stat-badge',g.statName)).join('');
  const projectShare=sharedAvatarHTML(projectSharedNames(proj));
  const rate=proj.amount>0&&Number.isFinite(proj.spent)?Math.max(0,proj.spent/proj.amount*100):0;
  const rateText=rate.toFixed(1);
  const rateWidth=Math.min(100,rate);
  const rateInk=rateWidth>=50?'#FFFFFF':'#183E72';
  const head=`<button type="button" class="simple-project" data-simple-project="${i}" aria-label="${esc(proj.name)} 예산 상세 보기"><span class="simple-project-main"><span class="simple-project-title">${esc(proj.name)}${projectShare}</span><span class="simple-project-code">${badges}</span></span><span class="simple-project-right">${projectFundingDonut(proj)}<span class="simple-project-sum"><span class="simple-project-budget-amount">${moneyFmt(proj.amount)}</span><span class="simple-project-progress-row"><span class="simple-project-progress" role="progressbar" aria-label="집행률 ${rateText}%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rateWidth.toFixed(1)}"><span class="simple-project-progress-fill" style="width:${rateWidth}%"></span><span class="simple-project-progress-value" style="color:${rateInk}">${rateText}%</span></span></span></span><span class="simple-project-chevron" aria-hidden="true">›</span></span></button>`;
  if(!simpleBudgetEditMode)return head;
  const projectCanRemove=proj.groups.some(g=>g.items.some(item=>item.alloc?.owner===S.selectedOwner));
  const projectMinus=projectCanRemove?`<button type="button" class="simple-remove-minus" data-simple-remove-project="${i}" aria-label="${esc(proj.name)} 세부사업 전체 담기 해제" title="이 세부사업의 내 예산 전체 해제">−</button>`:'';
  const subrows=proj.groups.map((g,j)=>{
   const removable=g.items.some(item=>item.alloc?.owner===S.selectedOwner);
   const minus=removable?`<button type="button" class="simple-remove-minus" data-simple-remove-project="${i}" data-simple-remove-stat="${j}" aria-label="${esc(g.code+' '+g.statName)} 통계목 담기 해제" title="이 통계목만 담기 해제">−</button>`:'<span class="simple-remove-placeholder" aria-hidden="true"></span>';
   return `<div class="simple-stat-removal-row">${minus}<span class="simple-stat-removal-name"><span class="simple-stat-removal-label">${statCodeBadge(g.code,'',g.statName)}<strong>${esc(g.statName)}</strong></span><small>내 관리 항목 ${g.items.length}개</small></span><strong class="simple-stat-removal-money">${moneyFmt(g.amount)}</strong></div>`;
  }).join('');
  return `<div class="simple-project-edit-group"><div class="simple-project-edit-head">${projectMinus}${head}</div><div class="simple-stat-removal-list">${subrows}</div></div>`;
 }).join(''):`<div class="simple-empty"><strong>아직 담은 예산이 없어요.</strong>예산서에서 내 담당 예산을 선택해 주세요.<br><button type="button" data-simple-picker>예산 선택·변경</button></div>`;
 // Update an open detail after allocation, team, or snapshot changes, while retaining drilldown.
 if(!byId('simple-modal').hidden&&simpleProjectName){
  const current=groups.find(p=>p.name===simpleProjectName);
  if(current)fillSimpleDetail(current);else closeSimpleDetail();
 }
}
// A paid transaction contributes exactly the same share as the existing dashboard does.
// Manual spendingEntries are retained by the app but intentionally not double-counted.
// v112: Table sorting follows the selected statistic and fiscal year (pagination resets on change).
let statLedgerSortKey='date';
let statLedgerSortDir='desc';
function sortStatRows(rows){
 const sign=statLedgerSortDir==='asc'?1:-1;
 return [...rows].sort((a,b)=>{
  const cmp=statLedgerSortKey==='amount'?(Number(a.amount)||0)-(Number(b.amount)||0):String(a.date||'').localeCompare(String(b.date||''));
  return sign*cmp || String(a.id||'').localeCompare(String(b.id||''));
 });
}
function sortHeading(key,label){
 const arrow=dir=>`<button type="button" data-stat-sort="${key}" data-stat-direction="${dir}" aria-label="${label} ${dir==='asc'?'오름차순':'내림차순'}" aria-pressed="${statLedgerSortKey===key&&statLedgerSortDir===dir}">${dir==='asc'?'▲':'▼'}</button>`;
 return `<span class="sort-head ${key==='amount'?'is-money':''}"><span>${label}</span><span class="sort-arrows" role="group" aria-label="${label} 정렬">${arrow('asc')}${arrow('desc')}</span></span>`;
}
function statLedgerRows(g){
 if(g.isDemo)return [];
 const allocs=g.items.map(row=>row.alloc).filter(Boolean);
  return exPerCategory(g.key).filter(reportRowIncluded).map(r=>{
   let amount=0;
  for(const allocation of allocs)amount+=exRecordSharesForAllocation(r,allocation);
  if(!amount)return null;
   return {id:r.i,date:reportRowDate(r),desc:r.d||'(적요 없음)',amount,paid:!!r.paid};
 }).filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date)||String(b.id).localeCompare(String(a.id)));
}
function statYearOf(date){const m=/^(\d{4})-(\d{2})-\d{2}$/.exec(date||'');return m&&Number(m[2])>=1&&Number(m[2])<=12?Number(m[1]):null;}
function statMonthOf(date){return statYearOf(date)?Number(date.slice(5,7)):null;}
function statCompactAmount(n){
 if(n===0)return '0';
 const sign=n<0?'−':'',v=Math.abs(n);
 if(v>=100000000)return sign+(v/100000000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';
 if(v>=10000)return sign+(v/10000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'만';
 return sign+fmt(v);
}
// v106 — SVG line graph + accessible monthly point buttons (same chart for all fiscal years).
function monthLineChart(monthly,year,kind){
 const values=monthly.map(v=>Number(v)||0),min=Math.min(0,...values),max=Math.max(0,...values);
 const span=Math.max(1,max-min),w=720,x0=35,x1=685,top=23,bottom=155;
 const xs=values.map((_,i)=>x0+(x1-x0)*i/11);
 const ys=values.map(v=>bottom-(v-min)/span*(bottom-top));
 const zeroY=bottom-(0-min)/span*(bottom-top);
 const fixed=n=>Number(n).toFixed(2);
 const points=xs.map((x,i)=>fixed(x)+','+fixed(ys[i])).join(' ');
 const grid=[0,.25,.5,.75,1].map(t=>{
  const y=top+(bottom-top)*t;
  return `<line x1="${x0}" y1="${fixed(y)}" x2="${x1}" y2="${fixed(y)}" stroke="#DCE7F3" stroke-width="1" ${t===1?'':'stroke-dasharray="4 6"'}/>`;
 }).join('');
 const path=`<polyline points="${points}" fill="none" stroke="#2F70B9" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const dots=values.map((amount,i)=>{
  const month=i+1,active=statLedgerMonth===month;
  const edge=i===0?' edge-start':i===11?' edge-end':'';
  const tenThousands=(amount/10000).toLocaleString('ko-KR',{maximumFractionDigits:Math.abs(amount)<1000?4:2})+'만원';
  return `<button type="button" class="chart-line-dot${active?' active':''}${edge}" data-stat-month="${month}" aria-pressed="${active}" aria-label="${year}년 ${month}월 ${kind} ${esc(money(amount))}${active?' · 다시 누르면 전체 월 표시':' · 누르면 해당 월 내역 표시'}" style="left:${fixed(xs[i]/w*100)}%;top:${fixed(ys[i]/180*100)}%"><span class="chart-line-dot-core"></span>${amount!==0?`<span class="ui-line-value" aria-hidden="true">${esc(tenThousands)}</span>`:''}<span class="chart-line-tooltip">${amount===0?'—':esc(money(amount))}</span></button>`;
 }).join('');
 const labels=values.map((_,i)=>`<span style="left:${fixed(xs[i]/w*100)}%">${i+1}월</span>`).join('');
 return `<div class="stat-chart chart-line-chart" role="group" aria-label="${year}년 월별 ${kind} 꺾은선 그래프. 점을 선택하면 해당 월, 다시 누르면 전체 기간을 조회합니다."><div class="chart-line-stage"><svg xmlns="http://www.w3.org/2000/svg" width="720" height="180" viewBox="0 0 720 180" preserveAspectRatio="none" aria-hidden="true"><g>${grid}<line x1="${x0}" y1="${fixed(zeroY)}" x2="${x1}" y2="${fixed(zeroY)}" stroke="#9BB4D3" stroke-width="1.3" stroke-dasharray="5 4"/>${path}</g></svg>${dots}</div><div class="chart-line-month-labels" aria-hidden="true">${labels}</div></div>`;
}
function fillSimpleStatDetail(project,g){
 const entries=statLedgerRows(g);
 const yearFromSnapshot=Number(String(EX_SOURCE.asof||'').slice(0,4));
  const chosenYear=reportAsOfDate?Number(reportAsOfDate.slice(0,4)):yearFromSnapshot;
  const years=[...new Set(entries.map(r=>statYearOf(r.date)).filter(Boolean).concat(Number.isInteger(chosenYear)&&chosenYear>1900?[chosenYear]:[]))].sort((a,b)=>b-a);
 if(!years.length)years.push(new Date().getFullYear());
 if(!years.includes(statLedgerYear))statLedgerYear=years[0];
 const expenseEntries=entries;
  const unreviewed=g.isDemo?0:reportPendingRows().filter(r=>r.k===g.key).length;
 const balance=g.amount-g.spent,rate=g.amount>0?100*g.spent/g.amount:0;
 byId('simple-modal-eyebrow').textContent='';
 byId('simple-modal').classList.add('stat-detail');
 byId('simple-modal-title').innerHTML=`<button type="button" class="stat-title-back" data-stat-back aria-label="${esc(project.name)}의 통계목 목록으로 돌아가기" title="통계목 목록으로"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="27" height="27" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M15 19 8 12l7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`+statCodeBadge(g.code,'',g.statName)+' <span class="share-stat-name-with-avatars">'+esc(g.statName)+sharedAvatarHTML(sharedOwnerNames(g))+'</span>';
 const action=byId('simple-execution-from-modal');
 action.textContent=g.isDemo?'시연 예시':unreviewed?'이 통계목의 미확인 지출 연결':'이 통계목 집행내역 확인';
 action.disabled=!!g.isDemo;
 action.title=g.isDemo?'시연 예시는 실제 결의자료가 없습니다.':'';
 const monthly=Array.from({length:12},()=>0);
 for(const r of expenseEntries){if(statYearOf(r.date)===statLedgerYear)monthly[statMonthOf(r.date)-1]+=r.amount;}

 const shown=sortStatRows(entries.filter(r=>statYearOf(r.date)===statLedgerYear&&(statLedgerMonth===null||statMonthOf(r.date)===statLedgerMonth)));
 const shownTotal=shown.reduce((a,r)=>a+r.amount,0);
 const pages=Math.max(1,Math.ceil(shown.length/STAT_LEDGER_PAGE_SIZE));
 statLedgerPage=Math.min(Math.max(0,statLedgerPage),pages-1);
 const items=shown.slice(statLedgerPage*STAT_LEDGER_PAGE_SIZE,(statLedgerPage+1)*STAT_LEDGER_PAGE_SIZE);
 const percentage=g.amount>0?Math.max(0,Math.min(100,rate)):0;
 const monthChart=monthLineChart(monthly,statLedgerYear,'지출액');
 byId('simple-modal-body').innerHTML=`
 
   <div class="stat-report-panel"><div class="stat-fiscal-choice"><label for="stat-year">조회연도</label><select id="stat-year" data-project-stat-year aria-label="조회연도">${[2026,2025,2024].map(y=>`<option value="${y}" ${statLedgerYear===y?"selected":""}>${y}년</option>`).join("")}</select></div><div class="stat-report-controls"><label for="stat-report-date">집행 조회 기준일</label><input id="stat-report-date" data-report-asof-input type="date" value="${esc(reportAsOfDate||'')}" aria-label="통계목 집행 조회 기준일"><button type="button" class="report-apply" data-report-asof-apply>조회</button><button type="button" data-report-asof-reset>전체 기간</button></div>${reportWarningText()?`<p class="report-date-warning">${esc(reportWarningText())}</p>`:''}</div>
  <div class="stat-kpis stat-kpis-grid" aria-label="통계목 예산·집행·잔액·집행률">
   <div class="stat-kpi"><span>현재 내 관리 예산</span><strong>${esc(money(g.amount))}</strong></div>
   <div class="stat-kpi stat-spent"><span>지출액</span><strong>${esc(money(g.spent))}</strong></div>
   <div class="stat-kpi"><span>참고 잔액</span><strong>${esc(money(balance))}</strong></div>
   <div class="stat-kpi stat-rate"><span>참고 집행률</span><strong>${rate.toFixed(1)}%</strong><div class="stat-progress" role="progressbar" aria-label="참고 집행률 ${rate.toFixed(1)}%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentage.toFixed(1)}"><span style="width:${percentage.toFixed(1)}%"></span></div></div>
  </div>
 ${unreviewed?`<p class="stat-attention">⚠ 이 통계목에 연결 확인이 필요한 지출 ${fmt(unreviewed)}건이 있어요. 아래 집행액과 잔액은 아직 달라질 수 있습니다.</p>`:''}

  <p class="stat-note">${g.isDemo?'시연 수치는 날짜별 원본 결의자료가 없어 월별 및 건별 내역을 표시하지 않습니다.':'자료에 기록된 결의 날짜를 조회 기준으로 사용합니다(실제 이체·지급일과 다를 수 있음). 선택 기준일 이후 지출은 모든 합계와 그래프에서 제외합니다. 과거 예산 배분 변경은 재구성하지 않으므로 잔액·집행률은 현재 관리 예산을 분모로 한 참고값이며 공식 회계잔액과 다를 수 있습니다.'}</p>
 <section class="stat-section" aria-label="월별 지출 그래프">
  <div class="stat-section-head"><h3>월별 지출현황</h3><label class="ui-month-year-label" for="ui-month-year-current">회계연도 <select id="ui-month-year-current" class="ui-month-year" data-project-stat-year aria-label="월별 지출현황 회계연도">${[2026,2025,2024].map(y=>`<option value="${y}" ${statLedgerYear===y?'selected':''}>${y}년</option>`).join('')}</select></label></div>
  <p class="stat-section-sub">각 월의 점을 누르면 해당 월의 내역을 조회합니다. 선택한 점을 다시 누르면 전체 월 내역을 표시합니다.</p>
  ${monthChart}
 </section>
 <section class="stat-section" aria-label="건별 지출 내역">
  <div class="stat-section-head"><h3>건별 집행내역</h3><div class="ui-stat-header-actions"><span class="stat-month-summary">${statLedgerYear}년${statLedgerMonth===null?' 전체':' '+statLedgerMonth+'월'} · ${fmt(shown.length)}건</span></div></div>
  <div class="stat-ledger"><div class="stat-ledger-heading">${sortHeading('date','자료상 날짜')}<span>지출 적요</span>${sortHeading('amount','지출금액')}</div>
  ${items.length?items.map(r=>`<div class="stat-ledger-item ${r.paid?'':'unpaid'}${Math.abs(Number(r.amount)||0)>=1e8?' large-amount':''}"><span class="stat-ledger-date">${esc(r.date||'미기재')}</span><span class="stat-ledger-description"><span class="ex-expense-text">${esc(r.desc)}</span>${renderExecutionStageIndicator(EX_ID.get(r.id))}</span><span class="stat-ledger-money">${esc(money(r.amount))}</span></div>`).join(''):'<div class="stat-ledger-empty">선택한 기간에 내 예산에 반영된 지출이 없습니다.<br>미확인 지출이 있다면 아래에서 예산에 연결해 주세요.</div>'}
  </div>
  ${shown.length>STAT_LEDGER_PAGE_SIZE?`<div class="stat-ledger-pager"><button type="button" data-stat-page="prev" ${statLedgerPage===0?'disabled':''}>이전</button><span>${statLedgerPage+1} / ${pages}쪽</span><button type="button" data-stat-page="next" ${statLedgerPage>=pages-1?'disabled':''}>다음</button></div>`:''}
 </section>`;
}
function fillSimpleDetail(project){
 const groups=project.groups;
 if(simpleStatKey!==null){const target=groups.find(g=>g.key===simpleStatKey);if(target){fillSimpleStatDetail(project,target);return;}simpleStatKey=null;}
  const projectKeys=new Set(groups.map(g=>g.key));
  const allConnected=dashboardSample||(groups.length>0&&!reportPendingRows().some(r=>projectKeys.has(r.k)));
  const anyConnected=groups.some(g=>g.hasSpending)||allConnected;
 const spent=groups.reduce((n,g)=>n+g.spent,0);
 const fmtMoney=n=>money(n);
 byId('simple-modal-eyebrow').textContent='세부사업 예산현황';
 byId('simple-modal').classList.remove('stat-detail');
 byId('simple-modal-title').innerHTML=esc(project.name)+sharedAvatarHTML(projectSharedNames(project));
 byId('simple-execution-from-modal').textContent='집행내역 연결하기';
 byId('simple-execution-from-modal').disabled=dashboardSample;
  byId('simple-modal-body').innerHTML=`<div class="stat-report-panel"><div class="stat-report-controls"><span class="v372-date-pair"><label for="stat-report-date">집행 조회 기준일</label><input id="stat-report-date" data-report-asof-input type="date" value="${esc(reportAsOfDate||'')}" aria-label="세부사업 집행 조회 기준일"></span><span class="v372-action-pair"><button type="button" class="report-apply" data-report-asof-apply>조회</button><button type="button" data-report-asof-reset>전체 기간</button></span></div><p class="stat-report-description"><span class="report-date-strong">${reportAsOfDate?esc(reportLabel(reportAsOfDate))+'까지 누적':'전체 기간'}</span> · 집행액은 해당 날짜까지, 예산은 현재 관리 예산 기준입니다.</p>${reportWarningText()?`<p class="report-date-warning">${esc(reportWarningText())}</p>`:''}</div><div class="simple-detail-summary"><div class="simple-detail-card"><span>내 예산</span><strong>${fmtMoney(project.amount)}</strong></div><div class="simple-detail-card"><span>집행액</span><strong>${anyConnected?fmtMoney(spent):'—'}</strong></div><div class="simple-detail-card"><span>집행잔액</span><strong>${allConnected?fmtMoney(project.amount-spent):'—'}</strong></div></div><p class="simple-detail-note">${dashboardSample?'가상 시연 수치입니다.':allConnected?'조회자료 지출액 기준 · 공식 잔액은 별도 확인':anyConnected?'일부 지출은 담당자 확인이 필요합니다.':'아직 연결된 집행내역이 없거나 담당자별 귀속 확인이 필요합니다.'} · 통계목을 누르면 월별·건별 집행 내역을 확인할 수 있어요.</p><div class="simple-detail-list">${groups.map(g=>{
   const connected=dashboardSample||!reportPendingRows().some(r=>r.k===g.key);
  const names=g.items.map(r=>r.label).filter(Boolean);
  const differentOwners=g.others||[];
  const otherNames=[...new Set(differentOwners.map(a=>a.owner))];
  const rate=g.amount>0&&Number.isFinite(g.spent)?Math.max(0,g.spent/g.amount*100):0;
  const progress=Math.min(100,rate), rateText=rate.toFixed(1);
  const rateInk=progress>=50?'#FFFFFF':'#183E72';
  return `<button type="button" class="simple-stat-select stat-row" data-simple-stat="${esc(g.key)}" aria-label="${esc(g.code+' '+g.statName)} 월별·건별 지출 상세"><span class="stat-label"><span class="simple-detail-item-title">${statCodeBadge(g.code,'simple-detail-code',g.statName)}<span>${esc(g.statName)}</span>${isStaleKey(g.key)?'<span class="stale-badge" title="현재 예산서에 없는 과목 · 이전 회차 기준으로 유지">이전 회차 과목</span>':''}${sharedAvatarHTML(sharedOwnerNames(g))}</span></span><span class="stat-metrics">${projectFundingDonut({groups:[g]})}<span class="stat-budget-stack"><span class="simple-detail-item-value">${money(g.amount)}</span><span class="stat-progress-line"><span class="simple-project-progress" role="progressbar" aria-label="집행률 ${rateText}%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.toFixed(1)}"><span class="simple-project-progress-fill" style="width:${progress}%"></span><span class="simple-project-progress-value" style="color:${rateInk}">${rateText}%</span></span></span></span></span><span class="simple-stat-chevron" aria-hidden="true">›</span></button>`;
 }).join('')}</div>`;
}
function openSimpleDetail(index){
 const groups=groupDashboardByProject(viewDashboardRows());
 const project=groups[index];if(!project)return;
 simpleProjectName=project.name;simpleStatKey=null;statLedgerMonth=null;statLedgerYear=null;statLedgerPage=0;
 fillSimpleDetail(project);
 byId('simple-modal').hidden=false;
 byId('simple-close').focus();
}
function closeSimpleDetail(){byId('simple-modal').hidden=true;simpleProjectName=null;simpleStatKey=null;statLedgerMonth=null;statLedgerYear=null;statLedgerPage=0;}
function rerenderSimpleOpenDetail(){
 if(!simpleProjectName)return;
 const project=groupDashboardByProject(viewDashboardRows()).find(p=>p.name===simpleProjectName);
 if(!project){closeSimpleDetail();return;}
 fillSimpleDetail(project);
}
function showSimpleExecution(){
 const key=!dashboardSample?simpleStatKey:null;
 closeSimpleDetail();if(dashboardView!=='home'||budgetSubview==='brief')setMainView('home');
 byId('dashboard-home').classList.remove('show-execution');
 byId('review-quick').classList.add('full-mode');
 byId('side-execution').classList.remove('active');
 byId('side-home').classList.add('active');
 if(key){exSetListMode(exProfilePendingRows().some(r=>r.k===key)?'review':'handled');}
 renderExecutionPanel();
 if(key&&exBudgetRelevant().has(key)){byId('ex-budget-filter').value=key;exPage=0;renderExecutionPanel();}
 renderReviewQuick();
}
// v70 — edit inside the existing project rows; no extra management panel.
let simpleBudgetEditMode=false;
// v3.3.59: Animate only the inline budget-removal rows; preserve existing markup and removal handlers.
let simpleBudgetEditAnimating=false;
byId('simple-budget-gear').addEventListener('click',async()=>{
 if(simpleBudgetEditAnimating)return;
 const gear=byId('simple-budget-gear');
 const box=byId('simple-projects');
 const opening=!simpleBudgetEditMode;
 const animateOK=typeof Element.prototype.animate==='function' &&
   !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const applyGear=()=>{
  gear.setAttribute('aria-pressed',String(simpleBudgetEditMode));
  gear.setAttribute('aria-expanded',String(simpleBudgetEditMode));
  gear.title=simpleBudgetEditMode?'예산 해제 모드 끄기':'예산 해제 모드 켜기';
 };
 if(!animateOK || !box.querySelector(opening?'.simple-project':'.simple-project-edit-group')){
  simpleBudgetEditMode=opening;applyGear();renderSimpleDashboard();return;
 }
 simpleBudgetEditAnimating=true;
 gear.disabled=true;
 const duration=460;
 const motion={duration,easing:'cubic-bezier(.22, 1, .36, 1)',fill:'forwards'};
 const effects=[];
 const run=(el,frames,options=motion)=>{
  if(el)effects.push(el.animate(frames,options));
 };
 const prepareList=(list)=>{
  const cs=getComputedStyle(list);
  const height=list.getBoundingClientRect().height;
  const paddingBottom=cs.paddingBottom;
  const borderTopWidth=cs.borderTopWidth;
  list.style.boxSizing='border-box';
  list.style.overflow='hidden';
  list.style.height=height+'px';
  return {height,paddingBottom,borderTopWidth};
 };
 const done=()=>{
  // Existing dashboard render keeps budget state, row handlers, and totals authoritative.
  simpleBudgetEditMode=opening;
  applyGear();
  renderSimpleDashboard();
 };
 try{
  if(opening){
   // Measure the original title position to make it glide right into space for the minus button.
   const from=[...box.querySelectorAll(':scope > .simple-project')].map(el=>el.getBoundingClientRect().left);
   simpleBudgetEditMode=true;applyGear();renderSimpleDashboard();
   const groups=[...box.querySelectorAll(':scope > .simple-project-edit-group')];
   for(const [index,group] of groups.entries()){
    const list=group.querySelector('.simple-stat-removal-list');
    const row=group.querySelector('.simple-project-edit-head .simple-project');
    const minus=group.querySelector('.simple-project-edit-head > .simple-remove-minus');
    if(list){
     const m=prepareList(list);
     list.style.height='0px';list.style.paddingBottom='0px';list.style.borderTopWidth='0px';
     run(list,[{height:'0px',paddingBottom:'0px',borderTopWidth:'0px',opacity:0},
       {height:m.height+'px',paddingBottom:m.paddingBottom,borderTopWidth:m.borderTopWidth,opacity:1}]);
    }
    const dx=(from[index]??row?.getBoundingClientRect().left??0)-(row?.getBoundingClientRect().left??0);
    run(row,[{transform:`translateX(${dx}px)`},{transform:'translateX(0px)'}]);
    run(minus,[{opacity:0,transform:'translateX(-14px) scale(.68)'},
      {opacity:1,transform:'translateX(0px) scale(1)'}]);
   }
  }else{
   // Keep the editing DOM alive while the nested rows fold up; rerender only after closing.
   const groups=[...box.querySelectorAll(':scope > .simple-project-edit-group')];
   for(const group of groups){
    const list=group.querySelector('.simple-stat-removal-list');
    const row=group.querySelector('.simple-project-edit-head .simple-project');
    const minus=group.querySelector('.simple-project-edit-head > .simple-remove-minus');
    if(list){
     const m=prepareList(list);
     run(list,[{height:m.height+'px',paddingBottom:m.paddingBottom,borderTopWidth:m.borderTopWidth,opacity:1},
       {height:'0px',paddingBottom:'0px',borderTopWidth:'0px',opacity:0}]);
    }
    const minusStyle=minus?getComputedStyle(minus):null;
    const dx=minus?-(minus.getBoundingClientRect().width+
      parseFloat(minusStyle.marginLeft||0)+parseFloat(minusStyle.marginRight||0)):0;
    run(row,[{transform:'translateX(0px)'},{transform:`translateX(${dx}px)`}]);
    run(minus,[{opacity:1,transform:'translateX(0px) scale(1)'},
      {opacity:0,transform:'translateX(-14px) scale(.68)'}]);
   }
  }
  await Promise.all(effects.map(effect=>effect.finished.catch(()=>null)));
  done();
 }catch(error){
  // Animation failures must never prevent the existing budget-edit mode from working.
  done();
 }finally{
  gear.disabled=false;
  simpleBudgetEditAnimating=false;
 }
});
function simpleRemoveOwnBudget(projectIndex,statIndex){
 if(!simpleBudgetEditMode)return;
 const projects=groupDashboardByProject(viewDashboardRows());
 const project=projects[projectIndex];
 if(!project)return;
 const g=statIndex===null?null:project.groups[statIndex];
 if(statIndex!==null&&!g)return;
 const chosen=g?[g]:project.groups;
 const ids=new Set(chosen.flatMap(group=>group.items.map(item=>item.alloc?.id).filter(Boolean)));
 const owned=S.allocs.filter(a=>a.owner===S.selectedOwner&&ids.has(a.id));
 if(!owned.length){toast('해제할 내 예산 항목이 없어요.');return;}
 // Immediate removal affects only the current owner's allocations. Underlying source budgets stay intact.
 const total=owned.reduce((sum,a)=>sum+a.amount,0);
 const label=g?`${project.name} · ${g.code} ${g.statName}`:project.name;
 S.allocs=S.allocs.filter(a=>!(a.owner===S.selectedOwner&&ids.has(a.id)));
 addHistory('담기 해제',`${label} · ${owned.length}개 · ${money(total)}`);
 persist();
 renderPage();
 toast(`${g?'통계목':'세부사업'} 내 예산 ${owned.length}건을 해제했어요.`);
}

byId('simple-projects').addEventListener('click',e=>{
 const minus=e.target.closest('[data-simple-remove-project]');
 if(minus){
  const projectIndex=Number(minus.dataset.simpleRemoveProject);
  const statIndex=minus.hasAttribute('data-simple-remove-stat')?Number(minus.dataset.simpleRemoveStat):null;
  simpleRemoveOwnBudget(projectIndex,statIndex);
  return;
 }
 const pick=e.target.closest('[data-simple-picker]');if(pick){setMainView('select');return;}
 const row=e.target.closest('[data-simple-project]');if(row)openSimpleDetail(Number(row.dataset.simpleProject));
});
byId('simple-modal').addEventListener('click',e=>{
 const stat=e.target.closest('[data-simple-stat]');
 if(stat){simpleStatKey=stat.dataset.simpleStat;statLedgerMonth=null;statLedgerPage=0;rerenderSimpleOpenDetail();byId('simple-modal').querySelector('.simple-dialog').scrollTop=0;return;}
 if(e.target.closest('[data-stat-back]')){simpleStatKey=null;statLedgerMonth=null;statLedgerPage=0;rerenderSimpleOpenDetail();byId('simple-modal').querySelector('.simple-dialog').scrollTop=0;return;}
 const month=e.target.closest('[data-stat-month]');
 if(month){const chosen=month.dataset.statMonth==='all'?null:Number(month.dataset.statMonth);statLedgerMonth=(statLedgerMonth===chosen)?null:chosen;statLedgerPage=0;rerenderSimpleOpenDetail();return;}
 const sort=e.target.closest('[data-stat-sort]');
 if(sort){
  const key=sort.dataset.statSort;
  if(key==='date'||key==='amount'){
   const requested=sort.dataset.statDirection;
    if(requested==='asc'||requested==='desc'){
      statLedgerSortKey=key;statLedgerSortDir=requested;
    }else if(statLedgerSortKey===key){statLedgerSortDir=statLedgerSortDir==='asc'?'desc':'asc';}
    else {statLedgerSortKey=key;statLedgerSortDir='desc';}
   statLedgerPage=0;rerenderSimpleOpenDetail();
  }
  return;
 }
 const page=e.target.closest('[data-stat-page]');
  if(page){statLedgerPage=Math.max(0,statLedgerPage+(page.dataset.statPage==='next'?1:-1));rerenderSimpleOpenDetail();return;}
  if(e.target.closest('[data-report-asof-apply]')){reportSetDate(byId('stat-report-date').value);return;}
  if(e.target.closest('[data-report-asof-reset]')){reportSetDate('');return;}
 });
 byId('simple-modal-body').addEventListener('change',e=>{
  if(e.target.matches('[data-stat-year]')){statLedgerYear=Number(e.target.value);statLedgerPage=0;rerenderSimpleOpenDetail();}
  if(e.target.matches('[data-report-asof-input]'))reportSetDate(e.target.value);
 });
 byId('report-date').addEventListener('change',commitReportDate);
byId('report-date').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}});
byId('report-date-calendar').addEventListener('change',e=>{if(e.target.value){reportSetDate(e.target.value);setDashboardDate();}});

byId('simple-close').addEventListener('click',closeSimpleDetail);
byId('simple-dismiss').addEventListener('click',closeSimpleDetail);
byId('simple-modal').addEventListener('click',e=>{if(e.target.closest('[data-simple-close]'))closeSimpleDetail();});
byId('simple-execution-from-modal').addEventListener('click',showSimpleExecution);
byId('side-execution').addEventListener('click',showSimpleExecution); // preserved for legacy references; no visible nav entry
function returnToBudget(){
 byId('review-quick').classList.remove('full-mode');
 reviewQuickChecked.clear();exFullChecked.clear();
 byId('dashboard-home').classList.remove('show-execution');
 byId('side-execution').classList.remove('active');
 byId('side-home').classList.add('active');
 renderReviewQuick();
}
byId('nav-back-to-budget').addEventListener('click',returnToBudget);
byId('side-home').addEventListener('click',()=>{returnToBudget();window.scrollTo({top:0,behavior:'instant'});});
byId('side-highlight').addEventListener('click',()=>{
 byId('dashboard-home').classList.remove('show-execution');
 byId('review-quick').classList.remove('full-mode');
 byId('side-execution').classList.remove('active');
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!byId('simple-modal').hidden){closeSimpleDetail();}});
// Preserve the dashboard renderer and wrap it so the simplified presentation stays in sync.

// ===================================================================
// 확장 지점 (hook)
// 기능 모듈(집행내역 연동, 과년도 비교, 사용계획, 집행기준 가이드, 메모 …)이
// 기본 화면 함수의 앞/뒤에 할 일을 등록한다. 등록 순서대로 실행된다.
// - before(name, fn)       : 기본 동작 전에 실행
// - after(name, fn)        : 기본 동작 후 실행. fn(결과, ...인자) 가 값을 돌려주면 결과를 그 값으로 바꿈
// - around(name, fn)       : fn(기본함수, ...인자) 형태로 감싸서 조건에 따라 기본 동작을 건너뛸 수 있음
// 과거 버전에서는 같은 함수를 16번 덮어써서 실행 순서가 파일 위치에 묶여 있었다.
// ===================================================================
const HOOKS = new Map();
function hookable(name){
 const base = window[name];
 if (typeof base !== 'function') throw new Error('hookable: ' + name + ' 없음');
 const h = { before: [], after: [], around: [] };
 HOOKS.set(name, h);
 window[name] = function(...args){
  for (const fn of h.before) fn.apply(this, args);
  let core = base;
  for (const wrap of h.around) { const inner = core; core = (...a) => wrap(inner, ...a); }
  let result = core.apply(this, args);
  for (const fn of h.after) { const r = fn.call(this, result, ...args); if (r !== undefined) result = r; }
  return result;
 };
}
function before(name, fn){ HOOKS.get(name).before.push(fn); }
function after(name, fn){ HOOKS.get(name).after.push(fn); }
function around(name, fn){ HOOKS.get(name).around.push(fn); }
['renderDashboard','renderSimpleDashboard','fillSimpleDetail','fillSimpleStatDetail','setMainView','pickProfile','renderExecutionPanel','exRecordActions'].forEach(hookable);

// 대시보드를 그릴 때 '내 예산별 현황' 카드도 함께 그린다.
after('renderDashboard',()=>{renderSimpleDashboard();});
renderSimpleDashboard();


// V30 onboarding guide: concise on-screen copy + animated tutorial modal.
const GUIDE_STORAGE_KEY='ulju-wallet-guide-v30';
const GUIDE_AUTO_KEY='ulju-wallet-guide-v30-auto';
let guideIndex=0,guidePendingAuto=true;
const GUIDE_SPEECH=[
 '꾸러미 곰: 지금은 화면의 글을 다 읽지 않아도 괜찮아요. 필요한 설명은 여기서 짧게 알려드릴게요.',
 '안내 여우: 예산서는 고르고 담기만 기억하세요. 긴 안내 대신 버튼 이름을 중심으로 따라오면 됩니다.',
 '도우미 펭귄: 미확인 지출은 연결하거나 무시하면 끝! 자동 반영된 건은 따로 안 보여도 됩니다.',
 '꾸러미 곰: 제출용 자료가 필요하면 기준일을 선택하고 통계목 상세에서 월별·건별 내역을 확인하세요.'
];
function guideSeen(){try{return localStorage.getItem(GUIDE_STORAGE_KEY)==='seen';}catch(_){return false;}}
function guideAutoDisabled(){try{return localStorage.getItem(GUIDE_AUTO_KEY)==='off';}catch(_){return false;}}
function guideRemember(){try{localStorage.setItem(GUIDE_STORAGE_KEY,'seen');if(byId('guide-hide-auto')?.checked)localStorage.setItem(GUIDE_AUTO_KEY,'off');}catch(_){}}
function guideSlides(){return [...document.querySelectorAll('[data-guide-slide]')];}
function guideSetStep(next){const slides=guideSlides();guideIndex=Math.max(0,Math.min(slides.length-1,next));slides.forEach((el,i)=>el.classList.toggle('active',i===guideIndex));const dots=[...byId('guide-dots').children];dots.forEach((el,i)=>el.classList.toggle('active',i===guideIndex));byId('guide-progress-bar').style.width=((guideIndex+1)/slides.length*100).toFixed(0)+'%';byId('guide-prev').disabled=guideIndex===0;byId('guide-next').textContent=guideIndex===slides.length-1?'시작하기':'다음';byId('guide-speech').innerHTML='<b>'+GUIDE_SPEECH[guideIndex].split(':')[0]+':</b>'+GUIDE_SPEECH[guideIndex].split(':').slice(1).join(':');}
function openGuide(step=0){guideIndex=step;guideSetStep(guideIndex);if(byId('guide-hide-auto'))byId('guide-hide-auto').checked=guideAutoDisabled();byId('guide-modal').classList.add('show');document.body.style.overflow='hidden';}
function closeGuide(){guideRemember();byId('guide-modal').classList.remove('show');document.body.style.overflow='';}
function maybeAutoOpenGuide(force=false){if(document.getElementById('ex-modal')&&!document.getElementById('ex-modal').hidden)return;if(!guidePendingAuto&&!force)return; if(byId('guide-modal').classList.contains('show'))return; if(byId('profile-gate')?.classList.contains('show')&&!force)return; if(force || (!guideSeen() && !guideAutoDisabled())){guidePendingAuto=false;setTimeout(()=>openGuide(0),180);} }
byId('open-guide-top').addEventListener('click',()=>openGuide(0));
byId('guide-fab').addEventListener('click',()=>openGuide(0));
byId('guide-close').addEventListener('click',closeGuide);
byId('guide-skip').addEventListener('click',closeGuide);
byId('guide-prev').addEventListener('click',()=>guideSetStep(guideIndex-1));
byId('guide-next').addEventListener('click',()=>{const slides=guideSlides();if(guideIndex>=slides.length-1){closeGuide();return;}guideSetStep(guideIndex+1);});
byId('guide-modal').addEventListener('click',e=>{if(e.target.id==='guide-modal')closeGuide();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&byId('guide-modal').classList.contains('show'))closeGuide();});
// 프로필을 고르면 잠시 뒤 튜토리얼을 자동으로 띄울지 판단한다.
after('pickProfile',()=>{setTimeout(()=>maybeAutoOpenGuide(),260);});
after('setMainView',(_r,view)=>{if(view==='home')setTimeout(()=>maybeAutoOpenGuide(),120);});
setTimeout(()=>maybeAutoOpenGuide(),700);

byId('find-input').addEventListener('input',()=>{
 clearTimeout(findTimer);
 findTimer=setTimeout(findApply,180);
});
byId('find-input').addEventListener('keydown',e=>{
 if(e.key==='Enter'){
  e.preventDefault();
  if(findNormalize(e.currentTarget.value)!==findQuery)findApply();
  else findStep(e.shiftKey?-1:1);
 }else if(e.key==='Escape'){
  e.currentTarget.blur();
 }
});
byId('find-prev').addEventListener('click',()=>findStep(-1));
byId('find-next').addEventListener('click',()=>findStep(1));
byId('find-submit').addEventListener('click',()=>{
  const button=byId('find-submit');
  const term=findNormalize(byId('find-input').value);
  if(term!==findQuery)findApply();
  if(!findHits.length)return;
  if(button.dataset.lastQuery===term)findStep(1);
  else{button.dataset.lastQuery=term;findFocus();}
});
document.addEventListener('keydown',e=>{
 // Reserve Ctrl+F / Cmd+F for this viewer only, not on the dashboard or in dialogs.
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f' &&
   dashboardView==='select' && !byId('profile-gate').classList.contains('show') &&
   !byId('guide-modal').classList.contains('show') && !drawer && !dialog && !bulk){
  e.preventDefault();byId('find-input').focus();byId('find-input').select();
 }
});
findStatus();



// ===== 상단 안내 띠 · 버전 표시 · 시연 데이터 =====
const NOTICE_HIDDEN_KEY='ulju-wallet-notice-hidden';
// Keep the on/off state in memory as well, so a local HTML file still works if
// the browser blocks localStorage. Persist the choice when storage is available.
let noticeHidden=false;
try{noticeHidden=localStorage.getItem(NOTICE_HIDDEN_KEY)==='1'}catch(_){}
function noticeBarMessage(text,kind){const el=byId('app-notice-extra');if(!el)return;el.textContent=text||'';el.className='app-notice-extra'+(text?' '+(kind||'info'):'');}
function renderNoticeBar(){
 const bar=byId('app-notice-bar');if(!bar)return;
 bar.hidden=noticeHidden;
 document.body.classList.toggle('has-notice-bar',!noticeHidden);
 const topDismiss=byId('app-notice-dismiss');
 if(topDismiss)topDismiss.hidden=!isAdminOwner() || noticeHidden;
 const toggle=byId('app-notice-restore');
 if(toggle){
   const nextAction=noticeHidden?'켜기':'끄기';
   toggle.textContent='안내 띠 '+nextAction;
   toggle.title='상단 안내 띠 '+nextAction;
   toggle.setAttribute('aria-label','안내 띠 '+nextAction);
   toggle.setAttribute('aria-pressed',String(!noticeHidden));
   toggle.classList.toggle('notice-is-off',noticeHidden);
 }
 const v=byId('app-version');if(v)v.textContent='v'+APP_VERSION;
}
function setNoticeHidden(hidden){
 noticeHidden=Boolean(hidden);
 try{
   if(noticeHidden)localStorage.setItem(NOTICE_HIDDEN_KEY,'1');
   else localStorage.removeItem(NOTICE_HIDDEN_KEY);
 }catch(_){}
 renderNoticeBar();
}
byId('app-notice-dismiss')?.addEventListener('click',()=>{
 if(!isAdminOwner())return;
 setNoticeHidden(true);
 toast('안내 띠를 껐어요. 우리 팀 예산함에서 다시 켤 수 있습니다.');
});
byId('app-notice-restore')?.addEventListener('click',()=>{
 setNoticeHidden(!noticeHidden);
 toast(noticeHidden?'안내 띠를 껐어요.':'안내 띠를 켰어요.');
});
after('pickProfile',()=>{renderNoticeBar();backupReminderCheck();});
renderNoticeBar();backupReminderCheck();
