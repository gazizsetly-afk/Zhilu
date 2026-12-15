/* ZHILU — общий код: шапка, подвал, авторизация, данные, тепловизор.
   Данные: Supabase (если заполнен assets/config.js) или localStorage (демо-режим). */
(function(){
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const LS={get:(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set:(k,v)=>localStorage.setItem(k,JSON.stringify(v))};
const CFG=window.ZHILU_CONFIG||{};
const REMOTE=!!(CFG.supabaseUrl&&CFG.supabaseKey);

/* ---------- справочники ---------- */
const CITIES={
 'Экибастуз':[51.729,75.322],'Риддер':[50.344,83.513],'Алматы':[43.238,76.889],'Астана':[51.128,71.430],
 'Караганда':[49.806,73.085],'Павлодар':[52.287,76.967],'Усть-Каменогорск':[49.948,82.628],'Семей':[50.411,80.227],
 'Темиртау':[50.054,72.964],'Шымкент':[42.341,69.590],'Актобе':[50.283,57.167],'Костанай':[53.214,63.624],
 'Петропавловск':[54.866,69.135],'Уральск':[51.233,51.367],'Кокшетау':[53.283,69.383]};
const TYPES={
 melt:{t:'Проталина на снегу',c:'#ff3b1f'},steam:{t:'Пар из грунта / люка',c:'#ff8a1f'},
 burst:{t:'Прорыв трубы',c:'#ff1f6a'},cold:{t:'Холодные батареи',c:'#4d7cff'},ice:{t:'Наледь у теплотрассы',c:'#9fd3ff'},
 apt:{t:'Холодно в квартире',c:'#b07cff'}};
/* куда жаловаться официально: работает по всему Казахстану */
const OFFICIAL={
 eotinish:{t:'eOtinish',d:'Официальное обращение в госорган онлайн (вход через ЭЦП или eGov mobile)',url:'https://eotinish.kz/'},
 '109':{t:'Служба 109',d:'Единый контакт-центр акимата вашего города — звонок бесплатный',tel:'109'},
 akimat:{t:'Акимат',d:'Приёмная или сайт акимата города',url:'https://www.gov.kz/'},
 utility:{t:'Теплосеть',d:'Аварийно-диспетчерская служба вашей теплосети',tel:''},
 other:{t:'Другое',d:'Соцсети акимата, депутат маслихата, местные СМИ'}};
const EMERGENCY=[['112','Единая служба спасения'],['109','Контакт-центр акимата'],['101','Пожарная служба'],['104','Газовая служба']];
const STATUS={new:{t:'Новая',k:'st-new'},work:{t:'В работе',k:'st-work'},done:{t:'Устранено',k:'st-done'}};
const STREETS=['ул. Ленина','пр. Абая','ул. Кунаева','ул. Сатпаева','мкр. Восток-2','ул. Торайгырова','пр. Независимости','ул. Мира','ул. Ауэзова','мкр. Строитель','ул. Гагарина','ул. Бухар-жырау','пр. Назарбаева','ул. Жамбыла','мкр. Юго-Восток'];

function rng(seed){return()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646}}
function seedReports(){
  const r=rng(42),out=[],names=Object.keys(CITIES),tk=Object.keys(TYPES),sk=['new','new','work','work','done'];
  const weight={'Экибастуз':6,'Риддер':5,'Караганда':5,'Павлодар':4,'Усть-Каменогорск':4,'Темиртау':4,'Семей':3,'Астана':4,'Алматы':4};
  let id=1;
  names.forEach(c=>{const n=weight[c]||2;for(let i=0;i<n;i++){const [la,lo]=CITIES[c];
    const d=new Date(2026,10,1+Math.floor(r()*36));
    out.push({id:'D-'+(1000+id++),city:c,lat:la+(r()-.5)*.07,lng:lo+(r()-.5)*.11,type:tk[Math.floor(r()*tk.length)],
      sev:1+Math.floor(r()*3),status:sk[Math.floor(r()*sk.length)],addr:STREETS[Math.floor(r()*STREETS.length)]+', '+(1+Math.floor(r()*120)),
      date:d.toISOString(),author:'demo',loss:Math.round(8+r()*140),votes:Math.floor(r()*60),demo:true})}});
  return out;
}

/* ---------- утилиты ---------- */
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('load '+src));document.head.append(s)})}
async function hash(s){
  if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('zhilu:'+s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
  let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))|0;return 'x'+h;
}
function dataURLtoBlob(d){const [h,b]=d.split(',');const m=h.match(/:(.*?);/)[1];const bin=atob(b);const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:m})}
function ruErr(e){const m=(e&&e.message)||String(e);
  if(/Invalid login credentials/i.test(m))return 'Неверная почта или пароль.';
  if(/already registered|already been registered/i.test(m))return 'Аккаунт с этой почтой уже есть. Войдите.';
  if(/Email not confirmed/i.test(m))return 'Почта не подтверждена — откройте письмо от ZHILU и нажмите ссылку.';
  if(/at least 6|Password should/i.test(m))return 'Пароль слишком короткий (минимум 6 символов).';
  if(/email rate limit/i.test(m))return 'Сайт исчерпал лимит писем на этот час, письмо не отправлено. Повторные нажатия не помогут — попробуйте примерно через час.';
  if(/after (\d+) seconds/i.test(m))return 'Письмо уже отправлено. Повторно можно через '+m.match(/after (\d+) seconds/i)[1]+' сек.';
  if(/rate limit|too many/i.test(m))return 'Слишком много попыток. Подождите минуту.';
  if(/Failed to fetch|NetworkError/i.test(m))return 'Нет связи с сервером. Проверьте интернет.';
  if(/invalid.*email|Unable to validate email/i.test(m))return 'Проверьте e-mail.';
  return m}
const fail=e=>{throw new Error(ruErr(e))};

let user=null;

/* ---------- настройки сайта из админ-панели ---------- */
const PALETTES={
 fire:[[0,[5,5,8]],[.25,[40,8,60]],[.45,[150,10,40]],[.62,[227,30,11]],[.78,[255,120,20]],[.9,[255,210,63]],[1,[255,250,230]]],
 ice:[[0,[3,6,12]],[.3,[10,30,80]],[.55,[30,90,200]],[.75,[80,180,255]],[.9,[190,235,255]],[1,[255,255,255]]],
 toxic:[[0,[4,8,4]],[.3,[10,50,20]],[.55,[40,160,40]],[.75,[170,240,40]],[.9,[240,255,120]],[1,[255,255,230]]],
 violet:[[0,[5,3,10]],[.3,[40,10,90]],[.55,[140,30,200]],[.75,[255,60,170]],[.9,[255,180,220]],[1,[255,245,250]]],
 mono:[[0,[6,6,6]],[.4,[50,50,50]],[.7,[150,150,150]],[.9,[220,220,220]],[1,[255,255,255]]]};
function buildPal(st){const p=new Uint8ClampedArray(256*3);for(let i=0;i<256;i++){const t=i/255;let k=0;while(k<st.length-2&&t>st[k+1][0])k++;
  const [a,ca]=st[k],[b,cb]=st[k+1],f=(t-a)/(b-a);for(let j=0;j<3;j++)p[i*3+j]=ca[j]+(cb[j]-ca[j])*f}return p}
