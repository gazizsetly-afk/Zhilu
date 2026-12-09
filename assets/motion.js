/* ZHILU · «живой» сайт: появление при прокрутке, тепловой курсор, магнитные кнопки,
   наклон карточек, волна при клике, параллакс, прячущаяся шапка.
   Переходы между страницами — в style.css (@view-transition).
   Если в системе включено «Уменьшить движение», всё это выключается. */
(()=>{
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.documentElement.classList.contains('force-motion');
if(RM)return;
const FINE=matchMedia('(hover:hover) and (pointer:fine)').matches;
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const lerp=(a,b,k)=>a+(b-a)*k;

/* ---------- 1. Появление блоков при прокрутке (в том числе загруженных позже) ---------- */
const AUTO='.card,.col,.wx,.post,.plan,.kpi,.member,.circle,.hn,.nw,.list-row,.badge,.map-item,.faq details,.box,.ad,.prof-head .wrap>*';
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){show(e.target);io.unobserve(e.target)}}),{threshold:.08,rootMargin:'0px 0px -40px 0px'});
function show(el){el.classList.add('in');
  const done=()=>{el.classList.remove('mv','in');el.style.removeProperty('--mvd');el.removeEventListener('transitionend',done)};
  el.addEventListener('transitionend',done);setTimeout(done,1600)}
function auto(root){
  const list=(root.matches&&root.matches(AUTO)?[root]:[]).concat(root.querySelectorAll?$$(AUTO,root):[]);
  list.forEach(el=>{if(el._mv||el.closest('.rv,.adm-side,.leaflet-container,.dd,.toast'))return;el._mv=1;
    const sib=[...el.parentElement.children].filter(x=>x.matches(AUTO)),i=Math.min(sib.indexOf(el),8);
    el.style.setProperty('--mvd',(i*70)+'ms');el.classList.add('mv');
    const r=el.getBoundingClientRect();
    if(r.top<innerHeight&&r.bottom>0)requestAnimationFrame(()=>requestAnimationFrame(()=>show(el)));else io.observe(el)})}
let pend=[];
new MutationObserver(ms=>{ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.nodeType===1)pend.push(n)}));
  if(pend.length===1)requestAnimationFrame(()=>{const p=pend;pend=[];p.forEach(n=>n.isConnected&&auto(n))})}).observe(document.body,{childList:true,subtree:true});
document.addEventListener('DOMContentLoaded',()=>auto(document.body));

/* ---------- 2. Полоса прогресса, параллакс, прячущаяся шапка ---------- */
const bar=document.createElement('div');bar.className='scroll-bar';document.body.append(bar);
let lastY=scrollY,ticking=false;
function onScroll(){const y=scrollY,h=document.documentElement.scrollHeight-innerHeight;
  bar.style.transform=`scaleX(${h>0?y/h:0})`;
  const ht=document.querySelector('.hero .wrap'),hb=document.getElementById('hero-bg');
  if(ht&&y<innerHeight*1.2){ht.style.transform=`translateY(${y*.28}px)`;ht.style.opacity=Math.max(0,1-y/(innerHeight*.85))}
  if(hb&&y<innerHeight*1.2)hb.style.transform=`translateY(${y*.45}px) scale(1.06)`;
  const ph=document.querySelector('.phero .wrap');if(ph&&y<800){ph.style.transform=`translateY(${y*.22}px)`;ph.style.opacity=Math.max(.15,1-y/700)}
  const hd=document.querySelector('header.site');
  if(hd){const down=y>lastY+4,up=y<lastY-4;if(y>260&&down&&!document.querySelector('.dd.open,.mnav.open'))hd.classList.add('hdr-hide');else if(up||y<120)hd.classList.remove('hdr-hide')}
  lastY=y;ticking=false}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(onScroll)}},{passive:true});

/* ---------- 3. Волна от точки клика ---------- */
document.addEventListener('pointerdown',e=>{const b=e.target.closest('.btn,.chip,.tabs button,.adm-side button,nav.main a,.circle,.mnav a');if(!b||b.disabled)return;
  const r=b.getBoundingClientRect(),s=Math.max(r.width,r.height)*2.2,w=document.createElement('span');w.className='ripple';
  w.style.cssText=`width:${s}px;height:${s}px;left:${e.clientX-r.left-s/2}px;top:${e.clientY-r.top-s/2}px`;b.append(w);setTimeout(()=>w.remove(),700)});

