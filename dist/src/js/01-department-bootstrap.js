
(function(){
 'use strict';
 const DEPTS=["건강관리과", "보건과", "기획예산실", "에너지정책과", "지역경제과"], DEFAULT='건강관리과', LS='ulju-dept';
 let dept=DEFAULT; try{dept=localStorage.getItem(LS)||DEFAULT;}catch(e){}
 if(!DEPTS.includes(dept))dept=DEFAULT;
 const node=document.getElementById('dept-bundle-'+dept);
 const B=JSON.parse(node.textContent);
 const put=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=JSON.stringify(v==null?null:v);};
 put('budget-data',B.budget);put('page-data',B.pages);put('vector-data',B.vectors);put('phase-data',B.phase);put('fiscal-band-data',B.fiscal);
 put('funding-data',B.funding);put('group-data',B.groups);put('child-data',B.children);put('execution-data',B.execution);
 put('historical-data',B.historical);put('budget-funding-data',B.budgetFunding);
 window.ULJU_DEPT=dept;window.ULJU_DEPTS=DEPTS;window.ULJU_DEPT_META=B.meta;window.ULJU_DEPT_SUFFIX=dept===DEFAULT?'':'::'+dept;
 // 번들 원문은 메모리에서 비움(용량 절약)
 DEPTS.forEach(d=>{const n=document.getElementById('dept-bundle-'+d);if(n&&d!==dept)n.textContent='';});
 document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('[data-dept-name]').forEach(e=>e.textContent=dept);
  const sel=document.getElementById('dept-select');
  if(sel){sel.innerHTML=DEPTS.map(d=>`<option value="${d}"${d===dept?' selected':''}>${d}</option>`).join('');
   sel.addEventListener('change',()=>{const v=sel.value;if(v===dept)return;
    if(!confirm(`${v} 예산서로 전환합니다.\n(부서별 저장 데이터는 각각 따로 보관되며, 지금 화면은 다시 불러옵니다.)`)){sel.value=dept;return;}
    try{localStorage.setItem(LS,v);}catch(e){}location.reload();});}
 });
})();
