const $=id=>document.getElementById(id);
const {d,cards,info}=JSON.parse($('payload').textContent);
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const clock=v=>!Number.isFinite(v)?'—':String(Math.floor(v/60)).padStart(2,'0')+':'+String(Math.floor(v%60)).padStart(2,'0');
const fmt=x=>Math.ceil(x).toLocaleString('zh-CN'),pct=v=>Math.round(v*100)+'%';
const faces={N:'↑',E:'→',W:'←',S:'↓'},dir={N:'朝上',E:'朝右',W:'朝左',S:'朝下'};
const colors=['#1566b8','#08785c','#b85216','#754b9b','#9b3b70','#426c8c'];
const names=Object.fromEntries(Object.values(d.enemies).map(e=>[e.tag,e.name]));
const map=$('map'),scrub=$('scrub'),h=8,px=x=>73+x*70,py=y=>556-y*70;
const text=(x,y,s,n,c='#d4e5ed',bold=550,cls='')=>'<text text-anchor="middle" class="'+cls+'" x="'+x+'" y="'+y+'" font-size="'+n+'" fill="'+c+'" font-weight="'+bold+'">'+esc(s)+'</text>';
const box=(x,y,w,h,f,r=6,c='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'" stroke="'+c+'" stroke-width="'+sw+'"/>';
const line=(path,c,w=2,f='none')=>'<path d="'+path+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round" fill="'+f+'"/>';
const dot=(x,y,r,c,stroke='none',w=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const group=(x,y,inside,more='')=>'<g transform="translate('+x+' '+y+')" '+more+'>'+inside+'</g>';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const percent=t=>100*t/movie.time;
const spLabel=u=>'技能 '+u.number+' · '+(u.sl>7?'专'+['','一','二','三'][u.sl-7]:u.sl+' 级')+(u.type==='MANUAL'?' 不按':' 自动');
const phaseLabels=['行军姿态','重生中','毁灭 · 无敌','毁灭姿态','已退场'];
const phaseColors=['#ffb05a','#57d1a2','#b4a1ed','#ff8065','#8fccc6'];
const query=new URLSearchParams(location.hash.slice(1));
let index=0,item,team,units,movie,t=0,playing=false,anchor,raf,follow=true,focus=0,route=false,area=false,custom=false,plan,request;
const sequence=()=>[...movie.steps,...(movie.devices??[])];
let tipTimer,toastTimer,phasePoints,killTimes,frame=-1,autoNext=-1;
const bestCard=(c)=>c.checks[0]===c.checks[1]&&c.grid[0]===c.grid[1]&&(!c.sensitivity||c.sensitivity.held===c.sensitivity.total);
function toast(msg){
  clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=msg;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3400);
}
function tip(msg){
  clearTimeout(tipTimer);$('hint').hidden=false;$('hint').textContent=msg;tipTimer=setTimeout(()=>$('hint').hidden=true,3700);
}
function drawGrid(){
  let shape='<defs><pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="#cfccb3" stroke-width="3"/></pattern></defs>';
  for(let j=0;j<12;j++)shape+=text(px(j),23,String.fromCharCode(65+j),20,'#c7dee7',600,'num');
  for(const [i,row] of d.grid.entries()){
    const y=7-i;
    shape+=text(17,py(y)+6,i+1,19,'#c7dee7',600,'num');
    for(const [j,c] of [...row].entries()){
      let a='';
      if(c==='#')a=box(-33,-33,66,66,'#1b3948',5)+dot(0,0,1.8,'#385361');
      else if(c==='h')a=box(-33,-33,66,66,'#587785',5)+box(-33,-33,66,59,'#70919e',5,'#96b7c1',1.4)+line('M-10 -2L0 -11L10 -2M-10 6L0 -3L10 6','#a8c4cc',2.5);
      else if(c==='S'||c==='E'){
        const end=c==='E',ink=end?'#94d2ff':'#ffa38e';
        a=box(-32,-32,64,64,end?'#1e5076':'#653b3c',6,ink,2.2)+
          (end?line('M-11 0V-17H11V0 M-4 -1V-12H4V-1',ink,2.8):line('M-2 -16L-11 -7L-2 2M10 -16L1 -7L10 2',ink,3.5))+
          text(0,22,end?'蓝门':'红门',16,ink,700);
      }else if(c==='!'){
        a=box(-33,-33,66,66,'#493f61',6,'#b29ae3',2)+line('M0 -24L12 -8L0 5L-12 -8Z M0 -24V5','#dfc8ff',2.5)+text(0,23,'祭坛',15,'#eddfff',700);
      }else a=box(-33,-33,66,66,c==='m'?'#ded5b9':'#a69e87',5)+(c==='.'?box(-33,-33,66,66,'url(#hatch)',5):dot(-26,-26,1.4,'#c1b79d'));
      shape+=group(px(j),py(y),a,'data-cell="'+cellName(j,y)+'"');
    }
  }
  map.innerHTML=shape+'<g id="marks" pointer-events="none"></g><g id="links" pointer-events="none"></g><g id="allies"></g><g id="foes"></g><g id="boss-node"></g>';
  layers();
}
function layers(){
  let html='';
  if(route){
    const r=d.routes[d.waves[0][0].route],ps=r.path;
    const a=ps.map(p=>px(p.col)+' '+py(p.row)).join(' L');
    html+='<path d="M'+a+'" stroke="#804220" fill="none" stroke-width="3" stroke-opacity=".74" stroke-dasharray="8 6"/>';
    for(const [i,time] of Object.entries(r.waits)){
      const p=ps[i];
      html+=group(px(p.col),py(p.row),box(-24,-12,48,24,'#75461a',7)+text(0,6,time+'s',16,'#fff8e3',600,'num'));
    }
  }
  if(area&&team[focus]&&!team[focus].reserve){
    for(const [x,y]of team[focus].range)html+=group(px(x),py(y),box(-31,-31,62,62,'#2dae8059',6,'#2bcd9b',3));
  }
  $('marks').innerHTML=html;
}
function drawPieces(f){
  const friends=[];
  for(const [i,m] of (movie.devices??[]).entries()){
    if(m.trigger!=null&&t>m.trigger+1)continue;
    const pending=t<m.at,charged=t>=m.ready,triggered=m.trigger!=null&&t>=m.trigger;
    const accent=triggered?'#fff5bc':charged?'#ffce82':'#f1deba';
    let body=box(-24,-23,48,46,pending?'#2536409e':'#704414',10,accent,2)+
      text(0,-1,i+units.length+1,20,accent,700)+text(0,15,pending?'待放':charged?'就绪':Math.ceil(m.ready-t)+'s',13,'white');
    if(triggered)body=dot(0,0,28+12*(t-m.trigger),'#fec85944',accent,3)+text(0,-30,'触发',15,accent,700);
    friends.push(group(px(m.x),py(m.y),body,'data-device="'+i+'"'));
  }
  for(const [i,u] of units.entries()){
    const a=f.allies[i],v=movie.steps[i],color=colors[i];
    let inner='';
    if(!a){
      inner=box(-29,-29,58,58,'#113141b9',7,'#f4fffb',2).replace('<rect','<rect stroke-dasharray="6 4"')+
        text(0,-3,(i+1)+faces[u.facing],21,'white',700)+text(0,18,'待放',14,'#b9f1da');
    }else if(!a[0])inner=text(0,9,'×',30,'#94290e',800);
    else{
      const angle={N:-90,E:0,S:90,W:180}[u.facing];
      const selected=area&&focus===i||t-v?.at<1;
      inner=(selected?box(-33,-34,66,67,'none',9,'#ffe6a0',3):'')+
        box(-29,-30,58,55,color,6,'#f1ffff',1.8).replace('<rect','<rect class="base"')+text(-10,-5,i+1,23,'white',700,'num')+
        '<g transform="translate(11 -13) rotate('+angle+')">'+line('M-8 -2H0V-7L9 0L0 7V2H-8Z','white',1,'white')+'</g>'+
        text(0,15,u.name,u.name.length>4?10.6:u.name.length===4?13.2:15.5,'white',700)+
        box(-28,27,56,4,'#244758',1.5)+box(-28,27,56*a[0]/a[1],4,a[0]/a[1]<.33?'#fe8567':'#62d5a0',1.5);
      if(a[3]>0)inner+=dot(-26,-26,10,'#123341','#e2fff0',1)+text(-26,-21,a[3],14,'white',600,'num');
    }
    friends.push(group(px(u.x),py(u.y),'<title>'+esc(u.name+' '+u.cell+' '+dir[u.facing])+'</title>'+inner,'data-agent="'+i+'"'));
  }
  $('allies').innerHTML=friends.join('');
  const groups={};const enemies=[];
  for(const [id,tag,x,y,hp,block] of f.mobs){
    const r=tag==='dog'?10:tag==='mortar'||tag==='sarkaz'||tag==='leader'?15:12;
    const glyph=({dog:'犬',mortar:'炮',sarkaz:'萨',leader:'组',raider:'突',sniper:'狙',soldier:'兵'})[tag];
    const v=d.enemies[d.waves.flat()[id-1].id],u=units[block],n=groups[block]??0;
    let left=px(x),top=py(y);
    if(u){
      const len=Math.hypot(x-u.x,y-u.y)||1;left=px(u.x)+46*(x-u.x)/len+n*11;top=py(u.y)-46*(y-u.y)/len-n*12;groups[block]=n+1;
      if(f.boss?.[4]===block)top-=25;
    }
    enemies.push(group(left,top,'<title>'+esc(names[tag]+' '+hp)+'</title>'+dot(0,0,r,'#a74236','#561f1c',1.8).replace('<circle','<circle class="base"')+text(0,4,glyph,12.5,'#fff1db',700)+
      (hp<v.maxHp?box(-r,-r-6,2*r,3,'#5b2821',1)+box(-r,-r-6,2*r*hp/v.maxHp,3,'#f98478',1):''),'data-foe="'+id+'"'));
  }
  $('foes').innerHTML=enemies.join('');
  const b=f.boss;
  if(!b)$('boss-node').innerHTML='';
  else{
    const p=f.phase,hue=phaseColors[p],shade=['#8a451d','#305c52','#564286','#8b332d'][p];
    let x=px(b[0]),y=py(b[1]);
    if(b[4]>=0){
      const u=units[b[4]],len=Math.hypot(b[0]-u.x,b[1]-u.y)||1;
      x=px(u.x)+55*(b[0]-u.x)/len;y=py(u.y)-55*(b[1]-u.y)/len;
    }
    $('boss-node').innerHTML=group(x,y,'<title>爱国者 '+esc(phaseLabels[p])+' '+b[2]+'</title>'+
      line('M0 -26L25 0L0 26L-25 0Z',hue,3,shade)+text(0,6,['盾','生','免','破'][p],18,'white',700)+
      box(-22,29,44,4,'#4e3729',2)+box(-22,29,44*clamp(b[2]/45000,0,1),4,hue,2),'data-foe="1"');
  }
  let links='';
  for(const [at,x,y,a,b,k] of movie.hits){
    if(at>t+.0001)break;if(t-at>.26)continue;
    const hue=k===1?'#f3ffff':k===4?'#94ffe2':'#f98d79';
    const path='M'+px(x)+' '+py(y)+'L'+px(a)+' '+py(b);
    links+='<g opacity="'+(1-(t-at)/.26)+'">'+line(path,'#1a303e8c',7)+line(path,hue,k===4?4:2.5)+dot(px(a),py(b),10,'none',hue,2)+'</g>';
  }
  $('links').innerHTML=links;
}
function stepHtml(u,i){
  return '<button type="button" class="step" data-step="'+i+'" style="--tag:'+colors[i]+'"><span class="pin">'+(i+1)+'</span><span class="step-body">'+
    '<span class="step-head"><strong>'+esc(u.name)+'</strong><span class="loc">'+u.cell+' '+faces[u.facing]+'</span><time>'+clock(u.at)+'</time></span>'+
    '<span class="caption"><span class="cost">'+u.cost+' 费</span><span>精二 '+u.level+'</span><span>'+esc(spLabel(u))+'</span><span class="hp" id="hp'+i+'"></span></span>'+
    '<span class="gear">'+esc((u.gear==='none'?'无模组':u.gear+' '+u.mod)+'　·　潜能 '+u.potential)+'</span>'+
    '<span class="life" style="display:block"><div id="life'+i+'"></div></span></span></button>';
}
function renderPanel(){
  const mainOk=movie.eligible&&movie.noInputAfter<=(request.finishBy??600),n=movie.steps.length;
  const devices=movie.devices??[];
  $('lineup').textContent=team.length+' 人编队　·　'+units.length+' 次部署　·　'+(team.every(u=>u.trust)?'满信赖':'见练度')+'　·　'+(devices.length?devices.length+' 枚装置':'不用地雷');
  $('devices').hidden=!devices.length;
  $('devices').innerHTML=devices.map((a,i)=>'<button data-jump="'+a.at+'" class="device-row"><span>'+(i+n+1)+'</span><b>'+a.cell+'</b>干扰地雷 · '+a.cost+' 费<time>'+clock(a.at)+'</time><small id="dev'+i+'"></small></button>').join('');
  document.querySelector('.identity strong').textContent=devices.length?'双人挑战':'摆完挂机';
  $('verdict').textContent=(mainOk?'约 '+movie.noInputAfter+' 秒摆完　·　无需手动开技能':'本次未通过　·　请检查部署时间')+'　·　仅模拟';
  $('steps').innerHTML=units.map((u,i)=>stepHtml({...u,at:movie.steps[i]?.at??u.at},i)).join('');
  $('bench').innerHTML=team.filter(u=>u.reserve).map(u=>'<div><b>只编队，不部署　'+esc(u.name)+'</b><br>精二 '+u.level+'　·　'+esc(u.gear==='none'?'无模组':u.gear+' '+u.mod)+'　·　潜能 '+u.potential+'</div>').join('');
  $('score').textContent=movie.kills+'/45 击杀　'+movie.leaks+' 漏怪　'+movie.casualties.length+' 倒下';
  $('health').textContent=(movie.lowHP?'最低生命 '+pct(movie.min)+' · '+movie.lowHP.name+' '+clock(movie.lowHP.at):'全员存活')+'　·　结束 '+clock(movie.time);
  $('pending').textContent=custom?'时间试算':!bestCard(item)?'挑战 · 有失败场景':'待实战';
  $('score').className=mainOk?'':'risk';
  $('scores').innerHTML=custom?'<small>已从开局重新推演，未沿用原版压力结果。</small>':
    [['专项检查',item.checks],['交叉测试',item.grid],...(item.sensitivity?[['时序扰动',[item.sensitivity.held,item.sensitivity.total]]]:[])].map(([name,pair])=>'<div><small>'+name+'</small><b class="'+(pair[0]===pair[1]?'':'risk')+'">'+pair.join('/')+'</b></div>').join('');
  $('strategy').textContent=(custom?'当前是自定义时间。原始配置说明如下。\n':'')+item.notes+
    '\n'+(team.some(u=>u.cell==='G7'&&u.name==='乌尔比安')?'G7 在紫色祭坛正下方两格。首领将在右邻的 H7 停留约 17 秒，向右可以提前输出。':'首领的实际路线和停留点可点「路线」查看。')+
    (units.every(u=>!u.high)?' 全地面部署，复活后的投枪没有高台目标。':' 此版有高台单位，注意投枪锁定。');
  const marks=movie.events.filter(x=>['满层','技能自动开启','装置触发','一阶段接敌','一阶段结束','二阶段复活','无敌结束','爱国者退场','倒下','漏怪'].includes(x.key));
  $('checkpoints').innerHTML=marks.slice(0,12).map(x=>'<button data-jump="'+x.t+'"><time>'+clock(x.t)+'</time><span>'+esc(x.detail)+'</span></button>').join('');
  $('source').textContent='CN '+d.rev.slice(0,8)+'　·　模型 '+d.model;
}
function timelineView(){
  const p=movie.phases;
  const hit=movie.devices?.find(m=>m.hits.some(e=>e.id===1));
  phasePoints=[['开局',0],['摆完',movie.noInputAfter],['首领触发',hit?.trigger],['接敌',p.block],['一阶段结束',p.first],['复活',p.rise],['无敌结束',p.vulnerable],['首领退场',p.end],
    ['首漏',movie.firstLeak],['结算',movie.time]].filter(q=>Number.isFinite(q[1]));
  scrub.max=movie.time;$('duration').textContent='/ '+clock(movie.time);
  $('jumps').innerHTML=phasePoints.map(([name,v])=>'<button data-jump="'+v+'">'+name+'</button>').join('');
  $('ticks').innerHTML=Array.from({length:6},(_,i)=>'<span>'+clock(i*movie.time/5)+'</span>').join('');
  const marks=movie.steps.map((x,i)=>'<button data-step="'+i+'" style="left:'+percent(x.at)+'%;--tag:'+colors[i]+'" title="'+esc(x.name+' '+clock(x.at))+'">'+(i+1)+'</button>');
  for(const [i,m] of (movie.devices??[]).entries())marks.push('<button data-jump="'+m.at+'" class="device-tick" style="left:'+percent(m.at)+'%;--tag:#936020" title="'+m.cell+' '+clock(m.at)+'">'+(units.length+i+1)+'</button>');
  $('markers').innerHTML=marks.join('');
  const phases=[0,p.first,p.rise,p.vulnerable,p.end,movie.time],blocks=[];
  for(let i=0;i<5;i++){
    if(phases[i]==null||phases[i+1]==null)continue;
    const stage=phaseLabels[i];blocks.push('<i title="'+stage+'" style="background:'+phaseColors[i]+';width:'+percent(phases[i+1]-phases[i])+'%"></i>');
  }
  $('bands').innerHTML=blocks.join('');
  killTimes=[0,...movie.outcomes.map(x=>x.at)];
}
function snapshot(at){
  let lo=0,hi=movie.frames.length-1;
  while(lo<hi){const mi=Math.ceil((lo+hi)/2);if(movie.frames[mi].t<=at+.001)lo=mi;else hi=mi-1;}
  return lo;
}
function render(force=false){
  const i=snapshot(t);if(i===frame&&!force)return;
  frame=i;const f=movie.frames[frame],b=f.boss;
  const count=f.allies.filter(Boolean).length,active=Math.min(count,units.length-1);
  if(follow&&active!==focus){focus=active;layers();}
  drawPieces(f);
  $('kills').textContent=f.done;$('leak').textContent=f.miss;$('dp').textContent=f.dp;
  $('leak').style.color=f.miss?'#ff9a83':'';
  $('wave').textContent='第 '+f.wave+' 波　·　叠层 '+f.layers;
  $('phase').textContent=(phaseLabels[f.phase]??'尚未登场')+(b&&b[3]>0?' '+Math.ceil(b[3])+' 秒':'');
  $('boss-life').textContent=b?fmt(b[2])+' / 45,000':f.phase===4?'已退场':'—';
  $('boss-bar').style.background=phaseColors[f.phase]??'#72868c';
  $('boss-bar').style.width=b?pct(b[2]/45000):'0';
  $('phase').style.color=phaseColors[f.phase]??'';
  for(const [j,u]of units.entries()){
    const state=f.allies[j],life=state?state[0]/state[1]:0;
    $('hp'+j).textContent=state?life>0?pct(life):'倒下':'待放';
    $('life'+j).style.width=pct(life);
    $('life'+j).style.background=life>.4?'#3d9e82':'#df7452';
    $('steps').children[j].setAttribute('aria-current',String(j===focus));
    $('steps').children[j].title=state?u.name+' 生命 '+state[0]+' / '+state[1]+'　攻击 '+state[2]+'　阻挡 '+state[3]+'/'+state[4]:'待部署';
  }
  let title='',note='';
  const next=movie.steps[count];
  const pending=movie.devices?.find(x=>x.at>t+.001);
  for(const [i,m] of (movie.devices??[]).entries()){
    const btn=$('dev'+i);
    btn.textContent=t<m.at?'待放':t<m.ready?Math.ceil(m.ready-t)+' 秒':m.trigger!=null&&t>=m.trigger?'已触发':'就绪';
    btn.parentElement.setAttribute('aria-current',String(!next&&pending===m));
    btn.parentElement.title=m.trigger!=null?'预计 '+clock(m.trigger)+' 命中 '+m.hits.map(x=>x.name).join('、'):'未触发';
  }
  if(f.miss||f.allies.some(x=>x&&x[0]===0)){
    title='本次出现漏怪或倒下';note='可从调整时间恢复原解，或回看首次差异。';
  }else if(next){
    title='下一位　'+next.name+'　'+next.cell+' '+dir[next.facing];
    note='约 '+Math.max(0,Math.ceil(next.at-t))+' 秒后 · 等 '+next.cost+' 费。'+(next.n===1?'从左往右数第 '+(next.col+1)+' 列。':'按箭头方向部署。');
  }else if(pending){
    title='下一步　'+pending.cell+' 放干扰地雷';
    note=clock(pending.at)+' · 约 '+Math.ceil(pending.at-t)+' 秒后。'+(pending.cell==='H7'?'乌尔比安右邻。别提前放，前一名敌人可能先触发。':'放后自动蓄力，不需要点击。');
  }else if(t>=movie.time-.05){title=movie.eligible?'模型零漏结算':'本次未通过';note='点击「从头演示」重看，或调整时间重新试算。';}
  else if(movie.devices&&f.phase===0&&f.boss?.[4]===-1){
    const hit=movie.devices.find(x=>x.hits.some(e=>e.id===1));
    title=hit&&t>=hit.trigger?'装置命中首领 · '+hit.cell:'装置已放完 · 等待触发';
    note=hit&&t>=hit.trigger?'观察首领在下一轮四连击前的生命。':'无需再次操作。橙色标记为关卡装置。';
  }
  else if(f.phase===0&&f.boss?.[4]>=0){title='首领已被阻挡 · 观察四连击';note='核对乌尔比安是否在下一轮攻击前打完第一条血。';}
  else if(f.phase===1){title='重生中 · 首领仍会造成范围伤害';note='此时首领还没有计入击杀。继续挂机，观察另一条路线。';}
  else if(f.phase===2){title='复活后无敌 · 继续挂机';note='第二条血暂时不能减少，约 '+Math.ceil(b[3])+' 秒后恢复输出。';}
  else if(f.phase===3){title='毁灭姿态 · 持续输出';note=units.some(x=>x.high)?'本方案有高台位，注意谁被锁定。':'全员在地面，投枪没有高台目标。';}
  else if(f.phase===4){title='爱国者已退场';note='继续等剩余目标清完，无需补人。';}
  else{title='已摆完 · 保持挂机';note='无需手动开技能、撤人或放地雷。'+(f.layers?' 当前已叠 '+f.layers+' 层。':'');}
  $('cue').innerHTML='<b>'+esc(title)+'</b>'+esc(note);$('cue').classList.toggle('warn',!!(f.miss||f.allies.some(x=>x&&x[0]===0)));
  scrub.value=t;if(document.activeElement!==$('clock'))$('clock').value=clock(t);
  for(const a of $('jumps').children)a.classList.toggle('on',Math.abs(Number(a.dataset.jump)-t)<.2);
}
function pause(){
  playing=false;cancelAnimationFrame(raf);$('play').textContent='▶';$('play').setAttribute('aria-label','播放');
}
function show(at){
  if(!Number.isFinite(at))return;
  pause();t=clamp(at,0,movie.time);follow=true;$('hint').hidden=true;render(true);$('clock').value=clock(t);
}
function select(n,at=null,edited=null,editedRequest=null){
  pause();index=n;item=cards[n];plan=edited??item.plan;custom=!!edited;request=editedRequest??item.request;
  team=makeTeam(d,plan,request);
  movie=simulate718(d,team,{trace:true,capture:true,frameSkip:1});
  units=team.filter(x=>!x.reserve).map(u=>({...u,sl:u.skillLevel,type:u.skill.type}));focus=0;follow=true;
  document.title='7-18 · '+item.variant+' · 爱国者之死';
  $('choices').innerHTML=cards.map((c,i)=>'<button data-pick="'+i+'" aria-pressed="'+(n===i)+'">'+esc(c.variant)+(bestCard(c)?'':'<em>有风险</em>')+'</button>').join('');
  const opt=$('choices').children[n];if(opt)$('choices').scrollLeft=Math.max(0,opt.offsetLeft-$('choices').offsetLeft-10);
  drawGrid();renderPanel();timelineView();show(at??movie.noInputAfter??0);
}
function tick(now){
  if(!playing)return;
  let next=Math.min(movie.time,t+Math.min(180,now-anchor)*Number($('speed').value)/1000);anchor=now;
  if($('step').checked){
    const marker=sequence().find(p=>p.at>t+.001&&p.at<=next+.001);
    if(marker){show(marker.at);return;}
  }
  t=next;render();
  if(t>=movie.time){show(movie.time);return;}
  raf=requestAnimationFrame(tick);
}
function run(){
  if(playing){pause();return;}
  if(t>=movie.time-.001)show(0);
  anchor=performance.now();follow=true;playing=true;$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','暂停');
  raf=requestAnimationFrame(tick);
}
function modal(title,html){
  pause();
  const dialog=$('panel');
  if(document.fullscreenElement&&!document.fullscreenElement.contains(dialog))document.fullscreenElement.append(dialog);
  $('panel-title').textContent=title;$('body').innerHTML=html;
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
}
$('close').onclick=()=>$('panel').close();
$('panel').onclick=e=>{if(e.target===$('panel')){const r=$('panel').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('panel').close();}};
$('play').onclick=run;
$('restart').onclick=()=>{show(0);run();};
$('rewind').onclick=()=>show(t-5);$('forward').onclick=()=>show(t+5);
$('route').onclick=()=>{route=!route;$('route').setAttribute('aria-pressed',route);layers();if(route)tip('虚线为首领的计划路线，数字是原表停留秒数，击倒后不会走完整条。');};
$('area').onclick=()=>{area=!area;$('area').setAttribute('aria-pressed',area);layers();};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.watch').requestFullscreen();}catch{toast('浏览器限制全屏，可单独打开回放。');}};
scrub.oninput=e=>show(Number(e.target.value));scrub.onpointerdown=pause;
$('clock').onfocus=()=>{pause();$('clock').select();};
$('seek').onsubmit=e=>{
  e.preventDefault();const str=$('clock').value.trim().replace('：',':');
  const parts=str.match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/);
  const v=parts?Number(parts[1])*60+Number(parts[2]):/^\d+(\.\d+)?$/.test(str)?Number(str):NaN;
  $('clock').blur();if(Number.isFinite(v))show(v);else{toast('请输入秒数或分秒，例如 02:05');$('clock').value=clock(t);}
};
$('kill').onclick=()=>modal('按击杀数定位','<p>定位到模型第一次显示该击杀数的时刻。实战会有偏差。</p><div class="btns">'+killTimes.map((z,i)=>'<button data-jump="'+z+'" title="'+clock(z)+'">'+i+'</button>').join('')+'</div>');
  $('adjust').onclick=()=>{
  modal('调整部署时间','<p>以秒为单位，按原顺序等够费用。只有横向比较时才改时间。点下方按钮可以一键试晚放 7 秒。</p>'+
    units.map((u,i)=>'<label class="line">'+(i+1)+' '+esc(u.name)+'　'+u.cell+' '+faces[u.facing]+'<span><input type="number" min="0" max="300" value="'+(plan[i].earliest??item.units[i].at)+'" id="time'+i+'">秒</span></label>').join('')+
    (request.devices??[]).map((m,i)=>'<label class="line">'+(i+units.length+1)+' 干扰地雷　'+m.cell+'<span><input type="number" min="0" max="300" value="'+m.at+'" id="device-time'+i+'">秒</span></label>').join('')+
    '<div class="btns"><button data-delay="0">原始时间</button><button data-delay="3">+3 秒</button><button data-delay="7">+7 秒</button></div>'+
    '<p class="notice" id="preview"></p><div class="btns"><button id="apply" class="confirm">回看试算</button><button id="reset">恢复原版</button></div>');
  let next,at,nextRequest;
  function preview(){
    try{
      const nextPlan=plan.map((p,i)=>({...p,earliest:$('time'+i).valueAsNumber}));
      if(nextPlan.some(p=>!Number.isInteger(p.earliest)||p.earliest<0||p.earliest>300))throw Error('时间应为 0 至 300 的整数秒');
      nextRequest={...item.request};
      if(item.request.devices)nextRequest.devices=item.request.devices.map((m,i)=>({...m,at:$('device-time'+i).valueAsNumber}));
      const x=simulate718(d,makeTeam(d,nextPlan,nextRequest));
      if(x.steps.length!==plan.length)throw Error('末位没有完成部署，请提前时间。');
      $('preview').className='notice'+(x.eligible?'':' caution');
      $('preview').textContent=x.kills+'/45 击杀，'+x.leaks+' 漏怪，'+x.casualties.length+' 倒下。'+(x.firstLeak!=null?'首漏 '+clock(x.firstLeak)+'，'+x.leaked[0].name+'。':'')+'实际下场 '+x.steps.map(p=>p.at+' 秒').join('、')+'。';
      $('apply').disabled=false;next=nextPlan;at=x.firstLeak==null?x.noInputAfter:Math.max(0,x.firstLeak-3);
    }catch(e){$('preview').className='notice caution';$('preview').textContent=e.message;$('apply').disabled=true;}
  }
  for(const b of $('body').querySelectorAll('input'))b.oninput=preview;
  for(const b of $('body').querySelectorAll('[data-delay]'))b.onclick=()=>{units.forEach((u,i)=>$('time'+i).value=item.units[i].at+Number(b.dataset.delay));item.request.devices?.forEach((u,i)=>$('device-time'+i).value=u.at+Number(b.dataset.delay));preview();};
  $('apply').onclick=()=>{$('panel').close();select(index,at,next,nextRequest);};
  $('reset').onclick=()=>{$('panel').close();select(index);};preview();
};
$('compare').onclick=()=>{
  const a=item.sensitivity;
  let v='<p class="notice">以下是原版部署的近似模型检查。通过数不代表实际胜率，改动时间后仅重跑基准。</p>';
  v+='<h3>原方案复核</h3><p>专项 '+item.checks.join('/')+'，交叉 '+item.grid.join('/')+(a?'，时序扰动 '+a.held+'/'+a.total+'。扰动中最低生命约 '+pct(a.worst)+'。':'。')+'</p>';
  if(item.risk.length)v+='<p class="notice caution">专项失败　'+esc(item.risk.join('、'))+'</p>';
  if(a?.held<a?.total)v+='<p class="notice caution">有 '+(a.total-a.held)+' 组时序扰动未通过，只供挑战。</p>';
  v+='<p>交叉测试涵盖移速、前摇、攻击节奏、出怪计时、波次衔接和祭坛间隔。额外扰动会改变投放时序、阻挡边界与拉动距离。</p>';
  if(item.test?.length){
    v+='<h3>额外边界测试</h3><p class="sub">故意放大偏差或改动机制，用来找失败原因。这些情景单列，不计入上面的通过数。</p>';
    v+=item.test.map(x=>'<div class="test-row"><span>'+esc(x.name)+'</span><b class="'+(x.ok?'':'risk')+'">'+(x.ok?'通过':esc(x.down?.[0]?x.down[0]+' 倒下':x.leaks+' 漏怪'))+'</b></div>').join('');
  }
  v+=item.devices?'<h3>装置依次触发</h3>'+item.devices.slice().sort((a,b)=>a.trigger-b.trigger).map(m=>'<p>'+m.cell+'　'+clock(m.trigger)+'　'+esc(m.hits.map(x=>x.name+' 损失 '+x.loss+' 生命').join('，')||'未触发')+'</p>').join(''):
    '<h3>无装置的双人挑战</h3><p>不用装置的双人版很吃潜能和时序。原版斯卡蒂在编队里就能增加攻击和生命，安哲拉能加快攻击，二者的作用都要计入人数。</p>';
  modal('稳定性与失败条件',v);
};
$('study').onclick=()=>{
  const ph=movie.phases,u=units.find(x=>x.name==='乌尔比安'),z=movie.units.find(x=>x.name==='乌尔比安');
  const explanation=ph.block!=null?'本次接敌时首领还剩 '+fmt(ph.blockHp)+' 生命。记录到 '+(ph.hits??0)+' 次一阶段近战伤害。':'本次没有记录到一阶段阻挡。';
  modal('计算依据与限制',
   '<p class="notice">普通关卡，当前为模拟候选，未在游戏内验证。所有时间按 1 倍速估算，优先对照费用、首领阶段和击杀数。</p>'+
   '<h3>两波与两条血</h3><p>第一波 19，第二波 26。爱国者只计一个击杀，两条血各 45,000。第一阶段防御 2,100，法抗 90。第一阶段倒下释放波次，重生 60 秒，随后无敌 15 秒。祭坛和重生范围伤害都计入。</p>'+
   '<p>我方射程、阻挡半径、转角、远程前摇、拖拽、回血和同帧顺序做了近似。技能只按选定配置实现。不撤人，不开手动技能。模型将任何首次致命伤视作失败，不依赖替身或复活。</p>'+
   (request.devices?'<h3>干扰地雷</h3><p>每枚 5 费，冷却 7 秒，蓄力 25 秒。按半径 0.55 格近似触发。先施加 15 秒增伤，再结算 3,000 真实伤害，同种增伤不叠加。<a href="https://prts.wiki/w/干扰地雷" target="_blank" rel="noreferrer">装置资料</a></p>':'')+
   (z?'<h3>本次首领战</h3><p>'+esc(explanation)+' 乌尔比安最高面板约 '+fmt(z.max)+' 生命、'+fmt(z.atk)+' 攻击，命中一阶段 '+fmt(z.boss1)+'、二阶段 '+fmt(z.boss2)+'。首领在 H7 会停留 17 秒，这是利用 G7 朝右的原因。</p>':'')+
   '<h3>核验来源</h3><p>国服资源 '+esc(d.date)+'。<a target="_blank" rel="noreferrer" href="https://github.com/Kengxxiao/ArknightsGameData/blob/'+d.rev+'/zh_CN/gamedata/levels/obt/main/level_main_07-16.json">原始关卡</a>，<a target="_blank" rel="noreferrer" href="https://prts.wiki/w/7-18">关卡资料</a>，<a target="_blank" rel="noreferrer" href="https://prts.wiki/w/爱国者">首领规则</a>，<a target="_blank" rel="noreferrer" href="https://prts.wiki/w/乌尔比安">乌尔比安</a>，<a target="_blank" rel="noreferrer" href="https://prts.wiki/w/歌蕾蒂娅">歌蕾蒂娅</a>。</p>'+
   '<p class="sub">点击干员查看范围，点击敌人查看生命。空格播放，左右键跳转 5 秒，数字键定位部署。</p>');
};
$('copy').onclick=async()=>{
  pause();const f=movie.frames[frame];
  const value=['7-18 普通　'+item.variant+(custom?' · 已调整时间':'')+'　模型估计，未实战',
    ...team.map(u=>u.reserve?u.name+' 只编队　精二'+u.level+' '+u.gear+' '+u.mod:u.name+' '+u.cell+faces[u.facing]+'　'+clock(u.at)+' '+u.cost+'费　精二'+u.level+' '+spLabel({number:u.number,sl:u.skillLevel,type:u.skill.type})+' '+u.gear+' '+u.mod+' 潜能'+u.potential),
    ...(movie.devices??[]).map(m=>clock(m.at)+' '+m.cell+' 干扰地雷 5 费'),
    '当前 '+clock(t)+'，击杀 '+f.done+'/45，漏 '+f.miss+'，'+(phaseLabels[f.phase]??'开局')+'。不按手动技能。数据 '+d.rev.slice(0,8)].join('\n');
  try{await navigator.clipboard.writeText(value);toast('已复制这套方案和当前时刻');}
  catch{modal('复制攻略','<textarea id="copy-text" readonly>'+esc(value)+'</textarea>');$('copy-text').select();}
};
document.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  const a=button.dataset;
  if(a.pick!=null)select(Number(a.pick));
  if(a.step!=null){const i=Number(a.step);show(movie.steps[i]?.at??units[i].at);follow=false;focus=i;render(true);layers();}
  if(a.jump!=null){if($('panel').open)$('panel').close();show(Number(a.jump));}
});
map.onclick=e=>{
  const agent=e.target.closest('[data-agent]'),foe=e.target.closest('[data-foe]'),f=movie.frames[frame];
  if(agent){
    pause();focus=Number(agent.dataset.agent);follow=false;area=true;$('area').setAttribute('aria-pressed','true');layers();render(true);
    const u=units[focus],p=f.allies[focus];
    tip(u.name+'　'+u.cell+' '+dir[u.facing]+(p?'　生命 '+p[0]+'/'+p[1]+'　攻击 '+p[2]:'　待部署'));
  }
  if(foe){
    pause();const id=Number(foe.dataset.foe);
    if(id===1&&f.boss)tip('爱国者　'+phaseLabels[f.phase]+'　生命 '+fmt(f.boss[2])+' / 45,000');
    const m=f.mobs.find(x=>x[0]===id);if(m)tip(names[m[1]]+'　生命 '+m[4]+'　'+cellName(m[2],m[3]));
  }
};
document.addEventListener('keydown',e=>{
  if($('panel').open||e.target.matches('input,select,textarea')||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='Space'){e.preventDefault();run();}
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(t+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1:5));}
  else if(e.key==='Home'||e.key==='End'){e.preventDefault();show(e.key==='Home'?0:movie.time);}
  else if(/^[1-9]$/.test(e.key)&&sequence()[+e.key-1]){e.preventDefault();show(sequence()[+e.key-1].at);}
});
const wanted=Math.max(0,cards.findIndex(v=>v.id===query.get('plan')));
select(wanted,query.has('t')&&Number.isFinite(+query.get('t'))?+query.get('t'):null);
if(location.protocol==='http:'&&location.hostname==='127.0.0.1'&&parent!==window){
  window.addEventListener('message',ev=>{
    if(ev.source!==parent||ev.origin!==location.origin||ev.data?.type!=='ark-request-layout')return;
    pause();parent.postMessage({type:'ark-layout',ref:d.rev,stage:d.stageId,request,plan,custom},location.origin);
  });
  parent.postMessage({type:'ark-ready'},location.origin);
}
