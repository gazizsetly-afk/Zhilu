(async()=>{
const J=JYLU,$=J.$;
const pre=new URLSearchParams(location.search).get('email');if(pre)$('#em').value=pre;
await J.ready;
if(!J.Data.remote()){$('#err').textContent='Сейчас сайт работает без сервера — восстановление по почте недоступно.'}
$('#f').onsubmit=async e=>{e.preventDefault();const err=$('#err'),btn=e.target.querySelector('.btn-red'),em=$('#em').value.trim();err.textContent='';
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return err.textContent='Проверьте e-mail.';
  btn.disabled=true;
  try{await J.Auth.requestReset(em);
    e.target.innerHTML=`<div class="crumbs"><a href="index.html">Главная</a> / <a href="login.html">Вход</a> / Восстановление</div>
      <h2 class="h2" style="margin-bottom:16px">Проверьте почту</h2>
      <p class="lead" style="margin-bottom:26px">Если аккаунт с адресом <b>${J.esc(em)}</b> существует, на него придёт письмо со ссылкой. Нажмите её — откроется страница, где можно задать новый пароль.</p>
      <a href="login.html" class="btn btn-ghost">← Ко входу</a>
      <p class="muted" style="font-size:13.5px;margin-top:18px">Письма нет? Проверьте «Спам». Повторно отправить можно через минуту.</p>`}
  catch(x){err.textContent=x.message;btn.disabled=false}};
})();
