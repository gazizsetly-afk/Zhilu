/* ZHILU: модель оценки утечки. Основная версия — C++ (cpp/zhilu_model.cpp), скомпилированная
   в WebAssembly (assets/wasm/zhilu_model.wasm). Если WebAssembly не загрузился — та же формула на JS. */
(function(){
const SIGNS=['melt','steam','burst','cold','ice','apt'];
const BASE_CONF=[.86,.91,.97,.64,.72,.6],BASE_LOSS=[40,65,140,12,25,8];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function rng(seed){let s=(seed>>>0)||1;return()=>{s=Number((BigInt(s)*16807n)%2147483647n);return(s-1)/2147483646}}
const js={
  engine:'js',
  estimate({type='melt',air=null,photo=false,room=null,seed=1}){
    const i=Math.max(0,SIGNS.indexOf(type)),r=rng(seed),hasAir=air!=null&&!isNaN(air);
    const coldBoost=hasAir?clamp(-air/400,0,.06):0;
    const conf=Math.min(99,Math.round((BASE_CONF[i]-(photo?0:.15)+coldBoost+r()*.04)*100));
    const dT=hasAir?Math.max(40,70-air):80,k=dT/80;
    const loss=Math.round(BASE_LOSS[i]*k*(.85+r()*.3));
    const hasRoom=room!=null&&!isNaN(room);
    const sev=type==='burst'?3:type==='cold'?1:type==='apt'?(!hasRoom?2:room<14?3:room<18?2:1):(hasAir&&air<=-20?3:2);
    return{conf,loss,sev}},
  risk:t=>t<=-25?3:t<=-15?2:t<=-5?1:0,
  priority(loss,sev,votes,ageDays,air){const sw=sev>=3?2:sev===2?1.3:1,crowd=1+Math.log1p(Math.max(0,votes))/3,fresh=1/(1+Math.max(0,ageDays)/30),frost=1+.15*js.risk(air);
    return Math.max(0,loss)*sw*crowd*(.5+.5*fresh)*frost}
};
const M={engine:'js',estimate:js.estimate,risk:js.risk,priority:js.priority};
M.ready=(async()=>{
  try{
    if(!window.WebAssembly)return M;
    const url=new URL('assets/wasm/zhilu_model.wasm?v=1',document.baseURI);
    const res=await fetch(url);if(!res.ok)return M;
    const imports={env:{},wasi_snapshot_preview1:new Proxy({},{get:()=>()=>0})};
    const {instance}=await WebAssembly.instantiate(await res.arrayBuffer(),imports);
    const e=instance.exports;if(e._initialize)e._initialize();
    if(!e.zh_estimate)return M;
    M.engine='wasm';
    M.estimate=({type='melt',air=null,photo=false,room=null,seed=1})=>{
      e.zh_estimate(Math.max(0,SIGNS.indexOf(type)),air==null?NaN:+air,photo?1:0,room==null?NaN:+room,(seed>>>0)||1);
      return{conf:e.zh_conf(),loss:e.zh_loss(),sev:e.zh_sev()}};
    M.risk=t=>e.zh_risk(+t);
    M.priority=(l,s,v,a,t)=>e.zh_priority(l|0,s|0,v|0,+a,+t);
  }catch(x){console.warn('ZHILU: WebAssembly-модель не загрузилась, считаем на JS',x)}
  return M})();
window.ZHILU_MODEL=M;
})();