let PAL=buildPal(PALETTES.fire);
let site=LS.get('zhilu_site',{})||{}, ads=LS.get('zhilu_ads',[])||[];
const sitePromise=(async()=>{if(!REMOTE)return;
  try{const h={apikey:CFG.supabaseKey,Authorization:'Bearer '+CFG.supabaseKey},u=CFG.supabaseUrl+'/rest/v1/';
    const [s,a]=await Promise.all([fetch(u+'site_settings?key=eq.site&select=value',{headers:h}).then(r=>r.ok?r.json():null),
      fetch(u+'ads?active=eq.true&select=*&order=sort.asc,created_at.desc',{headers:h}).then(r=>r.ok?r.json():null)]);
    if(s){site=(s[0]&&s[0].value)||{};LS.set('zhilu_site',site)}
    if(a){ads=a;LS.set('zhilu_ads',ads)}}catch(e){console.warn('настройки сайта не загрузились',e)}})();
function hexRgb(h){const m=/^#?([0-9a-f]{6})$/i.exec(h||'');if(!m)return null;const n=parseInt(m[1],16);return[n>>16,(n>>8)&255,n&255]}
function lighten(h,k){const c=hexRgb(h);return c?'#'+c.map(v=>Math.round(v+(255-v)*k).toString(16).padStart(2,'0')).join(''):h}
function applyTheme(s=site){const t=s.theme||{},r=document.documentElement.style;
  const set=(k,v)=>v?r.setProperty(k,v):r.removeProperty(k);
  set('--red',hexRgb(t.accent)&&t.accent);set('--red2',hexRgb(t.accent)&&lighten(t.accent,.18));
  set('--ink',hexRgb(t.bg)&&t.bg);set('--paper',hexRgb(t.paper)&&t.paper);
  set('--logo',t.logo?`url('${String(t.logo).replace(/'/g,'%27')}')`:'');
  PAL=buildPal(PALETTES[t.palette]||PALETTES.fire)}
applyTheme();

/* ================= Локальный режим (localStorage) ================= */
const Local={
  name:'локально (демо-режим)',
  users:()=>LS.get('zhilu_users',{}),
  save(u){const all=this.users();all[u.email]=u;LS.set('zhilu_users',all)},
  pub(u){if(!u)return null;const{pass,...rest}=u;return{...rest,id:u.email}},
  async init(){const e=LS.get('zhilu_session',null);return this.pub(e?this.users()[e]:null)},
  async register({name,email,password,city,role}){
    email=email.trim().toLowerCase();if(this.users()[email])throw new Error('Аккаунт с этой почтой уже есть. Войдите.');
    const u={name:name.trim(),email,city,role:role||'resident',pass:await hash(password),created:new Date().toISOString(),points:50,bio:'',avatar:null,verified:false,notify:{sms:true,email:true,push:false}};
    this.save(u);LS.set('zhilu_session',email);return{user:this.pub(u)}},
  async login(email,password){email=email.trim().toLowerCase();const u=this.users()[email];
    if(!u||u.pass!==await hash(password))throw new Error('Неверная почта или пароль.');LS.set('zhilu_session',email);return this.pub(u)},
  async logout(){localStorage.removeItem('zhilu_session')},
  async requestReset(){throw new Error('Восстановление по почте работает только при подключённом сервере.')},
  async setNewPassword(pw){const u=this.users()[user.email];u.pass=await hash(pw);this.save(u)},
  async update(patch){const u=this.users()[user.email];Object.assign(u,patch);this.save(u)},
  addPoints(n){const u=this.users()[user.email];u.points+=n;this.save(u);user.points=u.points},
  async changePassword(old,nw){const u=this.users()[user.email];if(u.pass!==await hash(old))throw new Error('Текущий пароль неверный.');u.pass=await hash(nw);this.save(u)},
  async remove(){const all=this.users();delete all[user.email];LS.set('zhilu_users',all);
    LS.set('zhilu_reports',LS.get('zhilu_reports',[]).filter(r=>r.author!==user.id));this.logout()},
  async upload(dataUrl){return dataUrl},
  async reports(){return LS.get('zhilu_reports',[])},
  async addReport(rep){rep={...rep,id:'R-'+Date.now().toString().slice(-6),author:user.id,date:new Date().toISOString(),status:'new',votes:0};
    const a=LS.get('zhilu_reports',[]);
    try{LS.set('zhilu_reports',[rep,...a])}catch(e){rep.photo=null;LS.set('zhilu_reports',[rep,...a])}
    this.addPoints(50);return rep},
  async vote(id){const v=LS.get('zhilu_votes',{});const k=user.id+'|'+id;if(v[k])return 'already';v[k]=1;LS.set('zhilu_votes',v);
    const a=LS.get('zhilu_reports',[]);const r=a.find(x=>x.id===id);if(r){r.votes++;LS.set('zhilu_reports',a)}this.addPoints(5);return 'ok'},
  async setStatus(){throw new Error('Смена статуса доступна только при подключённом сервере.')},
  async deleteReport(id){LS.set('zhilu_reports',LS.get('zhilu_reports',[]).filter(r=>!(r.id===id&&r.author===user.id)))},
  async deleteComment(pid,cid){LS.set('zhilu_c_'+pid,LS.get('zhilu_c_'+pid,[]).filter(c=>c.id!==cid))},
  async comments(pid){return LS.get('zhilu_c_'+pid,[]).map(c=>({...c,mine:!!user&&c.author===user.id}))},
  async addComment(pid,text){const c=LS.get('zhilu_c_'+pid,[]);c.push({id:'c'+Date.now(),mine:true,author:user.id,name:user.name,avatar:user.avatar,text,date:new Date().toISOString()});LS.set('zhilu_c_'+pid,c)},
  async lead(kind,payload){const a=LS.get('zhilu_leads',[]);a.push({kind,payload,date:new Date().toISOString()});LS.set('zhilu_leads',a)},
  async notifications(){return LS.get('zhilu_notif_'+(user&&user.id),[])},
  async markRead(){const k='zhilu_notif_'+(user&&user.id);LS.set(k,LS.get(k,[]).map(n=>({...n,read:true})))},
  async forward(id,channel){const m=LS.get('zhilu_fwd',{});const a=m[id]||[];if(a.includes(channel))return 'already';a.push(channel);m[id]=a;LS.set('zhilu_fwd',m);return 'ok'},
  async forwards(){return LS.get('zhilu_fwd',{})},
  async rating(city){const rr=rng(city.length*97),nm=['Ерлан К.','Дина М.','Арман Т.','Сауле Ж.','Тимур Б.','Алия Н.','Данияр О.','Мадина С.'];
    const top=nm.map(n=>({n,p:Math.round(200+rr()*1300)}));if(user&&user.city===city)top.push({n:user.name,p:user.points,me:1,avatar:user.avatar});return top.sort((a,b)=>b.p-a.p)}
};

/* ================= Облачный режим (Supabase) ================= */
let sb=null;
const mapProfile=(p,email)=>p&&({id:p.id,email,name:p.name,city:p.city,role:p.role,verified:p.verified,isAdmin:!!p.is_admin,bio:p.bio,avatar:p.avatar_url,points:p.points,notify:p.notify,created:p.created_at});
const mapReport=r=>({id:r.id,city:r.city,lat:r.lat,lng:r.lng,type:r.type,sev:r.sev,status:r.status,addr:r.addr,date:r.created_at,author:r.author,loss:r.loss,votes:r.votes,photo:r.photo_url,comment:r.comment,anon:r.anon,roomTemp:r.room_temp??null});
const Remote={
  name:'облако (Supabase)',
  async init(){
    await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
    sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey);
    const {data:{session}}=await sb.auth.getSession();
    return session?this.profile(session.user):null},
  async profile(au){const {data,error}=await sb.from('profiles').select('id,name,city,role,verified,is_admin,bio,avatar_url,points,notify,created_at').eq('id',au.id).maybeSingle();if(error)console.error(error);return mapProfile(data,au.email)},
  async refresh(){if(user){const u=await this.profile({id:user.id,email:user.email});if(u)user=u}},
  async register({name,email,password,city,role}){
    const {data,error}=await sb.auth.signUp({email:email.trim().toLowerCase(),password,
      options:{data:{name:name.trim(),city,role},emailRedirectTo:new URL('login.html',location.href).href}});
    if(error)fail(error);
    if(!data.session){ // включено подтверждение почты
      if(data.user&&data.user.identities&&data.user.identities.length===0)throw new Error('Аккаунт с этой почтой уже есть. Войдите.');
      return{needsConfirm:true}}
    return{user:await this.profile(data.user)}},
  async login(email,password){const {data,error}=await sb.auth.signInWithPassword({email:email.trim().toLowerCase(),password});if(error)fail(error);
    const u=await this.profile(data.user);if(!u)throw new Error('Профиль не найден. Проверьте, что в Supabase применена схема.');return u},
  async logout(){await sb.auth.signOut()},
  async requestReset(email){const {error}=await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:new URL('reset.html',location.href).href});if(error)fail(error)},
  async setNewPassword(pw){const {error}=await sb.auth.updateUser({password:pw});if(error){if(/different from the old/i.test(error.message))throw new Error('Новый пароль должен отличаться от старого.');fail(error)}},
  async update(patch){const row={};['name','city','bio','notify'].forEach(k=>{if(k in patch)row[k]=patch[k]});if('avatar' in patch)row.avatar_url=patch.avatar;
    const {error}=await sb.from('profiles').update(row).eq('id',user.id);if(error)fail(error)},
  async changePassword(old,nw){const {error:e1}=await sb.auth.signInWithPassword({email:user.email,password:old});if(e1)throw new Error('Текущий пароль неверный.');
    const {error}=await sb.auth.updateUser({password:nw});if(error)fail(error)},
  async remove(){const {error}=await sb.rpc('delete_me');if(error)fail(error);await sb.auth.signOut()},
  async upload(dataUrl,kind='photo'){const path=`${user.id}/${kind}-${Date.now()}.jpg`;
    const {error}=await sb.storage.from('media').upload(path,dataURLtoBlob(dataUrl),{contentType:'image/jpeg'});if(error)fail(error);
    return sb.storage.from('media').getPublicUrl(path).data.publicUrl},
  async reports(){const {data,error}=await sb.from('reports').select('*').order('created_at',{ascending:false}).limit(2000);if(error){console.error(error);return[]}return data.map(mapReport)},
  async addReport(rep){let photo_url=null;if(rep.photo){try{photo_url=await this.upload(rep.photo,'report')}catch(e){console.warn('фото не загрузилось',e)}}
    const row={city:rep.city,lat:rep.lat,lng:rep.lng,type:rep.type,sev:rep.sev,addr:rep.addr,loss:rep.loss,comment:rep.comment||'',anon:!!rep.anon,photo_url};
    if(rep.roomTemp!=null&&rep.roomTemp!=='')row.room_temp=+rep.roomTemp;
    const {data,error}=await sb.from('reports').insert(row).select().single();
    if(error){if(/reports_type_check|room_temp/.test(error.message||''))throw new Error('Этот тип заявки ещё не включён на сервере. Администратору нужно применить supabase/v3.sql.');fail(error)}
    await this.refresh();return mapReport(data)},
  /* уведомления (колокольчик) */
  async notifications(){const {data,error}=await sb.from('notifications').select('*').order('created_at',{ascending:false}).limit(30);if(error)return null;return data},
  async markRead(){const {error}=await sb.from('notifications').update({read:true}).eq('read',false);if(error)console.warn(error)},
  /* передача заявки в органы */
  async forward(id,channel){const {error}=await sb.from('report_events').insert({report_id:id,channel});if(error){if(error.code==='23505')return 'already';fail(error)}return 'ok'},
  async forwards(){const {data,error}=await sb.from('report_events').select('report_id,channel');if(error)return {};const m={};(data||[]).forEach(e=>{(m[e.report_id]??=[]).push(e.channel)});return m},
  async vote(id){const {error}=await sb.from('votes').insert({report_id:id});if(error){if(error.code==='23505')return 'already';fail(error)}await this.refresh();return 'ok'},
  async setStatus(id,status){const {data,error}=await sb.from('reports').update({status}).eq('id',id).select();if(error)fail(error);if(!data||!data.length)throw new Error('Нет прав: нужен проверенный аккаунт теплосети.')},
  async comments(pid){const {data,error}=await sb.from('comments').select('id,user_id,body,created_at,profiles(name,avatar_url)').eq('post_id',pid).order('created_at');if(error)console.error(error);
    return(data||[]).map(c=>({id:c.id,mine:!!user&&c.user_id===user.id,name:c.profiles?.name||'Житель',avatar:c.profiles?.avatar_url,text:c.body,date:c.created_at}))},
  async deleteComment(pid,cid){const {error}=await sb.from('comments').delete().eq('id',cid);if(error)fail(error)},
  async deleteReport(id){const {data,error}=await sb.from('reports').delete().eq('id',id).select('id');if(error)fail(error);if(!data||!data.length)throw new Error('Заявка не удалена: удалять можно только свои.')},
  async addComment(pid,text){const {error}=await sb.from('comments').insert({post_id:pid,body:text});if(error)fail(error)},
  async lead(kind,payload){const {error}=await sb.from('leads').insert({kind,payload});if(error)fail(error)},
  async rating(city){const {data,error}=await sb.from('profiles').select('id,name,points,avatar_url').eq('city',city).order('points',{ascending:false}).limit(10);if(error)console.error(error);
    return(data||[]).map(p=>({n:p.name||'Житель',p:p.points,me:user&&p.id===user.id,avatar:p.avatar_url}))}
};

