(async()=>{
const J=JYLU,$=J.$,next=new URLSearchParams(location.search).get('next')||'profile.html';
await J.ready;
if(J.user)return location.replace(next);
if(J.Data.remote()){$('#demo').style.display='none';$('.divider').style.display='none'}
$('#f').onsubmit=async e=>{e.preventDefault();const err=$('#err'),btn=e.target.querySelector('.btn-red');err.textContent='';
  const em=$('#em').value,p=$('#pw').value;
  if(!em||!p){err.textContent='Введите почту и пароль.';return}
  btn.disabled=true;
  try{await J.Auth.login(em,p);J.toast('Добро пожаловать!');setTimeout(()=>location.href=next,400)}
  catch(x){err.innerHTML=J.esc(x.message)+(/Неверная почта/.test(x.message)&&J.Data.remote()?' <a href="forgot.html?email='+encodeURIComponent(em.trim())+'" class="red">Сбросить пароль?</a>':'');btn.disabled=false}};
$('#forgot').onclick=e=>{const em=$('#em').value.trim();if(em){e.preventDefault();location.href='forgot.html?email='+encodeURIComponent(em)}};
$('#demo').onclick=async()=>{const A=J.Auth;
  try{await A.login('demo@zhilu.kz','demo1234')}catch(x){await A.register({name:'Айгерим Демо',email:'demo@zhilu.kz',password:'demo1234',city:'Экибастуз'})}
  location.href=next};
})();
