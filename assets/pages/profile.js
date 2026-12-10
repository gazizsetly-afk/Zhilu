(async()=>{
const J=JYLU,A=J.Auth,$=J.$,esc=J.esc;
if(!(await J.requireAuth()))return;
const roles={resident:'Житель',osi:'ОСИ / КСК',utility:'Теплосеть',akimat:'Акимат'};
let u=J.user;

function head(){u=J.user;const L=J.level(u.points);
  $('#nm').textContent=u.name;$('#lv').textContent=L.name;$('#ct').textContent='◎ '+u.city;
  $('#rl').textContent=(roles[u.role]||'Житель')+(u.verified?' ✓':'');
  $('#since').textContent='С нами с '+new Date(u.created).toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
  $('#pts').textContent=u.points+' баллов';$('#nx').textContent=L.next?('до «'+L.nextName+'» '+(L.next-u.points)):'максимум';
  $('#pb').style.width=(L.next?((u.points-L.prev)/(L.next-L.prev))*100:100)+'%';$('#o3').textContent=u.points;paint()}
function paint(){J.paintAvatar($('#av'),J.user);J.paintAvatar($('#av2'),J.user);J.paintAvatar(document.querySelector('#uchip .avatar'),J.user)}
head();document.addEventListener('DOMContentLoaded',paint);setTimeout(paint,300);

/* обзор + мои заявки */
const all=await J.Data.reports(),mine=all.filter(r=>r.author===u.id);
$('#o1').textContent=mine.length;$('#o2').textContent=mine.filter(r=>r.status==='done').length;$('#o4').textContent=mine.reduce((s,r)=>s+(r.loss||0),0);
$('#oc').textContent=u.city;
J.Weather.city(u.city).then(w=>{if(!w||w.temp==null)return;const W=J.Weather,r=W.risk(w.temp),tx=W.text(w.code);
  $('#owx').innerHTML=`<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span style="font-size:44px;font-weight:800;letter-spacing:-.04em;color:${r.c}">${W.fmt(w.temp)}</span><div><div>${tx.icon} ${tx.text}, ощущается ${W.fmt(w.feels)}</div><div class="muted" style="font-size:13px">ветер ${Math.round(w.wind)} м/с · мин. за 3 дня ${W.fmt(Math.min(...w.min))}</div></div><span class="wx-badge" style="color:${r.c}">риск для труб: ${r.t}</span></div>`});
const sevRow=r=>`<div class="list-row" style="grid-template-columns:14px 1fr auto;padding:12px 0"><span style="width:10px;height:10px;border-radius:50%;background:${J.TYPES[r.type].c}"></span><div><b style="font-size:14.5px">${J.TYPES[r.type].t}</b><div class="muted" style="font-size:13px">${esc(r.addr)}</div></div><span class="status ${J.STATUS[r.status].k}">${J.STATUS[r.status].t}</span></div>`;
const cityAct=all.filter(r=>r.city===u.city&&r.status!=='done').slice(0,5);
$('#ocity').innerHTML=cityAct.length?cityAct.map(sevRow).join(''):'<p class="muted">Активных утечек нет — тепло держится 🔥</p>';
const thumb=r=>r.photo?`<img src="${esc(r.photo)}" alt="" style="width:100%;height:100%;object-fit:cover">`:`<div style="width:100%;height:100%;background:radial-gradient(circle at 50% 60%,${J.TYPES[r.type].c},#200 70%)"></div>`;
$('#mylist').innerHTML=mine.length?mine.map(r=>`<a class="list-row" href="map.html?id=${encodeURIComponent(r.id)}&city=${encodeURIComponent(r.city)}"><div class="thumb">${thumb(r)}</div><div><div class="mono muted">${esc(r.id)} · ${J.fmtDate(r.date)} · 👍 ${r.votes}</div><b style="font-size:17px">${J.TYPES[r.type].t}</b><div class="muted" style="font-size:14px">${esc(r.city)}, ${esc(r.addr)} · ~${r.loss} Гкал/сут · ${'●'.repeat(r.sev)}${'○'.repeat(3-r.sev)}</div></div><div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end"><span class="status ${J.STATUS[r.status].k}">${J.STATUS[r.status].t}</span><button type="button" class="chip" data-del="${esc(r.id)}" style="color:var(--red2)">Удалить</button></div></a>`).join('')
 :`<div style="text-align:center;padding:70px 0"><h3 class="h2">Пока пусто</h3><p class="muted" style="margin:14px 0 24px">Увидели проталину или пар над землёй? Это ваша первая заявка.</p><a href="report.html" class="btn btn-red">Сообщить об утечке →</a></div>`;

$('#mylist').addEventListener('click',async e=>{const b=e.target.closest('[data-del]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(!confirm('Удалить заявку '+b.dataset.del+'? Её больше не будет на карте.'))return;
  b.disabled=true;try{await J.Data.deleteReport(b.dataset.del);b.closest('.list-row').remove();J.toast('Заявка удалена')}catch(x){J.toast(x.message);b.disabled=false}});

/* достижения */
const B=[['❄','Первый шаг','Зарегистрироваться',true],['📸','Первое фото','Отправить 1 заявку',mine.length>=1],['🔥','Пятёрка','5 заявок',mine.length>=5],['🛠','Починили!','Заявка устранена',mine.some(r=>r.status==='done')],['🛰','Разведчик','3 заявки',mine.length>=3],['🏆','Легенда степи','1500 баллов',u.points>=1500]];
$('#bdg').innerHTML=B.map(([i,t,d,ok])=>`<div class="badge ${ok?'':'lock'}"><div class="b">${i}</div><b>${t}</b><div class="muted" style="font-size:13px;margin-top:4px">${d}</div></div>`).join('');

/* рейтинг */
J.Data.rating(u.city).then(top=>{$('#rate').innerHTML=top.length?top.map((x,i)=>`<div class="list-row" style="grid-template-columns:60px 44px 1fr auto;${x.me?'background:rgba(255,59,31,.08);padding-inline:14px;border-radius:12px':''}"><span class="h3 ${i<3?'red':''}">${String(i+1).padStart(2,'0')}</span><div class="avatar${x.avatar?' has-img':''}" style="width:36px;height:36px;font-size:13px;${x.avatar?`background-image:url('${esc(x.avatar)}')`:''}">${esc(J.initials(x.n))}</div><b>${esc(x.n)}${x.me?' (вы)':''}</b><span class="mono">${x.p} pts</span></div>`).join(''):'<p class="muted">Пока никого — станьте первым в своём городе.</p>'});

/* аватарка */
async function saveAvatar(dataUrl,msg){try{const url=dataUrl?await A.uploadAvatar(dataUrl):null;await A.update({avatar:url});paint();J.toast(msg)}catch(e){J.toast(e.message)}}
async function fromFile(f){if(!f||!f.type.startsWith('image/'))return J.toast('Нужна картинка');try{await saveAvatar(await J.squareImage(URL.createObjectURL(f)),'Аватарка обновлена')}catch(e){J.toast('Не удалось загрузить фото')}}
$('#avfile').onchange=e=>fromFile(e.target.files[0]);$('#avfile2').onchange=e=>fromFile(e.target.files[0]);
$('#avdel').onclick=()=>saveAvatar(null,'Аватарка убрана');
const pres=[3,8,15,27,42,61,77,93].map(J.thermalAvatar);
$('#avp').innerHTML=pres.map((p,i)=>`<button type="button" data-i="${i}" style="background-image:url(${p})" aria-label="Тепловая аватарка ${i+1}"></button>`).join('');
J.$$('#avp button').forEach(b=>b.onclick=()=>saveAvatar(pres[b.dataset.i],'Аватарка обновлена'));

/* настройки */
const sct=$('#s-ct');Object.keys(J.CITIES).forEach(c=>sct.add(new Option(c,c)));
$('#s-nm').value=u.name;$('#s-em').value=u.email;sct.value=u.city;$('#s-bio').value=u.bio||'';
$('#n-sms').checked=!!u.notify?.sms;$('#n-em').checked=!!u.notify?.email;$('#n-push').checked=!!u.notify?.push;
$('#sf').onsubmit=async e=>{e.preventDefault();if($('#s-nm').value.trim().length<2)return J.toast('Имя слишком короткое');
  try{await A.update({name:$('#s-nm').value.trim(),city:sct.value,bio:$('#s-bio').value,notify:{sms:$('#n-sms').checked,email:$('#n-em').checked,push:$('#n-push').checked}});J.toast('Сохранено');setTimeout(()=>location.reload(),700)}catch(x){J.toast(x.message)}};
$('#pf').onsubmit=async e=>{e.preventDefault();const er=$('#perr');er.textContent='';
  if($('#p-new').value.length<6)return er.textContent='Новый пароль — минимум 6 символов.';
  try{await A.changePassword($('#p-old').value,$('#p-new').value);e.target.reset();J.toast('Пароль обновлён')}catch(x){er.textContent=x.message}};
const out=async()=>{await A.logout();location.href='index.html'};$('#lo2').onclick=out;$('#lo3').onclick=out;
$('#del').onclick=async()=>{if(!confirm('Удалить аккаунт и все ваши заявки? Это нельзя отменить.'))return;try{await A.remove();location.href='index.html'}catch(x){J.toast(x.message)}};
/* Telegram */
const tgBtn=$('#tg-link');
if(tgBtn){if(!(window.ZHILU_CONFIG||{}).telegramBot){tgBtn.textContent='Бот скоро появится';tgBtn.disabled=true}
  tgBtn.onclick=async()=>{try{const url=await A.telegramLink();window.open(url,'_blank','noopener');J.toast('Откройте Telegram и нажмите «Start»')}catch(x){J.toast(x.message)}};
  const bot=((window.ZHILU_CONFIG||{}).telegramBot||'').replace(/^@/,'');
  /* статус привязки: проверяем при открытии и когда человек возвращается из Telegram */
  const tgDraw=async()=>{const ok=await A.telegramLinked();if(ok===null)return;
    $('#tg-state').hidden=!ok;tgBtn.hidden=ok;$('#tg-unlink').hidden=!ok;$('#tg-open').hidden=!ok||!bot;if(bot)$('#tg-open').href='https://t.me/'+bot;
    tgBtn.closest('.card').classList.toggle('tg-linked',ok);return ok};
  tgDraw();let was=null;
  document.addEventListener('visibilitychange',async()=>{if(document.visibilityState!=='visible')return;const ok=await tgDraw();if(ok&&was===false)J.toast('Telegram привязан ✓');was=ok});
  A.telegramLinked().then(v=>{was=v});
  $('#tg-unlink').onclick=async()=>{if(!confirm('Отвязать Telegram? Уведомления о заявках перестанут приходить в бот.'))return;try{await A.telegramUnlink();await tgDraw();J.toast('Telegram отвязан')}catch(x){J.toast(x.message)}}}
/* SOS: экстренные номера + заявка «нет отопления в доме» на карте + готовая жалоба в акимат */
$('#sos').onclick=()=>{const m=J.modal(`<div style="display:flex;justify-content:space-between;gap:12px"><h3 class="h3">Пропало отопление</h3><button class="btn btn-ghost btn-sm" data-close>✕</button></div>
  <p class="muted" style="font-size:14px;margin-top:6px">Если есть угроза жизни (дети, пожилые, прорыв горячей воды) — сразу звоните:</p>
  <div class="share-row" style="margin:12px 0 18px">${J.EMERGENCY.map(([n,t])=>`<a class="btn ${n==='112'?'btn-red':'btn-ghost'} btn-sm" href="tel:${n}">📞 ${n} · ${t}</a>`).join('')}</div>
  <form id="sos-f"><div class="field"><label>Адрес дома</label><input class="input" id="sos-a" required placeholder="ул. Абая, 45"></div>
  <div class="field" style="max-width:260px"><label>Температура в квартире, °C</label><input class="input" id="sos-t" type="number" step="0.5" min="-30" max="40" required placeholder="12"></div>
  <p class="muted" style="font-size:13px;margin-bottom:12px">Мы поставим ваш дом на карту как «Холодно в квартире» (риск высокий), соседи смогут подтвердить, а вы — сразу отправить жалобу в 109 или eOtinish.</p>
  <button class="btn btn-red">Поставить дом на карту и подать жалобу</button></form>`);
  m.el.querySelector('#sos-f').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;
    const [la,lo]=J.CITIES[u.city]||J.CITIES['Астана'],t=+m.el.querySelector('#sos-t').value;
    try{const rep=await J.Data.addReport({city:J.CITIES[u.city]?u.city:'Астана',lat:la+(Math.random()-.5)*.02,lng:lo+(Math.random()-.5)*.03,type:'apt',sev:t<14?3:2,addr:m.el.querySelector('#sos-a').value.trim(),loss:8,comment:'SOS: отопление пропало',roomTemp:t});
      J.Data.lead('sos',{city:u.city,addr:rep.addr,temp:t,report:rep.id}).catch(()=>{});
      m.close();J.toast('Дом на карте · +50 баллов');J.openReportActions(rep,{title:'Теперь отправьте жалобу — так её обязаны рассмотреть'})}
    catch(x){J.toast(x.message);b.disabled=false}}};

/* табы */
function show(t){J.$$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));J.$$('.panel').forEach(p=>p.classList.toggle('on',p.id==='p-'+t))}
J.$$('.tabs button').forEach(b=>b.onclick=()=>{show(b.dataset.t);history.replaceState(null,'','#'+b.dataset.t)});
const h=location.hash.slice(1);if(h&&document.getElementById('p-'+h))show(h);
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(document.getElementById('p-'+h))show(h)});
})();
