(async()=>{const J=JYLU,$=J.$,esc=J.esc,id=new URLSearchParams(location.search).get('id');const i=Math.max(0,POSTS.findIndex(p=>p.id===id)),p=POSTS[i];
document.title=p.title+' — ZHILU';$('#cc').textContent=p.cat;$('#tt').textContent=p.title;$('#mt').textContent=p.cat+' · '+p.date+' · '+p.read+' чтения';$('#ld').textContent=p.lead;$('#bd').innerHTML=p.body;
$('#hero').classList.add('thermal');J.thermal($('#hero'),{seed:p.seed,n:6});
const n=POSTS[(i+1)%POSTS.length];$('#nx').textContent=n.title+' →';$('#nx').href='article.html?id='+n.id;
async function draw(){const c=await J.Data.comments(p.id);$('#cm').innerHTML=c.length?c.map(x=>`<div class="list-row" style="grid-template-columns:44px 1fr"><div class="avatar${x.avatar?' has-img':''}" style="${x.avatar?`background-image:url('${esc(x.avatar)}')`:''}">${esc(J.initials(x.n||x.name))}</div><div><b>${esc(x.name)}</b> <span class="mono muted">${J.fmtDate(x.date)}</span>${x.mine?` <button type="button" class="mono" data-cdel="${esc(x.id)}" style="background:none;border:0;color:var(--red2);cursor:pointer;margin-left:8px">удалить</button>`:''}<p style="font-size:16px;margin:4px 0 0">${esc(x.text)}</p></div></div>`).join(''):'<p class="muted" style="font-size:16px">Пока нет комментариев. Будьте первым.</p>'}
await J.ready;draw();
$('#cf').onsubmit=async e=>{e.preventDefault();if(!J.user){location.href='login.html?next='+encodeURIComponent('article.html?id='+p.id);return}
  const t=$('#ct').value.trim();if(!t)return;try{await J.Data.addComment(p.id,t);$('#ct').value='';await draw();J.toast('Комментарий опубликован')}catch(x){J.toast(x.message)}};
$('#cm').addEventListener('click',async e=>{const b=e.target.closest('[data-cdel]');if(!b)return;if(!confirm('Удалить комментарий?'))return;
  try{await J.Data.deleteComment(p.id,isNaN(+b.dataset.cdel)?b.dataset.cdel:+b.dataset.cdel);await draw();J.toast('Комментарий удалён')}catch(x){J.toast(x.message)}});
$('#like').onclick=e=>{e.target.textContent='♥ Спасибо!';e.target.style.borderColor='var(--red2)'};
$('#share').onclick=()=>{navigator.clipboard?.writeText(location.href);J.toast('Ссылка скопирована')};
})();
