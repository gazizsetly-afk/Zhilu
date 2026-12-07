/* ZHILU — общий код: шапка, подвал, авторизация, данные, тепловизор */
(function(){
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const LS={get:(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set:(k,v)=>localStorage.setItem(k,JSON.stringify(v))};

/* ---------- данные ---------- */
const CITIES={
 'Экибастуз':[51.729,75.322],'Риддер':[50.344,83.513],'Алматы':[43.238,76.889],'Астана':[51.128,71.430],
 'Караганда':[49.806,73.085],'Павлодар':[52.287,76.967],'Усть-Каменогорск':[49.948,82.628],'Семей':[50.411,80.227],
 'Темиртау':[50.054,72.964],'Шымкент':[42.341,69.590],'Актобе':[50.283,57.167],'Костанай':[53.214,63.624],
 'Петропавловск':[54.866,69.135],'Уральск':[51.233,51.367],'Кокшетау':[53.283,69.383]};
const TYPES={
 melt:{t:'Проталина на снегу',c:'#ff3b1f'},steam:{t:'Пар из грунта / люка',c:'#ff8a1f'},
 burst:{t:'Прорыв трубы',c:'#ff1f6a'},cold:{t:'Холодные батареи',c:'#4d7cff'},ice:{t:'Наледь у теплотрассы',c:'#9fd3ff'}};
const STATUS={new:{t:'Новая',k:'st-new'},work:{t:'В работе',k:'st-work'},done:{t:'Устранено',k:'st-done'}};
const STREETS=['ул. Ленина','пр. Абая','ул. Кунаева','ул. Сатпаева','мкр. Восток-2','ул. Торайгырова','пр. Независимости','ул. Мира','ул. Ауэзова','мкр. Строитель','ул. Гагарина','ул. Бухар-жырау','пр. Назарбаева','ул. Жамбыла','мкр. Юго-Восток'];

function rng(seed){return()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646}}
function seedReports(){
  const r=rng(42),out=[],names=Object.keys(CITIES),tk=Object.keys(TYPES),sk=['new','new','work','work','done'];
  const weight={'Экибастуз':6,'Риддер':5,'Караганда':5,'Павлодар':4,'Усть-Каменогорск':4,'Темиртау':4,'Семей':3,'Астана':4,'Алматы':4};
  let id=1;
  names.forEach(c=>{const n=weight[c]||2;for(let i=0;i<n;i++){const [la,lo]=CITIES[c];
    const d=new Date(2026,10,1+Math.floor(r()*36));
    out.push({id:'R-'+(1000+id++),city:c,lat:la+(r()-.5)*.07,lng:lo+(r()-.5)*.11,type:tk[Math.floor(r()*tk.length)],
      sev:1+Math.floor(r()*3),status:sk[Math.floor(r()*sk.length)],addr:STREETS[Math.floor(r()*STREETS.length)]+', '+(1+Math.floor(r()*120)),
      date:d.toISOString(),author:'demo',loss:Math.round(8+r()*140),votes:Math.floor(r()*60),demo:true})}});
  return out;
}
function allReports(){return [...LS.get('zhilu_reports',[]),...seedReports()]}
function addReport(rep){const a=LS.get('zhilu_reports',[]);a.unshift(rep);LS.set('zhilu_reports',a)}

/* ---------- авторизация (MVP: localStorage) ---------- */
async function hash(s){
  if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('zhilu:'+s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
  let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))|0;return 'x'+h;
}
const Auth={
  users:()=>LS.get('zhilu_users',{}),
  current(){const e=LS.get('zhilu_session',null);return e?this.users()[e]||null:null},
  async register({name,email,password,city,role}){
    email=email.trim().toLowerCase();const u=this.users();
    if(u[email])throw new Error('Аккаунт с этой почтой уже есть. Войдите.');
    u[email]={name:name.trim(),email,city,role:role||'resident',pass:await hash(password),created:new Date().toISOString(),points:50,bio:'',notify:{sms:true,email:true,push:false}};
    LS.set('zhilu_users',u);LS.set('zhilu_session',email);return u[email];
  },
  async login(email,password){
    email=email.trim().toLowerCase();const u=this.users()[email];
    if(!u||u.pass!==await hash(password))throw new Error('Неверная почта или пароль.');
    LS.set('zhilu_session',email);return u;
  },
  logout(){localStorage.removeItem('zhilu_session')},
  update(patch){const e=LS.get('zhilu_session');const u=this.users();Object.assign(u[e],patch);LS.set('zhilu_users',u);return u[e]},
  remove(){const e=LS.get('zhilu_session');const u=this.users();delete u[e];LS.set('zhilu_users',u);
    LS.set('zhilu_reports',LS.get('zhilu_reports',[]).filter(r=>r.author!==e));this.logout()}
};
function initials(n){return (n||'?').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()}
function level(p){const L=[[0,'Новичок'],[100,'Наблюдатель'],[300,'Хранитель тепла'],[700,'Тепловой разведчик'],[1500,'Легенда степи']];
  let i=0;while(i<L.length-1&&p>=L[i+1][0])i++;const nx=L[i+1];return{name:L[i][1],idx:i,next:nx?nx[0]:null,prev:L[i][0],nextName:nx?nx[1]:null}}

/* ---------- шапка / подвал ---------- */
const NAV=[['index.html','Главная'],['problem.html','Проблема'],['map.html','Карта'],['how.html','Как работает'],['cities.html','Для городов'],['journal.html','Журнал'],['about.html','О нас']];
function page(){const p=location.pathname.split('/').pop()||'index.html';return p}
function renderHeader(){
  const u=Auth.current(),p=page();
  const nav=NAV.map(([h,t])=>`<a href="${h}" class="${p===h||(p==='article.html'&&h==='journal.html')?'on':''}">${t}</a>`).join('');
  const right=u?`<a href="report.html" class="btn btn-red btn-sm hide-s">+ Сообщить</a>
    <div class="user-chip" id="uchip"><div class="avatar${u.avatar?' has-img':''}" style="width:30px;height:30px;font-size:12px${u.avatar?`;background-image:url(${u.avatar})`:''}">${initials(u.name)}</div><span class="hide-s">${u.name.split(' ')[0]}</span>
     <div class="dd" id="udd"><a href="profile.html">◉ Мой профиль</a><a href="profile.html#reports">▤ Мои заявки</a><a href="report.html">＋ Новая заявка</a><a href="profile.html#settings">⚙ Настройки</a><hr><button class="lo" id="logout">⏻ Выйти</button></div></div>`
   :`<a href="login.html" class="btn btn-ghost btn-sm">Войти</a><a href="register.html" class="btn btn-red btn-sm hide-s">Регистрация</a>`;
  const el=document.createElement('div');
  el.innerHTML=`<div class="topbar"><div class="wrap"><span class="live">Сезон 2026–27 · <b id="tb-count">—</b>&nbsp;активных утечек</span><span class="hide-s">Сейчас в Экибастузе −27°C · ветер 9 м/с</span><span class="hide-s">KZ / RU</span></div></div>
  <header class="site"><div class="wrap"><a href="index.html" class="logo"><span class="logo-mark"></span>ZHILU<small>тепло<br>городов KZ</small></a>
  <nav class="main">${nav}</nav><div class="hdr-r">${right}<button class="burger" id="burger" aria-label="Меню"><span></span><span></span></button></div></div></header>
  <nav class="mnav" id="mnav">${nav}${u?'<a href="profile.html">Профиль</a>':'<a href="login.html">Войти</a><a href="register.html">Регистрация</a>'}</nav>`;
  document.body.prepend(el);
  $('#tb-count').textContent=allReports().filter(r=>r.status!=='done').length;
  $('#burger').onclick=()=>$('#mnav').classList.toggle('open');
  if(u){$('#uchip').onclick=e=>{e.stopPropagation();$('#udd').classList.toggle('open')};document.addEventListener('click',()=>$('#udd')?.classList.remove('open'));
    $('#logout').onclick=()=>{Auth.logout();toast('Вы вышли из аккаунта');setTimeout(()=>location.href='index.html',600)}}
}
function renderFooter(){
  const f=document.createElement('footer');f.className='site';
  f.innerHTML=`<div class="wrap"><div class="foot-grid">
   <div><a href="index.html" class="logo"><span class="logo-mark"></span>ZHILU</a><p class="muted" style="margin-top:16px;max-width:30ch;font-size:14px">Народная тепловая карта Казахстана. Находим утечки до того, как город замёрзнет.</p></div>
   <div><h5>Продукт</h5><a href="map.html">Карта утечек</a><a href="report.html">Сообщить</a><a href="how.html">Технология</a><a href="cities.html">Тарифы</a></div>
   <div><h5>Проект</h5><a href="problem.html">Проблема</a><a href="about.html">Команда</a><a href="journal.html">Журнал</a><a href="about.html#faq">FAQ</a></div>
   <div><h5>Аккаунт</h5><a href="login.html">Вход</a><a href="register.html">Регистрация</a><a href="profile.html">Профиль</a></div>
   <div><h5>Сводка сезона</h5><p class="muted" style="font-size:14px">Раз в неделю — где течёт тепло в вашем городе.</p>
   <form class="newsletter" onsubmit="event.preventDefault();this.reset();JYLU.toast('Готово! Первая сводка — в понедельник')"><input type="email" required placeholder="Ваш e-mail"><button class="btn btn-red btn-sm">→</button></form></div>
  </div><div class="foot-word">ZHILU</div>
  <div class="foot-bot"><span>© 2026 ZHILU · MVP-прототип. Данные на карте частично демонстрационные.</span><span>Сделано в Казахстане ✳ Астана · Экибастуз</span></div></div>`;
  document.body.append(f);
}

/* ---------- тепловизор ---------- */
const PAL=(()=>{const st=[[0,[5,5,8]],[.25,[40,8,60]],[.45,[150,10,40]],[.62,[227,30,11]],[.78,[255,120,20]],[.9,[255,210,63]],[1,[255,250,230]]];
  const p=new Uint8ClampedArray(256*3);for(let i=0;i<256;i++){const t=i/255;let k=0;while(k<st.length-2&&t>st[k+1][0])k++;
  const [a,ca]=st[k],[b,cb]=st[k+1],f=(t-a)/(b-a);for(let j=0;j<3;j++)p[i*3+j]=ca[j]+(cb[j]-ca[j])*f}return p})();
function thermal(el,opt={}){
  const cv=document.createElement('canvas');el.appendChild(cv);
  const W=opt.w||200,H=opt.h||120;cv.width=W;cv.height=H;const ctx=cv.getContext('2d');const img=ctx.createImageData(W,H);
  const r=rng(opt.seed||7);const blobs=Array.from({length:opt.n||7},()=>({x:r()*W,y:r()*H,rad:(.12+r()*.28)*W,a:.5+r()*.6,vx:(r()-.5)*.25,vy:(r()-.5)*.18,ph:r()*6}));
  const pipes=opt.pipes!==false;const buf=new Float32Array(W*H);let t=0;
  function frame(){t+=.016;buf.fill(opt.base||.08);
    if(pipes){for(let y=0;y<H;y++){const row=y*W;for(let x=0;x<W;x++){
      const d1=Math.abs(y-H*.72-Math.sin(x*.03+1)*4),d2=Math.abs(x-W*.38-Math.sin(y*.05)*3),d3=Math.abs(y-H*.3);
      buf[row+x]+=.32*Math.exp(-d1*d1/10)+.22*Math.exp(-d2*d2/8)+.12*Math.exp(-d3*d3/6)}}}
    for(const b of blobs){b.x+=b.vx;b.y+=b.vy;if(b.x<0||b.x>W)b.vx*=-1;if(b.y<0||b.y>H)b.vy*=-1;
      const R=b.rad*(1+.08*Math.sin(t*1.3+b.ph)),R2=R*R,x0=Math.max(0,b.x-R|0),x1=Math.min(W,b.x+R|0),y0=Math.max(0,b.y-R|0),y1=Math.min(H,b.y+R|0);
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const dx=x-b.x,dy=y-b.y,d=(dx*dx+dy*dy)/R2;if(d<1)buf[y*W+x]+=b.a*(1-d)*(1-d)}}
    for(let i=0;i<W*H;i++){let v=buf[i]+(Math.random()-.5)*.03;v=Math.max(0,Math.min(1,v*(opt.gain||1)));const c=(v*255)|0;
      img.data[i*4]=PAL[c*3];img.data[i*4+1]=PAL[c*3+1];img.data[i*4+2]=PAL[c*3+2];img.data[i*4+3]=255}
    ctx.putImageData(img,0,0);
    if(!opt.still&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&visible)requestAnimationFrame(frame)}
  let visible=true;new IntersectionObserver(([e])=>{const was=visible;visible=e.isIntersecting;if(visible&&!was)frame()}).observe(el);
  frame();return cv;
}
function thermalAll(){$$('[data-thermal]').forEach((el,i)=>{let o={};try{o=el.dataset.thermal?JSON.parse(el.dataset.thermal):{}}catch(e){};el.classList.add('thermal');thermal(el,Object.assign({seed:11+i*7},o))})}

