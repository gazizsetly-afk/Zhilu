(async()=>{const J=JYLU,$=J.$,esc=J.esc;
[$('#dsel'),$('#pc')].forEach(s=>Object.keys(J.CITIES).forEach(c=>s.add(new Option(c,c))));
J.$$('[data-pilot]').forEach(b=>b.onclick=()=>$('#pilot').scrollIntoView({behavior:'smooth'}));
$('#pf').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;
  try{await J.Data.lead('pilot',J.formData(e.target));e.target.reset();J.toast('Заявка на пилот принята — ответим за 2 рабочих дня')}catch(x){J.toast(x.message)}b.disabled=false};
const all=await J.Data.reports();
function dash(c){$('#dc').textContent=c;
  J.Weather.city(c).then(w=>{const W=J.Weather,e=$('#dwx');if(!w||w.temp==null){e.textContent='';return}
    const mn=Math.min(...w.min),r=W.risk(mn);e.innerHTML=`Сейчас ${W.fmt(w.temp)}C · прогноз минимума на 3 дня ${W.fmt(mn)} · <span style="color:${r.c}">нагрузка на сети: ${r.t}</span>`});const r=all.filter(x=>x.city===c),a=r.filter(x=>x.status!=='done');
  $('#d1').textContent=a.length;$('#d2').textContent=a.filter(x=>x.sev===3).length;$('#d3').textContent=a.reduce((s,x)=>s+(x.loss||0),0);$('#d4').textContent=r.length-a.length;
  const M=window.ZHILU_MODEL,now=Date.now(),air=J.Weather.last&&J.Weather.last[c]!=null?J.Weather.last[c]:-15,pr=x=>M.priority(x.loss||0,x.sev||1,x.votes||0,(now-new Date(x.date))/864e5,air);
  const q=[...a].sort((x,y)=>pr(y)-pr(x)).slice(0,5);
  $('#dq').innerHTML=q.length?q.map((x,i)=>`<div class="list-row" style="grid-template-columns:40px 1fr auto auto;gap:14px"><span class="mono muted">${i+1}</span><div><b>${esc(x.addr)}</b><div class="muted" style="font-size:13px">${J.TYPES[x.type].t} · ~${x.loss} Гкал/сут${x.demo?' · демо':''}</div></div><span style="color:${['','#ffd23f','#ff8a1f','#ff1f6a'][x.sev]};font-weight:700;font-size:13px">${['','НИЗКИЙ','СРЕДНИЙ','ВЫСОКИЙ'][x.sev]}</span><a class="btn btn-ghost btn-sm" href="map.html?id=${encodeURIComponent(x.id)}&city=${encodeURIComponent(c)}">На карте</a></div>`).join(''):'<p class="muted" style="padding:16px 0">Очередь пуста.</p>'}
$('#dsel').value='Экибастуз';dash('Экибастуз');$('#dsel').onchange=e=>dash(e.target.value);
})();
