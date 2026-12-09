(async()=>{
const J=JYLU,L=J.Live,$=J.$,esc=J.esc;
const data=await L.load(),news=(data.news||{}).items||[],rates=(data.rates||{}).items||[];
$('#upd').textContent=data.updated?'Обновлено '+L.ago(data.updated)+' · источники: '+((data.news||{}).sources||[]).join(', '):'Данные временно недоступны';

/* новости */
let filter='all',shown=20;
const srcs=[...new Set(news.map(n=>n.source))];
$('#flt').innerHTML=[['all','Все'],['heat','🔥 Тепло, ЖКХ, аварии'],...srcs.map(s=>['s:'+s,s])].map(([k,t],i)=>`<button class="chip ${i?'':'on'}" data-f="${esc(k)}">${esc(t)}</button>`).join('');
J.$$('#flt .chip').forEach(b=>b.onclick=()=>{J.$$('#flt .chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');filter=b.dataset.f;shown=20;draw()});
const safe=u=>/^https?:\/\//.test(u||'')?u:'#';
function draw(){const rows=news.filter(n=>filter==='all'||(filter==='heat'?n.heat:n.source===filter.slice(2)));
  $('#list').innerHTML=rows.length?rows.slice(0,shown).map(n=>`<a class="nw" href="${esc(safe(n.link))}" target="_blank" rel="noopener"><time>${esc(L.ago(n.date))}</time><div><b>${esc(n.title)}</b><div class="src">${esc(n.source)} ↗${n.heat?'<span class="hot">тепло · ЖКХ</span>':''}</div></div></a>`).join(''):'<p class="muted" style="padding:20px 0">Сейчас нет новостей по этому фильтру.</p>';
  $('#more').style.display=rows.length>shown?'':'none'}
$('#more').onclick=()=>{shown+=20;draw()};draw();

/* курсы */
$('#fx-date').textContent=data.rates&&data.rates.date?'на '+data.rates.date+' · изменение к прошлому дню':'';
$('#fx').innerHTML=rates.length?rates.map(r=>`<tr><td class="code">${esc(r.code)}</td><td class="muted" style="font-size:13px">${r.quant>1?r.quant+' ':''}${esc(r.name)}</td><td><b>${L.num(r.rate)}</b> ₸</td><td style="font-size:12.5px">${L.arrow(r.change)} ${r.change!=null?L.num(Math.abs(r.change)):''}</td></tr>`).join(''):'<tr><td class="muted">Курсы временно недоступны</td></tr>';

/* конвертер */
const sel=$('#c-cur');rates.forEach(r=>sel.add(new Option(`${r.code} — ${r.name}`,r.code)));
let rev=false;
function conv(){const r=rates.find(x=>x.code===sel.value);if(!r)return;const per=r.rate/r.quant,a=+$('#c-a').value||0;
  $('#c-l1').textContent='Сумма, '+(rev?'KZT':r.code);$('#c-l2').textContent='Будет, '+(rev?r.code:'KZT');
  $('#c-b').value=L.num(rev?a/per:a*per)}
$('#c-a').oninput=conv;sel.onchange=conv;$('#c-sw').onclick=()=>{rev=!rev;conv()};conv();
if(location.hash==='#rates')setTimeout(()=>$('#rates').scrollIntoView({behavior:'smooth'}),300);
})();