/* ================= Фасад ================= */
let B=REMOTE?Remote:Local;
const ready=(async()=>{try{user=await B.init()}catch(e){console.error('Сервер недоступен, работаем локально',e);B=Local;user=await Local.init();B.offline=true}})();
let repCache=null;
const Auth={
  current:()=>user,
  async register(d){const r=await B.register(d);if(r.user)user=r.user;return r},
  async login(e,p){user=await B.login(e,p);return user},
  async logout(){await B.logout();user=null},
  async update(patch){await B.update(patch);Object.assign(user,patch)},
  changePassword:(o,n)=>B.changePassword(o,n),
  async remove(){await B.remove();user=null},
  async uploadAvatar(dataUrl){return B.upload(dataUrl,'avatar')},
  /* Telegram: одноразовый код привязки → ссылка t.me/<бот>?start=<код> */
  async telegramLink(){const bot=(CFG.telegramBot||'').replace(/^@/,'');if(!bot)throw new Error('Telegram-бот ещё не запущен — скоро появится.');
    if(B!==Remote)throw new Error('Telegram работает только с подключённым сервером.');
    const code=[...crypto.getRandomValues(new Uint8Array(9))].map(x=>'abcdefghjkmnpqrstuvwxyz23456789'[x%31]).join('');
    const {error}=await sb.from('profiles').update({tg_link_code:code}).eq('id',user.id);if(error)fail(error);
    return 'https://t.me/'+bot+'?start='+code},
  async telegramLinked(){if(B!==Remote||!user)return false;const {data,error}=await sb.rpc('my_telegram_linked');if(error){console.warn(error);return null}return !!data},
  async telegramUnlink(){if(B!==Remote)return;const {error}=await sb.rpc('telegram_unlink');if(error)fail(error)},
  requestReset:email=>B.requestReset(email),
  setNewPassword:pw=>B.setNewPassword(pw),
};
/* ================= Погода (Open-Meteo, CC BY 4.0) — реальные данные ================= */
const IN_CITY={'Экибастуз':'Экибастузе','Риддер':'Риддере','Алматы':'Алматы','Астана':'Астане','Караганда':'Караганде','Павлодар':'Павлодаре','Усть-Каменогорск':'Усть-Каменогорске','Семей':'Семее','Темиртау':'Темиртау','Шымкент':'Шымкенте','Актобе':'Актобе','Костанай':'Костанае','Петропавловск':'Петропавловске','Уральск':'Уральске','Кокшетау':'Кокшетау'};
const WX_CODES=[[0,'☀','ясно'],[1,'🌤','малооблачно'],[2,'⛅','облачно'],[3,'☁','пасмурно'],[48,'🌫','туман'],[57,'🌦','морось'],[67,'🌧','дождь'],[77,'❄','снег'],[82,'🌧','ливень'],[86,'🌨','снегопад'],[99,'⛈','гроза']];
const wxText=c=>{for(const [m,i,t] of WX_CODES)if(c<=m)return{icon:i,text:t};return{icon:'☁',text:''}};
let wxPromise=null;
const Weather={
  all(){if(wxPromise)return wxPromise;
    const c=LS.get('zhilu_wx',null);if(c&&Date.now()-c.t<10*60e3)return wxPromise=Promise.resolve(c.d);
    const names=Object.keys(CITIES),q=k=>names.map(n=>CITIES[n][k].toFixed(3)).join(',');
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${q(0)}&longitude=${q(1)}&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_min,temperature_2m_max&wind_speed_unit=ms&timezone=auto&forecast_days=3`;
    return wxPromise=fetch(url).then(r=>{if(!r.ok)throw new Error('weather '+r.status);return r.json()}).then(arr=>{
      const d={};(Array.isArray(arr)?arr:[arr]).forEach((x,i)=>{const cu=x.current||{};d[names[i]]={temp:cu.temperature_2m,feels:cu.apparent_temperature,wind:cu.wind_speed_10m,code:cu.weather_code,time:cu.time,min:(x.daily||{}).temperature_2m_min||[],max:(x.daily||{}).temperature_2m_max||[],days:(x.daily||{}).time||[]}});
      LS.set('zhilu_wx',{t:Date.now(),d});return d}).catch(e=>{console.warn('погода недоступна',e);wxPromise=null;return c?c.d:{}})},
  async city(n){return (await this.all())[n]||null},
  fmt:t=>t==null?'—':(t>0?'+':t<0?'−':'')+Math.abs(Math.round(t))+'°',
  /* риск для теплосетей: чем холоднее, тем выше нагрузка и опаснее прорыв */
  risk(t){if(t==null)return{k:0,t:'нет данных',c:'#888'};if(t<=-25)return{k:3,t:'критический',c:'#ff1f6a'};if(t<=-15)return{k:2,t:'высокий',c:'#ff8a1f'};if(t<=-5)return{k:1,t:'повышенный',c:'#ffd23f'};return{k:0,t:'обычный',c:'#7dffa8'}},
  text:wxText, in:n=>IN_CITY[n]||n,
};
/* ================= Курсы НБ РК и новости Казахстана (data/live.json, обновляет GitHub Actions) ================= */
let livePromise=null;
const Live={
  load(){return livePromise||(livePromise=fetch('data/live.json?t='+Math.floor(Date.now()/300e3)).then(r=>{if(!r.ok)throw new Error('live '+r.status);return r.json()})
    .then(d=>{LS.set('zhilu_live',d);return d}).catch(e=>{console.warn('живые данные недоступны',e);return LS.get('zhilu_live',{})})
    .then(d=>{if(window.ZHILU_LANG==='kk'&&d&&d.news_kk&&(d.news_kk.items||[]).length)d=Object.assign({},d,{news:d.news_kk});return d}))},
  async rates(){return ((await this.load()).rates)||{items:[]}},
  async news(){return ((await this.load()).news)||{items:[],sources:[]}},
  ago(iso){const m=Math.round((Date.now()-new Date(iso))/60e3);if(m<1)return 'только что';if(m<60)return m+' мин назад';const h=Math.round(m/60);if(h<24)return h+' ч назад';return new Date(iso).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})},
  arrow(ch){return ch==null||ch===0?'<span class="muted">●</span>':ch>0?'<span style="color:#ff6a4d">▲</span>':'<span style="color:#7dffa8">▼</span>'},
  num(v,d=2){return Number(v).toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d})},
};

/* реальная статистика из базы (без демо-точек) */
async function stats(){await ready;
  if(B!==Remote||!sb){const r=await B.reports();return{reports:r.length,done:r.filter(x=>x.status==='done').length,users:Object.keys(LS.get('zhilu_users',{})).length,loss:r.filter(x=>x.status==='done').reduce((s,x)=>s+(x.loss||0),0)}}
  const c=q=>q.then(({count})=>count||0);
  const [reports,done,users]=await Promise.all([c(sb.from('reports').select('*',{count:'exact',head:true})),c(sb.from('reports').select('*',{count:'exact',head:true}).eq('status','done')),c(sb.from('profiles').select('id',{count:'exact',head:true}))]);
  const r=await B.reports();return{reports,done,users,loss:r.filter(x=>x.status==='done').reduce((s,x)=>s+(x.loss||0),0)}}

const Data={
  stats,
  backend:()=>B.name+(B.offline?' — сервер недоступен':''),
  remote:()=>B===Remote,
  reports(){return repCache||(repCache=ready.then(()=>B.reports()).catch(e=>{console.error(e);return[]}).then(a=>[...a,...seedReports()]))},
  async addReport(r){const x=await B.addReport(r);repCache=null;return x},
  async vote(id){if(String(id).startsWith('D-'))return 'demo';const x=await B.vote(id);repCache=null;return x},
  async setStatus(id,s){await B.setStatus(id,s);repCache=null},
  comments:pid=>B.comments(pid),
  addComment:(pid,t)=>B.addComment(pid,t),
  deleteComment:(pid,cid)=>B.deleteComment(pid,cid),
  async deleteReport(id){await B.deleteReport(id);repCache=null},
  ads:placement=>ads.filter(a=>a.placement===placement),
  lead:(k,p)=>B.lead(k,p),
  notifications:()=>B.notifications(),
  markRead:()=>B.markRead(),
  async forward(id,ch){if(String(id).startsWith('D-'))return 'demo';return B.forward(id,ch)},
  forwards:()=>B.forwards(),
  async flag(id,reason){return B.lead('abuse',{report:id,reason,page:location.href})},
  rating:c=>B.rating(c),
};

/* ================= Админ-операции (только облако; права проверяет база) ================= */
function needRemote(){if(B!==Remote||!sb)throw new Error('Админ-панель работает только с подключённым сервером.')}
async function uploadSite(dataUrl,name){needRemote();const mime=dataUrl.slice(5,dataUrl.indexOf(';')),ext=mime.split('/')[1]||'jpg';
  const path=`site/${name}-${Date.now()}.${ext==='jpeg'?'jpg':ext}`;
  const {error}=await sb.storage.from('media').upload(path,dataURLtoBlob(dataUrl),{contentType:mime});if(error)fail(error);
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl}
const Admin={
  async getSite(){needRemote();const {data,error}=await sb.from('site_settings').select('value').eq('key','site').maybeSingle();if(error)fail(error);return (data&&data.value)||{}},
  async saveSite(v){needRemote();const {error}=await sb.from('site_settings').upsert({key:'site',value:v,updated_at:new Date().toISOString()});if(error)fail(error);site=v;LS.set('zhilu_site',v)},
  uploadSite,
  async ads(){needRemote();const {data,error}=await sb.from('ads').select('*').order('placement').order('sort');if(error)fail(error);return data||[]},
  async saveAd(a){needRemote();const row={placement:a.placement,title:a.title||'',body:a.body||'',image_url:a.image_url||null,link:a.link||null,cta:a.cta||'Подробнее',active:!!a.active,sort:+a.sort||0};
    const {error}=a.id?await sb.from('ads').update(row).eq('id',a.id):await sb.from('ads').insert(row);if(error)fail(error)},
  async deleteAd(id){needRemote();const {error}=await sb.from('ads').delete().eq('id',id);if(error)fail(error)},
  async users(){needRemote();const {data,error}=await sb.rpc('admin_users');if(error)fail(error);return data||[]},
  async setUser(uid,verified,admin){needRemote();const {error}=await sb.rpc('admin_set_user',{uid,p_verified:verified,p_admin:admin});if(error)fail(error)},
  async leads(){needRemote();const {data,error}=await sb.from('leads').select('*').order('created_at',{ascending:false}).limit(500);if(error)fail(error);return data||[]},
  async deleteLead(id){needRemote();const {error}=await sb.from('leads').delete().eq('id',id);if(error)fail(error)},
  async reports(){needRemote();repCache=null;return (await B.reports())},
};

/* ---------- уровни ---------- */
function initials(n){return (n||'?').split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase()||'?'}
function level(p){const L=[[0,'Новичок'],[100,'Наблюдатель'],[300,'Хранитель тепла'],[700,'Тепловой разведчик'],[1500,'Легенда степи']];
  let i=0;while(i<L.length-1&&p>=L[i+1][0])i++;const nx=L[i+1];return{name:L[i][1],idx:i,next:nx?nx[0]:null,prev:L[i][0],nextName:nx?nx[1]:null}}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- шапка / подвал ---------- */
const NAV=[['index.html','Главная'],['problem.html','Проблема'],['map.html','Карта'],['how.html','Как работает'],['cities.html','Для городов'],['news.html','Новости'],['journal.html','Журнал'],['about.html','О нас']];
function page(){return location.pathname.split('/').pop()||'index.html'}
function avatarStyle(u){return u&&u.avatar?`background-image:url('${esc(u.avatar)}')`:''}
function renderHeader(){
  const u=user,p=page();
  const hiddenNav=(site.nav&&site.nav.hidden)||[];
  const nav=NAV.filter(([h])=>!hiddenNav.includes(h)).map(([h,t])=>`<a href="${h}" class="${p===h||(p==='article.html'&&h==='journal.html')?'on':''}">${esc((site.nav&&site.nav.labels&&site.nav.labels[h])||t)}</a>`).join('');
  const right=u?`<a href="report.html" class="btn btn-red btn-sm hide-s">+ Сообщить</a>
    <div class="bell" id="bell" hidden><button class="bell-b" id="bell-b" aria-label="Уведомления">🔔<i id="bell-n" hidden></i></button><div class="dd bell-dd" id="bell-dd"><div class="mono muted" style="padding:10px 12px">Уведомления</div><div id="bell-list"></div></div></div>
    <div class="user-chip" id="uchip"><div class="avatar${u.avatar?' has-img':''}${frameClass(u.points||0)}" style="width:30px;height:30px;font-size:12px;${avatarStyle(u)}">${esc(initials(u.name))}</div><span class="hide-s">${esc((u.name||'').split(' ')[0])}</span>
     <div class="dd" id="udd"><a href="profile.html">◉ Мой профиль</a><a href="profile.html#reports">▤ Мои заявки</a><a href="report.html">＋ Новая заявка</a><a href="profile.html#settings">⚙ Настройки</a>${u.isAdmin?'<a href="zh-control.html">⛭ Админ-панель</a>':''}<hr><button class="lo" id="logout">⏻ Выйти</button></div></div>`
   :`<a href="login.html" class="btn btn-ghost btn-sm">Войти</a><a href="register.html" class="btn btn-red btn-sm hide-s">Регистрация</a>`;
  const mnav=NAV.filter(([h])=>!hiddenNav.includes(h)).map(([h,t],i)=>`<a href="${h}" class="${p===h||(p==='article.html'&&h==='journal.html')?'on':''}"><em>${String(i+1).padStart(2,'0')}</em><span>${esc((site.nav&&site.nav.labels&&site.nav.labels[h])||t)}</span><i>→</i></a>`).join('');
  const el=document.createElement('div');
  el.innerHTML=`<div class="topbar"><div class="wrap"><span class="live">Сезон 2026–27 · <b id="tb-count">—</b>&nbsp;активных утечек</span><span class="hide-s" id="tb-wx" title="Погода: Open-Meteo, обновляется каждые 10 минут">Загружаем погоду…</span><a class="hide-s" id="tb-fx" href="news.html#rates" title="Официальный курс Национального банка РК">KZ / RU</a></div></div>
  <header class="site"><div class="wrap"><a href="index.html" class="logo"><span class="logo-mark"></span>ZHILU<small>тепло<br>городов KZ</small></a>
  <nav class="main">${nav}</nav><div class="hdr-r">${right}<button class="burger" id="burger" aria-label="Меню"><span></span><span></span></button></div></div></header>
  <nav class="mnav" id="mnav"><div class="mnav-list">${mnav}</div>
   <a class="btn btn-red mnav-cta" href="report.html">＋ Сообщить об утечке</a>
   ${u?`<a class="mnav-user" href="profile.html"><span class="avatar${u.avatar?' has-img':''}" style="width:40px;height:40px;font-size:14px;${avatarStyle(u)}">${esc(initials(u.name))}</span><span><b>${esc(u.name||'Профиль')}</b><small>Мой профиль и заявки</small></span><i>→</i></a>`
     :`<div class="mnav-auth"><a class="btn btn-ghost" href="login.html">Войти</a><a class="btn btn-ghost" href="register.html">Регистрация</a></div>`}
   <div class="mnav-foot"><span class="live" id="mn-live">—</span><span id="mn-wx"></span></div></nav>`;
  document.body.prepend(el);
  const an=site.announce||{};
  if(an.on&&an.text){const b=document.createElement('a');b.className='announce';b.href=an.link||'#';if(!an.link)b.onclick=e=>e.preventDefault();
    if(hexRgb(an.color))b.style.background=an.color;b.textContent=an.text;el.prepend(b)}
  const top=Data.ads('top')[0];
  if(top&&!sessionStorage.getItem('zhilu_ad_closed_'+top.id)){const d=document.createElement('div');d.className='ad-top';d.innerHTML=adHTML(top,'top')+`<button class="ad-x" aria-label="Закрыть рекламу">×</button>`;
    el.append(d);d.querySelector('.ad-x').onclick=()=>{sessionStorage.setItem('zhilu_ad_closed_'+top.id,1);d.remove()}}
  const wc=(u&&CITIES[u.city])?u.city:'Экибастуз';
  Live.rates().then(r=>{const e=$('#tb-fx');if(!e||!r.items||!r.items.length)return;
    e.innerHTML=r.items.filter(x=>['USD','EUR','RUB','CNY'].includes(x.code)).map(x=>`${x.code} ${Live.num(x.rate)} ${Live.arrow(x.change)}`).join(' &nbsp;·&nbsp; ')});
  Weather.city(wc).then(w=>{const e=$('#tb-wx');if(!e)return;e.textContent=w&&w.temp!=null?`Сейчас в ${Weather.in(wc)} ${Weather.fmt(w.temp)}C · ${Weather.text(w.code).text} · ветер ${Math.round(w.wind)} м/с`:'Погода временно недоступна'});
  Data.reports().then(r=>{$('#tb-count').textContent=r.filter(x=>x.status!=='done').length});
  $('#burger').onclick=()=>{const m=$('#mnav'),o=!m.classList.contains('open');
    if(o){const tb=$('.topbar'),hd=$('header.site');hd.classList.remove('hdr-hide');const hb=Math.max(0,tb?tb.getBoundingClientRect().bottom:0)+hd.offsetHeight;m.style.top=Math.max(0,Math.round(hb))+'px';
      const c=$('#tb-count'),w=$('#tb-wx');$('#mn-live').textContent=c?('Сезон 2026–27 · '+c.textContent+' активных утечек'):'';$('#mn-wx').textContent=w?w.textContent:''}
    m.classList.toggle('open',o);document.body.classList.toggle('menu-open',o)};
  if(u)Data.notifications().then(list=>{if(!list)return;const bell=$('#bell');if(!bell)return;bell.hidden=false;
    const draw=()=>{const n=list.filter(x=>!x.read).length;$('#bell-n').hidden=!n;$('#bell-n').textContent=n>9?'9+':n;
      $('#bell-list').innerHTML=list.length?list.map(x=>`<a href="${esc(safeUrl(x.link)||'#')}" class="bell-it${x.read?'':' new'}"><span>${esc(x.text)}</span><small>${new Date(x.created_at||x.date).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></a>`).join(''):'<p class="muted" style="padding:12px;font-size:14px">Пока пусто. Здесь будут статусы ваших заявок и подтверждения соседей.</p>'};
    draw();$('#bell-b').onclick=e=>{e.stopPropagation();$('#udd')?.classList.remove('open');$('#bell-dd').classList.toggle('open');
      if(list.some(x=>!x.read)){Data.markRead();setTimeout(()=>{list=list.map(x=>({...x,read:true}));draw()},1500)}};
    document.addEventListener('click',()=>$('#bell-dd')?.classList.remove('open'))});
  if(u){$('#uchip').onclick=e=>{e.stopPropagation();$('#udd').classList.toggle('open')};document.addEventListener('click',()=>$('#udd')?.classList.remove('open'));
    $('#logout').onclick=async()=>{await Auth.logout();toast('Вы вышли из аккаунта');setTimeout(()=>location.href='index.html',600)}}
}
/* ---------- реклама и контент из админки ---------- */
const safeUrl=u=>/^(https?:\/\/|mailto:|tel:|[a-z0-9-]+\.html)/i.test(u||'')?u:'';
function adHTML(a,variant){const link=safeUrl(a.link),img=safeUrl(a.image_url);
  return `<div class="ad ad-${variant}">${img?`<div class="ad-img" style="background-image:url('${esc(img)}')"></div>`:''}<div class="ad-txt"><span class="ad-lbl">Реклама</span>${a.title?`<b>${esc(a.title)}</b>`:''}${a.body?`<p>${esc(a.body)}</p>`:''}</div>${link?`<a class="btn btn-red btn-sm" href="${esc(link)}" target="_blank" rel="noopener sponsored">${esc(a.cta||'Подробнее')} →</a>`:''}</div>`}
function renderAdSlots(){$$('[data-ads]').forEach(box=>{const list=Data.ads(box.dataset.ads);box.innerHTML=list.map(a=>adHTML(a,box.dataset.ads)).join('');box.style.display=list.length?'':'none'})}
function applyContent(){
  const tx=site.text||{};
  $$('[data-k]').forEach(el=>{if(el._def===undefined)el._def=el.innerHTML;const v=tx[el.dataset.k];el.innerHTML=(v!=null&&String(v).trim()!=='')?esc(v).replace(/\n/g,'<br>'):el._def});
  const home=$('#home');
  if(home){const H=site.home||{},order=H.order||[],hidden=H.hidden||[],secs=$$(':scope > [data-sec]',home),orig=secs.slice();
    secs.sort((a,b)=>{const ia=order.indexOf(a.dataset.sec),ib=order.indexOf(b.dataset.sec);return(ia<0?100+orig.indexOf(a):ia)-(ib<0?100+orig.indexOf(b):ib)})
      .forEach(s=>{home.append(s);s.style.display=hidden.includes(s.dataset.sec)?'none':''});
    const bg=$('#hero-bg'),img=safeUrl(H.heroImage);
    if(bg){bg.style.background=img?`#000 url('${esc(img)}') center/cover no-repeat`:'';const cv=bg.querySelector('canvas');if(cv)cv.style.display=img?'none':''}}
  renderAdSlots();
}
function renderFooter(){
  const f=document.createElement('footer');f.className='site';
  f.innerHTML=`<div class="wrap"><div class="foot-grid">
   <div><a href="index.html" class="logo"><span class="logo-mark"></span>ZHILU</a><p class="muted" style="margin-top:16px;max-width:30ch;font-size:14px">Народная тепловая карта Казахстана. Находим утечки до того, как город замёрзнет.</p></div>
   <div><h5>Продукт</h5><a href="map.html">Карта утечек</a><a href="report.html">Сообщить</a><a href="how.html">Технология</a><a href="cities.html">Для городов</a></div>
   <div><h5>Проект</h5><a href="problem.html">Проблема</a><a href="news.html">Новости и курсы</a><a href="about.html">Команда</a><a href="journal.html">Журнал</a><a href="about.html#faq">FAQ</a></div>
   <div><h5>Аккаунт</h5><a href="login.html">Вход</a><a href="register.html">Регистрация</a><a href="profile.html">Профиль</a><a href="rules.html">Правила</a><a href="privacy.html">Конфиденциальность</a></div>
   <div><h5>Сводка сезона</h5><p class="muted" style="font-size:14px">Раз в неделю — где течёт тепло в вашем городе.</p>
   <form class="newsletter" id="nl"><input type="email" required placeholder="Ваш e-mail"><button class="btn btn-red btn-sm">→</button></form></div>
  </div><div class="foot-word">ZHILU</div>
  <div class="foot-bot"><span>© 2026 ZHILU · MVP. Демо-точки на карте помечены «демо».</span><span class="mono" title="Где хранятся аккаунты и заявки">● Данные: ${Data.backend()}</span><button type="button" class="mono motion-sw" id="motion-sw" title="Включить или выключить анимации на сайте"></button><span class="mono" id="cpp-badge" hidden title="Сайт отдаёт HTTP-сервер ZHILU, написанный на C++17">● Сервер: C++17</span><span>Погода: <a href="https://open-meteo.com/" target="_blank" rel="noopener" style="text-decoration:underline">Open-Meteo</a> (CC BY 4.0) · Сделано в Казахстане ✳</span></div></div>`;
  document.body.append(f);
  $('#nl').onsubmit=async e=>{e.preventDefault();const em=e.target.querySelector('input').value;
    try{await Data.lead('newsletter',{email:em});e.target.reset();toast('Готово! Первая сводка — в понедельник')}catch(x){toast(x.message)}};
}
/* ---------- тепловизор ---------- */
/* анимации: включены по умолчанию на всех системах (Linux в режиме энергосбережения иначе их отключает).
   Выключить можно переключателем в подвале или ссылкой ?motion=off, включить обратно — ?motion=on. Выбор запоминается. */
function setMotion(on){try{localStorage.setItem('zhilu_motion',on?'on':'off')}catch(e){}
  const h=document.documentElement;h.classList.toggle('force-motion',on);h.classList.toggle('no-motion',!on)}
(()=>{const q=new URLSearchParams(location.search).get('motion');if(q==='on'||q==='off')setMotion(q==='on');
  let off=false;try{off=localStorage.getItem('zhilu_motion')==='off'}catch(e){}
  document.documentElement.classList.toggle('force-motion',!off);document.documentElement.classList.toggle('no-motion',off)})();
const NO_MOTION=()=>document.documentElement.classList.contains('no-motion');
const PTR={x:-1,y:-1,on:false,down:false};
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){PTR.x=e.clientX;PTR.y=e.clientY;PTR.on=true}},{passive:true});
addEventListener('pointerdown',()=>{PTR.down=true});addEventListener('pointerup',()=>{PTR.down=false});
document.addEventListener('mouseleave',()=>{PTR.on=false});
function thermal(el,opt={}){
  const cv=document.createElement('canvas');el.appendChild(cv);
  const W=opt.w||200,H=opt.h||120;cv.width=W;cv.height=H;const ctx=cv.getContext('2d');const img=ctx.createImageData(W,H);
  const r=rng(opt.seed||7);const blobs=Array.from({length:opt.n||7},()=>({x:r()*W,y:r()*H,rad:(.12+r()*.28)*W,a:.5+r()*.6,vx:(r()-.5)*.25,vy:(r()-.5)*.18,ph:r()*6}));
  const pipes=opt.pipes!==false;const buf=new Float32Array(W*H);let t=0;const hp={x:W/2,y:H/2,a:0};
  function frame(){t+=.016;buf.fill(opt.base||.08);
    if(pipes){for(let y=0;y<H;y++){const row=y*W;for(let x=0;x<W;x++){
      const d1=Math.abs(y-H*.72-Math.sin(x*.03+1)*4),d2=Math.abs(x-W*.38-Math.sin(y*.05)*3),d3=Math.abs(y-H*.3);
      buf[row+x]+=.32*Math.exp(-d1*d1/10)+.22*Math.exp(-d2*d2/8)+.12*Math.exp(-d3*d3/6)}}}
    for(const b of blobs){b.x+=b.vx;b.y+=b.vy;if(b.x<0||b.x>W)b.vx*=-1;if(b.y<0||b.y>H)b.vy*=-1;
      const R=b.rad*(1+.08*Math.sin(t*1.3+b.ph)),R2=R*R,x0=Math.max(0,b.x-R|0),x1=Math.min(W,b.x+R|0),y0=Math.max(0,b.y-R|0),y1=Math.min(H,b.y+R|0);
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const dx=x-b.x,dy=y-b.y,d=(dx*dx+dy*dy)/R2;if(d<1)buf[y*W+x]+=b.a*(1-d)*(1-d)}}
    /* курсор — источник тепла: пятно плавно следует за мышью и тает, когда мышь уходит */
    if(!opt.still){const rc=el.getBoundingClientRect(),inside=PTR.on&&PTR.x>=rc.left&&PTR.x<=rc.right&&PTR.y>=rc.top&&PTR.y<=rc.bottom;
      if(inside){const tx=(PTR.x-rc.left)/rc.width*W,ty=(PTR.y-rc.top)/rc.height*H;hp.x+=(tx-hp.x)*.18;hp.y+=(ty-hp.y)*.18}
      hp.a+=((inside?(PTR.down?1.25:.85):0)-hp.a)*.06;
      if(hp.a>.01){const R=W*(PTR.down?.2:.15),R2=R*R,x0=Math.max(0,hp.x-R|0),x1=Math.min(W,hp.x+R|0),y0=Math.max(0,hp.y-R|0),y1=Math.min(H,hp.y+R|0);
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const dx=x-hp.x,dy=y-hp.y,d=(dx*dx+dy*dy)/R2;if(d<1)buf[y*W+x]+=hp.a*(1-d)*(1-d)}}}
    for(let i=0;i<W*H;i++){let v=buf[i]+(Math.random()-.5)*.03;v=Math.max(0,Math.min(1,v*(opt.gain||1)));const c=(v*255)|0;
      img.data[i*4]=PAL[c*3];img.data[i*4+1]=PAL[c*3+1];img.data[i*4+2]=PAL[c*3+2];img.data[i*4+3]=255}
    ctx.putImageData(img,0,0);
    if(!opt.still&&!NO_MOTION()&&visible)requestAnimationFrame(frame)}
  let visible=true;new IntersectionObserver(([e])=>{const was=visible;visible=e.isIntersecting;if(visible&&!was)frame()}).observe(el);
  frame();return cv;
}
function thermalAll(root=document){$$('[data-thermal]',root).forEach((el,i)=>{if(el._th)return;el._th=1;let o={};try{o=el.dataset.thermal?JSON.parse(el.dataset.thermal):{}}catch(e){};el.classList.add('thermal');thermal(el,Object.assign({seed:11+i*7},o))})}