/* ---------- мелочи ---------- */
function toast(msg){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.append(t)}
  t.textContent=msg;requestAnimationFrame(()=>t.classList.add('show'));clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600)}
function reveal(){const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
  $$('.rv').forEach((el,i)=>{el.style.transitionDelay=(el.dataset.d||0)+'ms';io.observe(el)})}
function counters(){const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const el=e.target,to=+el.dataset.count,dur=1400,s=performance.now();
  const step=n=>{const k=Math.min(1,(n-s)/dur),v=to*(1-Math.pow(1-k,3));el.textContent=(to%1?v.toFixed(1):Math.round(v).toLocaleString('ru-RU'));if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step);setTimeout(()=>{el.textContent=to.toLocaleString('ru-RU')},dur+300);io.unobserve(el)}),{threshold:.4});
  $$('[data-count]').forEach(el=>io.observe(el))}
function requireAuth(){if(!Auth.current()){location.href='login.html?next='+encodeURIComponent(page()+location.hash);return false}return true}
function fmtDate(iso){return new Date(iso).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})}

/* аватар: сжать картинку в квадрат 256px */
function squareImage(src,size=256){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=size;
  const s=Math.min(im.width,im.height);c.getContext('2d').drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,size,size);ok(c.toDataURL('image/jpeg',.85))};im.onerror=no;im.src=src})}
/* тепловая аватарка: кадр тепловизора по seed */
function thermalAvatar(seed){const box=document.createElement('div');const cv=thermal(box,{seed,n:4,still:true,w:96,h:96,pipes:false,gain:1.15});
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cv,0,0,256,256);return c.toDataURL('image/jpeg',.85)}
function paintAvatar(el,u){el.textContent=initials(u.name);el.classList.toggle('has-img',!!u.avatar);el.style.backgroundImage=u.avatar?`url(${u.avatar})`:''}

window.JYLU={squareImage,thermalAvatar,paintAvatar,$,$$,LS,Auth,CITIES,TYPES,STATUS,allReports,addReport,toast,thermal,initials,level,requireAuth,fmtDate,rng};
document.addEventListener('DOMContentLoaded',()=>{if(!document.body.dataset.bare){renderHeader();renderFooter()}else renderHeader();thermalAll();reveal();counters()});
})();
