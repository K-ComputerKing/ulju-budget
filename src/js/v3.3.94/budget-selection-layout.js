
(function(){
  const main=document.getElementById('main-workspace');
  if(!main) return;
  const amountSidebar=main.querySelector('.amount-sidebar');
  const amountCard=amountSidebar && amountSidebar.querySelector('.amount-card');
  const bulkbar=document.getElementById('bulkbar');
  const actions=bulkbar && bulkbar.querySelector('.bulkactions');
  if(amountCard && actions && !amountCard.querySelector('.amount-selection-actions')){
    const wrap=document.createElement('div');
    wrap.className='amount-selection-actions';
    const anchor=amountCard.querySelector('#selected-total-exact');
    if(anchor) anchor.insertAdjacentElement('afterend', wrap);
    else amountCard.appendChild(wrap);
    wrap.appendChild(actions);
  }
  const directSourceStatus=Array.from(main.children).find(el=>el.classList && el.classList.contains('source-status'));
  const sourceCardExists=amountSidebar && amountSidebar.querySelector('.amount-source-card');
  const budgetSelect=document.getElementById('budget-snapshot-select');
  if(amountSidebar && budgetSelect && !sourceCardExists){
    const sourceCard=document.createElement('section');
    sourceCard.className='amount-source-card';
    sourceCard.setAttribute('aria-label','예산서 기준');
    const head=document.createElement('div');
    head.className='amount-source-card-head';
    const body=document.createElement('div');
    body.className='amount-source-card-body';
    const icon=(directSourceStatus && directSourceStatus.querySelector('.share-source-pdf')) || null;
    if(icon) head.appendChild(icon);
    const title=document.createElement('span');
    title.textContent='예산서 기준';
    head.appendChild(title);
    const srLabel=document.createElement('label');
    srLabel.className='sr-only';
    srLabel.setAttribute('for','budget-snapshot-select');
    srLabel.textContent='예산서 기준';
    body.appendChild(srLabel);
    const combo=document.createElement('div');
    combo.className='amount-source-combo';
    const fullTitle=document.createElement('span');
    fullTitle.className='amount-source-display';
    fullTitle.setAttribute('aria-hidden','true');
    const arrow=document.createElement('span');
    arrow.className='amount-source-chevron';
    arrow.setAttribute('aria-hidden','true');
    arrow.textContent='▾';
    combo.appendChild(fullTitle);
    combo.appendChild(arrow);
    combo.appendChild(budgetSelect);
    const syncBudgetTitle=()=>{
      const picked=budgetSelect.selectedOptions && budgetSelect.selectedOptions[0];
      const name=(picked && picked.textContent || '예산서 회차를 선택하세요').trim();
      if(fullTitle.textContent!==name)fullTitle.textContent=name;
    };
    // renderSourceStatus() can replace the options when the department changes.
    new MutationObserver(syncBudgetTitle).observe(budgetSelect,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['selected']});
    budgetSelect.addEventListener('change',syncBudgetTitle);
    syncBudgetTitle();
    body.appendChild(combo);
    sourceCard.appendChild(head);
    sourceCard.appendChild(body);
    amountSidebar.appendChild(sourceCard);
  }
})();
