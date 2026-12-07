(async()=>{
const J=JYLU,$=J.$,form=$('#f'),btn=form.querySelector('.btn-red');
/* ошибки, которые Supabase кладёт в адрес ссылки (истекла, уже использована) */
const hp=new URLSearchParams(location.hash.slice(1)+'&'+location.search.slice(1));
const linkErr=hp.get('error_code')||hp.get('error');
const pw=$('#pw');pw.oninput=()=>{const v=pw.value;let s=0;if(v.length>=6)s++;if(v.length>=10)s++;if(/\d/.test(v))s++;if(/[A-ZА-Я]/.test(v)||/\W/.test(v))s++;$('#pwm').style.width=s*25+'%'};
function dead(msg){form.innerHTML=`<div class="crumbs"><a href="index.html">Главная</a> / Новый пароль</div><h2 class="h2" style="margin-bottom:16px">Ссылка не работает</h2>
  <p class="lead" style="margin-bottom:26px">${msg}</p><a href="forgot.html" class="btn btn-red">Получить новую ссылку →</a>`}
await J.ready;
if(linkErr)return dead(/expired/i.test(linkErr+' '+(hp.get('error_description')||''))?'Срок действия ссылки истёк (она живёт 1 час). Запросите новую.':'Ссылка уже использована или неверна. Запросите новую.');
if(!J.user)return dead('Откройте эту страницу по ссылке из письма «Сброс пароля». Если письма нет — запросите его ещё раз.');
$('#who').innerHTML='Аккаунт: <b style="color:#fff">'+J.esc(J.user.email)+'</b>';btn.disabled=false;
history.replaceState(null,'',location.pathname); // убираем токен из адресной строки
form.onsubmit=async e=>{e.preventDefault();const err=$('#err');err.textContent='';
  if(pw.value.length<6)return err.textContent='Пароль слишком короткий.';
  if(pw.value!==$('#pw2').value)return err.textContent='Пароли не совпадают.';
  btn.disabled=true;
  try{await J.Auth.setNewPassword(pw.value);J.toast('Пароль обновлён — вы вошли в аккаунт');setTimeout(()=>location.href='profile.html',900)}
  catch(x){err.textContent=x.message;btn.disabled=false}};
})();
