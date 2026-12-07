(async()=>{
const J=JYLU,$=J.$;
const ct=$('#ct');Object.keys(J.CITIES).forEach(c=>ct.add(new Option(c,c)));
const pw=$('#pw');pw.oninput=()=>{const v=pw.value;let s=0;if(v.length>=6)s++;if(v.length>=10)s++;if(/\d/.test(v))s++;if(/[A-ZА-Я]/.test(v)||/\W/.test(v))s++;$('#pwm').style.width=s*25+'%'};
await J.ready;
if(J.user)return location.replace('profile.html');
$('#f').onsubmit=async e=>{e.preventDefault();const err=$('#err'),btn=e.target.querySelector('.btn-red');err.textContent='';
  const d={name:$('#nm').value,email:$('#em').value,password:pw.value,city:ct.value,role:$('#rl').value};
  if(d.name.trim().length<2)return err.textContent='Укажите имя.';
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim()))return err.textContent='Проверьте e-mail.';
  if(d.password.length<6)return err.textContent='Пароль слишком короткий.';
  if(!$('#ag').checked)return err.textContent='Нужно согласие с правилами.';
  btn.disabled=true;
  try{const r=await J.Auth.register(d);
    if(r.needsConfirm){e.target.innerHTML=`<div class="crumbs"><a href="index.html">Главная</a> / Регистрация</div><h2 class="h2" style="margin-bottom:16px">Проверьте почту</h2>
      <p class="lead" style="margin-bottom:26px">Мы отправили письмо на <b>${J.esc(d.email.trim())}</b>. Нажмите на ссылку в письме, чтобы подтвердить аккаунт, и затем войдите.</p>
      <a href="login.html" class="btn btn-red">Перейти ко входу →</a><p class="muted" style="font-size:13.5px;margin-top:18px">Письма нет? Проверьте «Спам» или подождите пару минут.</p>`;return}
    J.toast('Аккаунт создан · +50 баллов');setTimeout(()=>location.href='profile.html',500)}
  catch(x){err.textContent=x.message;btn.disabled=false}};
})();
