/* ZHILU · скрытая админ-панель. Доступ проверяет база (profiles.is_admin + RLS), страница лишь прячется. */
(async()=>{
const J=JYLU,$=J.$,$$=J.$$,esc=J.esc,A=J.Admin,root=$('#root');
const notFound=()=>{document.title='Страница не найдена — ZHILU';root.innerHTML=`<div class="nf"><div><div class="h-giant" style="font-size:clamp(90px,16vw,220px)">404</div><p class="lead" style="margin:16px auto 26px">Такой страницы нет. Возможно, её перенесли или ссылка с ошибкой.</p><a href="index.html" class="btn btn-red">На главную →</a></div></div>`};
await J.ready;
if(!J.Data.remote()||!J.user||!J.user.isAdmin)return notFound();
document.title='Админ-панель — ZHILU';

/* ---------- состояние ---------- */
let saved=await A.getSite(), S=JSON.parse(JSON.stringify(saved));
S.theme??={};S.home??={};S.text??={};S.nav??={};S.announce??={};S.team??=[];
const dirty=()=>JSON.stringify(S)!==JSON.stringify(saved);
function touch(){$('#savebar').classList.toggle('show',dirty());J.applyTheme(S)}

/* ---------- каркас ---------- */
const TABS=[['dash','◎','Обзор'],['look','◐','Внешний вид'],['home','▦','Главная страница'],['menu','☰','Меню'],['ads','✦','Реклама'],['team','☺','Команда и фото'],['reports','⚑','Заявки'],['users','⚇','Пользователи'],['leads','✉','Обращения']];
root.innerHTML=`<div class="adm"><aside class="adm-side">${TABS.map(([k,i,t])=>`<button data-tab="${k}"><span>${i}</span>${t}</button>`).join('')}
  <div style="border-top:1px solid var(--line);margin:14px 4px;padding-top:14px"><a class="btn btn-ghost btn-sm" href="index.html" target="_blank">Открыть сайт ↗</a></div></aside>
  <section class="adm-main" id="main"></section></div>
  <div class="savebar" id="savebar"><span>Есть несохранённые изменения дизайна и текстов</span><button class="btn btn-ghost btn-sm" id="undo">Отменить</button><button class="btn btn-red btn-sm" id="save">Сохранить и опубликовать</button></div>`;
$('#save').onclick=async()=>{const b=$('#save');b.disabled=true;try{await A.saveSite(S);saved=JSON.parse(JSON.stringify(S));touch();J.toast('Опубликовано — посетители увидят изменения при следующем открытии страницы')}catch(x){J.toast(x.message)}b.disabled=false};
$('#undo').onclick=()=>{S=JSON.parse(JSON.stringify(saved));S.theme??={};S.home??={};S.text??={};S.nav??={};S.announce??={};S.team??=[];touch();show(cur)};
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
let cur='dash';
function show(t){cur=t;$$('.adm-side button').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));history.replaceState(null,'','#'+t);
  const m=$('#main');m.innerHTML='<p class="muted">Загрузка…</p>';(VIEWS[t]||VIEWS.dash)(m).catch(x=>{m.innerHTML=`<div class="box"><b class="red">Ошибка:</b> ${esc(x.message)}</div>`})}
$$('.adm-side button').forEach(b=>b.onclick=()=>show(b.dataset.tab));

/* ---------- помощники ---------- */
function fitImage(file,max,type='image/jpeg'){return new Promise((ok,no)=>{if(!file||!file.type.startsWith('image/'))return no(new Error('Нужна картинка'));
  const im=new Image();im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);ok(c.toDataURL(type,.85))};im.onerror=()=>no(new Error('Не удалось открыть картинку'));im.src=URL.createObjectURL(file)})}
async function pickUpload(name,max,type){const inp=document.createElement('input');inp.type='file';inp.accept='image/*';
  const f=await new Promise(r=>{inp.onchange=()=>r(inp.files[0]);inp.click()});if(!f)return null;
  J.toast('Загружаем…');const url=await A.uploadSite(await fitImage(f,max,type),name);J.toast('Картинка загружена');return url}
