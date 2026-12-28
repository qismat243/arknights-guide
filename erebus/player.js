const $=id=>document.getElementById(id);
const {d,cards}=JSON.parse($('payload').textContent);
const xml=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt=t=>!Number.isFinite(t)?'—':String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
const stamp=t=>fmt(Math.round(t));
const num=x=>Math.round(x).toLocaleString('zh-CN');
const tile=64,cx=x=>66+tile*x,cy=y=>51+tile*y;
const arrow={N:'↑',E:'→',W:'←',S:'↓'};
const color={T:'#ac4637',L:'#2564ae',E:'#00775f',H:'#73528d',G:'#156b72',U:'#8c5326',X:'#674292'};
const short={T:'塔',L:'逻',E:'羊',U:'乌',G:'歌',H:'熊',X:'德'};
const roles={T:'日冕重烈朝左覆盖战场',L:'三技能覆盖范围内的火球',E:'持续治疗 · 一技能自动',H:'单独防守未覆盖的平民路',U:'阻挡后续路线 · 二技能自动',G:'防守下方路线，给深海猎人减伤'};
const nameSkill=u=>u.skill.name+' · '+u.number+' 技能'+(u.sl>7?'专'+['','一','二','三'][u.sl-7]:u.sl+'级');
const text=(x,y,s,size=16,c='#f3ffff',w=600,cls='')=>'<text text-anchor="middle" class="'+cls+'" x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+c+'" font-weight="'+w+'">'+xml(s)+'</text>';
const rect=(x,y,w,h,fill,r=7,stroke='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" stroke="'+stroke+'" stroke-width="'+sw+'" fill="'+fill+'"/>';
const dot=(x,y,r,c,s='none',n=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+n+'"/>';
const line=(s,c,w,f='none')=>'<path d="'+s+'" fill="'+f+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>';
const group=(x,y,s,a='')=>'<g transform="translate('+x+' '+y+')" '+a+'>'+s+'</g>';
let index=0,selected,mode='base',movie,units,time=0,playing=false,raf,last,follow=true,focus=0,area=true,routes=false,frame=-1,mostRecent=-1,toastTimer;
const options=[['base','原方案'],['delay','晚撤试算'],['hold','星熊留在下路'],['top','星熊直上顶路'],['keepL','逻各斯不换台'],['stayT','塔露拉不撤'],['late','逻各斯晚 8 秒'],['omit','去掉斩业星熊'],['noT','取消最后一次日冕']];
const stage=$('map'),slider=$('scrub');
const rate=()=>Number($('speed').value);
const liveAt=(code,f)=>units.findIndex((u,j)=>u.code===code&&f.team[j]?.[1]>0);
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2700);}
function build(){
  let base='';
  for(let i=0;i<15;i++)base+=text(cx(i),13,String.fromCharCode(65+i),15,'#a9c8d5',600,'num');
  for(const [y,row]of d.grid.entries()){
    base+=text(15,cy(y)+5,y+1,16,'#a9c8d5',600,'num');
    for(const [x,k]of [...row].entries()){
      const col=({'#':'#1c3949',m:'#d3cdb5',h:'#698c9e','.':'#918d80',E:'#205a86',S:'#743f3a'})[k];
      let body=rect(-30.6,-30.6,61.2,61.2,col,5,k==='S'?'#fe8f7e':k==='E'?'#80d2ff':'none',1.8);
      if(k==='#')body+=dot(0,0,2,'#3a5564');
      if(k==='h')body+=line('M-10 3L0-7 10 3M-10 11L0 1 10 11','#96b7c5',2.5);
      if(k==='S'||k==='E')body+=text(0,0,k==='E'?'◇':x>10?'«':'»',28,k==='E'?'#b0e2ff':'#ffc7bd')+text(0,21,k==='E'?'目标':x>10?'平民':'入口',13);
      if(k==='.')body+=line('M-30 0L0-30M-30 20L20-30M-20 30L30-20M0 30L30 0','#c5bca7',1);
      base+=group(cx(x),cy(y),body);
    }
  }
  stage.innerHTML=base+'<g id="overlay" pointer-events="none"></g><g id="groupOps"></g><g id="groupMob" pointer-events="none"></g><g id="fx" pointer-events="none"></g>';
}
function drawOverlay(f){
  let layer='';
  if(routes){
    for(const [i,r]of [[27,'#85322e'],[6,'#35718a'],[7,'#35718a']]){
      const a=d.routes[i];layer+='<path d="M'+a.map(p=>cx(p.x)+' '+cy(p.y)).join('L')+'" stroke="'+r+'" stroke-width="3.2" stroke-dasharray="8 6" opacity=".85" fill="none"/>';
      for(const p of a)if(p.wait)layer+=group(cx(p.x),cy(p.y),rect(-20,-12,40,24,'#813e32')+text(0,6,p.wait+'s',15));
    }
  }
  if(area&&units[focus]){
    const u=units[focus],active=f.team[focus]?.[2];
    const box=u.code==='L'||active?u.area:u.normal;
    for(const [x,y]of box)layer+=group(cx(x),cy(y),rect(-30,-30,60,60,'#5ee0bd44',5,'#27b59d',2.8));
    $('fieldHint').textContent=u.name+' · '+(u.code==='L'||active?'技能范围':'普通范围');
    if(u.code==='T'&&active)$('fieldHint').textContent='塔露拉 · 簇火自右向左';
  }else $('fieldHint').textContent=routes?'红线为黑蛇原路径':'点击干员看范围';
  const returning=movie.actions.find(x=>x.kind==='redeploy'&&x.from!==x.cell&&x.at>=time-2&&x.at<=time+9);
  if(returning){
    const p=whereH(returning.from),q=whereH(returning.cell);
    const x=cx(p.x),y=cy(p.y),v=cx(q.x),w=cy(q.y);
    const mid=(x+v)/2+30;
    layer+='<path d="M'+x+' '+y+' Q '+mid+' '+(y+w)/2+' '+v+' '+w+'" stroke="#ffc068" stroke-width="4" stroke-dasharray="6 5" fill="none"/>'+
      group(x,y,dot(0,0,20,'#2a4454','#ffcd7e',2)+text(0,5,'原',15,'#ffe4b6'))+
      group(v,w,rect(-30,-29,60,58,'none',9,'#ffbd60',3));
    $('fieldHint').textContent=returning.name+'　'+returning.from+' → '+returning.cell;
  }
  $('overlay').innerHTML=layer;
}
function draw(f){
  let friends='',mobs='',effects='';
  const next=movie.actions.find(a=>['deploy','redeploy'].includes(a.kind)&&a.at>time+.001);
  for(const [j,u] of units.entries()){
    const a=f.team[j],c=color[u.code];
    if(!a&&(u.i!==next?.index||units.some((p,j)=>p.cell===u.cell&&f.team[j]?.[1])))continue;
    const k=a?.[0],on=a?.[2],name=u.name==='纯烬艾雅法拉'?'纯烬艾雅':u.name;
    let body='';
    if(!a)body=rect(-26,-25,52,50,'#173647c4',7,'#fff',2).replace('<rect','<rect stroke-dasharray="4 5"')+text(0,-3,short[u.code]+arrow[u.facing],20)+text(0,17,u.pass>1?'再部署':'待放',13);
    else if(!a[1])body=text(0,8,'×',29,'#9a311e',700);
    else{
      body=rect(-26,-26,52,50,c,7,on?'#ffe5a1':'#e1f6ff',on?3:1.6)+text(0,-3,short[u.code]+arrow[u.facing],20)+text(0,15,name,name.length>=4?11:13)+
        rect(-24,26,48,4,'#284156',2)+rect(-24,26,Math.min(48,48*Math.abs(k)/a[1]),4,k>0?'#5ce8b4':'#e67f42',2);
      if(on>0)body+=group(20,-21,dot(0,0,12,'#ffe5a1','#624a25',1)+text(0,4,on,13,'#503319',700,'num'));
      if(a[5])body+=group(-22,-22,dot(0,0,10,'#a93c2d','#ffa970',2)+text(0,4,'灼',11));
    }
    friends+=group(cx(u.x),cy(u.y),'<title>'+xml(u.name+' '+u.cell+' '+(a?'生命 '+k+'/'+a[1]:'待部署'))+'</title>'+body,'data-op="'+j+'"');
  }
  const stacked={};
  for(const [id,x,y,hp] of f.civ){
    const g=Math.round(x*2)+','+Math.round(y*2),n=stacked[g]??0;stacked[g]=n+1;
    const c=hp<3500?'#f6a994':'#80efbe';
    mobs+=group(cx(x)+13*n,cy(y)-10*n,dot(0,0,16,c,'#235e53',2)+text(0,5,'民',14,'#16443f',750));
  }
  for(const [id,x,y,k,hp,max,blocked] of f.mob){
    const u=units[blocked],a=x-(u?.x??0),b=y-(u?.y??0),len=Math.hypot(a,b)||1;
    const x0=cx(u?u.x+.66*a/len:x),y0=cy(u?u.y+.66*b/len:y);
    const size=k==='drone'?17:k==='caster'?15:12;
    mobs+=group(x0,y0,dot(0,0,size,k==='drone'?'#7f4d6f':'#b74939','#502c28',2)+text(0,5,({drone:'机',caster:'术',guard:'兵',hound:'兽'})[k],13)+
      (hp<max?rect(-17,-size-7,34,3,'#512916',1)+rect(-17,-size-7,34*hp/max,3,'#ff9377',1):''));
  }
  let label='等待黑蛇登场',life='60,000 + 90,000',frac=0;
  if(f.boss){
    const [x,y,hp,max,phase,shield]=f.boss;label=phase===1?'第一阶段':phase===0?'首次归零 · 火雨':phase===3?'二次归零 · 火雨':shield?'狂暴 · 无敌 '+shield+' 秒':'第二阶段 · 狂暴';
    life=num(hp)+' / '+num(max);frac=hp/max;
    if(phase===1||phase===2){
      mobs+=group(cx(x),cy(y),line('M0 -25L24 0L0 25L-24 0Z',shield?'#bb99ee':'#ffb584',3,shield?'#554573':'#812f25')+text(0,6,shield?'免':'蛇',17));
    }
  }else if(f.k===39){label='黑蛇已退场';life='等待平民撤离';}
  $('phase').textContent=label;$('hp').textContent=life;$('bar').style.width=(frac*100)+'%';
  for(const [x,y] of f.fires)if(y>=1&&y<=6)effects+=group(cx(x),cy(y),line('M13 -4L-9 0L13 4','#8fdbff',3,'#5588a3'));
  const accum=new Map();
  for(const [x,y] of f.balls){
    const key=Math.round(x*4)+'@'+y;
    if(!accum.has(key))accum.set(key,[x,y,0]);accum.get(key)[2]++;
  }
  for(const [x,y,n] of accum.values()){
    const idx=liveAt('L',f),speed=f.team[idx]?.[2]&&covers(units[idx].area,{x,y});
    const star=speed?'#ffdb94':'#ffab57';
    effects+=group(cx(x),cy(y),line('M-12 -4L9 0L-12 4',star,3,'#944413')+dot(4,0,5.6,star,'#a65b22',1));
  }
  for(const [at,x,y,v,w,k] of movie.hits){
    if(at>time+.01)break;
    if(time-at>.18||k==='flame')continue;
    const c=k==='heal'?'#76f2ab':k==='hit'?'#f9a685':'#8be8ff';
    effects+=line('M'+cx(x)+' '+cy(y)+'L'+cx(v)+' '+cy(w),c,2.4);
  }
  const erased=movie.events.findLast(e=>e.key==='清除火球'&&e.at<=time&&time-e.at<1.15);
  if(erased)effects+=group(511,235,rect(-108,-24,216,48,'#0c4e49',10,'#90ffe5',2)+text(0,7,'清除 '+erased.number+' 枚火球',22));
  $('groupOps').innerHTML=friends;$('groupMob').innerHTML=mobs;$('fx').innerHTML=effects;
  drawOverlay(f);
}
const cueText=a=>a.kind==='deploy'?a.name+' '+a.cell+' '+arrow[a.facing]:a.kind==='redeploy'?'再部署 '+a.name+' '+a.cell+arrow[a.facing]:a.kind==='retreat'?'撤退 '+a.name+' '+a.cell:a.kind==='stop'?'关闭 '+a.name+'技能':'开 '+a.name+' '+a.number+' 技能';
function detail(a){
  if(a.kind==='deploy')return a.cost+' 费 · '+(a.code==='H'&&a.cell[1]!=='2'?'先拦截下路，再转去上路':a.code==='L'&&a.cell!=='I5'?'先在高台清场':a.code==='X'?'落地触发二技能':roles[a.code]);
  if(a.kind==='retreat')return '返 '+a.refund+' 费 · '+fmt(a.readyAt)+' 起可再部署';
  if(a.kind==='redeploy')return a.from+' → '+a.cell+' · '+a.cost+' 费 · 间隔 '+a.waited+' 秒';
  if(a.kind==='stop')return '提前结束本轮，开始回技力';
  if(a.after==='first'||a.after==='second')return (a.after==='first'?'第一次':'第二次')+'血条清空后约 '+a.delta+' 秒，技力够就开';
  if(a.after==='open')return '第二阶段无敌结束后约 '+a.delta+' 秒，技力足够再开';
  return a.skill+(a.code==='T'?' · 等技能就绪':'');
}
function setPanel(){
  const a=movie.actions;
  $('commands').innerHTML=a.map((o,i)=>'<button class="move" style="--c:'+color[o.code]+'" data-jump="'+o.at+'"><span class="order">'+(i+1)+'</span><span class="inside"><span class="row"><strong>'+xml(cueText(o))+'</strong><time>'+stamp(o.at)+'</time></span><span class="hint">'+xml(detail(o))+'</span></span></button>').join('');
  $('state').textContent=mode!=='base'?(movie.eligible?'对照达标':'对照未达标'):selected.robust?'模拟通过':'部分检查未过';
  $('state').classList.toggle('negative',!movie.eligible||mode==='base'&&!selected.robust);
  $('result').textContent='歼敌 '+movie.kills+'/39　平民受伤 '+movie.civHit+'　漏怪 '+movie.leaks;
  const s=selected;
  $('scores').innerHTML=mode==='base'?[['专项',s.checks],['交叉',s.grid],['扰动',s.trials]].filter(([key,p])=>p?.[1]).map(([key,p])=>'<span>'+key+'<b>'+p.join('/')+'</b></span>').join(''):'';
  $('description').textContent=movie.stats.remnant?'触发未覆盖的聚合体分支，后续仅供定位。':mode==='base'?(s.robust?'结果基于模型，不能折算通关概率。':'仅供挑战，实战留意下路和点燃目标。'):'只改变所选条件。歼敌 '+movie.kills+'，干员倒下 '+movie.deaths.length+'，平民阵亡 '+movie.deadCiv+'。';
  $('strategy').textContent=mode==='base'?s.notes+' 时刻按一倍速估算，击杀数用于定位。':({delay:'只推迟所选干员的撤退。冷却未好时暂缓再部署，费用、后续技能和战况一并重算。修改后只计算基准战斗。',hold:'保留第一次站位，全程不撤斩业星熊。中段仍能守住下路，第 2 行无人接火球。',top:'斩业星熊从第一次部署就守顶路，下路失去了中段输出。',keepL:'逻各斯继续留在初始高台，观察火雨到达后哪些格子不再受到保护。',stayT:'塔露拉第一次部署后不撤退，按原开技时机继续推演。',late:'防守用的两次延异视阈均推迟 8 秒，观察右侧平民与上路输出。',omit:'移除斩业星熊，其他部署仍按原时刻等待。逻各斯覆盖不到第 2 行。',noT:'取消塔露拉最后一次开技。若进入能量聚合体分支，后续仅供定位。'})[mode];
  $('lineup').textContent=movie.used+' 人编队　·　'+movie.actions.filter(a=>a.kind==='retreat').length+' 次撤退　·　'+movie.redeployed+' 次再部署';
  const marks=movie.events.filter(e=>['过载','清除火球','第一条血归零','第二条血归零','阻挡黑蛇','平民受伤'].includes(e.key));
  $('evidence').innerHTML=marks.slice(0,12).map(e=>'<button data-jump="'+e.at+'">'+fmt(e.at)+' '+xml(e.key)+'</button>').join('');
  const rows=movie.rain;
  $('split').innerHTML='<table><thead><tr><th>轮次</th><th>清除</th><th>干员接住</th><th>击中平民</th><th>飞出</th></tr></thead><tbody>'+rows.map((r,j)=>'<tr><td>第 '+(j+1)+' 轮</td><td class="safe">'+r.clean+'</td><td>'+r.blocked+'</td><td class="'+(r.civil?'bad':'safe')+'">'+r.civil+'</td><td>'+r.pass+'</td></tr>').join('')+'</tbody></table><p>按第 2 至第 7 行统计。现场共 '+movie.stats.projectiles+' 枚，'+movie.stats.swallowed+' 枚被清除。平民是单独的保护目标。</p>';
}

