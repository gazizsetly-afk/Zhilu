(async()=>{const J=JYLU,$=J.$;if(!(await J.requireAuth()))return;const u=J.user;
const st={type:'melt',photo:null,lat:null,lng:null,sev:2,loss:30};
$('#types').innerHTML=Object.entries(J.TYPES).map(([k,v],i)=>`<button class="chip ${i?'':'on'}" data-v="${k}"><span style="color:${v.c}">●</span> ${v.t}</button>`).join('');
J.$$('#types .chip').forEach(b=>b.onclick=()=>{J.$$('#types .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');st.type=b.dataset.v;$('#rt-box').style.display=st.type==='apt'?'':'none'});

/* фото: сжимаем до 1024px */
function load(f){if(!f||!f.type.startsWith('image/'))return J.toast('Нужна картинка');const img=new Image();img.onload=()=>{const k=Math.min(1,1024/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);st.photo=c.toDataURL('image/jpeg',.78);$('#dropin').innerHTML=`<img src="${st.photo}" alt=""><p class="muted" style="font-size:13px;margin-top:10px">Нажмите, чтобы заменить</p>`};img.src=URL.createObjectURL(f)}
$('#file').onchange=e=>load(e.target.files[0]);
const d=$('#drop');['dragover','dragenter'].forEach(ev=>d.addEventListener(ev,e=>{e.preventDefault();d.classList.add('over')}));['dragleave','drop'].forEach(ev=>d.addEventListener(ev,e=>{e.preventDefault();d.classList.remove('over')}));d.addEventListener('drop',e=>load(e.dataTransfer.files[0]));

function go(n){J.$$('.panel').forEach((p,i)=>p.classList.toggle('on',i===n-1));J.$$('.steps div').forEach((s,i)=>s.classList.toggle('on',i<n));scrollTo({top:0,behavior:'smooth'});if(n===2&&map)setTimeout(()=>map.invalidateSize(),50);if(n===3)analyze()}
J.$$('[data-back]').forEach(b=>b.onclick=()=>go(+b.dataset.back));
$('#n1').onclick=()=>{if(st.type==='apt'){const t=$('#rt').value;if(t===''||isNaN(+t))return J.toast('Укажите температуру в квартире');st.roomTemp=+t}else st.roomTemp=null;go(2)};

const sel=$('#city');Object.keys(J.CITIES).forEach(c=>sel.add(new Option(c,c)));sel.value=J.CITIES[u.city]?u.city:'Астана';
let map=null,pin=null;
if(window.L){const touch=matchMedia('(pointer:coarse)').matches&&innerWidth<=1080;map=L.map('pmap',{dragging:!touch,tap:false,scrollWheelZoom:!touch}).setView(J.CITIES[sel.value],12);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map);
  const put=ll=>{st.lat=ll.lat;st.lng=ll.lng;if(pin)pin.setLatLng(ll);else pin=L.marker(ll,{icon:L.divIcon({className:'',html:'<div class="heat-pin" style="width:18px;height:18px;background:#ff3b1f"></div>',iconSize:[18,18]})}).addTo(map)};
  map.on('click',e=>put(e.latlng));sel.onchange=()=>map.flyTo(J.CITIES[sel.value],12);
  $('#geo').onclick=e=>{e.preventDefault();if(!navigator.geolocation)return J.toast('Геолокация недоступна');navigator.geolocation.getCurrentPosition(p=>{const ll=L.latLng(p.coords.latitude,p.coords.longitude);put(ll);map.flyTo(ll,15)},()=>J.toast('Не удалось определить местоположение'))};
}
$('#n2').onclick=()=>{if(!$('#addr').value.trim())return J.toast('Укажите адрес или ориентир');go(3)};

/* оценка: формула по типу признака, наличию фото и морозу (не нейросеть) */
function analyze(){$('#send').disabled=true;$('#ai').innerHTML='<div class="mono">Считаем с учётом погоды…</div><div style="overflow:hidden;margin-top:14px"><div class="scan"></div></div>';
  const wxP=J.Weather.city(sel.value);
  setTimeout(async()=>{const w=await wxP,T=w&&w.temp!=null?w.temp:null;
    const base={melt:.86,steam:.91,burst:.97,cold:.64,ice:.72,apt:.6}[st.type];
    /* проталина при сильном морозе — более уверенный признак утечки */
    const coldBoost=T==null?0:Math.max(0,Math.min(.06,(-T)/400));
    const conf=Math.min(99,Math.round((base-(st.photo?0:.15)+coldBoost+Math.random()*.04)*100));
    /* потери растут с разницей температур теплоносителя (~70°) и воздуха */
    const dT=T==null?80:Math.max(40,70-T),k=dT/80;
    st.sev=st.type==='burst'?3:st.type==='cold'?1:st.type==='apt'?(st.roomTemp<14?3:st.roomTemp<18?2:1):(T!=null&&T<=-20?3:2);
    st.loss=Math.round({melt:40,steam:65,burst:140,cold:12,ice:25,apt:8}[st.type]*k*(.85+Math.random()*.3));
    st.air=T;
    $('#ai').innerHTML=`<div class="mono" style="color:var(--sun)">✓ Готово · расчёт ZHILU: тип признака + мороз (не нейросеть)</div>
     <div class="kpis" style="margin:18px 0 0;grid-template-columns:repeat(3,1fr)"><div class="kpi"><span class="mono muted">Похоже на утечку</span><div class="v">${conf}%</div></div><div class="kpi"><span class="mono muted">Потери, Гкал/сут</span><div class="v">~${st.loss}</div></div><div class="kpi"><span class="mono muted">Риск прорыва</span><div class="v" style="color:${['','#ffd23f','#ff8a1f','#ff1f6a'][st.sev]}">${['','Низкий','Средний','Высокий'][st.sev]}</div></div></div>
     <p class="mono" style="font-size:11px;margin-top:14px;color:var(--sun)">${T!=null?`Воздух в ${J.Weather.in(sel.value)} сейчас ${J.Weather.fmt(T)}C (Open-Meteo) — учтено в расчёте потерь`:'Погода недоступна — расчёт по средней зимней температуре'}</p>
     <p class="muted" style="font-size:14px;margin-top:8px">${st.type==='burst'?'Похоже на аварийный прорыв — заявка уйдёт в теплосеть с пометкой «срочно».':(st.type==='apt'?(st.roomTemp<18?`В квартире ${st.roomTemp}°C — ниже нормы (+18 °C). После отправки поможем передать жалобу в акимат или 109.`:'Температура в норме, но заявка поможет увидеть проблемы дома.'):'Заявка попадёт на карту. После отправки сможете сразу передать её в акимат или 109.')}</p>`;$('#send').disabled=false},1800)}

$('#send').onclick=async()=>{const b=$('#send'),c=sel.value,[la,lo]=J.CITIES[c];b.disabled=true;b.firstChild.textContent='Отправляем… ';$('#err').textContent='';
  try{const rep=await J.Data.addReport({city:c,lat:st.lat??la+(Math.random()-.5)*.02,lng:st.lng??lo+(Math.random()-.5)*.03,type:st.type,sev:st.sev,addr:$('#addr').value.trim(),anon:$('#anon').checked,loss:st.loss,photo:st.photo,comment:$('#cm').value.trim(),roomTemp:st.roomTemp});
    J.toast('Заявка '+rep.id+' отправлена · +50 баллов');
    const goMap=()=>location.href='map.html?id='+encodeURIComponent(rep.id)+'&city='+encodeURIComponent(c);
    await J.openReportActions(rep,{title:'Заявка на карте! Теперь передайте её туда, где обязаны ответить'});
    const bg=document.querySelector('.modal-bg');
    if(bg)new MutationObserver((m,o)=>{if(!bg.isConnected){o.disconnect();goMap()}}).observe(document.body,{childList:true});else goMap()}
  catch(x){$('#err').textContent=x.message;b.disabled=false;b.firstChild.textContent='Отправить заявку · +50 '}};
})();