const sw=(id,on)=>`<label class="sw"><input type="checkbox" id="${id}" ${on?'checked':''}><i></i></label>`;
async function pageKeys(file){const html=await (await fetch(file+'?t='+Date.now())).text();return new DOMParser().parseFromString(html,'text/html')}
const plain=el=>el.innerHTML.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim();

/* ---------- экраны ---------- */
const VIEWS={
async dash(m){
  const [rep,users,leads,ads]=await Promise.all([A.reports(),A.users(),A.leads(),A.ads()]);
  const act=rep.filter(r=>r.status!=='done');
  m.innerHTML=`<h2>Обзор</h2><p class="sub">Вы вошли как администратор: ${esc(J.user.name)}</p>
   <div class="kpis"><div class="kpi"><span class="mono muted">Пользователей</span><div class="v">${users.length}</div></div><div class="kpi"><span class="mono muted">Заявок (реальных)</span><div class="v">${rep.length}</div></div><div class="kpi"><span class="mono muted">Активных</span><div class="v red">${act.length}</div></div><div class="kpi"><span class="mono muted">Обращений</span><div class="v">${leads.length}</div></div></div>
   <div class="row2"><div class="box"><h3>Последние заявки</h3>${rep.slice(0,6).map(r=>`<div class="list-row" style="grid-template-columns:1fr auto;padding:10px 0"><div><b>${esc(J.TYPES[r.type].t)}</b><div class="muted" style="font-size:13px">${esc(r.city)}, ${esc(r.addr)} · ${J.fmtDate(r.date)}</div></div><span class="status ${J.STATUS[r.status].k}">${J.STATUS[r.status].t}</span></div>`).join('')||'<p class="muted">Пока нет.</p>'}</div>
   <div class="box"><h3>Последние обращения</h3>${leads.slice(0,6).map(l=>`<div class="list-row" style="grid-template-columns:90px 1fr;padding:10px 0"><span class="mono red">${esc(l.kind)}</span><div class="muted" style="font-size:13px">${esc(Object.values(l.payload||{}).join(' · ').slice(0,90))}</div></div>`).join('')||'<p class="muted">Пока нет.</p>'}</div></div>
   <div class="box"><h3>Реклама</h3><p class="muted">Активных объявлений: ${ads.filter(a=>a.active).length} из ${ads.length}.</p></div>`},

async look(m){const t=S.theme;
  const PN={fire:'Огонь',ice:'Лёд',toxic:'Токсик',violet:'Неон',mono:'Ч/Б'};
  m.innerHTML=`<h2>Внешний вид</h2><p class="sub">Цвета, фон и логотип всего сайта. Изменения видны сразу здесь, а посетителям — после «Сохранить».</p>
   <div class="box"><h3>Цвета</h3><div class="row3">
     <div class="field"><label>Акцент (кнопки, выделения)</label><div class="color"><input type="color" id="c-acc" value="${t.accent||'#e3120b'}"><input class="input" id="c-acc-t" value="${t.accent||'#e3120b'}"></div></div>
     <div class="field"><label>Фон страниц</label><div class="color"><input type="color" id="c-bg" value="${t.bg||'#0a0a0a'}"><input class="input" id="c-bg-t" value="${t.bg||'#0a0a0a'}"></div></div>
     <div class="field"><label>Светлые блоки («бумага»)</label><div class="color"><input type="color" id="c-pap" value="${t.paper||'#ebe6dc'}"><input class="input" id="c-pap-t" value="${t.paper||'#ebe6dc'}"></div></div>
   </div><button class="btn btn-ghost btn-sm" id="c-reset">Вернуть стандартные цвета</button></div>
   <div class="box"><h3>Фон-тепловизор</h3><p class="muted" style="margin-bottom:14px">Цветовая схема анимированных фонов на всех страницах.</p><div class="pal">${Object.keys(J.PALETTES).map(k=>`<button data-p="${k}" class="${(t.palette||'fire')===k?'on':''}"><canvas data-pc="${k}" width="200" height="56"></canvas><span>${PN[k]}</span></button>`).join('')}</div></div>
   <div class="box"><h3>Логотип</h3><div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><span class="logo-mark" style="width:72px;height:72px"></span>
     <button class="btn btn-ghost btn-sm" id="logo-up">Загрузить логотип (PNG, квадрат)</button><button class="btn btn-ghost btn-sm" id="logo-rm">Вернуть стандартный</button></div></div>`;
  $$('[data-pc]',m).forEach(cv=>{const st=J.PALETTES[cv.dataset.pc],x=cv.getContext('2d'),g=x.createLinearGradient(0,0,200,0);st.forEach(([p,c])=>g.addColorStop(p,`rgb(${c})`));x.fillStyle=g;x.fillRect(0,0,200,56)});
  const link=(a,b,k)=>{const set=v=>{if(/^#[0-9a-f]{6}$/i.test(v)){t[k]=v;$(a).value=v;$(b).value=v;touch()}};$(a).oninput=e=>set(e.target.value);$(b).onchange=e=>set(e.target.value.trim())};
  link('#c-acc','#c-acc-t','accent');link('#c-bg','#c-bg-t','bg');link('#c-pap','#c-pap-t','paper');
  $('#c-reset').onclick=()=>{delete t.accent;delete t.bg;delete t.paper;touch();show('look')};
  $$('[data-p]',m).forEach(b=>b.onclick=()=>{t.palette=b.dataset.p;$$('[data-p]',m).forEach(x=>x.classList.toggle('on',x===b));touch()});
  $('#logo-up').onclick=async()=>{try{const u=await pickUpload('logo',256,'image/png');if(u){t.logo=u;touch()}}catch(x){J.toast(x.message)}};
  $('#logo-rm').onclick=()=>{delete t.logo;touch()}},

async home(m){const H=S.home;const doc=await pageKeys('index.html');
  const secs=[...doc.querySelectorAll('#home > [data-sec]')].map(e=>({id:e.dataset.sec,name:e.dataset.secName||e.dataset.sec}));
  const order=()=>{const o=H.order||[];return secs.slice().sort((a,b)=>{const ia=o.indexOf(a.id),ib=o.indexOf(b.id);return(ia<0?100+secs.indexOf(a):ia)-(ib<0?100+secs.indexOf(b):ib)})};
  const keys=[...doc.querySelectorAll('[data-k]')].map(e=>({k:e.dataset.k,def:plain(e),multi:/<br/i.test(e.innerHTML)||plain(e).length>60}));
  const GR={hero:'Первый экран',insight:'Инсайт «Снег знает»',aud:'Для кого',flow:'Путь заявки',num:'Цифры',feat:'Три продукта',cta:'Финальный призыв'};
  const LB={'hero.tag':'Метка над заголовком','hero.l1':'Заголовок — строка 1','hero.l2':'Заголовок — строка 2 (контур)','hero.l3':'Заголовок — строка 3','hero.l4':'Заголовок — строка 4 (акцент)','hero.cardLabel':'Карточка: подпись','hero.cardText':'Карточка: текст','hero.hand':'Рукописная надпись','hero.lead':'Описание под заголовком','hero.btn1':'Кнопка 1','hero.btn2':'Кнопка 2'};
  function drawSecs(){const hid=H.hidden||[];$('#secs').innerHTML=order().map((s,i,arr)=>`<div class="sec-row ${hid.includes(s.id)?'off':''}"><span class="mono muted">${String(i+1).padStart(2,'0')}</span><b>${esc(s.name)}</b>
     <button class="ib" data-up="${s.id}" ${i?'':'disabled'} title="Выше">↑</button><button class="ib" data-dn="${s.id}" ${i<arr.length-1?'':'disabled'} title="Ниже">↓</button>${sw('v-'+s.id,!hid.includes(s.id))}</div>`).join('');
    const mv=(id,d)=>{const o=order().map(s=>s.id),i=o.indexOf(id);[o[i],o[i+d]]=[o[i+d],o[i]];H.order=o;touch();drawSecs()};
    $$('[data-up]').forEach(b=>b.onclick=()=>mv(b.dataset.up,-1));$$('[data-dn]').forEach(b=>b.onclick=()=>mv(b.dataset.dn,1));
    secs.forEach(s=>{const c=$('#v-'+s.id);if(c)c.onchange=()=>{const h=new Set(H.hidden||[]);c.checked?h.delete(s.id):h.add(s.id);H.hidden=[...h];touch();drawSecs()}})}
  const heroPrev=()=>{const p=$('#hero-prev');p.style.backgroundImage=H.heroImage?`url('${esc(H.heroImage)}')`:'';p.textContent=H.heroImage?'':'Сейчас: анимированный тепловизор'};
  let grp='';
  m.innerHTML=`<h2>Главная страница</h2><p class="sub">Фон первого экрана, порядок и видимость блоков, все тексты.</p>
   <div class="box"><h3>Фон первого экрана</h3><div class="img-prev" id="hero-prev"></div><div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" id="hero-up">Загрузить фото</button><button class="btn btn-ghost btn-sm" id="hero-rm">Вернуть тепловизор</button></div></div>
   <div class="box"><h3>Блоки страницы</h3><p class="muted" style="margin-bottom:14px">Стрелками меняйте порядок, переключателем — показывать или скрыть.</p><div id="secs"></div><button class="btn btn-ghost btn-sm" id="secs-reset" style="margin-top:8px">Сбросить порядок</button></div>
   <div class="box"><h3>Тексты</h3><p class="muted">Пустое поле = стандартный текст. Перенос строки — Enter.</p>
   ${keys.map(({k,def,multi})=>{const g=k.split('.')[0];const head=g!==grp?`<div class="txt-grp">${esc(GR[g]||g)}</div>`:'';grp=g;
     return head+`<div class="field"><label>${esc(LB[k]||k)}</label>${multi?`<textarea class="input" data-tk="${k}" rows="2" placeholder="${esc(def)}">${esc(S.text[k]||'')}</textarea>`:`<input class="input" data-tk="${k}" placeholder="${esc(def)}" value="${esc(S.text[k]||'')}">`}</div>`}).join('')}</div>`;
  heroPrev();drawSecs();
  $('#hero-up').onclick=async()=>{try{const u=await pickUpload('hero',1920);if(u){H.heroImage=u;heroPrev();touch()}}catch(x){J.toast(x.message)}};
  $('#hero-rm').onclick=()=>{delete H.heroImage;heroPrev();touch()};
  $('#secs-reset').onclick=()=>{delete H.order;delete H.hidden;drawSecs();touch()};
  $$('[data-tk]',m).forEach(i=>i.oninput=()=>{const v=i.value;if(v.trim())S.text[i.dataset.tk]=v;else delete S.text[i.dataset.tk];touch()})},

async menu(m){const N=S.nav;N.hidden??=[];N.labels??={};
  m.innerHTML=`<h2>Меню</h2><p class="sub">Какие разделы видны в шапке сайта и как они называются.</p><div class="box">${J.NAV.map(([h,t])=>`<div class="sec-row ${N.hidden.includes(h)?'off':''}"><b style="flex:0 0 140px">${esc(t)}</b><input class="input" data-nl="${h}" placeholder="${esc(t)}" value="${esc(N.labels[h]||'')}" style="flex:1">${sw('n-'+h.replace('.','_'),!N.hidden.includes(h))}</div>`).join('')}
   <p class="muted" style="font-size:13px;margin-top:10px">Скрытый раздел пропадает из меню, но страница остаётся доступной по прямой ссылке.</p></div>`;
  J.NAV.forEach(([h])=>{$('#n-'+h.replace('.','_')).onchange=e=>{const s=new Set(N.hidden);e.target.checked?s.delete(h):s.add(h);N.hidden=[...s];e.target.closest('.sec-row').classList.toggle('off',!e.target.checked);touch()}});
  $$('[data-nl]',m).forEach(i=>i.oninput=()=>{if(i.value.trim())N.labels[i.dataset.nl]=i.value.trim();else delete N.labels[i.dataset.nl];touch()})},

async ads(m){const an=S.announce;let list=await A.ads();
  const PL={top:'Баннер под шапкой (все страницы)',home:'Блок на главной',map:'Карта — над списком',journal:'Журнал — между статьями'};
  m.innerHTML=`<h2>Реклама и объявления</h2><p class="sub">Объявление — полоса над шапкой на всех страницах. Реклама — карточки партнёров в выбранных местах.</p>
   <div class="box"><h3 style="display:flex;justify-content:space-between;align-items:center">Объявление над шапкой ${sw('an-on',an.on)}</h3>
    <div class="row2"><div class="field"><label>Текст</label><input class="input" id="an-text" value="${esc(an.text||'')}" placeholder="Например: 15 декабря — день открытых данных в Экибастузе"></div>
    <div class="field"><label>Ссылка (необязательно)</label><input class="input" id="an-link" value="${esc(an.link||'')}" placeholder="https://… или map.html"></div></div>
    <div class="field" style="max-width:260px"><label>Цвет полосы</label><div class="color"><input type="color" id="an-col" value="${an.color||'#e3120b'}"></div></div>
    <p class="muted" style="font-size:13px">Сохраняется кнопкой «Сохранить и опубликовать» внизу.</p></div>
   <div class="box"><h3 style="display:flex;justify-content:space-between;align-items:center">Рекламные карточки <button class="btn btn-red btn-sm" id="ad-new">+ Новая</button></h3><div id="ad-form"></div><div id="ad-list"></div></div>`;
  const bindAn=()=>{an.on=$('#an-on').checked;an.text=$('#an-text').value;an.link=$('#an-link').value.trim();an.color=$('#an-col').value;touch()};
  ['#an-on','#an-text','#an-link','#an-col'].forEach(s=>$(s).oninput=$(s).onchange=bindAn);
  function drawList(){$('#ad-list').innerHTML=list.length?`<table class="tbl"><tr><th></th><th>Объявление</th><th>Место</th><th>Порядок</th><th>Показ</th><th></th></tr>${list.map(a=>`<tr><td style="width:60px">${a.image_url?`<div class="ad-img" style="width:48px;height:48px;background-image:url('${esc(a.image_url)}')"></div>`:''}</td><td><b>${esc(a.title||'(без заголовка)')}</b><div class="muted" style="font-size:12.5px">${esc((a.body||'').slice(0,80))}</div></td><td>${esc(PL[a.placement])}</td><td>${a.sort}</td><td>${sw('ad-a-'+a.id,a.active)}</td><td style="white-space:nowrap"><button class="ib" data-ed="${a.id}" title="Изменить">✎</button> <button class="ib" data-dl="${a.id}" title="Удалить">🗑</button></td></tr>`).join('')}</table>`:'<p class="muted">Рекламы пока нет. Нажмите «+ Новая».</p>';
    list.forEach(a=>{$('#ad-a-'+a.id).onchange=async e=>{try{await A.saveAd({...a,active:e.target.checked});a.active=e.target.checked;J.toast(a.active?'Показывается':'Скрыто')}catch(x){J.toast(x.message);e.target.checked=!e.target.checked}}});
    $$('[data-ed]').forEach(b=>b.onclick=()=>form(list.find(a=>a.id==b.dataset.ed)));
    $$('[data-dl]').forEach(b=>b.onclick=async()=>{if(!confirm('Удалить рекламу?'))return;try{await A.deleteAd(+b.dataset.dl);list=list.filter(a=>a.id!=b.dataset.dl);drawList();J.toast('Удалено')}catch(x){J.toast(x.message)}})}
  function form(a){a=a?{...a}:{placement:'home',title:'',body:'',link:'',cta:'Подробнее',active:true,sort:0,image_url:''};
    const f=$('#ad-form');f.innerHTML=`<div class="box" style="background:#151515;border-color:rgba(255,59,31,.4)"><h3>${a.id?'Изменить':'Новая'} реклама</h3>
     <div class="row2"><div class="field"><label>Где показывать</label><select class="input" id="af-pl">${Object.entries(PL).map(([k,v])=>`<option value="${k}" ${a.placement===k?'selected':''}>${v}</option>`).join('')}</select></div>
     <div class="field"><label>Порядок (меньше = выше)</label><input class="input" id="af-so" type="number" value="${a.sort}"></div></div>
     <div class="field"><label>Заголовок</label><input class="input" id="af-ti" maxlength="120" value="${esc(a.title)}"></div>
     <div class="field"><label>Текст</label><textarea class="input" id="af-bo" maxlength="600" rows="3">${esc(a.body)}</textarea></div>
     <div class="row2"><div class="field"><label>Ссылка</label><input class="input" id="af-li" value="${esc(a.link||'')}" placeholder="https://партнёр.kz"></div><div class="field"><label>Текст кнопки</label><input class="input" id="af-ct" value="${esc(a.cta)}"></div></div>
     <div class="field"><label>Картинка</label><div style="display:flex;gap:12px;align-items:center"><div class="ad-img" id="af-img" style="width:96px;height:64px;${a.image_url?`background-image:url('${esc(a.image_url)}')`:''}"></div><button type="button" class="btn btn-ghost btn-sm" id="af-up">Загрузить</button><button type="button" class="btn btn-ghost btn-sm" id="af-rm">Убрать</button></div></div>
     <label class="check"><input type="checkbox" id="af-ac" ${a.active?'checked':''}> Показывать сразу</label>
     <div style="display:flex;gap:10px"><button class="btn btn-red btn-sm" id="af-save">Сохранить рекламу</button><button class="btn btn-ghost btn-sm" id="af-cancel">Отмена</button></div></div>`;
    $('#af-up').onclick=async()=>{try{const u=await pickUpload('ad',1200);if(u){a.image_url=u;$('#af-img').style.backgroundImage=`url('${u}')`}}catch(x){J.toast(x.message)}};
    $('#af-rm').onclick=()=>{a.image_url='';$('#af-img').style.backgroundImage=''};
    $('#af-cancel').onclick=()=>f.innerHTML='';
    $('#af-save').onclick=async()=>{Object.assign(a,{placement:$('#af-pl').value,sort:+$('#af-so').value||0,title:$('#af-ti').value.trim(),body:$('#af-bo').value.trim(),link:$('#af-li').value.trim(),cta:$('#af-ct').value.trim()||'Подробнее',active:$('#af-ac').checked});
      if(!a.title&&!a.body&&!a.image_url)return J.toast('Добавьте заголовок, текст или картинку');
      if(a.link&&!/^(https?:\/\/|mailto:|tel:|[a-z0-9-]+\.html)/i.test(a.link))return J.toast('Ссылка должна начинаться с https://');
      try{await A.saveAd(a);list=await A.ads();f.innerHTML='';drawList();J.toast('Реклама сохранена и опубликована')}catch(x){J.toast(x.message)}};
    f.scrollIntoView({behavior:'smooth',block:'center'})}
  $('#ad-new').onclick=()=>form();drawList()},

async team(m){const DEF=[['Автор ZHILU','Основатель · идея и разработка','Сделал сайт, карту и базу. Пишите через форму ниже'],['Ищем: ML-инженера','Открытая роль','Научить нейросеть находить проталины на фото'],['Ищем: теплосеть-партнёра','Открытая роль','Один район для пилота этой зимой'],['Ищем: SMM и дизайн','Открытая роль','Instagram, TikTok, ролики про утечки']];
  while(S.team.length<4)S.team.push({});
  m.innerHTML=`<h2>Команда и фото</h2><p class="sub">Карточки на странице «О нас». Пустое поле = стандартный текст.</p><div class="row2">${DEF.map((d,i)=>{const t=S.team[i];return`<div class="box"><div style="display:flex;gap:16px">
    <div class="img-prev" id="tp-${i}" style="width:120px;aspect-ratio:3/4;flex:none;${t.photo?`background-image:url('${esc(t.photo)}')`:''}">${t.photo?'':'нет фото'}</div>
    <div style="flex:1"><div class="field"><label>Имя</label><input class="input" data-tm="${i}.name" placeholder="${esc(d[0])}" value="${esc(t.name||'')}"></div>
    <div class="field"><label>Роль</label><input class="input" data-tm="${i}.role" placeholder="${esc(d[1])}" value="${esc(t.role||'')}"></div></div></div>
    <div class="field"><label>О человеке</label><input class="input" data-tm="${i}.text" placeholder="${esc(d[2])}" value="${esc(t.text||'')}"></div>
    <button class="btn btn-ghost btn-sm" data-tu="${i}">Загрузить фото</button> <button class="btn btn-ghost btn-sm" data-tr="${i}">Убрать фото</button></div>`}).join('')}</div>`;
  const prev=i=>{const p=$('#tp-'+i),u=S.team[i].photo;p.style.backgroundImage=u?`url('${u}')`:'';p.textContent=u?'':'нет фото'};
  $$('[data-tm]',m).forEach(inp=>inp.oninput=()=>{const [i,k]=inp.dataset.tm.split('.');if(inp.value.trim())S.team[i][k]=inp.value.trim();else delete S.team[i][k];touch()});
  $$('[data-tu]',m).forEach(b=>b.onclick=async()=>{try{const u=await pickUpload('team',900);if(u){S.team[b.dataset.tu].photo=u;prev(b.dataset.tu);touch()}}catch(x){J.toast(x.message)}});
  $$('[data-tr]',m).forEach(b=>b.onclick=()=>{delete S.team[b.dataset.tr].photo;prev(b.dataset.tr);touch()})},

async reports(m){let rep=await A.reports();
  const draw=()=>{m.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:start;gap:16px;flex-wrap:wrap"><div><h2>Заявки</h2><p class="sub">Все реальные заявки жителей (демо-точки здесь не показываются). Статус меняется сразу.</p></div><button class="btn btn-ghost btn-sm" id="csv">⬇ Скачать для Excel (CSV)</button></div><div class="box" style="overflow:auto">${rep.length?`<table class="tbl"><tr><th>ID</th><th>Тип</th><th>Где</th><th>Дата</th><th>👍</th><th>Статус</th><th></th></tr>${rep.map(r=>`<tr><td class="mono">${esc(r.id)}</td><td>${esc(J.TYPES[r.type].t)}${r.photo?` <a href="${esc(r.photo)}" target="_blank" class="red">фото</a>`:''}</td><td>${esc(r.city)}, ${esc(r.addr)}${r.comment?`<div class="muted" style="font-size:12.5px">«${esc(r.comment)}»</div>`:''}</td><td>${J.fmtDate(r.date)}</td><td>${r.votes}</td><td><select class="input" data-rs="${esc(r.id)}">${Object.entries(J.STATUS).map(([k,v])=>`<option value="${k}" ${k===r.status?'selected':''}>${v.t}</option>`).join('')}</select></td><td><button class="ib" data-rd="${esc(r.id)}" title="Удалить">🗑</button></td></tr>`).join('')}</table>`:'<p class="muted">Заявок пока нет.</p>'}</div>`;
    $$('[data-rs]',m).forEach(s=>s.onchange=async()=>{try{await J.Data.setStatus(s.dataset.rs,s.value);J.toast('Статус обновлён'+(s.value==='done'?' · автору +100 баллов':''))}catch(x){J.toast(x.message)}});
    $('#csv').onclick=()=>{const head=['ID','Дата','Город','Адрес','Тип','Риск','Статус','Подтверждений','Потери Гкал/сут','Температура в квартире','Комментарий','Фото'];
      const rows=rep.map(r=>[r.id,new Date(r.date).toLocaleString('ru-RU'),r.city,r.addr,J.TYPES[r.type].t,['','низкий','средний','высокий'][r.sev],J.STATUS[r.status].t,r.votes,r.loss,r.roomTemp??'',r.comment||'',r.photo||'']);
      const csv='\ufeff'+[head,...rows].map(x=>x.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='zhilu-zayavki-'+new Date().toISOString().slice(0,10)+'.csv';a.click();J.toast('Файл скачан — откройте в Excel')};
    $$('[data-rd]',m).forEach(b=>b.onclick=async()=>{if(!confirm('Удалить заявку '+b.dataset.rd+'?'))return;try{await J.Data.deleteReport(b.dataset.rd);rep=rep.filter(r=>r.id!==b.dataset.rd);draw();J.toast('Удалено')}catch(x){J.toast(x.message)}})};draw()},

async users(m){let us=await A.users();const roles={resident:'Житель',osi:'ОСИ/КСК',utility:'Теплосеть',akimat:'Акимат'};
  const draw=()=>{m.innerHTML=`<h2>Пользователи</h2><p class="sub">«Теплосеть ✓» — может менять статусы заявок на карте. «Админ» — доступ к этой панели.</p><div class="box" style="overflow:auto"><table class="tbl"><tr><th>Имя</th><th>Почта</th><th>Город</th><th>Роль</th><th>Баллы</th><th>Теплосеть ✓</th><th>Админ</th></tr>${us.map(u=>`<tr><td><b>${esc(u.name||'—')}</b></td><td class="muted">${esc(u.email)}</td><td>${esc(u.city)}</td><td>${esc(roles[u.role]||u.role)}</td><td>${u.points}</td><td>${sw('uv-'+u.id,u.verified)}</td><td>${sw('ua-'+u.id,u.is_admin)}</td></tr>`).join('')}</table></div>`;
    us.forEach(u=>{const upd=async(e)=>{const v=$('#uv-'+u.id).checked,a=$('#ua-'+u.id).checked;
      if(e.target.id.startsWith('ua-')&&a&&!confirm(`Дать ${u.name||u.email} полный доступ к админ-панели?`)){e.target.checked=false;return}
      try{await A.setUser(u.id,v,a);u.verified=v;u.is_admin=a;J.toast('Права обновлены')}catch(x){J.toast(x.message);draw()}};
      $('#uv-'+u.id).onchange=upd;$('#ua-'+u.id).onchange=upd})};draw()},

async leads(m){let ls=await A.leads();const K={pilot:'Пилот',contact:'Контакты',newsletter:'Подписка',sos:'SOS',abuse:'Жалоба на заявку'};
  const draw=()=>{m.innerHTML=`<h2>Обращения</h2><p class="sub">Заявки на пилот, сообщения из «О нас», подписки и SOS.</p><div class="box" style="overflow:auto">${ls.length?`<table class="tbl"><tr><th>Тип</th><th>Дата</th><th>Содержание</th><th></th></tr>${ls.map(l=>`<tr><td><span class="status st-work">${esc(K[l.kind]||l.kind)}</span></td><td class="mono">${new Date(l.created_at).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</td><td>${Object.entries(l.payload||{}).map(([k,v])=>`<div><span class="muted">${esc(k)}:</span> ${esc(v)}</div>`).join('')}</td><td><button class="ib" data-ld="${l.id}" title="Удалить">🗑</button></td></tr>`).join('')}</table>`:'<p class="muted">Обращений пока нет.</p>'}</div>`;
    $$('[data-ld]',m).forEach(b=>b.onclick=async()=>{if(!confirm('Удалить обращение?'))return;try{await A.deleteLead(+b.dataset.ld);ls=ls.filter(l=>l.id!=b.dataset.ld);draw()}catch(x){J.toast(x.message)}})};draw()},
};
const h=location.hash.slice(1);show(VIEWS[h]?h:'dash');
window.addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(VIEWS[t]&&t!==cur)show(t)});
})();