function timeline(){
  const z=movie.phases,max=movie.time;
  const bars=[[0,'#dce7e4'],[z.boss,'#a9d4dd'],[z.first,'#f5b36e'],[z.return,'#b5aacc'],[z.open,'#d18a85'],[z.second,'#f5b36e'],[z.end,'#dce7e4'],[max,'']].filter(a=>Number.isFinite(a[0])&&a[0]<=max).sort((a,b)=>a[0]-b[0]);
  $('phases').innerHTML=bars.slice(0,-1).map(([a,c],i)=>'<span style="background:'+c+';width:'+100*(bars[i+1][0]-a)/max+'%"></span>').join('');
  $('ticks').innerHTML=Array.from({length:6},(_,i)=>'<span>'+fmt(max*i/5)+'</span>').join('');
  let prev=-100;
  $('pins').innerHTML=movie.actions.map((a,i)=>{
    const lower=a.at-prev<max*.054;if(!lower)prev=a.at;
    return '<button data-jump="'+a.at+'" class="'+(lower?'low':'')+'" style="left:'+100*a.at/max+'%;--c:'+color[a.code]+'" title="'+stamp(a.at)+' '+xml(cueText(a))+'">'+(i+1)+'</button>';
  }).join('');
  slider.max=max;$('duration').textContent='/ '+fmt(max);
  const fail=movie.events.find(e=>['平民受伤','漏怪','倒下','召唤分支'].includes(e.key));
  const moves=movie.actions.filter(a=>a.kind==='redeploy').map(a=>[(a.code==='H'?'星熊':a.name)+'换位',a.at-4]);
  const key=[['开局',0],...moves,['首轮火雨',z.first],['清除前',z.first+29],['无敌结束',z.open],['第二轮',z.second],['黑蛇退场',z.end],['撤离完毕',max]];
  if(fail)key.unshift(['首个偏差',Math.max(0,fail.at-2)]);
  $('jumps').innerHTML=key.filter(v=>Number.isFinite(v[1])).map(([name,v])=>'<button data-jump="'+v+'" class="'+(name==='首个偏差'?'negative':name.includes('火雨')||name==='第二轮'?'pale':'')+'">'+name+'</button>').join('');
}
function paint(force=false){
  let a=0,b=movie.frames.length-1;
  while(a<b){const mid=Math.ceil((a+b)/2);if(movie.frames[mid].t<=time+.001)a=mid;else b=mid-1;}
  if(frame===a&&!force)return;
  frame=a;const f=movie.frames[a];
  const curr=movie.actions.findLastIndex(o=>time>=o.at-.001);
  const next=movie.actions[curr+1],just=movie.actions[curr]&&time-movie.actions[curr].at<1.35;
  const now=just?movie.actions[curr]:next;
  const cueIndex=just||!next?curr:curr+1;
  if(force||cueIndex!==mostRecent){
    mostRecent=cueIndex;
    if(follow){
      const during=f.balls.length>0&&units.some(u=>u.code==='L');
      const target=during?liveAt('L',f):now?.index??liveAt('L',f);
      if(target>=0)focus=target;
    }
    const holder=$('commands'),children=[...holder.children];
    children.forEach((btn,i)=>{btn.setAttribute('aria-current',String(i===cueIndex));btn.classList.toggle('past',i<cueIndex);});
    const el=children[cueIndex];
    if(el){
      const y=el.offsetTop-children[0].offsetTop;
      if(y<holder.scrollTop||y+el.offsetHeight>holder.scrollTop+holder.clientHeight)holder.scrollTop=Math.max(0,y-holder.clientHeight*.30);
    }
  }
  $('kills').textContent=f.k;$('leaks').textContent=f.leak;$('dp').textContent=f.dp;
  $('none').textContent=f.injured;$('none').style.color=f.injured?'#ff907e':'#92f0c9';
  $('none').parentElement.title='已撤离 '+f.safe+' 人，场内 '+f.civ.length+' 人，已受伤 '+f.injured+' 人';
  let title='',body='';
  const negative=!!(f.leak||f.injured||f.team.some(a=>a&&a[1]===0));
  if(negative){
    title='出现偏差 · '+(f.injured?f.injured+' 位平民受伤':f.leak?f.leak+' 个漏怪':'干员倒下');
    body='本轮对照仅供复盘，切回原方案查看同一时刻。';
  }else if(just){title=cueText(now);body=detail(now);}
  else if(f.balls.length){
    title='场上火球 '+f.balls.length+' 枚 · 已清除 '+f.swallowed;
    body='累计由干员接下 '+f.blocked+' 枚，注意右侧平民。'+(next&&next.at-time<6?'即将操作 '+cueText(next):'');
  }else if(next){
    title='下一步 · '+cueText(next);body=detail(next)+'，约 '+Math.ceil(next.at-time)+' 秒后。';
  }else{
    title=f.k===39?'敌人已清完 · '+f.safe+' 人已撤离':'无需继续操作';
    body='累计清除 '+f.swallowed+' 枚，干员接下 '+f.blocked+' 枚。'+(f.safe<12?'模型延伸至最后一人撤离。':'平民全部安全撤离。');
  }
  $('cue').innerHTML='<b>'+xml(title)+'</b><span>'+xml(body)+'</span>';$('cue').classList.toggle('negative',negative);
  const cooling=movie.actions.filter(a=>a.kind==='retreat'&&a.at<=time&&movie.actions.some(b=>b.kind==='redeploy'&&b.code===a.code&&b.pass===a.pass+1&&b.at>time));
  $('cooldown').hidden=!cooling.length;
  $('cooldown').textContent=cooling.map(a=>a.name+(a.readyAt>time?' 冷却 '+Math.ceil(a.readyAt-time)+' 秒':' 已就绪')).join('　');
  $('time').value=document.activeElement===$('time')?$('time').value:fmt(time);slider.value=time;
  draw(f);
}
function pause(){
  playing=false;cancelAnimationFrame(raf);$('play').textContent='▶';$('play').setAttribute('aria-label','播放');
}
function seek(v){if(!Number.isFinite(v))return;pause();follow=true;time=Math.max(0,Math.min(movie.time,v));paint(true);}
function tick(now){
  if(!playing)return;
  const next=Math.min(movie.time,time+Math.min(160,now-last)*.001*rate());last=now;
  if($('pause-step').checked){
    const action=movie.actions.find(a=>a.at>time+.001&&a.at<=next+.001);
    if(action){seek(action.at);return;}
  }
  time=next;paint();if(time>=movie.time)pause();else raf=requestAnimationFrame(tick);
}
function play(){
  if(playing){pause();return;}
  if(time>=movie.time)time=0;
  playing=true;follow=true;last=performance.now();
  $('play').textContent='Ⅱ';$('play').setAttribute('aria-label','暂停');raf=requestAnimationFrame(tick);
}
// A single changed input. The simulation still enforces deployment order,
 // actual DP and the cooldown after the revised retreat.
