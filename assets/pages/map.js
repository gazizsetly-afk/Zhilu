(async()=>{
const J=JYLU,$=J.$,esc=J.esc;
const q=new URLSearchParams(location.search);
Object.keys(J.CITIES).forEach(c=>$('#city').add(new Option(c,c)));
let fType=null,fStat=null,fCity=q.get('city')||'';$('#city').value=fCity;
$('#flt').innerHTML='<button class="chip on" data-v="">Все типы</button>'+Object.entries(J.TYPES).map(([k,v])=>`<button class="chip" data-v="${k}"><span style="color:${v.c}">●</span> ${v.t}</button>`).join('');
$('#sflt').innerHTML='<button class="chip on" data-v="">Любой статус</button>'+Object.entries(J.STATUS).map(([k,v])=>`<button class="chip" data-v="${k}">${v.t}</button>`).join('');
const bind=(sel,cb)=>J.$$(sel+' .chip').forEach(b=>b.onclick=()=>{J.$$(sel+' .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');cb(b.dataset.v||null);draw()});
bind('#flt',v=>fType=v);bind('#sflt',v=>fStat=v);
$('#city').onchange=e=>{fCity=e.target.value;draw(true)};

let map=null,layer=null;
if(window.L){
  /* на телефоне один палец листает страницу, а карту двигают двумя пальцами — иначе со страницы карты не уйти */
  const touch=matchMedia('(pointer:coarse)').matches&&innerWidth<=1080;
  map=L.map('map',{dragging:!touch,tap:false,scrollWheelZoom:!touch}).setView([48.5,68],5);
  if(touch){const h=document.createElement('div');h.className='map-hint';h.textContent=window.ZHILU_LANG==='kk'?'Картаны екі саусақпен жылжытыңыз':'Двигайте карту двумя пальцами';$('#map').appendChild(h);
    $('#map').addEventListener('touchstart',e=>{if(e.touches.length>1)h.style.opacity=0},{passive:true});}
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:18}).addTo(map);
  layer=L.layerGroup().addTo(map);
}else{$('#map').innerHTML='<div style="display:grid;place-items:center;height:100%;color:#888">Карта не загрузилась — проверьте интернет</div>'}

$('#list').innerHTML='<p class="muted" style="padding:24px">Загружаем заявки…</p>';
await J.ready;
let all=await J.Data.reports();
let fwd=await J.Data.forwards().catch(()=>({}));
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const r=all.find(x=>x.id===b.dataset.act);if(r)J.openReportActions(r).then(()=>{})});
const staff=()=>J.user&&J.user.verified;
function stats(){$('#cnt').textContent=all.length;$('#act').textContent=all.filter(r=>r.status!=='done').length}
stats();

const markers={};
function popup(r){const T=J.TYPES[r.type],S=J.STATUS[r.status];
  return `${r.photo?`<img src="${esc(r.photo)}" alt="" style="width:100%;max-height:150px;object-fit:cover;border-radius:8px;margin-bottom:10px">`:''}<div class="mono" style="opacity:.6;font-size:10px">${esc(r.id)} · ${J.fmtDate(r.date)}${r.demo?' · демо':''}</div><b style="font-size:16px;display:block;margin:4px 0">${T.t}</b><div style="font-size:13px;opacity:.75">${esc(r.city)}, ${esc(r.addr)}</div>${r.comment?`<div style="font-size:13px;margin-top:6px;opacity:.85">«${esc(r.comment)}»</div>`:''}<div style="display:flex;gap:8px;align-items:center;margin-top:10px"><span class="status ${S.k}">${S.t}</span><span style="font-size:12px;opacity:.7">~${r.loss} Гкал/сут · 👍 <span data-v="${esc(r.id)}">${r.votes}</span></span></div>
  ${r.roomTemp!=null?`<div style="font-size:13px;margin-top:6px">🌡 В квартире: <b>${esc(r.roomTemp)}°C</b></div>`:''}
  ${(fwd[r.id]||[]).length?`<div class="mono" style="font-size:10.5px;margin-top:8px;color:#7dffa8">📨 Передано: ${(fwd[r.id]).map(k=>esc((J.OFFICIAL[k]||{}).t||k)).join(', ')}</div>`:''}
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-red btn-sm" data-vote="${esc(r.id)}">Вижу тоже</button><button class="btn btn-ghost btn-sm" data-act="${esc(r.id)}">Передать в акимат · поделиться</button></div>
  ${staff()&&!r.demo?`<div style="margin-top:12px;border-top:1px solid rgba(255,255,255,.12);padding-top:10px"><div class="mono" style="font-size:10px;opacity:.6;margin-bottom:6px">Теплосеть: статус</div><select class="input" data-st="${esc(r.id)}" style="padding:8px 10px">${Object.entries(J.STATUS).map(([k,v])=>`<option value="${k}" ${k===r.status?'selected':''}>${v.t}</option>`).join('')}</select></div>`:''}`}
