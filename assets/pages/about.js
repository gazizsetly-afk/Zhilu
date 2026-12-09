/* По умолчанию — честно: автор проекта + открытые роли. Имена и фото меняются в админ-панели → «Команда и фото». */
const TEAM_DEFAULT=[['Автор ZHILU','Основатель · идея и разработка','Сделал сайт, карту и базу. Пишите через форму ниже'],['Ищем: ML-инженера','Открытая роль','Научить нейросеть находить проталины на фото'],['Ищем: теплосеть-партнёра','Открытая роль','Один район для пилота этой зимой'],['Ищем: SMM и дизайн','Открытая роль','Instagram, TikTok, ролики про утечки']];
function drawTeam(){
  const over=(JYLU.site.team)||[],esc=JYLU.esc;
  const T=TEAM_DEFAULT.map((m,i)=>{const o=over[i]||{};return{name:o.name||m[0],role:o.role||m[1],text:o.text||m[2],photo:o.photo||''}});
  const box=document.getElementById('team');
  box.innerHTML=T.map((m,i)=>`<div class="member rv in" data-d="${i*100}"><div class="ph" ${m.photo?`style="background:#111 url('${esc(m.photo)}') center/cover"`:`data-th="${i*17+5}"`}>${m.photo?'':`<span class="ini" style="position:relative;z-index:2">${esc(JYLU.initials(m.name))}</span>`}</div><b style="font-size:19px">${esc(m.name)}</b><div class="mono red" style="margin:4px 0">${esc(m.role)}</div><p class="muted" style="font-size:14px">${esc(m.text)}</p></div>`).join('');
  JYLU.$$('[data-th]',box).forEach(el=>{const d=document.createElement('div');d.style.cssText='position:absolute;inset:0';el.prepend(d);d.classList.add('thermal');JYLU.thermal(d,{seed:+el.dataset.th,n:4,still:true,w:90,h:120,pipes:false})});
}
drawTeam();JYLU.siteReady.then(drawTeam);
document.getElementById('cf').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;
  try{await JYLU.Data.lead('contact',JYLU.formData(e.target));e.target.reset();JYLU.toast('Сообщение отправлено — спасибо!')}catch(x){JYLU.toast(x.message)}b.disabled=false};