function setDelay(v){
  $('lag').value=String(v);
  select(index,+v?'delay':'base');
}
$('lag').oninput=()=>{pause();$('lagValue').textContent='+'+$('lag').value+' 秒';};
$('lag').onchange=()=>setDelay(+$('lag').value);
$('actor').onchange=()=>setDelay(+$('lag').value);
$('edge').onclick=()=>setDelay(43);
$('clearLag').onclick=()=>setDelay(0);
function canCompare(key){
  if(key==='base')return true;
  try{
    const {training,level,elite,skillLevel,trust}=selected.request;
    layoutH(d,contrastH(selected.plan,key),{training,level,elite,skillLevel,trust});
    return true;
  }catch{return false;}
}
function select(i,m='base',at=null){
  if(!cards[i])i=0;
  if(selected!==cards[i]){
    const choices=cards[i].plan.filter(a=>a.retire&&cards[i].plan.some(b=>b!==a&&a.name===b.name))
      .map(a=>Object.values(d.pool).find(p=>p.name===a.name)).filter(Boolean);
    $('actor').innerHTML=[...new Set(choices)].map(p=>'<option value="'+p.code+'">'+xml(p.name)+'</option>').join('');
    if(choices.some(a=>a.code==='H'))$('actor').value='H';
    $('delays').hidden=!choices.length;
  }
  if(m!=='delay')$('lag').value=0;
  const lag=+$('lag').value,code=$('actor').value;
  $('lagValue').textContent='+'+lag+' 秒';
  pause();selected=cards[i];mode=m;index=i;
  const plan=contrastH(selected.plan,m);
  let opts={capture:true,trace:true,step:2};
  if(lag)opts.exitOffsets={[code]:lag};
  const {training,level,elite,skillLevel,trust}=selected.request;
  // Controls on the comparison panel are counterfactuals. Keep training
  // constant even when the alternative deliberately violates the request.
  units=layoutH(d,plan,mode==='base'?selected.request:{training,level,elite,skillLevel,trust});
  movie=runH(d,units,opts);
  const left=movie.actions.find(a=>a.kind==='retreat'&&a.code===code);
  const again=movie.actions.find(a=>a.kind==='redeploy'&&a.code===code);
  $('shift').textContent=left?left.name+'　'+stamp(left.at)+' 撤退　'+stamp(left.readyAt)+' 就绪　'+(again?stamp(again.at)+' 再部署':'未再部署')+
    (lag?'　·　'+(movie.eligible?'基准达标':'未达标')+'，漏怪 '+movie.leaks+'，平民受伤 '+movie.civHit:''):'释放滑块，按原方案重算晚撤的影响。';
  frame=-1;mostRecent=-1;
  $('variants').innerHTML=cards.map((c,j)=>'<button aria-pressed="'+(j===index)+'" data-pick="'+j+'">'+xml(c.title)+'</button>').join('');
  $('variants2').innerHTML=options.filter(([key])=>key!=='delay'&&availableH(selected.plan,key)&&canCompare(key)).map(([key,title])=>'<button data-compare="'+key+'" aria-pressed="'+(key===mode)+'">'+title+'</button>').join('');
  $('source').textContent='CN '+d.rev.slice(0,8)+' · 模型 '+d.model;
  build();setPanel();timeline();
  const failure=movie.events.find(e=>['平民受伤','漏怪','倒下','召唤分支'].includes(e.key));
  const change=lag?again:movie.actions.findLast(a=>a.kind==='redeploy');
  seek(at??(failure?Math.max(0,failure.at-2):change?change.at-4:Math.max(0,(movie.phases.first??0)+25)));
}
function modal(title,s){
  pause();$('modal-title').textContent=title;$('modal-body').innerHTML=s;$('panel').showModal();
}
$('info').onclick=()=>{
  const a=selected,z=movie.phases;
  modal('证据、假设和风险',
    '<p>H8-4 独立数值模拟，尚未实战。39 个敌人、12 名平民，分别计数。平民无伤为额外挑战。模型追踪至三批平民全部走出，不以此推断实际结算时刻。</p>'+
    '<h3>两次血条清空</h3><p>黑蛇 60,000 → 90,000。第一条血归零后 5 秒进入持续 28 秒的火雨，再有 15 秒无敌。第二次再触发一轮火雨。模型只认可第二条血在召唤能量聚合体前结束的路线。</p>'+
    '<p>本次第一条血 '+fmt(z.first)+'，第二条血 '+fmt(z.second)+'。实际按血条归零重新计时，技能未好时等就绪。灼息、引爆、同帧先后、敌方火球速度和撞击、转角、占格、普通攻击前摇、过载和自动回复均有近似。</p>'+
    '<h3>为什么用这个站位</h3><p>逻各斯 I5 向左时，延异视阈横跨 3 至 7 行。来袭火球在范围内按 5% 移速估算，技能结束清除留在范围内的部分。第 2 行交给斩业星熊。基准不依赖逻各斯的随机追加攻击，另测随机触发。</p>'+
    '<p>专项、组合和扰动均为同一模型内的测试。组数不能代表胜率。'+(a.risk?.length?'专项失败包括 '+xml(a.risk.join('、'))+'。':'')+'</p>'+
    '<p><a target="_blank" href="https://prts.wiki/w/H8-4" rel="noreferrer">关卡资料</a>　<a target="_blank" rel="noreferrer" href="https://prts.wiki/w/BSN">黑蛇机制</a>　<a target="_blank" rel="noreferrer" href="https://prts.wiki/w/逻各斯">逻各斯</a>　<a target="_blank" href="https://prts.wiki/w/塔露拉" rel="noreferrer">塔露拉</a></p>');
};
$('training').onclick=()=>modal('阵容与练度','<p>按潜能 1、精二、信赖属性满计算。名称后的数字为等级。模组名称和等级按本回放绑定。</p>'+
  units.map((u,i)=>'<h3>'+xml(u.name)+'　'+u.level+'　'+u.cell+arrow[u.facing]+' · 第 '+u.pass+' 次上场</h3><p>'+xml(nameSkill(u))+'　'+(u.gear==='none'?'无模组':(u.gear==='D3'?'Δ3':u.gear)+' '+xml(u.gearName))+'<br>对黑蛇两阶段的有效输出约 '+movie.details[i].boss.map(num).join(' / ')+'。承接火球 '+movie.details[i].fire.join(' / ')+' 枚。</p>').join(''));
