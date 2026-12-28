(()=>{
  const {d,record,levels}=JSON.parse(document.getElementById('payload').textContent);
  const root=document.getElementById('portal'),notice=document.getElementById('notice');
  let controller,timer;
  const toast=message=>{notice.textContent=message;notice.hidden=false;clearTimeout(timer);timer=setTimeout(()=>notice.hidden=true,2600)};
  function build(choice,initial=false){
    const current=choice??levels;
    const q=JSON.parse(JSON.stringify(record.request));
    record.plan.forEach((u,i)=>{q.training[u.name].potential=current[i]});
    const team=makeTeam(d,record.plan,q);
    const x=simulate718(d,team,{trace:true,capture:true,frameSkip:3,signal:record.signal});
    const data=patriotSeries(d,{...record,proof:current.every((v,i)=>v===levels[i])?record.proof:null},team,x);
    const at=initial&&location.hash.startsWith('#t=')?Number(location.hash.slice(3)):null;
    controller?.close();controller=startPractice(root,data,{standalone:true,at,toast,
      replace:async next=>{await new Promise(ok=>setTimeout(ok,10));build(next)}});
    if(!initial){window.scrollTo(0,0);toast(data.eligible?'基准全清 · 提示已重算':'这组潜能未过基准');}
  }
  try{build(levels,true)}catch(e){toast('请在手机浏览器打开，或查看文字版。'+e.message)}
})();