function draw(fit){
  const rows=all.filter(r=>(!fType||r.type===fType)&&(!fStat||r.status===fStat)&&(!fCity||r.city===fCity));
  $('#list').innerHTML=rows.length?rows.map(r=>`<div class="map-item" data-id="${esc(r.id)}"><span class="dot" style="background:${J.TYPES[r.type].c};box-shadow:0 0 10px ${J.TYPES[r.type].c}"></span><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:14.5px">${J.TYPES[r.type].t}</b><span class="mono muted" style="font-size:10px">${J.fmtDate(r.date)}${r.demo?' · демо':''}</span></div><div class="muted" style="font-size:13px">${esc(r.city)}, ${esc(r.addr)}</div><span class="status ${J.STATUS[r.status].k}" style="display:inline-block;margin-top:8px">${J.STATUS[r.status].t}</span></div></div>`).join(''):'<p class="muted" style="padding:24px">Ничего не найдено под эти фильтры.</p>';
  if(!map)return;layer.clearLayers();
  rows.forEach(r=>{const c=J.TYPES[r.type].c,s=8+r.sev*5;
    const m=L.marker([r.lat,r.lng],{icon:L.divIcon({className:'',html:`<div class="heat-pin" style="width:${s}px;height:${s}px;background:${r.status==='done'?'#3a3a3a':c}"></div>`,iconSize:[s,s]})}).bindPopup(()=>popup(r),{maxWidth:260});
    layer.addLayer(m);markers[r.id]=m});
  J.$$('.map-item').forEach(el=>el.onclick=()=>{const m=markers[el.dataset.id];map.flyTo(m.getLatLng(),13,{duration:.8});setTimeout(()=>m.openPopup(),850)});
  if(fit&&fCity)map.flyTo(J.CITIES[fCity],12,{duration:.8});else if(fit)map.flyTo([48.5,68],5);
}
/* клики внутри попапа */
document.addEventListener('click',async e=>{const b=e.target.closest('[data-vote]');if(!b)return;
  if(!J.user){location.href='login.html?next='+encodeURIComponent('map.html?id='+b.dataset.vote);return}
  b.disabled=true;
  try{const res=await J.Data.vote(b.dataset.vote);
    if(res==='demo'){J.toast('Это демо-точка — подтверждать можно настоящие заявки');b.disabled=false;return}
    if(res==='already'){J.toast('Вы уже подтвердили эту утечку');b.textContent='Уже подтверждено';return}
    const r=all.find(x=>x.id===b.dataset.vote);if(r){r.votes++;const v=document.querySelector(`[data-v="${CSS.escape(r.id)}"]`);if(v)v.textContent=r.votes}
    b.textContent='Спасибо! +5 баллов';J.toast('Подтверждение учтено · +5 баллов')}
  catch(x){J.toast(x.message);b.disabled=false}});
document.addEventListener('change',async e=>{const s=e.target.closest('[data-st]');if(!s)return;
  try{await J.Data.setStatus(s.dataset.st,s.value);const r=all.find(x=>x.id===s.dataset.st);if(r)r.status=s.value;stats();draw();J.toast('Статус обновлён')}catch(x){J.toast(x.message)}});

draw(!!fCity);

/* живая погода: подписи температур на карте + строка по выбранному городу */
const W=J.Weather,wxLine=document.createElement('div');wxLine.className='mono';wxLine.style.cssText='margin-top:12px;font-size:11px;color:var(--sun)';$('#sflt').after(wxLine);
const wxLayer=window.L?L.layerGroup():null;let wxOn=true;
const wxChip=document.createElement('button');wxChip.className='chip on';wxChip.textContent='🌡 Температура на карте';$('#sflt').append(wxChip);
W.all().then(wx=>{
  if(wxLayer){Object.entries(wx).forEach(([n,w])=>{if(w.temp==null)return;const r=W.risk(w.temp);
    wxLayer.addLayer(L.marker(J.CITIES[n],{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:`<span class="wx-pin" style="border-color:${r.c}">${W.fmt(w.temp)} <span style="opacity:.6;font-weight:500">${esc(n)}</span></span>`,iconSize:[0,0]})}))});
    wxLayer.addTo(map)}
  const upd=()=>{const n=$('#city').value,w=n&&wx[n];wxLine.textContent=w?`Сейчас в ${W.in(n)}: ${W.fmt(w.temp)}, ощущается ${W.fmt(w.feels)} · ветер ${Math.round(w.wind)} м/с · риск для труб: ${W.risk(w.temp).t}`:''};
  upd();$('#city').addEventListener('change',upd)});