$('copy').onclick=async()=>{
  const note=['H8-4 · '+selected.title+' · '+options.find(a=>a[0]===mode)[1]+(mode==='delay'?' · '+$('shift').textContent:'')+(mode==='base'?' · 模拟候选，尚未实战':' · 对照试验，非攻略'),
    '一潜，精二，信赖属性满。按血条归零时机操作，视技能充能略作延后。',...units.filter(u=>u.pass===1).map(u=>u.name+' '+u.level+' 级 '+nameSkill(u)+' '+(u.gear==='none'?'无模组':(u.gear==='D3'?'Δ3':u.gear)+' '+u.gearName)),
    ...movie.actions.map(a=>stamp(a.at)+'　'+cueText(a)+'　'+detail(a)),'本次推演歼敌 '+movie.kills+'/39，平民受伤 '+movie.civHit+' 人。'].join('\n');
  try{await navigator.clipboard.writeText(note);toast('已复制当前方案的练度和逐步指令');}
  catch{modal('复制当前方案','<textarea readonly>'+xml(note)+'</textarea>');$('modal-body').querySelector('textarea').select();}
};
$('close').onclick=()=>$('panel').close();
$('prev').onclick=()=>seek(time-5);$('next').onclick=()=>seek(time+5);$('play').onclick=play;$('restart').onclick=()=>{seek(0);play();};
$('routes').onclick=()=>{routes=!routes;$('routes').setAttribute('aria-pressed',String(routes));paint(true);};
$('range').onclick=()=>{area=!area;$('range').setAttribute('aria-pressed',String(area));paint(true);};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('view').requestFullscreen();}catch{toast('浏览器暂不支持全屏');}};
slider.oninput=e=>seek(+e.target.value);slider.onpointerdown=pause;
$('time').onfocus=()=>{pause();$('time').select();};
$('seek').onsubmit=e=>{
  e.preventDefault();const s=$('time').value.trim().replace('：',':'),m=s.match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/),v=m?+m[1]*60+(+m[2]):/^\d+(?:\.\d+)?$/.test(s)?+s:NaN;
  $('time').blur();if(Number.isFinite(v))seek(v);else{toast('请输入秒数或分秒，如 03:30');paint(true);}
};
document.addEventListener('click',e=>{
  const q=e.target.closest('[data-jump],[data-pick],[data-op],[data-compare]')?.dataset;if(!q)return;
  if(q.jump!=null)seek(+q.jump);
  if(q.pick!=null)select(+q.pick);
  if(q.op!=null){pause();focus=+q.op;follow=false;area=true;$('range').setAttribute('aria-pressed','true');paint(true);}
  if(q.compare)select(index,q.compare,q.compare==='base'?time:null);
});
document.addEventListener('keydown',e=>{
  if($('panel').open||e.target.matches('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Space'){e.preventDefault();play();}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(time+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1:5));}
  if(e.key==='Home'||e.key==='End'){e.preventDefault();seek(e.key==='End'?movie.time:0);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
const params=new URLSearchParams(location.hash.slice(1));
select(Math.max(0,cards.findIndex(o=>o.id===params.get('plan'))),'base',params.has('t')?+params.get('t'):null);
if(location.protocol==='http:'&&location.hostname==='127.0.0.1'&&parent!==window){
  window.addEventListener('message',e=>{
    if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='ark-request-layout')return;
    pause();parent.postMessage({type:'ark-layout',compare:mode!=='base',ref:d.rev,stage:d.stageId,request:selected.request,plan:selected.plan},location.origin);
  });
  parent.postMessage({type:'ark-ready'},location.origin);
}
