// Entry point for the self-contained report. No network or account access.
const $=id=>document.getElementById(id);
const dataNode=$('payload'),payload=JSON.parse(dataNode.textContent);
const {db,original}=payload;
const library=payload.current??original;
const catalogGroups=payload.collection?.length?[{code:original.cards[0].request.stage,
  name:db.stages.find(x=>x.code===original.cards[0].request.stage).name,mode:'main',...original},...payload.collection]:[];
if(catalogGroups.length){
  $('collection').hidden=false;
  const types={activity:'活动',main:'主线',daily:'物资筹备'};
  for(const [k,title] of Object.entries(types)){
    const list=catalogGroups.filter(x=>x.mode===k);
    if(!list.length)continue;
    const group=document.createElement('optgroup');group.label=title;
    for(const page of list){
      const opt=document.createElement('option');opt.value=page.code;
      opt.textContent=page.code+' '+page.name+' · '+page.cards.length+' 套'+(page.cards.every(c=>c.gridHeld<c.gridTotal||c.held<c.checkCount)?' · 需复核':'');
      group.append(opt);
    }
    $('collection-select').append(group);
  }
  $('collection-select').onchange=()=>selectCollection($('collection-select').value);
}
function selectCollection(code){
  const page=catalogGroups.find(x=>x.code===code);
  if(!page)return;
  clearTimeout(toastTimer);$('toast').classList.remove('visible');
  cards=structuredClone(page.cards);
  searchSummary=page.summary??'内置模拟示例，尚未实战。';
  const q=cards[0].request;
  $('query').value=page.query??(page.code+'，最多'+q.maxOperators+'人，精'+['零','一','二'][q.elite]+q.level+'级，零漏怪');
  load(0,page.t??0);$('collection-select').blur();
}
let cards=library.cards,searchSummary=library.summary,cardIndex=library.index??0;
let movie,card,t=0,running=false,speed=1,anchor=null,frameRequest=0,lastTick=-1,focus=-1,autoFocus=true;
let busy=false,worker=null,workerURI='',toastTimer,showPath=false,showArea=false;
let pointTimes=[];
const tabHost=$('tabs'),stepHost=$('steps'),bar=$('scrubber'),board=makeBoard($('board'),$('map-hint'));
const stageName=()=>movie.ctx.s.code+' '+movie.ctx.s.name;
const clamp=x=>Math.max(0,Math.min(movie.duration,x));
const pack=x=>JSON.stringify(x).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const showToast=message=>{
  clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('visible');
  toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3200);
};
for(const item of document.querySelectorAll('[data-i]'))item.innerHTML=glyph(item.dataset.i);
const shortTime=v=>clockText(Math.ceil(v-1e-5));
const challengeName=q=>({maneuver:'撤退换位',relay:'自忍接力',solo:'单人',single_core:'单核'})[q.challenge]??'摆完挂机';
const actionName=a=>a.action==='retreat'?'撤退':a.action==='redeploy'?'再部署':a.action==='skill'?'开技':'部署';
const isDeployment=a=>a.action==='deploy'||a.action==='redeploy';
const command=a=>actionName(a)+' '+a.name+' '+a.cell+(isDeployment(a)?' '+directions[a.facing]:'');
const controls=()=>movie.track.actions??movie.track.steps;
function comparisonOptions(c){
  const plan=c.plan;
  if(['maneuver','relay'].includes(c.request.challenge)){
    if(c.request.challenge==='maneuver'){
      return moveControls(plan).filter(o=>{
        try{
          const {track}=recording(db,c.request,o.plan);
          return track.steps.length===o.plan.length;
        }catch{return false;}
      });
    }
    const manual=plan.filter(u=>u.skillAt!=null);
    const back=plan.findLastIndex((p,i)=>plan.slice(0,i).some(v=>v.name===p.name));
    const variants=back===plan.length-1&&back>0?[{name:'取消最后一次再部署',plan:plan.slice(0,-1),at:plan[back].earliest}]:[];
    if(variants.length&&c.request.challenge==='relay'){
      const {row,col,facing}=plan.find(p=>p.name===plan[back].name);
      variants.push({name:'回原格',plan:plan.map((p,i)=>i===back?{...p,row,col,facing}:p),at:plan[back].earliest});
    }
    return variants.concat(manual.map(u=>({name:u.name+'不开技',plan:plan.map(a=>{
      if(a!==u)return a;
      const {skillAt,...rest}=a;return rest;
    }),at:u.skillAt})));
  }
  if(c.request.challenge==='single_core'){
    const isCore=p=>db.operators.find(o=>o.name===p.name)?.rarity===6;
    return [{name:'只留核心',plan:plan.filter(isCore),at:0},{name:'只留辅助',plan:plan.filter(p=>!isCore(p)),at:0}];
  }
  return [];
}
function renderComparison(){
  const holder=$('contrast'),base=cards[cardIndex],options=comparisonOptions(base);
  holder.hidden=!options.length||!!base.custom;holder.replaceChildren();
  if(holder.hidden)return;
  const label=document.createElement('strong');label.textContent='对照';holder.append(label);
  const optionsAll=[{name:'原方案',plan:base.plan},...options];
  for(const [i,o] of optionsAll.entries()){
    const btn=document.createElement('button');btn.type='button';btn.textContent=o.name;
    btn.setAttribute('aria-pressed',String((card.compare??0)===i));
    btn.onclick=()=>{
      if(i===(card.compare??0))return;
      const at=t;
      load(cardIndex,at,i);
      if(i&&movie.track.leaks)seek(Math.max(0,movie.track.firstLeak-3));
      else if(i&&o.at)seek(o.at);
    };
    holder.append(btn);
  }
  const metrics=document.createElement('span');
  const m=movie.track;
  metrics.textContent=m.leaks?'漏 '+m.leaks+' 个 · 首漏 '+clockText(m.firstLeak):
    '击杀分布 '+m.units.map(x=>x.kills).join(' / ');
  metrics.classList.toggle('negative',!!m.leaks);
  holder.append(metrics);
}
function goToAction(i){
  const a=controls()[i];if(!a)return;
  seek(a.at);focus=a.index??i;autoFocus=false;draw(true);
}
function relayCue(){
  const act=controls(),prev=act.findLast(a=>a.at<=t+.00001),next=act.find(a=>a.at>t+.00001);
  const last=prev&&t-prev.at<1.5;
  const a=last?prev:next;
  const buff=act.find(x=>x.action==='skill'&&x.at<=t&&x.until>t);
  const returning=act.find(x=>x.action==='redeploy'&&x.at>t&&t>=x.at-x.waited);
  const ready=returning?returning.at-returning.waited+returning.cooldown:0;
  const detail=(buff?buff.name+'技能还剩约 '+Math.ceil(buff.until-t)+' 秒。':'')+
    (returning?returning.name+(t<ready?' 冷却 '+Math.ceil(ready-t)+' 秒。':' 可再部署。'):'');
  $('cue').textContent=a?(last?'当前 · ':'下一步 · ')+command(a):'操作完成 · 等待清场';
  $('cue-detail').textContent=detail+(last&&next?'下一步 '+clockText(next.at)+' '+command(next):
    next?'约 '+Math.ceil(next.at-t)+' 秒后操作。'+(isDeployment(next)?'需要 '+next.cost+' 费。':next.action==='skill'?'技力满后按一技能。':'按时撤退，留意费用与冷却。'):card.request.challenge==='maneuver'?'按时间轴撤退与换位。':'全程最多一个部署位，不能受伤。');
}
function renderRelay(r){
  for(const [i,a] of r.actions.entries()){
    const p=r.steps[a.index],btn=document.createElement('button'),deploy=isDeployment(a);
    btn.type='button';btn.className='step command '+a.action;
    btn.style.setProperty('--tag',board.unitColors[a.index%board.unitColors.length]);
    const extra=deploy?p.cost+' 费 · '+(a.action==='redeploy'?a.from+' → '+a.cell+' · 间隔 '+a.waited+' 秒':trainingLabel(p))+' · '+(p.skillLevel?'一技能 '+p.skillLevel+' 级':'无技能'):
      a.action==='skill'?a.skill+' · 至 '+clockText(a.until):'撤退出场 · 返 '+a.refund+' 费';
    btn.title=command(a)+'，模拟击杀 '+a.kills;
    btn.innerHTML='<span class="n">'+(i+1)+'</span><span class="body"><span class="top"><strong>'+actionName(a)+' '+xml(a.name)+'</strong><span class="dir">'+a.cell+(arrows[a.facing]??'')+'</span><span class="time">'+clockText(a.at)+'</span></span><span class="meta">'+xml(extra)+'<span class="hp" '+(deploy?'id="hp-'+a.index+'"':'')+'>'+(deploy?'':a.kills+' 杀')+'</span></span></span>';
    btn.onclick=()=>goToAction(i);stepHost.append(btn);
  }
}
function renderTabs(){
  tabHost.replaceChildren();
  for(const [i,x] of cards.entries()){
    const btn=document.createElement('button');btn.type='button';btn.textContent=x.title;
    btn.setAttribute('aria-pressed',String(i===cardIndex));btn.title=x.plan.map(p=>p.name).join('、');
    btn.onclick=()=>{
      const restart=x.request.stage!==card.request.stage||x.request.challenge!==card.request.challenge;
      const old=t;pause();load(i,restart?(['relay','maneuver'].includes(x.request.challenge)?0:Math.max(0,x.plan[0].earliest??0)):old);
      showToast('已切换至 '+x.title+(restart?'':'，保留当前时间'));
    };
    tabHost.append(btn);
  }
}
function renderSteps(){
  const steps=movie.track.steps;
  const relay=!!movie.track.actions;
  $('lastkey').textContent=Math.min(9,controls().length);
  stepHost.classList.toggle('long',controls().length>4);
  stepHost.classList.toggle('relay',relay);
  document.querySelector('.aside-top h2').textContent=card.request.challenge==='maneuver'?'操作顺序':relay?'接力顺序':'部署顺序';
  document.querySelector('.stop-step span').textContent=relay?'操作时暂停':'部署时暂停';
  $('adjust').hidden=$('export').hidden=relay||!!card.compare;
  $('relay-stat').hidden=!relay;
  if(relay)$('relay-stat').textContent='最多 '+movie.track.peakSlots+' 人在场 · 受伤 '+movie.track.damageEvents+' 次';
  stepHost.replaceChildren();
  if(relay)renderRelay(movie.track);
  else for(const [i,p] of steps.entries()){
    const btn=document.createElement('button');
    btn.type='button';btn.className='step';btn.style.setProperty('--tag',board.unitColors[i]);
    const detail=gridLandmark(movie.ctx.s,p);
    btn.title=detail+' · '+(p.skillName??'无技能')+' · 点击跳到 '+clockText(p.at);
    btn.setAttribute('aria-label','第'+p.n+'步 '+p.name+' '+p.cell+' '+directions[p.facing]+' 跳转至 '+clockText(p.at));
    btn.innerHTML='<span class="n">'+p.n+'</span><span class="body"><span class="top"><strong>'+xml(p.name)+'</strong><span class="dir">'+p.cell+' '+arrows[p.facing]+'</span><span class="time">'+clockText(p.at)+'</span></span><span class="meta"><span class="cost">'+p.cost+' 费</span><span>'+trainingLabel(p).replaceAll(' ','')+'</span><span>'+skillLabel(p)+'</span><span class="hp" id="hp-'+i+'"></span></span></span>';
    btn.onclick=()=>goToStep(i);
    stepHost.append(btn);
  }
  const c=card, r=movie.track;
  const checks=String(c.held)+'/'+c.checkCount;
  $('summary').textContent=r.kills+'/'+r.total+' 击杀　'+r.leaks+' 漏怪　'+r.casualties.length+' 倒下';
  $('outcomes').textContent='专项检查 '+checks+(c.gridTotal?'　交叉测试 '+c.gridHeld+'/'+c.gridTotal:'')+'　·　'+r.steps.reduce((x,p)=>x+p.cost,0)+' 费';
  const safe=c.held===c.checkCount&&(!c.gridTotal||c.gridHeld===c.gridTotal);
  document.querySelector('.pending').textContent=safe?'待实测':'部分压力测试未过';
  const test=!!card.custom;
  if(test){
    document.querySelector('.pending').textContent=card.compare?'对照试算':'自定义时间';
    $('outcomes').textContent=r.leaks?'第一次漏怪 '+clockText(r.firstLeak)+' · 可点击时间轴下方「首漏」':'仅重算本次时序，未跑压力测试';
  }
  if(card.compare)$('outcomes').textContent='移除部分操作或干员，只对照本轮结果。';
  const tooLate=r.steps.at(-1).at>(card.request.finishBy??180);
  if(tooLate)$('outcomes').textContent='摆完时间超出要求，当前为试算结果';
  const problem=!r.perfect||r.casualties.length>0||tooLate;
  $('summary').classList.toggle('negative',problem);
  $('export').disabled=problem;
  $('export').title=problem?'当前模拟未满足要求，可用「存回放」保留现场':'保存静态 SVG 布阵图';
  $('adjust').classList.toggle('modified',test);
  $('adjust').lastChild.textContent=test?'已调时间 · 修改':'调整部署时间';
  document.querySelector('.instruction').classList.toggle('negative',problem);
}
function makeTimeline(){
  const frames=movie.track.frames,steps=controls(),total=movie.duration,hz=movie.track.hz;
  bar.max=total;
  $('duration').textContent='/ '+shortTime(total);
  const marks=$('markers'),ticks=$('ticks'),quick=$('quick');
  marks.replaceChildren();ticks.replaceChildren();quick.replaceChildren();
  const ratio=at=>(at/total*100).toFixed(4)+'%';
  const bins=100, peaks=Array(bins).fill(0);
  let maximum=0,peakAt=0;
  for(const f of frames){
    const bin=Math.min(bins-1,Math.floor(f.tick/(frames.length-1)*bins));
    peaks[bin]=Math.max(peaks[bin],f.foes.length);
    if(f.foes.length>maximum){peakAt=f.tick/hz;maximum=f.foes.length;}
  }
  $('density').innerHTML='<svg viewBox="0 0 600 30" preserveAspectRatio="none" role="img" aria-label="每个时间段的在场敌人数">'+peaks.map((peak,i)=>{
    const v=peak/(maximum||1)*27;
    return '<rect x="'+(i*6)+'" y="'+(30-v)+'" width="4.6" height="'+v+'" rx="1.1" fill="#c1d6d4"/>';
  }).join('')+'</svg>';
  $('density').title='柱高表示在场敌人数';
  for(const at of [0,total*.25,total*.5,total*.75,total]){
    const span=document.createElement('span');span.style.left=ratio(at);span.textContent=at===total?shortTime(at):clockText(at);
    ticks.append(span);
  }
  for(const [i,step] of steps.entries()){
    const btn=document.createElement('button');
    btn.type='button';btn.textContent=i+1;btn.style.setProperty('--tag',board.unitColors[(step.index??i)%board.unitColors.length]);
    btn.style.left=ratio(step.at);btn.title=clockText(step.at)+' '+actionName(step)+' '+step.name+' '+step.cell;
    if(i&&step.at-steps[i-1].at<total*.07)btn.className='lower-mark';
    btn.setAttribute('aria-label','跳到'+step.name+actionName(step)+'时刻');btn.onclick=()=>goToAction(i);
    marks.append(btn);
  }
  const last=steps.at(-1).at;
  pointTimes=steps.map(p=>p.at);
  const checkpoints=$('kill-grid');
  checkpoints.replaceChildren();
  // One tick may contain multiple kills. Seek to the first tick at or above the requested count.
  const reached=[];
  for(const f of frames){
    while(reached.length<=f.kills)reached.push(f.tick/hz);
  }
  movie.reached=reached;
  for(const [n,at] of reached.entries()){
    const b=document.createElement('button');b.type='button';b.textContent=n;
    b.title=clockText(at)+(n?' · 第 '+n+' 次击杀':' · 开局');
    b.onclick=()=>{seek(at);$('kill-dialog').close();};checkpoints.append(b);
  }
  const firstMiss=frames.find(f=>f.leaks>0);
  const skill=steps.find(a=>a.action==='skill');
  const returns=steps.filter(a=>a.action==='redeploy');
  const targets=[['开局',0],...returns.map(a=>[a.name+'返场',Math.max(0,a.at-3)]),skill?['开技',skill.at]:[movie.track.actions?'交接':'摆完',last],firstMiss?['首漏',firstMiss.tick/hz]:['敌人最多',peakAt],['结算',total]];
  for(const [name,at] of targets){
    const btn=document.createElement('button');btn.type='button';btn.textContent=name;
    if(at&&at!==total)btn.innerHTML+=' <span>'+clockText(at)+'</span>';
    btn.title=clockText(at)+(name==='敌人最多'?' · '+maximum+' 名敌人同时在场':'');
    if(name==='首漏')btn.className='miss';
    btn.onclick=()=>seek(at);
    quick.append(btn);
  }
}
function renderCue(f){
  const steps=movie.track.steps, next=steps[f.allies.filter(Boolean).length];
  const active=steps[focus],selected=active&&(!autoFocus||Math.abs(active.at-t)<1.85);
  const label=selected?active:next;
  if(f.leaks){
    $('cue').textContent='已漏 '+f.leaks+' 个 · 未满足零漏怪';
    $('cue-detail').textContent='首漏发生在 '+clockText(movie.track.firstLeak)+'，'+movie.track.leaked[0].name+' 进入蓝门。可恢复原时间。';
  }else if(t>=movie.duration-1e-6){
    $('cue').textContent='模拟结束 · '+f.kills+'/'+movie.ctx.total+' 击杀';
    $('cue-detail').textContent='可回到开局，或拖动时间轴复看。';
  }else if(movie.track.actions){
    relayCue();
  }else if(label){
    const remain=Math.ceil(label.at-t-1e-6);
    $('cue').textContent=(remain>0?'下一步 · ':'已部署 · ')+label.name+' '+label.cell+' '+directions[label.facing];
    $('cue-detail').textContent=gridLandmark(movie.ctx.s,label)+'。'+(remain>0?'约 '+remain+' 秒后下，需 '+label.cost+' 费。':!next?'摆完后无需操作。':label.skillType==='AUTO'?'一技能 '+label.skillLevel+' 级，自动触发。':label.skillType==='MANUAL'?'不用手动开技能。':'无需操作。');
  }else if(movie.track.leaks){
    $('cue').textContent='已摆完 · 此时序会漏怪';
    $('cue-detail').textContent='点击「首漏」直接查看发生时刻。';
  }else{
    $('cue').textContent='已摆完 · 可以挂机';
    $('cue-detail').textContent=(movie.ctx.s.devices.length?'不用点震撼装置。':'')+'无需撤退或手动释放技能。';
  }
}
function draw(force=false){
  const f=frameAt(movie,t);
  if(!force&&lastTick===f.tick)return;
  lastTick=f.tick;
  const n=f.allies.filter(Boolean).length;
  const steps=movie.track.steps;
  const recent=n>0&&t-steps[n-1].at<1.85;
  const index=movie.track.actions?Math.max(0,controls().findLastIndex(a=>a.at<=t+1e-6)):-1;
  const nextFocus=autoFocus?(index>=0?controls()[index].index:Math.max(0,Math.min(steps.length-1,recent?n-1:n))):focus;
  if(force||focus!==nextFocus||index>=0&&movie.cueIndex!==index){
    focus=nextFocus;board.setLayer(showPath,showArea,focus);
    movie.cueIndex=index>=0?index:focus;
    [...stepHost.children].forEach((b,i)=>b.setAttribute('aria-current',String(i===movie.cueIndex)));
    const focused=stepHost.children[movie.cueIndex];
    if(focused&&stepHost.scrollHeight>stepHost.clientHeight+1){
      const box=stepHost.getBoundingClientRect(),b=focused.getBoundingClientRect();
      if(b.top<box.top||b.bottom>box.bottom)stepHost.scrollTop+=b.top-box.top-(box.height-b.height)/2;
    }
  }
  board.render(t,f);
  $('kills').textContent=f.kills;$('dp').textContent=f.dp;$('leaks').textContent=f.leaks;
  $('placed').textContent=n+'/'+movie.units.length;
  const last=movie.track.resultEnemies[f.kills-1];
  const next=movie.ctx.events[f.spawned];
  $('moment-line').textContent=last?clockText(last.at)+'　'+last.by+' 击杀'+last.name:
    next?'下个敌人　'+next.enemy.name+' · '+clockText(next.time):'等待敌人进入射程';
  $('last-event').disabled=t<=0;
  $('next-event').disabled=f.kills>=movie.track.kills;
  $('hud-note').textContent=showArea?movie.units[focus].name+' · 普攻范围':showPath?'虚线为敌人行进路线':(f.foes.length?'场上 '+f.foes.length+' 名敌人 · 点击查看':'数字为顺序，箭头为朝向');
  if(document.activeElement!==$('seek-input'))$('seek-input').value=t===movie.duration?shortTime(t):clockText(t);
  bar.value=String(t);bar.setAttribute('aria-valuetext',clockText(t)+'，击杀 '+f.kills+'，费用 '+f.dp);
  $('timeline').style.setProperty('--pct',t/movie.duration*100+'%');
  for(const [i,u] of movie.units.entries()){
    const a=f.allies[i],node=$('hp-'+i);
    node.textContent=!a?'待放':a[4]==='retired'?'已撤':a[4]==='buff'?'技能中':!a[0]?'倒下':a[3]>0?'睡 '+Math.ceil(a[3])+'s':Math.ceil(100*a[0]/u.stats.hp)+'%';
    node.title=!a?'等待部署':'生命 '+a[0]+'/'+u.stats.hp+'，阻挡 '+a[1]+'，技能触发 '+a[2]+' 次';
  }
  renderCue(f);
}
function load(index,at=0,compare=0){
  pause();cardIndex=index;card=cards[index];
  if(compare){
    const option=comparisonOptions(card)[compare-1];
    if(option)card={...card,plan:option.plan,custom:true,compare,description:'对照试算 · '+option.name+'。费用按剩余阵容重新计算。'};
  }
  movie=recording(db,card.request,card.plan);
  if((!movie.track.perfect&&!card.custom)||movie.track.steps.length!==card.plan.length)throw Error('当前数据与方案不符，需重算');
  t=clamp(at);focus=0;lastTick=-1;autoFocus=true;
  $('stage-code').textContent=movie.ctx.s.code;$('stage-name').textContent=movie.ctx.s.name;
  if(catalogGroups.length)$('collection-select').value=movie.ctx.s.code;
  $('total').textContent='/ '+movie.ctx.total;
  const kind=challengeName(card.request);
  document.title=stageName()+' · '+kind+'回放';
  document.querySelector('.identity h1').firstChild.textContent=kind+' ';
  $('challenge-caption').hidden=!card.request.challenge||card.request.challenge==='idle';
  $('challenge-caption').textContent=card.description??'';
  $('source-note').textContent='近似模拟 · 未经实测　/　数据 '+db.meta.commit.slice(0,8);
  board.build(movie,i=>{
    pause();focus=i;autoFocus=false;showArea=true;$('ranges').setAttribute('aria-pressed','true');
    draw(true);board.popup(movie.units[i].name+' · '+gridLandmark(movie.ctx.s,movie.track.steps[i]));
  });
  renderTabs();renderSteps();renderComparison();makeTimeline();draw(true);updateIcon();
  if(stepHost.classList.contains('long')&&t===movie.track.steps.at(-1).at)stepHost.scrollTop=0;
}
function updateIcon(){
  $('play').innerHTML='<span data-i="'+(running?'pause':'play')+'">'+glyph(running?'pause':'play')+'</span>';
  $('play').setAttribute('aria-label',running?'暂停':movie&&t>=movie.duration?'重新播放':'播放');
}
function pause(){
  running=false;anchor=null;
  if(frameRequest)cancelAnimationFrame(frameRequest);
  frameRequest=0;updateIcon();
}
function play(){
  if(t>=movie.duration-1e-6)t=0;
  anchor=performance.now();running=true;autoFocus=true;
  updateIcon();frameRequest=requestAnimationFrame(tick);
}
function tick(now){
  if(!running)return;
  let next=clamp(t+Math.max(0,now-anchor)*.001*speed);
  anchor=now;
  if($('auto-pause').checked){
    const step=pointTimes.find(at=>at>t+1e-6&&at<=next+1e-6);
    if(step!==undefined){next=step;pause();}
  }
  t=next;if(t>=movie.duration)pause();draw();
  if(running)frameRequest=requestAnimationFrame(tick);
}
function toggle(){if(running)pause();else play();}
function seek(at){
  if(!Number.isFinite(at))return;
  pause();t=clamp(at);autoFocus=true;
  $('map-hint').hidden=true;draw(true);updateIcon();
}
function goToStep(i){
  const step=movie.track.steps[i];if(!step)return;
  seek(step.at);focus=i;autoFocus=false;draw(true);
}
$('play').onclick=toggle;
$('next-event').onclick=()=>{const f=frameAt(movie,t);seek(movie.reached[f.kills+1]??movie.duration);};
$('last-event').onclick=()=>{const old=movie.reached.filter(at=>at<t-1e-6);seek(old.at(-1)??0);};
$('jump-kill').onclick=$('seek-kill').onclick=()=>{
  const f=frameAt(movie,t);
  [...$('kill-grid').children].forEach((b,i)=>b.setAttribute('aria-current',String(i===f.kills)));
  openModal('kill-dialog');
};
$('restart').onclick=()=>{seek(0);play();};
$('board').addEventListener('pointerdown',e=>{if(e.target.closest('.enemy,.agent'))pause();});
$('back').onclick=()=>seek(t-5);
$('forward').onclick=()=>seek(t+5);
$('auto-pause').onchange=()=>showToast($('auto-pause').checked?'每步操作后会自动暂停':'连续播放');
$('rate').onchange=e=>{speed=Number(e.target.value);anchor=performance.now();};
bar.addEventListener('input',()=>seek(+bar.value));
bar.addEventListener('pointerdown',pause);
bar.addEventListener('pointermove',ev=>{
  if(ev.pointerType==='touch')return;
  const b=$('timeline').getBoundingClientRect(),pct=Math.max(0,Math.min(1,(ev.clientX-b.left)/b.width));
  $('hover-time').textContent=clockText(pct*movie.duration);$('hover-time').style.left=pct*100+'%';$('hover-time').hidden=false;
});
bar.addEventListener('pointerleave',()=>{$('hover-time').hidden=true;});
$('timeline').onclick=ev=>{
  if(ev.target.closest('button,input'))return;
  const b=$('timeline').getBoundingClientRect();
  seek(movie.duration*(ev.clientX-b.left)/b.width);
};
$('seek-input').onfocus=()=>{pause();$('seek-input').select();};
$('seek-form').onsubmit=e=>{
  e.preventDefault();
  const v=parseTime($('seek-input').value);
  if(!Number.isFinite(v)||v>Math.ceil(movie.duration)){
    showToast('请输入 0 至 '+Math.ceil(movie.duration)+' 秒，或写成 01:20');$('seek-input').focus();return;
  }
  $('seek-input').blur();seek(v);
};
$('routes').onclick=()=>{showPath=!showPath;$('routes').setAttribute('aria-pressed',String(showPath));draw(true);};
$('ranges').onclick=()=>{showArea=!showArea;$('ranges').setAttribute('aria-pressed',String(showArea));draw(true);};
function fullIcon(){
  const isFull=document.fullscreenElement||$('app').classList.contains('theater');
  $('full').title=isFull?'退出全屏':'全屏回放';$('full').setAttribute('aria-label',$('full').title);
}
$('full').onclick=async()=>{
  const a=$('app');
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(a.classList.contains('theater'))a.classList.remove('theater');
  else try{await a.requestFullscreen();}catch{a.classList.add('theater');}
  fullIcon();
};
document.addEventListener('fullscreenchange',fullIcon);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){$('app').classList.remove('theater');fullIcon();return;}
  if(e.target.matches('input:not([type=range]),select,textarea'))return;
  if(e.code==='Space'){e.preventDefault();toggle();}
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(t+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:5));}
  else if(e.key==='Home'||e.key==='End'){e.preventDefault();seek(e.key==='Home'?0:movie.duration);}
  else if(/^[1-9]$/.test(e.key)){e.preventDefault();goToAction(Number(e.key)-1);}
});
