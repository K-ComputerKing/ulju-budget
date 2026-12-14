
/* v72: mirror the lower search with the v68 search engine; never re-index pages twice. */
(function(){
  const topInput=document.getElementById('find-input');
  const bottomInput=document.getElementById('find-input-bottom');
  const topSearch=document.getElementById('find-submit');
  const bottomSearch=document.getElementById('find-submit-bottom');
  if(!topInput||!bottomInput||!topSearch||!bottomSearch)return;
  topInput.addEventListener('input',()=>{if(bottomInput.value!==topInput.value)bottomInput.value=topInput.value;});
  function syncBottom(){
    if(topInput.value!==bottomInput.value){
      topInput.value=bottomInput.value;
      topInput.dispatchEvent(new Event('input',{bubbles:true}));
    }
  }
  bottomInput.addEventListener('input',syncBottom);
  bottomInput.addEventListener('keydown',event=>{
    if(event.key==='Enter'){
      event.preventDefault();syncBottom();topSearch.click();
    }else if(event.key==='Escape'){
      bottomInput.value='';syncBottom();
    }
  });
  bottomSearch.addEventListener('click',()=>{syncBottom();topSearch.click();});
})();
