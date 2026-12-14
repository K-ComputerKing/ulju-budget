
(function(){
'use strict';
const root=byId('department-brief');
let cutoff='';
const moneyShort=n=>{n=Number(n)||0;const sign=n<0?'−':'',v=Math.abs(n),f=x=>x.toLocaleString('ko-KR');if(v<10000)return sign+f(v)+'원';const m=Math.round(v/10000),e=Math.floor(m/10000),r=m%10000;return sign+(e?f(e)+'억'+(r?' '+f(r)+'만원':'원'):f(r)+'만원');};
const pct=(n,d)=>d>0?(100*n/d).toFixed(1)+'%':'—';
const clamp=(n,d)=>d>0?Math.max(0,Math.min(100,100*n/d)):0;
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const num=x=>Number.isFinite(Number(x))?Number(x):0;
const display=n=>`<span title="${esc(sharedBudgetWon(n))}">${moneyShort(n)}</span>`;
const bar=(n,d)=>`<span class="brief-track" role="img" aria-label="집행률 ${pct(n,d)}"><i style="width:${clamp(n,d)}%"></i></span>`;
const teamAmounts=(n,d)=>`<span class="brief-team-meta"><span>집행 <b title="${esc(sharedBudgetWon(n))}">${moneyShort(n)}</b></span><span><span aria-hidden="true">/</span> 배분 <b title="${esc(sharedBudgetWon(d))}">${moneyShort(d)}</b></span></span>`;
const teamRate=(n,d)=>`<span class="brief-exec-rate">${pct(n,d)}</span>${bar(n,d)}`;
function chart(months,total,date){
 const last=Number(date.slice(5,7))||12, cumulative=[];let running=0;
 for(let i=0;i<last;i++){running+=months[i];cumulative.push(total?running/total*100:0);}
 const min=Math.min(0,...cumulative),max=Math.max(100,...cumulative),span=max-min||100;
 const X=i=>42+i*39,Y=v=>255.5-(v-min)/span*210;
 const grid=[0,25,50,75,100].filter(v=>v>=min&&v<=max).map(v=>`<line x1="42" y1="${Y(v)}" x2="471" y2="${Y(v)}" stroke="#e4ebf3" stroke-dasharray="3 3"/><text x="34" y="${Y(v)+3}" text-anchor="end">${v}%</text>`).join('');
 const path=cumulative.map((v,i)=>`${i?'L':'M'}${X(i)} ${Y(v)}`).join(' ');
 return `<svg class="brief-chart" viewBox="0 0 495 315" role="img" aria-label="월별 누적 집행률, ${last}월까지 ${pct(running,total)}">${grid}${cumulative.length?`<path d="${path} L${X(last-1)} ${Y(0)} L${X(0)} ${Y(0)}Z" fill="#e7f1fc"/><path d="${path}" stroke="#367bc2" stroke-width="2.7" fill="none" stroke-linejoin="round"/>`:''}${cumulative.map((v,i)=>`<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="#367bc2"><title>${i+1}월 누적 ${v.toFixed(1)}%</title></circle>`).join('')}${Array.from({length:12},(_,i)=>`<text x="${X(i)}" y="289" text-anchor="middle">${i+1}월</text>`).join('')}${cumulative.map((v,i)=>[2,5,8,last-1].includes(i)?`<text class="chartvalue" data-month="${i+1}" x="${X(i)}" y="${Math.max(12,Y(v)-9)}" text-anchor="middle">${total>0?v.toFixed(1)+'%':'—'}</text>`:'').join('')}</svg>`;
}
// Department briefing: read-only question generator, no network or invented policy reasons.
let historyChoice='',qaItems=[];
const signed=n=>(n>0?'+':'')+moneyShort(n);
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const norm=s=>String(s??'').replace(/\s+/g,'').replace(/[‐‑–—]/g,'-');
function canon(name){const v=norm(name);if(v==='방역소독'||v==='빈대방제대책비')return '방역소독';if(v.startsWith('코로나19예방접종실시'))return '코로나19 예방접종 실시';if(v.startsWith('생물테러초동대응요원교육및훈련지원'))return '생물테러초동대응요원 교육 및 훈련지원';return String(name||'');}
const projectKey=name=>norm(canon(name));
function historyData(){try{return JSON.parse(byId('historical-data').textContent)||{};}catch(_){return {};}}
function baselineBudget(){if(window.ULJU_DEMO_ENABLED){if(!window.ULJU_DEMO_BUDGET_CURRENT)return null;try{return JSON.parse(byId('demo-initial-health').textContent).budget;}catch(_){return null;}}return BUDGET_EDITIONS.find(e=>e.title!==EDITION_TITLE&&/본예산/.test(e.label||e.title||''))?.budget||null;}
function aggregate(items,key,name,amount){const m=new Map();for(const x of items||[]){const k=key(x);if(!k)continue;const a=m.get(k)||{key:k,name:name(x),amount:0,items:[]};a.amount+=num(amount(x));a.items.push(x);m.set(k,a);}return m;}
function difference(old,now){return [...new Set([...old.keys(),...now.keys()])].map(key=>({key,name:now.get(key)?.name||old.get(key)?.name||key,old:old.get(key)?.amount||0,now:now.get(key)?.amount||0,oldItems:old.get(key)?.items||[],nowItems:now.get(key)?.items||[]})).filter(x=>x.old!==x.now).map(x=>({...x,delta:x.now-x.old})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.name.localeCompare(b.name,'ko'));}
function topBoth(changes,n=3){return [...changes.filter(x=>x.delta>0).slice(0,n),...changes.filter(x=>x.delta<0).slice(0,n)];}
function evidenceRows(b,limit=4){const detail=(b.details||[]).filter(d=>d.calc&&d.won!==null&&d.won!==undefined);const ordered=detail.slice().reverse().sort((a,c)=>Number(c.phase!=='본예산')-Number(a.phase!=='본예산')||Math.abs(num(c.won))-Math.abs(num(a.won)));const seen=new Set();return ordered.filter(d=>{const k=norm(d.name)+'|'+d.phase+'|'+d.calc;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,limit).map(d=>[b.project+' / '+b.stat,d.name+' ('+(d.phase||'회차 미확인')+')',d.calc,moneyShort(num(d.won)),`2026 예산서 ${d.page||b.page||'미확인'}쪽`]);}
function amountRows(changes){return changes.map(x=>[x.name,moneyShort(x.old),moneyShort(x.now),signed(x.delta)]);}
function deltaText(x,oldLabel){return `${x.name}의 예산은 ${oldLabel} ${moneyShort(x.old)}에서 현재 ${moneyShort(x.now)}으로 ${moneyShort(Math.abs(x.delta))} ${x.delta>0?'증가':'감소'}했습니다.`;}
function statChangesForProject(x,priorStats,fromSupplement=false){const old=fromSupplement?x.oldItems:priorStats.filter(b=>projectKey(b.canonical||b.project)===x.key);const now=x.nowItems;const key=b=>String(b.code||norm(b.stat||b.name));return difference(aggregate(old,key,b=>b.code+' '+(b.stat||b.name||''),b=>fromSupplement?b.won:b.amount),aggregate(now,key,b=>b.code+' '+b.stat,b=>b.won));}
// Parse only explicit multiplication formulas; never execute source strings.
const qaExact=n=>{const a=Math.abs(n),sign=n<0?'−':'';return a%10000===0?moneyShort(n):sign+a.toLocaleString('ko-KR')+'원';};
const qaSigned=n=>(n>0?'+':'')+qaExact(n);
const qaFormulaText=s=>String(s||'').replace(/^\s*경정\s*/,'').trim().replace(/\s*[*×]\s*/g,' × ');
function qaParse(calc){
 const raw=String(calc||'').replace(/^\s*경정\s*/,'').replace(/\s/g,'');if(!raw)return null;
 const pieces=raw.split(/[*×]/),factors=[];
 for(const p of pieces){const m=p.match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(원|명|회|건|대|개|개월|월|일|시간|통|장|부|세트|식|종|병|상자|박스|ℓ|L|kg|g|%|인|매|포|팩|정|권|개소|곳|년)?$/);if(!m)return null;const value=Number(m[1].replace(/,/g,'')),unit=m[2]||'';if(!Number.isFinite(value))return null;factors.push({value,unit});}
 if(factors.filter(f=>f.unit==='원').length!==1||factors[0].unit!=='원')return null;
 const product=factors.reduce((v,f)=>v*f.value/(f.unit==='%'?100:1),1);return Number.isFinite(product)&&Math.abs(product)<=Number.MAX_SAFE_INTEGER?{factors,product}:null;
}
function qaFormula(d){const p=qaParse(d.calc);return p&&Math.abs(p.product-num(d.won))<0.00001?p:null;}
function qaPhase(d){return /본예산/.test(d.phase||'')?0:Number((d.phase||'').match(/추경\s*(\d+)회/)?.[1]||99);}
// Use only leaf rows, with parent path and phase. Duplicate identities in one phase are ambiguous.
function qaLeaves(b){const out=[],stack=[];let phase=null;const ds=b?.details||[];const depth=d=>({'◎':0,'○':1,'。':2,'-':3}[d.type]??null);
 for(let i=0;i<ds.length;i++){const d=ds[i],lev=depth(d);if(d.phase!==phase){stack.length=0;phase=d.phase;}if(lev===null){stack.length=0;continue;}stack.length=Math.min(stack.length,lev);const path=[...stack.filter(Boolean),norm(d.name)].join('|');stack[lev]=norm(d.name);
 const next=ds[i+1],child=next&&next.phase===d.phase&&depth(next)!==null&&depth(next)>lev;
 if(!child&&d.calc&&d.won!==null&&d.won!==undefined)out.push({...d,identity:lev+'|'+path,level:lev});}
 return out;
}
function qaLatest(b){const groups=new Map();for(const d of qaLeaves(b)){const a=groups.get(d.identity)||[];a.push(d);groups.set(d.identity,a);}
 const unique=[];for(const a of groups.values()){const phases=new Map();for(const d of a){const v=phases.get(d.phase)||[];v.push(d);phases.set(d.phase,v);}if([...phases.values()].some(v=>v.length!==1))continue;const sorted=a.slice().sort((x,y)=>qaPhase(x)-qaPhase(y)||a.indexOf(x)-a.indexOf(y));if(sorted.length>1&&sorted.some((d,i)=>i>0&&qaPhase(d)===qaPhase(sorted[i-1])))continue;unique.push(sorted.at(-1));}return unique;
}
function qaRef(b,d){return `${d.phase||'회차 미확인'} ${d.page||b.page||'?'}쪽`;}
function qaCurrentEvidence(items,limit=2){return items.flatMap(b=>qaLatest(b).filter(d=>qaFormula(d)).map(d=>({b,d,p:qaFormula(d)}))).sort((a,b)=>Number(b.p.factors.length>1)-Number(a.p.factors.length>1)||Math.abs(num(b.d.won))-Math.abs(num(a.d.won))).slice(0,limit);}
function qaCurrentLine({b,d,p}){const f=p.factors,subject=`${b.project}의 ${d.name.replace(/\s+/g,' ')} 산출액`;return f.length>1?`${subject}은 산식 ${qaFormulaText(d.calc)}에 따라 산정한 ${qaExact(num(d.won))}입니다.`:`${subject}은 ${qaExact(num(d.won))}입니다.`;}
function qaFactorChange(a,b){const x=qaFormula(a),y=qaFormula(b);if(!x||!y||x.factors.length!==y.factors.length||x.factors.some((f,i)=>f.unit!==y.factors[i].unit))return null;
 const f=x.factors,g=y.factors,changed=f.map((v,i)=>v.value!==g[i].value?i:-1).filter(i=>i>=0);if(!changed.length)return null;
 const fmt=t=>t.value.toLocaleString('ko-KR')+t.unit;
 const labels={원:f.length===1?'기재액':'산정단가',명:'산정인원',인:'산정인원',회:'횟수',건:'건수',월:'개월 수',개월:'개월 수',일:'일수',시간:'시간', '%':'적용률'};
 let desc=changed.map(i=>`${labels[f[i].unit]||'산정수량('+ (f[i].unit||'배율') +')'} ${fmt(f[i])} → ${fmt(g[i])}`).join(', ');
 if(changed.length===1&&f.length>1){desc+=' · '+f.filter((_,i)=>i!==changed[0]).map(fmt).join(' × ')+' 유지';}
 // The changed-factor product is valid only for a single varying factor.
 let deltaFormula='';if(changed.length===1&&f.length>1){const i=changed[0],diff=Math.abs(g[i].value-f[i].value);deltaFormula=f.map((v,j)=>j===i?diff.toLocaleString('ko-KR')+v.unit:fmt(v)).join(' × ');}
 return {desc,deltaFormula,multi:f.length>1};
}
function qaStatAnalysis(old,b){if(!old||!b)return null;const oldLeaves=qaLatest(old),nowLeaves=qaLatest(b),om=new Map(oldLeaves.map(d=>[d.identity,d])),nm=new Map(nowLeaves.map(d=>[d.identity,d]));const changes=[];
 // Require unambiguous paths, two verified formulas and a revised row. A missing row is not automatically a cut.
 for(const [k,d] of nm){const a=om.get(k);if(!a||qaPhase(d)<=0||num(d.won)===num(a.won))continue;const f=qaFactorChange(a,d);if(!f)continue;changes.push({a,d,...f,delta:num(d.won)-num(a.won)});}
 changes.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));const delta=num(b.won)-num(old.won);if(!changes.length||!delta)return null;
 // Only use one direction for full attribution if the explicitly matched leaf deltas exactly reconcile.
 const explained=sum(changes,c=>c.delta);return {old,b,changes,delta,explained,exact:explained===delta,structured:changes.some(c=>c.multi)};
}
function qaAnalysisText(an){const {old,b,changes,delta}=an;const lines=[`${b.project}의 ${b.stat} 예산은 당초 ${qaExact(old.won)}에서 현재 ${qaExact(b.won)}으로 ${qaExact(Math.abs(delta))} ${delta>0?'증액':'감액'}되었습니다.`];
 const shown=changes.slice(0,4);for(const c of shown){const sign=c.delta>0?'증액':'감액',before=qaFormula(c.a).factors,after=qaFormula(c.d).factors,fmt=f=>f.value.toLocaleString('ko-KR')+f.unit,labels={원:before.length===1?'편성액':'산정단가',명:'산정인원',인:'산정인원',회:'시행횟수',건:'산정건수',월:'산정기간',개월:'산정기간',일:'산정일수',시간:'산정시간','%':'적용률'};
 const changed=before.map((f,i)=>f.value!==after[i].value?i:-1).filter(i=>i>=0),same=before.filter((_,i)=>!changed.includes(i));
 const objectParticle=x=>x+((x.charCodeAt(x.length-1)-44032)%28===0?'를':'을');
 const movement=changed.map(i=>`${objectParticle(labels[before[i].unit]||'산정수량')} ${fmt(before[i])}에서 ${fmt(after[i])}으로 조정`).join(', ');
 lines.push(`${c.d.name.replace(/\s+/g,' ')}의 경우 ${movement}하였습니다.${same.length?' 그 외 산정 기준('+same.map(fmt).join(' × ')+')은 유지되었습니다.':''} 이에 따라 당초 ${qaExact(c.a.won)}에서 ${qaExact(c.d.won)}으로 ${qaExact(Math.abs(c.delta))} ${sign} 편성하였습니다.${c.deltaFormula?' '+sign+'의 산출근거는 '+c.deltaFormula+' = '+qaExact(Math.abs(c.delta))+'입니다.':''}`);}
 const shownSum=sum(shown,c=>c.delta);lines.push(shownSum===delta?`위 산출항목의 변동을 합산하면 해당 통계목의 ${qaExact(Math.abs(delta))} ${delta>0?'증액':'감액'}을 설명할 수 있습니다.`:`위 산출항목의 순증감은 ${qaSigned(shownSum)}이며, 나머지 ${qaSigned(delta-shownSum)}의 편성 변동 사유는 추가 확인이 필요합니다.`);
 return {lines,refs:shown.flatMap(c=>[qaRef(old,c.a),qaRef(b,c.d)]),table:{title:b.project+' · '+b.stat+' 산식 대조',headers:['산출항목','당초 산식','현재 산식','증감액'],rows:shown.map(c=>[c.d.name.replace(/\s+/g,' '),qaFormulaText(c.a.calc)+' = '+qaExact(c.a.won),qaFormulaText(c.d.calc)+' = '+qaExact(c.d.won),qaSigned(c.delta)])}};
}
function questionSet(rows,openPlans,aById,atLatest,source,total,spent){
 const out=[],h=historyData(),prior=h['2025'],oldLabel=prior?.budgetSource?`2025년 (${prior.budgetSource})`:'2025년 수록 예산';
 const currentProjects=aggregate(BUDGET,b=>projectKey(b.project),b=>b.project,b=>b.won),currentStats=aggregate(BUDGET,b=>String(b.code||norm(b.stat)),b=>(b.code?b.code+' ':'')+b.stat,b=>b.won);
 const refs=new Set();const currentLine=ev=>{refs.add(qaRef(ev.b,ev.d));return qaCurrentLine(ev);};
 const add=(topic,q,answers,tables=[],note='')=>{out.push({topic,q,answers,tables,note:note+(refs.size?' 세부 산출근거: '+[...refs].join(', ')+'.':'')});refs.clear();};
 const majors=[...currentProjects.values()].filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount).slice(0,3);
 if(majors.length)add('주요 사업과 예산 구성','우리 과의 예산은 어떤 주요 사업에 집중되어 있습니까?',[`예산 규모 상위 ${majors.length}개 사업의 합계는 ${moneyShort(sum(majors,x=>x.amount))}으로 부서 전체의 ${pct(sum(majors,x=>x.amount),total)}입니다.`,...majors.flatMap(x=>{const stat=x.items.slice().sort((a,b)=>b.won-a.won)[0];return [`${x.name}: ${moneyShort(x.amount)} (${pct(x.amount,total)}). 가장 큰 통계목은 ${stat.stat} ${moneyShort(stat.won)}입니다.`,...qaCurrentEvidence([stat],1).map(currentLine)];})],[{title:'주요 사업과 예산 비중',headers:['세부사업','예산액','부서 비중'],rows:majors.map(x=>[x.name,moneyShort(x.amount),pct(x.amount,total)])}],'자료원: 현재 적용 예산서. 산출근거는 대표 항목의 해당 회차 편성 기준이며, 전체 사업비의 세부 내역을 모두 포함하지는 않습니다. 최종 산식은 명칭 변경 등에 따라 추가 확인이 필요할 수 있습니다.');
 let fresh=[],gone=[];
 if(prior&&Array.isArray(prior.projects)&&Array.isArray(prior.stats)){
 const oldProjects=aggregate(prior.projects,b=>projectKey(b.canonical||b.name),b=>b.name,b=>b.amount),oldStats=aggregate(prior.stats,b=>String(b.code||norm(b.name)),b=>(b.code?b.code+' ':'')+b.name,b=>b.amount),changes=difference(oldProjects,currentProjects),stats=difference(oldStats,currentStats),recurring=changes.filter(x=>x.old>0&&x.now>0);
 fresh=changes.filter(x=>!oldProjects.has(x.key)&&x.now>0);gone=changes.filter(x=>!currentProjects.has(x.key)&&x.old>0);
 const selected=topBoth(recurring,2),statTop=topBoth(stats,1),answers=[],tables=[],used=new Set();
 if(selected.length)tables.push({title:'기존 사업 주요 증감 (증·감 각 최대 2개)',headers:['세부사업','2025년','현재','증감'],rows:amountRows(selected)});
 if(statTop.length)tables.push({title:'부서 통계목 최대 증·감액',headers:['통계목','2025년','현재','증감'],rows:amountRows(statTop)});
 for(const x of topBoth(recurring,1)){answers.push(deltaText(x,'2025년 수록 예산'));const cats=statChangesForProject(x,prior.stats);for(const y of cats.slice(0,2)){answers.push(`${y.name}: ${moneyShort(y.old)} → ${moneyShort(y.now)} (${signed(y.delta)}).`);for(const ev of qaCurrentEvidence(y.nowItems,1)){used.add(ev.b.key);answers.push(currentLine(ev));}}}
 for(const x of statTop){const old=aggregate(x.oldItems,b=>projectKey(b.canonical||b.project),b=>b.project,b=>b.amount),now=aggregate(x.nowItems,b=>projectKey(b.project),b=>b.project,b=>b.won),ch=difference(old,now),main=ch.find(y=>Math.sign(y.delta)===Math.sign(x.delta));answers.push(`${x.name}은(는) 부서 전체에서 ${signed(x.delta)} 변동했습니다.${main?' 같은 방향의 가장 큰 사업 변동은 '+main.name+' '+signed(main.delta)+'입니다.':''}`);if(main)for(const ev of qaCurrentEvidence(main.nowItems.filter(b=>!used.has(b.key)),1)){used.add(ev.b.key);answers.push(currentLine(ev));}}
 if(answers.length)add('전년 대비 주요 변동','전년 대비 어떤 사업과 통계목의 예산이 가장 크게 달라졌습니까?',answers,tables,`자료원: ${oldLabel}, 현재 예산서. 전년 상세 산식은 미수록으로 전년 단가·수량의 변화는 확인할 수 없습니다. 위 산식은 올해 편성액의 근거이며 전년 대비 증감 사유를 증명하지 않습니다.`);
 }
 const base=baselineBudget();if(Array.isArray(base)){
 const changes=difference(aggregate(base,b=>projectKey(b.project),b=>b.project,b=>b.won),currentProjects),top=topBoth(changes,2),bm=new Map(base.map(b=>[b.key,b])),all=BUDGET.map(b=>qaStatAnalysis(bm.get(b.key),b)).filter(Boolean);
 // Give priority to large, reconciled multi-factor examples, then to other material changes.
 const analyses=all.filter(a=>a.structured).sort((a,b)=>Number(b.exact)-Number(a.exact)||Math.abs(b.delta)-Math.abs(a.delta)).slice(0,3);
 const answers=topBoth(changes,1).map(x=>deltaText(x,'당초예산')),tables=top.length?[{title:'주요 사업 순증감 (증·감 각 최대 2개)',headers:['세부사업','당초','현재','증감'],rows:amountRows(top)}]:[];
 for(const a of analyses){const result=qaAnalysisText(a);answers.push(...result.lines);tables.push(result.table);result.refs.forEach(r=>refs.add(r));}
 // Major items that lack factor detail: state the actual changed amounts without claiming why.
 for(const x of topBoth(changes,1)){if(analyses.some(a=>projectKey(a.b.project)===x.key))continue;const cats=statChangesForProject(x,[],true);const y=cats[0];if(!y)continue;const b=y.nowItems[0],o=y.oldItems.find(a=>a.key===b?.key);if(!b)continue;const an=qaStatAnalysis(o,b);if(an&&!an.structured){const c=an.changes[0];refs.add(qaRef(o,c.a));refs.add(qaRef(b,c.d));answers.push(`${b.project} / ${c.d.name.replace(/\s+/g,' ')}: ${qaFormulaText(c.a.calc)} → ${qaFormulaText(c.d.calc)} (${qaSigned(c.delta)}). 해당 항목의 편성액 변동이며, 통계목 전체의 순증감은 ${signed(y.delta)}입니다. 세부 단가와 수량의 변경 여부는 추가 확인이 필요합니다.`);}else{answers.push(`${x.name}의 주요 변동 통계목은 ${y.name} (${signed(y.delta)})입니다. 세부 산식만으로 전체 변동 사유를 확정할 수 없습니다.`);}}
 if(changes.length)add('추경 산출근거 분석','당초예산 대비 추경에서 무엇이 달라졌고, 산식으로 설명할 수 있는 증감은 무엇입니까?',answers,tables,'자료원: 실제 적용 당초·현재 예산서. 산정 인원은 예산 편성 기준이며 실제 수혜 인원과 다를 수 있습니다. 단가·인원 조정의 행정적 배경은 담당자 확인이 필요합니다.');
 }
 if(fresh.length){const selected=fresh.slice(0,3);add('신규 편성 후보','올해 새로 편성된 것으로 보이는 사업은 무엇입니까?',[`전년 목록에 없는 사업 ${fresh.length}개, 현재 합계 ${moneyShort(sum(fresh,x=>x.now))}입니다. 금액 상위 ${selected.length}개를 제시합니다.`,...selected.flatMap(x=>[`${x.name}: ${moneyShort(x.now)}.`,...qaCurrentEvidence(x.nowItems,1).map(currentLine)])],[{title:'신규 후보 주요 사업',headers:['세부사업','현재 예산'],rows:selected.map(x=>[x.name,moneyShort(x.now)])}],'자료원: 2025년 수록 목록 및 현재 예산서. 명칭 변경·사업 통합·소관 이동 가능성이 있어 신설 여부는 담당자 확인이 필요합니다.');}
 if(gone.length){const selected=gone.slice(0,3);add('미편성 사업 후보','지난해 있었으나 올해 예산서에서 확인되지 않는 주요 사업은 무엇입니까?',[`현재 목록에 없는 사업 ${gone.length}개, 전년 합계 ${moneyShort(sum(gone,x=>x.old))}입니다. 금액 상위 ${selected.length}개를 제시합니다.`,...selected.map(x=>`${x.name}: 전년 ${moneyShort(x.old)}. 현재 동일 비교 명칭의 예산 항목이 확인되지 않습니다.`)],[{title:'미편성 후보 주요 사업',headers:['세부사업','전년 예산'],rows:selected.map(x=>[x.name,moneyShort(x.old)])}],'자료원: 2025년 수록 목록 및 현재 예산서. 사업 폐지로 단정할 수 없으며 명칭 변경·통합·소관 이동 여부 확인이 필요합니다.');}
 if(atLatest){const plans=openPlans.slice().sort((a,b)=>num(b.amount)-num(a.amount)),planSum=sum(plans,p=>num(p.amount));add('향후 집행계획','앞으로 예정된 주요 지출과 연말 예상 집행 규모는 얼마입니까?',[`미완료 사용계획 ${plans.length}건, 합계 ${moneyShort(planSum)}입니다.`,plans.length?`등록 계획이 모두 집행된다고 가정하면 관리용 누적 집행액은 ${moneyShort(spent+planSum)} (${pct(spent+planSum,total)}), 예상 잔액은 ${moneyShort(total-spent-planSum)}입니다.`:'등록된 미완료 계획이 없습니다. 향후 지출이 없다는 의미는 아닙니다.',...(plans.length>5?[`금액 상위 5건을 표시합니다. 나머지 ${plans.length-5}건은 ${moneyShort(sum(plans.slice(5),p=>num(p.amount)))}입니다.`]:[])],plans.length?[{title:'주요 사용계획 (금액순 최대 5건)',headers:['세부사업 / 통계목','사용 목적','담당자','예정액'],rows:plans.slice(0,5).map(p=>{const b=BUDGET.find(b=>b.key===aById.get(p.allocId)?.key);return [(b?.project||'')+' / '+(b?.stat||''),p.title||'사용 목적 미등록',p.owner||'',moneyShort(num(p.amount))];})}]:[],'자료원: 사용자 등록 미완료 사용계획 및 현재 집행자료. 지급 완료 연결은 제외했으며, 미연결 지출과 중복될 수 있어 확정 전망이 아닙니다.');}
 return out;
}
function qaTable(t){return `<h4>${esc(t.title)}</h4>${t.rows.length?`<div class="brief-table-wrap"><table class="brief-table qa-table"><thead><tr>${t.headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>해당 항목 없음</p>'}`;}
function qaBody(q,screen=false){const question=`<div class="qa-question">○ ${esc(q.q)}</div>`;const answer=`<h4>□ 답변</h4>${q.answers.map(a=>`<p class="qa-answer">○ ${esc(a)}</p>`).join('')}${q.tables.map(qaTable).join('')}${q.note?`<p class="qa-source">※ ${esc(q.note)}</p>`:''}`;return question+(screen?`<div class="qa-answer-reveal">${answer}</div>`:answer);}
function qaSection(){return `<section class="brief-card brief-full"><div class="qa-heading"><div><h2 class="qa-ai-title">부서 예산 예상 질의응답 <span class="qa-ai-badge" title="내장 예산자료를 활용한 자동 분석입니다. 외부 AI를 호출하지 않습니다." aria-label="AI 스타일의 예산자료 자동 분석, 외부 AI 호출 없음"><svg viewBox="0 0 28 26" width="24" height="23" aria-hidden="true" focusable="false"><path d="M11 1.5C12.5 8.2 14.8 10.5 21.5 12C14.8 13.5 12.5 15.8 11 22.5C9.5 15.8 7.2 13.5 .5 12C7.2 10.5 9.5 8.2 11 1.5Z" fill="currentColor"/><path d="M22.3 12.5C23.1 16 24.5 17.4 28 18.2C24.5 19 23.1 20.4 22.3 23.9C21.5 20.4 20.1 19 16.6 18.2C20.1 17.4 21.5 16 22.3 12.5Z" fill="currentColor" opacity=".72"/></svg><span>AI</span></span></h2></div><div class="brief-actions"><button type="button" data-qa-print>질의응답 인쇄 / PDF</button></div></div>${qaItems.map(q=>`<details class="qa-item"><summary><b>${esc(q.topic)}</b><span>${esc(q.q)}</span></summary><div class="qa-content">${qaBody(q,true)}</div></details>`).join('')}</section>`;}
function qaPrint(){const w=window.open('','_blank');if(!w){toast('팝업 허용 후 다시 시도해 주세요.');return;}const title=(window.ULJU_DEPT||'부서')+' 예상 질의응답';w.document.open();w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:20mm}*{box-sizing:border-box}body{font:11pt/1.7 '맑은 고딕','Malgun Gothic',sans-serif;color:#111;max-width:170mm;margin:20px auto}header{border:2px solid #a9c7e7;box-shadow:4px 4px #31578b;text-align:center;font-size:23pt;font-weight:bold;padding:9px;margin:0 0 25px;letter-spacing:2px}h2{text-align:center;border-bottom:2px solid #777;padding-bottom:14px;margin:25px 0 18px;font-size:17pt}h4{font-size:12pt;margin:20px 0 8px;break-after:avoid}.qa-question{border:1px solid #222;padding:12px;margin:12px 0 24px;font-weight:bold;break-inside:avoid}.qa-answer{margin:8px 0 8px 8px}.qa-source{font-size:9pt;color:#555}table{border-collapse:collapse;width:100%;font-size:9pt;table-layout:fixed}th,td{border:1px solid #666;padding:6px;overflow-wrap:anywhere;vertical-align:top}th{background:#e0e8f6}thead{display:table-header-group}tr{break-inside:avoid}article+article{break-before:page}button{padding:9px 15px;margin-bottom:15px}@media print{button{display:none}body{margin:0;max-width:none}th,header{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><button onclick="window.print()">인쇄 / PDF 저장</button><header>${esc(title)}</header><p style="text-align:right;font-size:10pt">${esc(BUDGET_SOURCE_EDITION)} · ${esc(cutoff)} 기준<br>자료 기반 자동 작성 초안 · 담당자 검토 필요<br>요약 금액은 만원 단위 반올림</p>${qaItems.map(q=>`<article><h2>${esc(q.topic)}</h2>${qaBody(q)}</article>`).join('')}</body></html>`);w.document.close();}
// Valid OOXML package; generated using the already embedded JSZip, not HTML renamed as Word.
function qaWordParts(items,title,subtitle){
 const p=(s,o={})=>`<w:p><w:pPr>${o.keep?'<w:keepNext/>':''}${o.page?'<w:pageBreakBefore/>':''}${o.box?'<w:pBdr><w:bottom w:val="single" w:sz="10" w:color="777777"/></w:pBdr>':''}<w:spacing w:before="${o.before||0}" w:after="${o.after??110}" w:line="330" w:lineRule="auto"/>${o.align?`<w:jc w:val="${o.align}"/>`:''}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Malgun Gothic" w:eastAsia="맑은 고딕"/>${o.bold?'<w:b/>':''}<w:sz w:val="${o.size||22}"/><w:szCs w:val="${o.size||22}"/></w:rPr><w:t xml:space="preserve">${xml(s)}</w:t></w:r></w:p>`;
 const tbl=(headers,rows,opts={})=>{const n=headers?.length||1,width=Math.floor(9638/n);const cell=(s,head)=>`<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${head?'<w:shd w:fill="DFE8F6"/>':''}<w:vAlign w:val="center"/></w:tcPr>${p(s,{size:opts.size||19,bold:head||opts.bold,align:opts.align,after:70})}</w:tc>`;return `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(k=>`<w:${k} w:val="single" w:sz="${opts.border||5}" w:color="${opts.color||'777777'}"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${Array(n).fill(`<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>${headers?`<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${headers.map(s=>cell(s,true)).join('')}</w:tr>`:''}${rows.map(r=>`<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map(s=>cell(s,false)).join('')}</w:tr>`).join('')}</w:tbl>`;};
 const body=tbl(null,[[title]],{bold:true,align:'center',size:38,border:14,color:'A7C4E8'})+p(subtitle,{size:19,align:'right',before:160})+items.map((q,i)=>p(q.topic,{page:i>0,align:'center',bold:true,size:32,before:300,after:180,box:true,keep:true})+tbl(null,[['○ '+q.q]],{bold:true,size:23,border:8,color:'333333'})+p('□ 답변',{bold:true,size:24,before:220,keep:true})+q.answers.map(a=>p('○ '+a)).join('')+q.tables.map(t=>p(t.title,{bold:true,size:21,before:180,keep:true})+(t.rows.length?tbl(t.headers,t.rows):p('해당 항목 없음',{size:20}))).join('')+(q.note?p('※ '+q.note,{size:18,before:160}):'')).join('');
 return {'[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>','_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`};
}
async function qaDocx(){try{if(typeof JSZip==='undefined')throw Error('Word 저장 모듈을 찾을 수 없습니다.');const dept=window.ULJU_DEPT||'부서',zip=new JSZip();Object.entries(qaWordParts(qaItems,dept+' 예상 질의응답',BUDGET_SOURCE_EDITION+' · '+cutoff+' 기준 · 자료 기반 자동 작성 초안 / 담당자 검토 필요 / 요약 금액 만원 단위 반올림, 산식 검산 원 단위')).forEach(([k,v])=>zip.file(k,v));const blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=dept+' 예상 질의응답_'+cutoff+'.docx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}catch(e){toast('Word 저장 실패: '+e.message);}}

function briefHistoryVertical(all,key,title){
 const max=Math.max(1,...all.flatMap(d=>[Math.max(0,d.budget),Math.abs(d.spent)]));
 const compareDescription=all.map(d=>`${d.year}년 예산 ${moneyShort(d.budget)}, 집행 ${moneyShort(d.spent)}`).join(' / ');
 return `<div class="hist-compare-header"><strong>${esc(title)}</strong><span class="hist-compare-legend"><span><i></i>예산액</span><span><i class="spent"></i>${key?'집행/결의액':'결의/집행액'}</span></span></div>`+
 `<div class="insight-hist-v-grid" role="group" aria-label="${esc(compareDescription)}">`+
 all.map(d=>{
  const bH=Math.max(0,d.budget)/max*100, eH=Math.abs(d.spent)/max*100;
  return `<div class="insight-hist-v-year ${d.year==='2026'?'current':''}">
   <div class="insight-hist-v-bars">
    <span class="insight-hist-v-col budget" style="height:${bH.toFixed(3)}%" role="img" aria-label="${d.year}년 예산 ${esc(moneyShort(d.budget))}" title="예산 ${esc(moneyShort(d.budget))}"></span>
    <span class="insight-hist-v-col spent" style="height:${eH.toFixed(3)}%" role="img" aria-label="${d.year}년 지출 ${esc(moneyShort(d.spent))}" title="지출 ${esc(moneyShort(d.spent))}"></span>
   </div>
   <div class="insight-hist-v-numbers" aria-label="${d.year}년 예산액 ${esc(moneyShort(d.budget))}, 결의·집행액 ${esc(moneyShort(d.spent))}"><span class="hist-v-budget-value">${moneyShort(d.budget)}</span><span class="hist-v-spent-value">${moneyShort(d.spent)}</span></div>
   <strong class="insight-hist-v-label">${d.year}년</strong>
  </div>`;
 }).join('')+`</div><div class="hist-compare-caption">2024·2025: 연간 결의액(반납 제외·과목경정 순액) / 2026: ${esc(cutoff)} 기준 지출액(확인 지급액 + 미확인 품의액, 반납 적요 제외, 예산서 대응 항목). 집계 기준이 달라 비교용 참고 수치입니다.</div>`;
}


function historySection(rows){
 const hist=historyData(),names=new Map();for(const y of ['2024','2025'])for(const p of hist[y]?.projects||[])names.set(projectKey(p.canonical||p.name),canon(p.canonical||p.name));for(const b of BUDGET)names.set(projectKey(b.project),canon(b.project));if(historyChoice&&!names.has(historyChoice))historyChoice='';
 const key=historyChoice,all=['2024','2025'].filter(y=>hist[y]).map(y=>{const h=hist[y];return {year:y,budget:key?sum((h.projects||[]).filter(p=>projectKey(p.canonical||p.name)===key),p=>num(p.amount)):num(h.budgetTotal),spent:sum((h.transactions||[]).filter(r=>!r.refund&&String(r.date||'').startsWith(y)&&(!key||projectKey(r.canonical||r.project)===key)),r=>num(r.amount))};});const relevant=BUDGET.filter(b=>!key||projectKey(b.project)===key),keys=new Set(relevant.map(b=>b.key));all.push({year:'2026',budget:sum(relevant,b=>num(b.won)),spent:sum(rows.filter(r=>keys.has(r.k)&&!String(r.d||'').includes('반납')),r=>exRecordAmount(r))});
 return `<section class="brief-card brief-full" id="brief-history-comparison"><div class="hist-project-heading"><div><h3>최근 3개년 예산·집행 추이</h3><p>부서 전체 기준 · 사업별 비교 가능</p></div><select id="brief-history-project" aria-label="사업별 3개년 비교"><option value="">부서 전체</option>${[...names].sort((a,b)=>a[1].localeCompare(b[1],'ko')).map(([k,n])=>`<option value="${esc(k)}" ${k===key?'selected':''}>${esc(n)}</option>`).join('')}</select></div><div class="hist-compare">${briefHistoryVertical(all,key,(key?names.get(key):'부서 전체')+'(2024년 - 2026년)')}</div></section>`;
}

function comparison(){
 const baseline=baselineBudget();if(!Array.isArray(baseline))return '<div class="brief-empty">'+(window.ULJU_DEMO_ENABLED&&!window.ULJU_DEMO_BUDGET_CURRENT?'현재 적용된 자료는 본예산입니다. 추경예산서 적용 후 증감 내역이 표시됩니다.':'당초예산 자료가 보관되어 있지 않아 비교할 수 없습니다.')+'</div>';
 const changes=difference(aggregate(baseline,x=>projectKey(x.project),x=>x.project,x=>x.won),aggregate(BUDGET,x=>projectKey(x.project),x=>x.project,x=>x.won)),delta=sum(BUDGET,x=>num(x.won))-sum(baseline,x=>num(x.won)),top=topBoth(changes),keys=new Set(top.map(x=>x.key)),rest=changes.filter(x=>!keys.has(x.key));
 const table=(items,tone='')=>`<div class="brief-table-wrap ${tone}"><table class="brief-table"><thead><tr><th>세부사업</th><th class="num">당초</th><th class="num">현재</th><th class="num">증감</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.name)}</td><td class="num">${display(x.old)}</td><td class="num">${display(x.now)}</td><td class="num ${x.delta>0?'brief-delta-pos':'brief-delta-neg'}">${signed(x.delta)}</td></tr>`).join('')}</tbody></table></div>`;
 return `<div class="brief-metrics"><div><small>순증감</small><b class="${delta>0?'brief-delta-pos':delta<0?'brief-delta-neg':''}">${signed(delta)}</b></div><div><small>증액·신규 사업</small><b>${changes.filter(x=>x.delta>0).length}개</b></div><div><small>감액·종료 사업</small><b>${changes.filter(x=>x.delta<0).length}개</b></div></div>${top.length?`<h4 class="brief-top-label brief-increase">증액 TOP 3</h4>${top.some(x=>x.delta>0)?table(top.filter(x=>x.delta>0),'brief-increase'):'<div class="brief-empty">증액 사업 없음</div>'}<h4 class="brief-top-label brief-decrease">감액 TOP 3</h4>${top.some(x=>x.delta<0)?table(top.filter(x=>x.delta<0),'brief-decrease'):'<div class="brief-empty">감액 사업 없음</div>'}${rest.length?`<details class="brief-more"><summary>나머지 변동 사업 보기 (${rest.length}개)</summary>${table(rest)}</details>`:''}`:'<div class="brief-empty">변동 사업 없음</div>'}`;
}
function render(){
 if(root.hidden)return;
 const source=String(EX_SOURCE.asof||'2026-12-31');if(!cutoff||cutoff>source)cutoff=source;
 const dateOf=r=>reportRowDate(r),rows=EX_ROWS.filter(r=>{const d=dateOf(r);return d&&d.slice(0,4)==='2026'&&d<=cutoff;});
 // Current original budget only, never archived or preloaded future editions.
 const keys=new Map(BUDGET.map(b=>[b.key,b]));const total=sum(BUDGET,b=>num(b.won));
 const allocs=S.allocs.filter(a=>keys.has(a.key)&&S.owners.includes(a.owner)&&num(a.amount)>0),aById=new Map(allocs.map(a=>[a.id,a]));
 const byKey=new Map();for(const a of allocs){if(!byKey.has(a.key))byKey.set(a.key,[]);byKey.get(a.key).push(a);}
 const byRow=new Map();for(const s of S.executionShares||[]){const r=EX_ID.get(s.row),a=aById.get(s.allocId);if(!r||!a||a.key!==r.k||!Number.isSafeInteger(s.amount))continue;if(!byRow.has(s.row))byRow.set(s.row,[]);byRow.get(s.row).push(s);}
 const spentByAlloc=new Map(),spentByKey=new Map(),unlinkedByKey=new Map(),lastByKey=new Map(),months=Array(12).fill(0);
 let unlinked=0,unlinkedCount=0,paid=0,pending=0,unmatched=0,unmatchedCount=0;
 for(const r of rows){const v=exRecordAmount(r),d=dateOf(r);months[Number(d.slice(5,7))-1]+=v;if(r.paid)paid+=v;else pending+=v;
  if(!keys.has(r.k)){unmatched+=v;unmatchedCount++;continue;}
  spentByKey.set(r.k,(spentByKey.get(r.k)||0)+v);if(v!==0&&d>(lastByKey.get(r.k)||''))lastByKey.set(r.k,d);
  const aa=byKey.get(r.k)||[],auto=aa.length===1&&num(aa[0].amount)===num(keys.get(r.k).won)?aa[0]:null;
  const shares=auto?[{allocId:auto.id,amount:v}]:(byRow.get(r.i)||[]);for(const s of shares)spentByAlloc.set(s.allocId,(spentByAlloc.get(s.allocId)||0)+s.amount);
  const remaining=Math.max(0,Math.abs(v)-sum(shares,s=>Math.abs(s.amount)));if(remaining>0){unlinkedCount++;unlinked+=remaining;unlinkedByKey.set(r.k,(unlinkedByKey.get(r.k)||0)+1);}
 }
 const spent=paid+pending,unallocated=sum(BUDGET,b=>Math.max(0,num(b.won)-sum(byKey.get(b.key)||[],a=>num(a.amount))));
 const plans=(S.spendingPlans||[]).filter(p=>{const a=aById.get(p.allocId);return a&&a.owner===p.owner&&num(p.amount)>0;});
 // Completed plans are excluded; for historical cutoffs don't forecast from today's plans.
 const atLatest=cutoff===source;
 const openPlans=plans.filter(p=>{const a=aById.get(p.allocId),r=EX_ID.get(p.linkedRow);if(!r||!r.paid||num(r.v)<=0||r.k!==a.key)return true;const aa=byKey.get(r.k)||[];const auto=aa.length===1&&aa[0].id===a.id&&num(a.amount)===num(keys.get(r.k).won);return !auto&&!((byRow.get(r.i)||[]).some(s=>s.allocId===a.id&&s.amount>0));});
 const planAmount=sum(openPlans,p=>num(p.amount));const projection=spent+planAmount;
 const ownerStats=name=>{const aa=allocs.filter(a=>a.owner===name);return {budget:sum(aa,a=>num(a.amount)),spent:sum(aa,a=>spentByAlloc.get(a.id)||0)};};
 const seen=new Set();const teams=(S.teams||[]).map(t=>({name:t.name,members:(t.members||[]).filter(n=>S.owners.includes(n)&&!seen.has(n)&&(seen.add(n),true))}));const other=S.owners.filter(n=>!seen.has(n));if(other.length)teams.push({name:'미분류 담당자',members:other});
 const kpis=[['부서 전체 예산',total,BUDGET.length+'개 통계목'],['누적 집행액',spent,'지급 확인 '+moneyShort(paid)+' · 미확인 '+moneyShort(pending)],['집행잔액',total-spent,'관리용 참고 잔액'],['부서 집행률',pct(spent,total),'원본 자료 기준']];
 qaItems=questionSet(rows,openPlans,aById,atLatest,source,total,spent);
 root.innerHTML=`<header class="brief-hero"><div><small>2026 · ${esc(window.ULJU_DEPT||'부서 전체')} · 조회 전용</small><h1>부서 예산 브리핑</h1><p>${esc(BUDGET_SOURCE_EDITION)} · ${esc(cutoff)} 기준</p></div><div class="brief-actions"><button type="button" data-brief-print>보고자료 인쇄 / PDF</button></div></header><div class="brief-controls"><label for="brief-date">집행 조회 기준일</label><input id="brief-date" type="date" min="2026-01-01" max="${esc(source)}" value="${esc(cutoff)}"><button type="button" data-brief-latest>최신 기준일</button></div><div class="brief-kpis">${kpis.map(([label,val,sub])=>`<div class="brief-kpi"><small>${label}</small><strong>${typeof val==='number'?display(val):val}</strong><em>${esc(sub)}</em></div>`).join('')}</div>
 <div class="brief-grid brief-paired"><section class="brief-card"><h2>팀별 · 담당자별 예산 집행 현황</h2><div class="brief-paired-content">${teams.map(t=>{const vals=t.members.map(n=>({name:n,...ownerStats(n)})),tb=sum(vals,v=>v.budget),ts=sum(vals,v=>v.spent);return `<details class="brief-team"><summary><strong class="brief-exec-name">${esc(t.name)}</strong>${teamRate(ts,tb)}${teamAmounts(ts,tb)}</summary>${vals.map(v=>`<button type="button" class="brief-person" data-brief-owner="${esc(v.name)}" title="${esc(v.name)} 내 예산 현황 보기"><span class="brief-exec-avatar">${esc(avatarFor(v.name))}</span><strong class="brief-exec-name">${esc(v.name)}</strong>${teamRate(v.spent,v.budget)}${teamAmounts(v.spent,v.budget)}</button>`).join('')||'<div class="brief-empty">등록된 담당자 없음</div>'}</details>`;}).join('')}</div><div class="brief-metrics"><div><small>미배분 예산</small><b>${display(unallocated)}</b></div><div><small>미연결 지출</small><b>${unlinkedCount.toLocaleString('ko-KR')}건</b></div><div><small>미연결 절대금액</small><b>${display(unlinked)}</b></div></div></section>
 <section class="brief-card"><h2>월별 누적 집행 추이</h2><div class="brief-paired-content">${chart(months,total,cutoff)}</div><div class="brief-metrics"><div><small>지급 확인</small><b>${display(paid)}</b></div><div><small>지급 미확인</small><b>${display(pending)}</b></div><div><small>전체 거래</small><b>${rows.length.toLocaleString('ko-KR')}건</b></div></div></section></div>
 <div class="brief-grid brief-stack"><section class="brief-card brief-comparison"><h2>당초예산 대비 추경 변동</h2>${comparison()}</section></div>
  ${historySection(rows)}${qaSection()}<p class="brief-note">※ 부서 전체 집행액은 원본의 지급 확인액(v) 및 지급 미확인 결의액(a)을 합산한 관리용 순액입니다. 공식 지급액과 다를 수 있습니다. 예산서 미대응 지출 ${unmatchedCount}건(순액 ${moneyShort(unmatched)})은 부서 총액에 포함하되 사업·팀별 배분에서는 제외했습니다. 날짜 미확인 및 해당 연도 외 자료 ${EX_ROWS.filter(r=>!dateOf(r)||dateOf(r).slice(0,4)!=='2026').length}건은 집계에서 제외했습니다. 과거 기준일의 예산 및 배분은 현재 적용 상태이며, 역사적 스냅샷이 아닙니다.</p>`;
}
window.renderDepartmentBrief=render;
root.addEventListener('change',e=>{if(e.target.id==='brief-date'){const v=e.target.value;if(v>EX_SOURCE.asof||v<'2026-01-01'||!reportValidDate(v)){render();return;}cutoff=v;render();}else if(e.target.id==='brief-history-project'){historyChoice=e.target.value;render();}});
root.addEventListener('click',e=>{const owner=e.target.closest('[data-brief-owner]');if(owner){pickProfile(owner.dataset.briefOwner);setMainView('home');return;}if(e.target.closest('[data-qa-print]')){qaPrint();return;}if(e.target.closest('[data-brief-latest]')){cutoff=EX_SOURCE.asof;render();}if(e.target.closest('[data-brief-print]')){document.body.classList.add('brief-print');try{window.print();}finally{document.body.classList.remove('brief-print');}}});
byId('side-brief').addEventListener('click',()=>{const y=byId('fiscal-year');if(y&&y.value!=='2026'){y.value='2026';y.dispatchEvent(new Event('change',{bubbles:true}));}setBudgetSubview('brief');});
})();