/* ---------- 4а. Занавес между страницами: красная волна с логотипом ---------- */
const cur=document.createElement('div');cur.className='curtain';
cur.innerHTML='<div class="curtain-in"><span class="logo-mark"></span><b>ZHILU</b><i></i></div>';
document.body.append(cur);
const html=document.documentElement;
if(html.classList.contains('nav-in')){cur.classList.add('cover');html.classList.remove('nav-in');sessionStorage.removeItem('zhilu_nav');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{cur.classList.remove('cover');cur.classList.add('out');setTimeout(()=>cur.classList.remove('out'),900)}))}
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
  const u=new URL(a.href,location.href);if(u.origin!==location.origin||!/\.html$|\/$/.test(u.pathname))return;
  if(u.pathname===location.pathname&&u.search===location.search&&u.hash)return; /* якорь на этой же странице */
  e.preventDefault();sessionStorage.setItem('zhilu_nav','1');cur.classList.add('go');setTimeout(()=>{location.href=a.href},520)});
addEventListener('pageshow',e=>{if(e.persisted){cur.className='curtain'}}); /* назад/вперёд из кэша */

if(!FINE)return; /* дальше — только для мыши */

/* ---------- 4. Тепловой курсор: мягкое пятно + кольцо, растущее над кликабельным ---------- */
const glow=document.createElement('div');glow.className='heat-cursor';
const ring=document.createElement('div');ring.className='cur-ring';
document.body.append(glow,ring);
let mx=-200,my=-200,gx=mx,gy=my,rx=mx,ry=my,seen=false;
addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;mx=e.clientX;my=e.clientY;
  if(!seen){seen=true;gx=rx=mx;gy=ry=my;document.body.classList.add('has-cursor')}
  const t=e.target.closest&&e.target.closest('a,button,.chip,label,input,select,textarea,.card,.wx,.post,.map-item,.circle,.leaflet-marker-icon');
  ring.classList.toggle('hov',!!t);ring.classList.toggle('txt',!!(t&&t.matches('input,textarea')))},{passive:true});
addEventListener('pointerdown',()=>ring.classList.add('down'));addEventListener('pointerup',()=>ring.classList.remove('down'));
document.addEventListener('mouseleave',()=>{glow.style.opacity=0;ring.style.opacity=0});
document.addEventListener('mouseenter',()=>{glow.style.opacity='';ring.style.opacity=''});
(function loop(){gx=lerp(gx,mx,.09);gy=lerp(gy,my,.09);rx=lerp(rx,mx,.32);ry=lerp(ry,my,.32);
  glow.style.transform=`translate3d(${gx}px,${gy}px,0)`;ring.style.transform=`translate3d(${rx}px,${ry}px,0)`;requestAnimationFrame(loop)})();

/* ---------- 5. Магнитные кнопки: тянутся к курсору ---------- */
let mag=null;
document.addEventListener('pointermove',e=>{const b=e.target.closest('.btn,.logo,.burger,.user-chip');
  if(mag&&mag!==b){mag.style.transform='';mag=null}
  if(!b)return;mag=b;const r=b.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
  b.style.transform=`translate(${dx*.22}px,${dy*.32}px)`},{passive:true});
document.addEventListener('pointerleave',()=>{if(mag){mag.style.transform='';mag=null}});

/* ---------- 6. Наклон карточек и блик, бегущий за курсором ---------- */
const TILT='.card,.plan,.wx,.post .img,.temp-card,.kpi,.member .ph,.badge,.ad-home,.ad-journal';
let tl=null;
document.addEventListener('pointermove',e=>{const c=e.target.closest(TILT);
  if(tl&&tl!==c){tl.style.transform='';tl.classList.remove('tilting');tl=null}
  if(!c||c.closest('.adm-main table'))return;tl=c;c.classList.add('tilt','tilting');
  const r=c.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;
  const k=Math.min(1,420/Math.max(r.width,r.height));
  c.style.transform=`perspective(900px) rotateX(${(.5-py)*9*k}deg) rotateY(${(px-.5)*11*k}deg) translateY(-4px)`;
  c.style.setProperty('--gx',px*100+'%');c.style.setProperty('--gy',py*100+'%')},{passive:true});
})();