/* ---------- мелочи ---------- */
function toast(msg){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.append(t)}
  t.textContent=msg;requestAnimationFrame(()=>t.classList.add('show'));clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2800)}
const revIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');revIO.unobserve(e.target)}}),{threshold:.12});
function reveal(root=document){$$('.rv:not(.in)',root).forEach(el=>{if(el._rv)return;el._rv=1;el.style.transitionDelay=(el.dataset.d||0)+'ms';revIO.observe(el)})}
const cntIO=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const el=e.target,to=+el.dataset.count,dur=1400,s=performance.now();
  const step=n=>{const k=Math.min(1,(n-s)/dur),v=to*(1-Math.pow(1-k,3));el.textContent=(to%1?v.toFixed(1):Math.round(v).toLocaleString('ru-RU'));if(k<1)requestAnimationFrame(step)};
  requestAnimationFrame(step);setTimeout(()=>{el.textContent=to.toLocaleString('ru-RU')},dur+300);cntIO.unobserve(el)}),{threshold:.4});
function counters(root=document){$$('[data-count]',root).forEach(el=>{if(el._c)return;el._c=1;cntIO.observe(el)})}
async function requireAuth(){await ready;if(!user){location.href='login.html?next='+encodeURIComponent(page()+location.hash);return false}return true}
function fmtDate(iso){return new Date(iso).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})}
function formData(form){const o={};$$('.field',form).forEach(f=>{const l=f.querySelector('label'),i=f.querySelector('input,select,textarea');if(l&&i)o[l.textContent.trim()]=i.value});return o}

