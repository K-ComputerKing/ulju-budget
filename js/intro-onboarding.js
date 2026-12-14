
(function(){
 'use strict';
 const popup=document.getElementById('intro-empty-onboarding');
 const chooser=document.getElementById('profile-picker-cards');
 const dismissed=new Set();
 let priorFocus=null;
 const ownerHasNoBudget=()=>typeof S!=='undefined' && Array.isArray(S.allocs) && !S.allocs.some(a=>a.owner===S.selectedOwner && Number(a.amount)>0);
 const onHome=()=>typeof dashboardView!=='undefined' && dashboardView==='home';
 function closeGuide(remember=true){
   if(popup.hidden)return;
   popup.hidden=true;
   if(remember && typeof S!=='undefined')dismissed.add(S.selectedOwner);
   if(priorFocus && priorFocus.isConnected && !document.getElementById('profile-gate').classList.contains('show'))priorFocus.focus({preventScroll:true});
   priorFocus=null;
 }
 function maybeOpenGuide(){
   if(window.ULJU_DEMO_ENABLED===true)return;
   if(!onHome() || !ownerHasNoBudget() || dashboardSample || dismissed.has(S.selectedOwner) || document.getElementById('profile-gate').classList.contains('show'))return;
   if(!popup.hidden)return;
   // This three-step welcome replaces the older automatic tutorial for empty-budget users.
   // Prevent the old delayed guide timer from opening on top of the new onboarding.
   if(typeof guidePendingAuto!=='undefined')guidePendingAuto=false;
   if(document.getElementById('guide-modal')?.classList.contains('show'))document.getElementById('guide-close')?.click();
   priorFocus=document.activeElement;
   popup.hidden=false;
   popup.querySelector('.intro-close').focus({preventScroll:true});
 }
 // Existing profile click handler switches the owner and renders the dashboard first.
 chooser.addEventListener('click',e=>{
   if(e.target.closest('[data-choose-profile]'))maybeOpenGuide();
 });
 // Show when reopening My Budget with an unallocated owner; never obscure the budget selector.
 document.getElementById('side-home').addEventListener('click',maybeOpenGuide);
 document.getElementById('brand-home').addEventListener('click',maybeOpenGuide);
 // Account changes can also occur through the legacy owner selector.
 document.getElementById('account-switch')?.addEventListener('change',maybeOpenGuide);
 popup.querySelector('.intro-close').addEventListener('click',()=>closeGuide());
 popup.addEventListener('click',e=>{if(e.target===popup)closeGuide()});
 document.addEventListener('keydown',e=>{if(!popup.hidden && e.key==='Escape'){e.preventDefault();closeGuide()}});
 document.getElementById('intro-picker').addEventListener('click',()=>{
   closeGuide();
   setMainView('select');
 });
})();
