
(function(){
 'use strict';
 const main=document.getElementById('main-workspace');
 const home=document.getElementById('dashboard-home');
 const gate=document.getElementById('profile-gate');
 if(!main||!home||!gate)return;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,clearTimer=0;
 const clearMotion=()=>{
   if(frame){cancelAnimationFrame(frame);frame=0;}
   if(clearTimer){clearTimeout(clearTimer);clearTimer=0;}
   main.classList.remove('ulju-enter');home.classList.remove('ulju-enter');
 };
 function enter(){
   frame=0;
   if(reduced.matches||gate.classList.contains('show'))return;
   const target=main.classList.contains('dashboard-mode')?home:main;
   if(clearTimer)clearTimeout(clearTimer);
   home.classList.remove('ulju-enter');main.classList.remove('ulju-enter');
   void target.offsetWidth; // restart only on actual navigation, never every dashboard redraw
   target.classList.add('ulju-enter');
   clearTimer=setTimeout(()=>{target.classList.remove('ulju-enter');clearTimer=0;},690);
 }
 function schedule(){if(reduced.matches||document.documentElement.classList.contains('ulju-demo-resuming'))return;if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(enter);}
 const navIds=new Set(['side-home','side-shared','side-highlight','side-execution','side-recent','side-brief']);
 document.querySelector('.side-nav')?.addEventListener('click',e=>{
   const btn=e.target.closest('button.side-link');if(btn&&navIds.has(btn.id))schedule();
 });
 for(const id of ['brand-home','dash-go-picker','intro-picker']){
   document.getElementById(id)?.addEventListener('click',schedule);
 }
 document.getElementById('profile-picker-cards')?.addEventListener('click',schedule);
 new MutationObserver(()=>{if(!gate.classList.contains('show'))schedule();})
   .observe(gate,{attributes:true,attributeFilter:['class']});
 if(typeof reduced.addEventListener==='function'){
   reduced.addEventListener('change',()=>{if(reduced.matches)clearMotion();});
 }
 if(!gate.classList.contains('show'))schedule();
})();
