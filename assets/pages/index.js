JYLU.Data.reports().then(r=>{
  const set=(id,v)=>{document.getElementById(id).dataset.count=v};
  const done=r.filter(x=>x.status==='done');
  set('k1',r.length);set('k3',done.length);set('k4',done.reduce((s,x)=>s+(x.loss||0),0));
  JYLU.counters();
});
