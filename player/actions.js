function downloadFile(file,mime,body){
  const url=URL.createObjectURL(new Blob([body],{type:mime}));
  const link=document.createElement('a');link.href=url;link.download=file;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$('export').onclick=()=>{
  pause();
  const svg=guideSVG(movie.ctx.s,{main:movie.track,checkCount:card.checkCount,checks:{length:card.checkCount},held:card.held,
    cost:movie.track.steps.reduce((s,p)=>s+p.cost,0)},{variant:card.variant,commit:db.meta.commit,custom:card.custom});
  downloadFile(stageName()+'-'+card.title+'.svg','image/svg+xml;charset=utf-8',svg);
};
$('download').onclick=()=>{
  pause();
  const previous=dataNode.textContent;
  dataNode.textContent=pack({db,original,collection:payload.collection,current:{cards,summary:searchSummary,index:cardIndex,t,speed,query:$('query').value,
    showPath,showArea,focus,autoFocus,compare:card.compare??0,stepPause:$('auto-pause').checked}});
  // Always export the clean shell, including the current case & timestamp, never transient dialogs.
  const body=cleanShell.replace('%%SAVED_CASE%%',()=>dataNode.textContent);
  dataNode.textContent=previous;
  downloadFile(stageName()+'-'+clockText(t).replace(':','分')+'秒-回放.html','text/html;charset=utf-8',body);
};
const openModal=(id)=>{
  pause();const dialog=$(id);
  if(document.fullscreenElement&&!document.fullscreenElement.contains(dialog))document.fullscreenElement.append(dialog);
  dialog.showModal();
};
function currentNote(){
  const f=frameAt(movie,t),details=movie.track.steps.map((p,i)=>{
    const state=f.allies[i];
    return p.n+'. '+clockText(p.at)+' '+p.name+' '+p.cell+arrows[p.facing]+' '+trainingLabel(p)+(p.skillName?' 一技能'+p.skillLevel+'级':'')+'（'+(!state?'待部署':state[4]==='retired'?'已撤退':'生命 '+state[0]+'/'+movie.units[i].stats.hp)+'）';
  });
  const foes=f.foes.slice(0,14).map(e=>movie.ctx.events[e[0]-1].enemy.name+' '+label(movie.ctx.s,{col:Math.round(e[1]),row:Math.round(e[2])}));
  return ['普通 '+stageName()+' · '+card.title+(card.compare?' · '+card.description:'')+' · 模拟 '+clockText(t)+'（'+t.toFixed(1)+' 秒）',
    '费用 '+f.dp+' · 击杀 '+f.kills+'/'+movie.ctx.total+' · 漏怪 '+f.leaks+' · 敌人在场 '+f.foes.length,...details,
    ...(foes.length?['敌人概况：'+foes.join('，')]:[]),'数据 '+db.meta.commit.slice(0,8)+' · '+challengeName(card.request),
    ...(movie.track.actions??[]).map(a=>clockText(a.at)+' '+command(a)),
    '我的实战情况：'].join('\n');
}
$('share').onclick=async()=>{
  pause();const str=currentNote();
  try{await navigator.clipboard.writeText(str);showToast('已复制 '+clockText(t)+' 的局面，粘贴后可补充实战差异');}
  catch{$('copy-text').value=str;openModal('copy-dialog');$('copy-text').select();}
};
for(const d of document.querySelectorAll('dialog')){
  d.querySelector('.close').onclick=()=>d.close();
  d.addEventListener('click',ev=>{if(ev.target===d){const r=d.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)d.close();}});
}
$('info').onclick=()=>{
  const ctx=movie.ctx,m=movie.track;
  const names=Object.entries(ctx.counts).map(([k,v])=>k+' × '+v).join('、');
  const steps=m.steps.map((p,i)=>'<p><b>'+p.n+'. '+xml(p.name)+'</b>　'+trainingLabel(p)+'　'+(p.skillName?xml(p.skillName)+' '+p.skillLevel+' 级':'无技能')+'<br>击杀 '+m.units[i].kills+'，技能释放 '+m.units[i].casts+' 次，最低生命 '+m.units[i].low+' / '+m.units[i].stats.hp+'</p>').join('');
  const a=card.custom?'未测':card.held+'/'+card.checkCount,b=!card.custom&&card.gridTotal?card.gridHeld+'/'+card.gridTotal:'未测';
  const src=db.meta.source+'/tree/'+db.meta.commit+'/zh_CN/gamedata';
  $('info-body').innerHTML='<p>'+xml(card.custom?'当前使用自定义部署时间，仅重算本轮，未进行压力测试。':card.description)+'</p><h3>如何看图</h3><p>左上角是 A1，最外圈也算。箭头表示干员朝向，虚框提示下一位。点部署步骤跳转时间，点地图中的干员看范围，点敌人看生命。时间轴的小柱是场上敌人数。单击击杀数可以定位，输入 80 或 01:20 后按回车可跳到第 80 秒。</p>'+
    (m.actions?'<p>时间按一倍速估算。按操作顺序开一技能、撤退、再部署。一般退回本次费用的一半，向下取整。冲锋手按基础费用返还。同一人回来要等冷却，第二次为原费的 1.5 倍向下取整，第三次起为两倍。技能未就绪时会等技力转好。峰值占位 '+m.peakSlots+'，受伤事件 '+m.damageEvents+' 次。击杀数只作参考。</p>':'<p>时间按一倍速估算，按顺序等费用够了再放。所有干员使用一技能，手动技能不点，预置装置不启用。</p>')+
    (ctx.s.sky?'<p>蓝绿色可浮空区块共用 8 层浮力。下排热气球不计击杀，假定全程维持浮空。“汽”为加速且持续掉血的汽水瓶，“包”为未被阻挡时投弹的面包机。投弹落点、浮空阻挡和路线转角均为近似。</p>':'')+
    (ctx.s.dream?'<p>紫色线路与“飞”表示空中敌人。击杀飞天试卷会受到反伤并小睡约 5 秒，图上显示倒计时。紫色地块是梦域，本方案不点梦境通讯。</p>':'')+
    '<h3>'+xml(stageName())+' · '+m.total+' 名敌人</h3><p>'+xml(names)+'</p>'+steps+
    '<h3>模型检验</h3><p>专项检查 '+a+'，交叉测试 '+b+'。检查改变部署延迟、出怪时间、移速、攻速、阻挡距离和技能收益等。通过数量不能换算成实战胜率。</p>'+
    (!card.custom&&card.failed?.length?'<p>未通过的专项检查有 '+xml(card.failed.join('、'))+'。</p>':'')+
    (searchSummary?'<p>'+xml(searchSummary)+'</p>':'')+
    '<p>每秒计算 30 步。路径转角、索敌、攻击前摇、投射物和部分天赋用近似值，潜能一、零信赖、无模组，不依赖随机暴击。'+(ctx.s.code==='1-1'?'本关忽略小幅出生点偏移。':'')+'图示进度与实战可能不同，请先演习核对。</p>'+
    '<h3>数据</h3><p><a href="'+xml(src)+'" target="_blank" rel="noreferrer">国服数据 '+xml(db.meta.commit.slice(0,8))+'</a> · <a href="https://prts.wiki/w/'+encodeURIComponent(ctx.s.code+'_'+ctx.s.name)+'" target="_blank" rel="noreferrer">PRTS 关卡资料</a></p><p>离线运行，不读取账号，不控制游戏。重算只使用内置关卡和干员。复杂限制可以复制当前时刻后发回对话。</p>';
  openModal('info-dialog');
};
const presets=[
  '1-7，最多4人，只用三星，精一40级，零漏怪',
  '1-7，最多4人，不带六星，精一40级，必带克洛丝，零漏怪',
  '1-7，最多3人，精二40级，尽早摆完，零漏怪',
  '1-7，最多4人，只用克洛丝、米格鲁、安德切尔、史都华德，零漏怪'
];
if(!db.stages.some(s=>s.code==='1-7')){
  const active=original.cards[0].request.stage;
  for(let i=0;i<presets.length;i++)presets[i]=presets[i].replace('1-7',active);
}
function describeConditions(){
  const box=$('conditions');
  try{
    const request=parseRequest($('query').value),s=prepareStage(db,request.stage).s,{q,ops}=roster(db,s,request);
    box.textContent=s.code+' 普通　·　可选 '+ops.length+' 人　·　'+(q.minOperators===q.maxOperators?'固定':'最多')+q.maxOperators+' 人　·　'+challengeName(q)+'，零漏怪'
      +(q.required.length?'　·　必带 '+q.required.join('、'):'')+
      (Object.keys(q.training).length?'　·　'+ops.filter(o=>Object.hasOwn(q.training,o.name)).map(o=>o.name+trainingLabel(o)).join('，'):'');
  }catch{box.textContent='';}
}
$('query').addEventListener('input',()=>{describeConditions();$('search-status').textContent='';});
[...$('examples').children].forEach((button,i)=>button.onclick=()=>{$('query').value=presets[i];$('search-status').textContent='';describeConditions();});
$('supported').textContent=Object.keys(profiles).filter(name=>db.operators.some(o=>o.name===name)).join('、');
$('open-search').onclick=()=>{
  describeConditions();
  $('search-status').textContent='此文件可算普通关 '+db.stages.filter(x=>adaptedStages[x.id]===x.code).map(x=>x.code+(x.dream?' 小仙女':'')).join('、')+'。常规默认精一 40，挑战默认精二 60，一技能 7 级。';
  openModal('search-dialog');
};
function finishSearch(){
  worker?.terminate();worker=null;
  if(workerURI)URL.revokeObjectURL(workerURI);
  workerURI='';busy=false;$('run').disabled=false;$('run').textContent='开始求解';
  $('restore').disabled=false;$('query').disabled=false;
  for(const b of $('examples').children)b.disabled=false;
}
$('search-dialog').addEventListener('close',finishSearch);
$('restore').onclick=()=>{
  cards=structuredClone(original.cards);searchSummary=original.summary;load(0,original.t??0);
  $('search-dialog').close();$('query').value=original.query??presets[0];showToast('已恢复内置方案');
};
function showSearchResult(result){
  finishSearch();
  if(result.error){$('search-status').textContent=result.error;return;}
  if(!result.cards.length){
    $('search-status').textContent='本轮未搜到满足约束的解，保留当前回放。'+result.summary+' 可以调整人数、等级或名单。';
    return;
  }
  cards=result.cards;searchSummary=result.summary;
  load(0,movie.ctx.s.code===cards[0].request.stage?t:0);
  $('search-dialog').close();showToast('算出 '+cards.length+' 套零漏候选。'+result.summary);
}
$('search-form').onsubmit=ev=>{
  ev.preventDefault();
  if(busy)return;
  const query=$('query').value.trim();
  try{
    const q=parseRequest(query);
    const ctx=prepareStage(db,q.stage);
    roster(db,ctx.s,q);
  }catch(err){$('search-status').textContent=err.message;return;}
  busy=true;$('run').disabled=true;$('run').textContent='计算中…';
  $('restore').disabled=true;$('query').disabled=true;
  for(const b of $('examples').children)b.disabled=true;
  $('search-status').textContent='正在本机试阵容、顺序和朝向，通常几秒。关闭此窗口可取消。';
  try{
    workerURI=URL.createObjectURL(new Blob([solverCode],{type:'text/javascript'}));
    worker=new Worker(workerURI);
    worker.onmessage=e=>showSearchResult(e.data);
    worker.onerror=e=>{e.preventDefault();showSearchResult({error:'此浏览器未能运行本地搜索。请用 Chrome 或 Edge 打开，已有方案可继续回放。'});};
    worker.postMessage({db,query});
  }catch(err){showSearchResult({error:'不能启动本地搜索。'+err.message});}
};
$('query').value=library.query??'1-7，最多4人，老干员，精一40级，零漏怪';
speed=library.speed??1;$('rate').value=String(speed);
$('auto-pause').checked=!!library.stepPause;
showPath=!!library.showPath;showArea=!!library.showArea;
$('routes').setAttribute('aria-pressed',String(showPath));$('ranges').setAttribute('aria-pressed',String(showArea));
load(cardIndex,library.t??0,library.compare??0);
const selectedStage=new URLSearchParams(location.hash.slice(1)).get('stage');
if(selectedStage&&catalogGroups.length)selectCollection(selectedStage);
const jumpAnchor=location.hash.match(/^#t=(\d+(?:\.\d+)?)$/);
if(jumpAnchor)seek(Number(jumpAnchor[1]));
if(library.autoFocus===false&&movie.units[library.focus]){focus=library.focus;autoFocus=false;draw(true);}
updateIcon();
// The standalone file never phones home. Only an explicit request from the
// embedding, same-origin local library can obtain the selected deployment sequence.
if(location.protocol==='http:'&&location.hostname==='127.0.0.1'&&parent!==window){
  window.addEventListener('message',ev=>{
    if(ev.source!==parent||ev.origin!==location.origin||ev.data?.type!=='ark-request-layout')return;
    pause();
    if(card.compare){parent.postMessage({type:'ark-layout',compare:true},location.origin);return;}
    const plan=card.plan.map(x=>({name:x.name,cell:label(movie.ctx.s,x),facing:x.facing,
      ...(x.earliest!=null?{earliest:x.earliest}:{}),...(x.retreatAt!=null?{retreatAt:x.retreatAt}:{}),...(x.skillAt!=null?{skillAt:x.skillAt}:{}),...(x.skillId?{skillId:x.skillId}:{})}));
    parent.postMessage({type:'ark-layout',ref:db.meta.commit,stage:movie.ctx.s.id,request:card.request,plan,custom:!!card.custom},location.origin);
  });
  parent.postMessage({type:'ark-ready'},location.origin);
}