/* аватар: сжать картинку в квадрат 256px */
function squareImage(src,size=256){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=size;
  const s=Math.min(im.width,im.height);c.getContext('2d').drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,size,size);ok(c.toDataURL('image/jpeg',.85))};im.onerror=no;im.src=src})}
function thermalAvatar(seed){const box=document.createElement('div');const cv=thermal(box,{seed,n:4,still:true,w:96,h:96,pipes:false,gain:1.15});
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cv,0,0,256,256);return c.toDataURL('image/jpeg',.85)}
function paintAvatar(el,u){if(!el||!u)return;el.textContent=initials(u.name);el.classList.toggle('has-img',!!u.avatar);el.style.backgroundImage=u.avatar?`url('${u.avatar}')`:'';frameAvatar(el,u.points)}
/* награды за баллы: рамка аватарки (100 — огненная, 1000 — золотая) */
function frameClass(p){return p>=1000?' fr-gold':p>=100?' fr-fire':''}
function frameAvatar(el,p){if(!el)return;el.classList.remove('fr-fire','fr-gold');const c=frameClass(p||0).trim();if(c)el.classList.add(c)}

/* ---------- окно действий по заявке: передать в органы, поделиться, пожаловаться ---------- */
function modal(html){const bg=document.createElement('div');bg.className='modal-bg';bg.innerHTML=`<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close=()=>{bg.remove();document.removeEventListener('keydown',esc_)};const esc_=e=>{if(e.key==='Escape')close()};
  bg.addEventListener('click',e=>{if(e.target===bg||e.target.closest('[data-close]'))close()});document.addEventListener('keydown',esc_);document.body.append(bg);return{el:bg,close}}
function reportLink(r){return new URL('map.html?id='+encodeURIComponent(r.id)+'&city='+encodeURIComponent(r.city),location.href).href}
function shareMsg(r){return window.ZHILU_LANG==='kk'?'Жылу ағып жатыр: '+((window.ZHILU_TR||(x=>x))(r.city))+', '+r.addr+'. ZHILU картасында растаңыз:':'Утечка тепла: '+r.city+', '+r.addr+'. Подтвердите на карте ZHILU:'}
function complaintText(r){const d=new Date(r.date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
  if(window.ZHILU_LANG==='kk'){const T=window.ZHILU_TR||(x=>x);const dk=new Date(r.date).toLocaleDateString('kk-KZ',{day:'numeric',month:'long',year:'numeric'});
    return `Жылудың ағуы / жылумен жабдықтаудағы ақау туралы өтініш

Мекенжай: ${T(r.city)}, ${r.addr}
Белгісі: ${T(TYPES[r.type].t)}${r.roomTemp!=null?` (пәтерде ${r.roomTemp}°C)`:''}
Анықталған күні: ${dk}
Тұрғындардың растауы: ${r.votes||0}
Сурет пен картадағы нүкте: ${reportLink(r)}

Көрсетілген мекенжайдағы жылу желісінің учаскесін тексеруді, ақауды жоюды және қабылданған шаралар туралы хабарлауды сұраймын.

ZHILU халықтық картасы арқылы жіберілді.`}
  return `Обращение о возможной утечке тепла / неисправности теплоснабжения

Адрес: ${r.city}, ${r.addr}
Признак: ${TYPES[r.type].t}${r.roomTemp!=null?` (в квартире ${r.roomTemp}°C)`:''}
Дата обнаружения: ${d}
Подтверждений от жителей: ${r.votes||0}
Фото и точка на карте: ${reportLink(r)}

Прошу проверить участок теплосети по указанному адресу, устранить неисправность и сообщить о принятых мерах.

Отправлено через народную карту ZHILU.`}
async function openReportActions(r,opts={}){
  const fw=(await Data.forwards())[r.id]||[];
  const m=modal(`<div style="display:flex;justify-content:space-between;align-items:start;gap:14px"><div><span class="mono muted">${esc(r.id)} · ${esc(r.city)}</span><h3 class="h3" style="margin-top:6px">${opts.title||'Что сделать с заявкой'}</h3></div><button class="btn btn-ghost btn-sm" data-close>✕</button></div>
   <p class="muted" style="font-size:14px;margin-top:8px">Пока теплосеть не подключена к ZHILU напрямую, заявку отправляете вы — это официальные каналы, обязанные ответить. Отметьте, куда отправили: соседи увидят, а заявка получит статус «передано».</p>
   <div class="field" style="margin-top:16px"><label>Готовый текст обращения</label><textarea class="input" id="ra-text">${esc(complaintText(r))}</textarea></div>
   <button class="btn btn-ghost btn-sm" id="ra-copy">📋 Скопировать текст</button>
   <div class="ch-grid">${Object.entries(OFFICIAL).map(([k,o])=>`<button class="ch${fw.includes(k)?' done':''}" data-ch="${k}"><b>${fw.includes(k)?'✓ ':''}${esc(o.t)}</b><small>${esc(o.d)}</small></button>`).join('')}</div>
   <div class="mono muted" style="margin:18px 0 8px">Поделиться с соседями</div>
   <div class="share-row"><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(reportLink(r))}&text=${encodeURIComponent(shareMsg(r))}">Telegram</a>
   <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareMsg(r)+' '+reportLink(r))}">WhatsApp</a>
   <button class="btn btn-ghost btn-sm" id="ra-link">🔗 Ссылка</button></div>
   <div style="border-top:1px solid var(--line);margin-top:20px;padding-top:14px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="muted" style="font-size:13px">Фейк, спам или чужое фото?</span><button class="btn btn-ghost btn-sm" id="ra-flag" style="color:var(--red2)">Пожаловаться</button></div>`);
  const $m=s=>m.el.querySelector(s);
  const copy=t=>{(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Скопировано')).catch(()=>{$m('#ra-text').select();toast('Выделено — нажмите Ctrl+C')})};
  $m('#ra-copy').onclick=()=>copy($m('#ra-text').value);
  $m('#ra-link').onclick=()=>copy(reportLink(r));
  m.el.querySelectorAll('[data-ch]').forEach(b=>b.onclick=async()=>{const k=b.dataset.ch,o=OFFICIAL[k];
    copy($m('#ra-text').value);
    if(o.url)window.open(o.url,'_blank','noopener');else if(o.tel)location.href='tel:'+o.tel;
    if(!user){toast('Текст скопирован. Войдите, чтобы отметить отправку');return}
    try{const res=await Data.forward(r.id,k);if(res==='demo')return toast('Это демо-точка — отмечать можно настоящие заявки');
      b.classList.add('done');b.querySelector('b').textContent='✓ '+o.t;toast(res==='already'?'Вы уже отмечали этот канал':'Отмечено: передано в «'+o.t+'»')}catch(x){toast(x.message)}});
  $m('#ra-flag').onclick=async()=>{const reason=prompt('Что не так с заявкой? (фейк, спам, чужое фото, уже починили)');if(!reason)return;
    try{await Data.flag(r.id,reason.slice(0,300));toast('Спасибо! Модератор проверит заявку')}catch(x){toast(x.message)}};
}

window.JYLU={$,$$,LS,Auth,Data,Admin,Weather,Live,OFFICIAL,EMERGENCY,safeUrl,openReportActions,modal,ready,siteReady:sitePromise,get site(){return site},PALETTES,applyTheme,applyContent,adHTML,NAV,CITIES,TYPES,STATUS,toast,thermal,thermalAll,reveal,counters,initials,level,requireAuth,fmtDate,rng,esc,formData,
  squareImage,thermalAvatar,paintAvatar,get user(){return user}};
/* приложение на телефон: сервис-воркер + подсказка «Установить» */
if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
let installEvt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;
  if(LS.get('zhilu_install_hidden',false)||matchMedia('(display-mode: standalone)').matches)return;
  setTimeout(()=>{if(!installEvt||$('.install-bar'))return;const b=document.createElement('div');b.className='install-bar';
    b.innerHTML='<img src="brand/icon-192.png" alt="" width="40" height="40"><div><b>ZHILU на телефон</b><span>Иконка на экране — заявка за 10 секунд</span></div><button class="btn btn-red btn-sm" id="inst-y">Установить</button><button class="ad-x" id="inst-n" aria-label="Закрыть">×</button>';
    document.body.append(b);
    $('#inst-y').onclick=async()=>{b.remove();installEvt.prompt();await installEvt.userChoice;installEvt=null};
    $('#inst-n').onclick=()=>{b.remove();LS.set('zhilu_install_hidden',true)}},4000)});
document.addEventListener('DOMContentLoaded',async()=>{applyContent();thermalAll();applyContent();reveal();counters();
  const first=JSON.stringify([site,ads]);
  await Promise.all([ready,Promise.race([sitePromise,new Promise(r=>setTimeout(r,2500))])]);
  renderHeader();if(!document.body.dataset.bare)renderFooter();
  {const b=document.getElementById('motion-sw');if(b){const draw=()=>{b.textContent=NO_MOTION()?'◌ Анимации: выкл':'● Анимации: вкл'};draw();
    b.onclick=()=>{setMotion(NO_MOTION());location.reload()}}}
  /* если сайт открыт через C++-сервер ZHILU (server/main.cpp) — показываем это в подвале */
  fetch('api/health',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(h=>{const b=document.getElementById('cpp-badge');if(b&&h&&/C\+\+/.test(h.server||''))b.hidden=false}).catch(()=>{});
  await sitePromise;if(JSON.stringify([site,ads])!==first){applyTheme();applyContent()}});
})();
