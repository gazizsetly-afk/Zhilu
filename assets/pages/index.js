(async()=>{
const J=JYLU,W=J.Weather,$=J.$,esc=J.esc;
/* реальные цифры из базы */
J.Data.stats().then(s=>{const set=(id,v)=>{const e=document.getElementById(id);if(e)e.dataset.count=v};
  set('k1',s.reports);set('k2',s.users);set('k3',s.done);
  const u=document.getElementById('k-upd');if(u)u.textContent=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  J.counters()}).catch(e=>console.warn(e));
/* живая погода по городам */
const wx=await W.all(),names=Object.keys(wx).filter(n=>wx[n]&&wx[n].temp!=null).sort((a,b)=>wx[a].temp-wx[b].temp);
const g=document.getElementById('wx-grid');if(!g)return;
if(!names.length){g.innerHTML='<p class="muted">Погода временно недоступна.</p>';return}
g.innerHTML=names.map(n=>{const w=wx[n],r=W.risk(w.temp),tx=W.text(w.code),mn=Math.min(...w.min.filter(x=>x!=null));
  return`<a class="wx" href="map.html?city=${encodeURIComponent(n)}" title="Ощущается как ${W.fmt(w.feels)} · ветер ${Math.round(w.wind)} м/с"><div class="c">${esc(n)}</div><div class="t" style="color:${r.c}">${W.fmt(w.temp)}</div><div class="s">${tx.icon} ${tx.text} · ветер ${Math.round(w.wind)} м/с</div><div class="s">мин. за 3 дня: ${W.fmt(mn)}</div><i style="background:${r.c}"></i></a>`}).join('');
const c=names[0],w=wx[c],cold=names.filter(n=>wx[n].temp<=-15).length;
document.getElementById('wx-cold').textContent=`Холоднее всего: ${c} ${W.fmt(w.temp)} · городов ниже −15°: ${cold} из ${names.length}`;
})();
/* новости Казахстана и курс тенге */
(async()=>{const J=JYLU,L=J.Live,esc=J.esc,d=await L.load();
  const hn=document.getElementById('h-news'),hf=document.getElementById('h-fx');if(!hn)return;
  const items=((d.news||{}).items||[]),heat=items.filter(n=>n.heat).slice(0,2),rest=items.filter(n=>!heat.includes(n)).slice(0,6-heat.length);
  const safe=u=>/^https?:\/\//.test(u||'')?u:'#';
  hn.innerHTML=[...heat,...rest].map(n=>`<a class="hn" href="${esc(safe(n.link))}" target="_blank" rel="noopener"><time>${esc(L.ago(n.date))}</time><div><b>${n.heat?'🔥 ':''}${esc(n.title)}</b><span>${esc(n.source)} ↗</span></div></a>`).join('')||'<p class="muted">Новости временно недоступны.</p>';
  const r=(d.rates||{}).items||[];document.getElementById('h-fx-date').textContent=d.rates&&d.rates.date?'на '+d.rates.date:'';
  hf.innerHTML=r.filter(x=>['USD','EUR','RUB','CNY','KGS','UZS'].includes(x.code)).map(x=>`<div class="hfx"><b>${x.quant>1?x.quant+" ":""}${x.code}</b><span>${L.num(x.rate)} ₸ ${L.arrow(x.change)}</span></div>`).join('')||'<p class="muted">Курсы недоступны</p>';
})();