wxChip.onclick=()=>{wxOn=!wxOn;wxChip.classList.toggle('on',wxOn);if(wxLayer)wxOn?wxLayer.addTo(map):wxLayer.remove()};
/* «Мой дом»: найти адрес и показать, что происходит рядом */
const home=document.createElement('form');home.className='home-search';
home.innerHTML=`<div class="mono muted" style="margin:16px 0 8px">🏠 Проверить мой дом</div><div style="display:flex;gap:6px"><input class="input" id="h-q" placeholder="Улица и дом, например Абая 45" style="padding:11px 14px"><button class="btn btn-red btn-sm">Найти</button></div><div id="h-res"></div>`;
$('#city').after(home);
let homePin=null,homeCircle=null;
const dist=(a,b,c,d)=>{const R=6371e3,t=x=>x*Math.PI/180,dl=t(c-a),dn=t(d-b),h=Math.sin(dl/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
home.onsubmit=async e=>{e.preventDefault();const qq=$('#h-q').value.trim();if(!qq)return;const city=$('#city').value||(J.user&&J.user.city)||'';
  const res=$('#h-res');res.innerHTML='<p class="muted" style="font-size:13px;margin-top:8px">Ищем адрес…</p>';
  try{const u=`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kz&accept-language=ru&q=${encodeURIComponent(qq+(city?', '+city:''))}`;
    const [g]=await (await fetch(u)).json();
    if(!g){res.innerHTML='<p class="muted" style="font-size:13px;margin-top:8px">Адрес не найден. Выберите город выше и попробуйте «улица, дом».</p>';return}
    const lat=+g.lat,lng=+g.lon;
    const near=all.map(r=>({r,d:dist(lat,lng,r.lat,r.lng)})).filter(x=>x.d<1500).sort((a,b)=>a.d-b.d);
    const act=near.filter(x=>x.r.status!=='done');
    let wxTxt='';const cn=Object.keys(J.CITIES).sort((a,b)=>dist(lat,lng,...J.CITIES[a])-dist(lat,lng,...J.CITIES[b]))[0];
    const w=await J.Weather.city(cn);if(w&&w.temp!=null){const rk=J.Weather.risk(Math.min(...w.min));wxTxt=`<div style="margin-top:6px">Мороз сейчас ${J.Weather.fmt(w.temp)}, до ${J.Weather.fmt(Math.min(...w.min))} за 3 дня · риск для труб: <b style="color:${rk.c}">${rk.t}</b></div>`}
    res.innerHTML=`<div class="home-card"><b>${esc(g.display_name.split(',').slice(0,3).join(','))}</b>
      <div style="margin-top:6px">В радиусе 1,5 км: <b>${near.length}</b> заявок, активных <b class="red">${act.length}</b>${near[0]?` · ближайшая в ${Math.round(near[0].d)} м`:''}</div>${wxTxt}
      <div class="share-row" style="margin-top:10px"><a class="btn btn-red btn-sm" href="report.html">+ Сообщить о проблеме</a></div></div>`;
    if(map){if(homePin){homePin.remove();homeCircle.remove()}
      homeCircle=L.circle([lat,lng],{radius:1500,color:'#ff3b1f',weight:1,fillOpacity:.06}).addTo(map);
      homePin=L.marker([lat,lng],{icon:L.divIcon({className:'',html:'<div style="font-size:26px;transform:translate(-50%,-90%)">🏠</div>',iconSize:[0,0]})}).addTo(map);
      map.flyTo([lat,lng],14,{duration:.8})}
  }catch(x){res.innerHTML='<p class="muted" style="font-size:13px;margin-top:8px">Поиск адреса временно недоступен.</p>'}};

const hid=q.get('id');if(hid&&markers[hid]){setTimeout(()=>{map.setView(markers[hid].getLatLng(),14);markers[hid].openPopup()},300)}
})();
