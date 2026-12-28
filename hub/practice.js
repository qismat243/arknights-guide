import {icon,arrows,dirs,esc,clock,xy,palette,cellName} from './atlas.js';
import {pocketAvailable,pocketCard} from './pocket.js';
import {tacticalGlyphs} from './effects.js';
const dirLabel=t=>dirs[t.facing]??'';
const verb=t=>({deploy:'部署',redeploy:'再部署',retreat:'撤退',skill:'开启',stop:'关闭',device:'放置',summon:'召唤'})[t.action]??'操作';
const land=t=>['deploy','redeploy','device'].includes(t.action);
const titleStep=t=>(t.action==='skill'||t.action==='stop'?t.name+' · '+(t.action==='stop'?'停止技能':'开技能'):verb(t)+t.name);
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const sec=t=>clock(t)+'.'+Math.floor(10*t+.00001)%10;
const command=(text,cmd,cls='bordered',attributes='')=>'<button type="button" class="'+cls+'" data-flow="'+cmd+'" '+attributes+'>'+text+'</button>';
const normCardName=(u)=>({'乌尔比安':'乌尔','歌蕾蒂娅':'歌蒂','归溟幽灵鲨':'归鲨','斩业星熊':'星熊','纯烬艾雅法拉':'奶羊','能天使':'能天','逻各斯':'逻各','斯卡蒂':'斯蒂','干扰地雷':'地雷','塔露拉':'塔露','安哲拉':'安哲'})[u]??u.slice(0,2);
const skillLevel=v=>v>=8?'专'+['一','二','三'][v-8]:v+' 级';
function seekIndex(list,at){
  let a=0,b=list.length-1;while(a<b){const m=Math.ceil((a+b)/2);if(list[m][0]<=at+.0001)a=m;else b=m-1}
  return a;
}
function boardPainter(canvas,D){
  const grid=D.grid,n=grid[0].length,h=grid.length,sz=106,padX=56,padY=51;
  const W=n*sz+padX*2,H=h*sz+padY+24,X=x=>padX+(x+.5)*sz,Y=y=>padY+(y+.5)*sz;
  canvas.width=W;canvas.height=H;canvas.style.aspectRatio=W+'/'+H;
  const c=canvas.getContext('2d');
  const bg=document.createElement('canvas');bg.width=W;bg.height=H;
  const point=(s)=>{const [x,y]=xy(s);return [X(x),Y(y)]};
  function box(x,y,w,h,r,fill,stroke='',lineWidth=2){
    c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
    if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke()}
  }
  function stroke(points,color,width=4){c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  function circle(x,y,r,fill,edge,width=3){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill()}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}}
  function say(t,x,y,ink,n=31,weight=700){
    c.fillStyle=ink;c.font=weight+' '+n+'px "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y);
  }
  c.lineJoin='round';c.lineCap='round';
  c.fillStyle='#0b141e';c.fillRect(0,0,W,H);
  for(let x=0;x<n;x++)say(String.fromCharCode(x+65),X(x),26,'#a7bdca',31);
  for(let y=0;y<h;y++){
    for(const x of [28,W-28])say(y+1,x,Y(y),'#9eb5c4',30);
    for(let x=0;x<n;x++){
      const v=grid[y][x],cx=X(x),cy=Y(y),hi=v==='h',forbid=v==='#',gate=v==='S'||v==='E'||v==='F';
      box(cx-51.5,cy-51.5,103,103,4,hi?'#485f74':forbid?'#0e1b26':v==='.'?'#1b2b3b':'#24394a',forbid?'#152533':'#405565',1);
      if(hi){
        box(cx-51,cy+40,102,10,2,'#23394b');
        stroke([[cx-45,cy-46],[cx+45,cy-46]],'#6e8599',4);
        stroke([[cx-10,cy-5],[cx+10,cy-5]],'#7590a7',3);stroke([[cx,cy-15],[cx,cy+5]],'#7590a7',3);
      }else if(forbid||v==='.'){
        c.save();c.beginPath();c.rect(cx-49,cy-49,98,98);c.clip();
        for(let j=-105;j<100;j+=20)stroke([[cx+j-50,cy+50],[cx+j+50,cy-50]],forbid?'#182534':'#283a4b',2);
        c.restore();
      }else if(gate){
        const blue=v==='E',col=blue?'#7fc8ff':'#ff8680';
        box(cx-47,cy-47,94,94,5,blue?'#163e64':'#572937',col,5);
        if(blue){stroke([[cx,cy-27],[cx+22,cy-18],[cx+20,cy+9],[cx,cy+26],[cx-20,cy+9],[cx-22,cy-18],[cx,cy-27]],col,5);stroke([[cx-8,cy-3],[cx,cy+5],[cx+11,cy-7]],col,5)}
        else{c.save();c.translate(cx,cy);c.rotate(y===0?Math.PI/2:y===h-2&&x<n/2?-Math.PI/2:x<n/2?0:Math.PI);for(const j of [-10,10])stroke([[j-8,-20],[j+7,0],[j-8,20]],col,7);c.restore()}
      }else if(v==='!'){
        box(cx-49,cy-49,98,98,5,'#372948','#ab85e8',3);
        stroke([[cx,cy-30],[cx+23,cy],[cx,cy+30],[cx-23,cy],[cx,cy-30]],'#e0b9ff',6);circle(cx,cy,7,'#d6aaff');
      }else for(const [i,j] of [[-1,-1],[1,1]])stroke([[cx+i*29,cy+j*41],[cx+i*41,cy+j*41],[cx+i*41,cy+j*29]],'#385163',2);
    }
  }
  bg.getContext('2d').drawImage(canvas,0,0);
  const glyphs=tacticalGlyphs(c,X,Y,box,circle,stroke,say);
  function paint(f,t,idx,stepMode,showAll,showRange,zoom,detail){
    const selected=D.actions[idx],cue=D.annotations[idx];
    const team=D.units,deploy=land(selected);
    const active=new Set(team.flatMap((a,i)=>f[5][i]?.[0]>0?[i]:[]));
    const [tx,ty]=xy(selected.cell);
    const zoomTarget=cue.focus?.[0]??selected.cell,[zx,zy]=xy(zoomTarget);
    c.save();
    if(zoom){const mag=Math.min(1.8,n/6.3);c.translate(clamp(W*.5-mag*X(zx),W-W*mag,0),clamp(H*.5-mag*Y(zy),H-H*mag,0));c.scale(mag,mag)}
    c.drawImage(bg,0,0);
    const strong=stepMode||Math.abs(selected.at-t)<2.8;
    if(showRange&&team[selected.index]?.range){
      const u=team[selected.index];for(const [col,row] of u.range)if(grid[row]?.[col]&&grid[row][col]!=='#'){
        box(X(col)-49,Y(row)-49,98,98,3,'#87d6ff24','#8dd7ff94',2);
      }
    }
    if(strong){
      for(const loc of new Set([selected.cell,...cue.focus??[]])){
        const [x,y]=point(loc),primary=loc===selected.cell;
        box(x-51,y-51,102,102,3,primary?'#8fface40':'#ffbc5033',primary?'#88ffe1':'#ffcc72',5);
        if(primary){say(String.fromCharCode(tx+65),x,26,'#9bffdb',35);for(const i of [28,W-28])say(ty+1,i,y,'#9bffdb',35)}
      }
    }
    const dots=new Map();
    for(const [id,kind,x,y,hp,moving] of f[4]){
      const same=cellName(x,y);
      if(hp<=0)continue;
      const key=kind+':'+same;
      const prior=dots.get(key);if(prior){prior.count++;continue}
      dots.set(key,{kind,x,y,hp,id,moving:moving??false,count:1});
    }
    for(const u of dots.values()){
      const {kind,x,y,hp,count}=u,cx=X(x),cy=Y(y),shield=kind==='shield',civil=kind==='civil',arch=kind.includes('sniper')||kind.includes('rageth'),elite=kind.includes('rager_2')||kind==='sarkaz'||kind==='caster';
      const r=shield||elite?22:17,col=civil?'#c4effd':shield?'#ffd093':arch?'#edb0fc':elite?'#ffb683':'#ff9388';
      c.save();c.translate(cx,cy);
      if(detail)glyphs.enemy(kind,D.enemies[kind]?.name??'',t,u.id,u.moving);
      else if(shield){
        c.beginPath();c.moveTo(0,-26);c.lineTo(21,-16);c.lineTo(19,8);c.lineTo(0,25);c.lineTo(-19,8);c.lineTo(-21,-16);c.closePath();c.fillStyle='#553a2e';c.fill();c.strokeStyle=col;c.lineWidth=4;c.stroke();
        stroke([[-9,-5],[0,4],[9,-5]],col,5);
      }else if(civil){circle(0,-9,10,col);stroke([[0,1],[0,20]],col,9)}
      else if(arch||elite){
        c.save();c.rotate(Math.PI/4);box(-r,-r,2*r,2*r,3,arch?'#5b2e60':'#904330',col,3);c.restore();
        if(arch)circle(0,0,8,null,col,4);else stroke([[-13,-4],[0,5],[13,-4]],col,4);
      }else{circle(0,0,r,'#6b3438',col,3);stroke([[-7,0],[7,0]],col,4)}
      const max=D.enemies[kind]?.max;
      if(max&&hp<max){
        const hpy=detail?-46:-r-15;box(-26,hpy,52,8,3,'#0b141c');box(-25,hpy+1,Math.max(2,50*hp/max),6,2,col);
      }
      if(count>1){circle(24,-18,17,'#121c24',col,2);say(count,24,-18,col,22)}
      c.restore()
    }
    for(const [x,y] of f[6]??[]){circle(X(x),Y(y),12,'#eb561e','#ffba4d');circle(X(x),Y(y),6,'#fff2a0')}
    if(f[3]){
      const [x,y,hp,max,phase]=f[3],bx=X(x),by=Y(y);
      const recent=D.contacts?.filter(k=>k<=t+.005)??[];
      const face=phase==='重生中'?'#8093a8':'#ff895e';
      c.save();c.translate(bx,by);
      if(strong&&selected.action==='skill')circle(0,0,47,'#ff994528','#ffce80',4);
      c.rotate(Math.PI/4);box(-25,-25,50,50,4,'#933a2a',face,4);c.rotate(-Math.PI/4);
      stroke([[-15,-6],[-9,8],[10,8],[15,-6],[6,0],[0,-12],[-6,0],[-15,-6]],'#fff2d8',4);
      box(-40,-48,80,10,3,'#07111b');box(-38,-46,Math.max(0,76*hp/max),6,2,face);
      if(D.fire&&recent.length&&recent.length<=6&&t<recent.at(-1)+1.9){
        const num=recent.length;
        const now=num===D.signal?.hits;
        box(68,-71,now?291:144,58,5,'#30241f',now?'#ffe494':'#f8c778',3);
        say('第 '+num+' 击'+(now?' · 开归鲨':''),now?213:140,-42,now?'#ffe493':'#ffdb91',34);
        stroke([[46,-19],[68,-44]],'#f8cc85',4);
      }
      c.restore()
    }
    const priorCells=new Set();
    for(let i=0;i<team.length;i++){
      const u=team[i],[x,y]=point(u.cell),current=i===selected.index&&strong;
      const placed=active.has(i);if(placed)priorCells.add(u.cell);
      if(!placed&&!current&&(!showAll||t>=u.at||priorCells.has(u.cell)||team.some((v,j)=>j!==i&&active.has(j)&&v.cell===u.cell)))continue;
      const col=palette[i%palette.length],future=!placed&&!current;
      c.save();if(future||(!placed&&current))c.setLineDash([10,6]);
      const actual=f[5][i],inSkill=actual?.[2];
      box(x-46,y-46,92,92,6,future?'#152635ed':inSkill?'#173f38':'#102532',current?'#f8fff9':col,current?6:3);c.setLineDash([]);
      if(!future&&placed){box(x-38,y-39,76,6,2,'#2e4351');box(x-38,y-39,76*clamp(actual[0]/actual[1],0,1),6,2,'#8af5c3')}
      if(inSkill)circle(x+36,y-33,7,'#ffd275');
      if(detail&&placed){
        glyphs.unit(x,y,u,t,col,placed,inSkill);
        box(x-42,y+17,84,27,3,'#09141eeb');
        say(normCardName(u.name),x,y+31,col,25,800);
      }else{
        say(normCardName(u.name),x,y-9,col,31,800);say((i+1)+'·'+u.cell,x,y+23,'#e0edf6',24);
      }
      c.translate(x,y);c.rotate(({E:0,S:1,W:2,N:3})[u.facing]*Math.PI/2);
      c.beginPath();c.moveTo(43,-16);c.lineTo(64,0);c.lineTo(43,16);c.closePath();c.fillStyle=col;c.fill();c.restore();
    }
    if(detail)glyphs.pulse(D.hits,t);
    for(const o of D.actions.filter(t=>t.action==='device'&&t.at<=f[0]&&(!t.trigger||f[0]<t.trigger))){
      const [x,y]=point(o.cell);circle(x,y,21,'#584828','#ffd17d',4);say('雷',x,y,'#ffd17d',24)
    }
    if(strong){
      const [x,y]=point(selected.cell);
      for(const k of [-1,1])for(const j of [-1,1])stroke([[x+54*k,y+30*j],[x+54*k,y+54*j],[x+30*k,y+54*j]],'#dcfff4',6);
      if(D.fire&&selected.action==='skill'&&selected.signal==='ready'&&t>=selected.cueAt-.005){
        const on=t>=selected.at;
        box(x+82,y-32,262,65,5,'#342d18','#ffe47d',3);
        stroke([[x+55,y],[x+82,y]],'#ffe47d',5);
        say(on?'技能已开启':'技能就绪 · 开',x+213,y,'#ffe47d',36);
        circle(x+38,y-40,23,'#ffe47d','#403718',4);say('!',x+38,y-38,'#161c23',38,900);
      }
    }
    c.restore();
  }
  return paint;
}
function practiceHtml(D,standalone,card){
  const roles=[...D.units.filter((t,i,v)=>v.findIndex(a=>a.name===t.name)===i),...D.bench??[]];
  const thumbs=D.actions.map((a,i)=>command(i+1,'step','', 'data-step="'+i+'" title="'+esc(titleStep(a))+'"')).join('');
  const lines=D.actions.map((o,i)=>{
    const cue=D.annotations[i],unit=D.units[o.index];
    const t=o.action==='skill'?o.name+' S'+(unit?.skill??o.number??''):titleStep(o);
    return command('<span class="eid">'+(i+1)+'</span><span class="stepdesc"><b>'+esc(t)+'</b><small>'+esc([o.cell,dirLabel(o),o.action==='skill'?o.skill??unit?.skillName:null].filter(Boolean).join(' '))+'</small></span><span class="epval">'+esc(cue.key)+'</span>','step','episode','data-step="'+i+'"');
  }).join('');
  const actorCards=roles.map((t,i)=>'<div class="roles"><div class="badge" style="--cc:'+palette[i%palette.length]+'">'+(i+1)+'</div><div class="rolename"><b>'+esc(t.name)+'</b><small>'+esc((t.cell?t.cell+' '+dirLabel(t):'后备不部署')+' · 精'+['零','一','二'][t.elite??2]+' '+t.level+(t.potential?' · '+t.potential+' 潜':''))+'</small></div><div class="side">'+esc((t.skillLevel===0?'无技能':'S'+(t.skill??1)+' '+skillLevel(t.skillLevel??7))+' · '+(t.gear==='none'||!t.gear?'无模组':t.gear))+'</div></div>').join('');
  const info=D.proof;
  const about=info?'<p>这套练度做过 '+info.timing[1]+' 组反应延迟检查，<span>'+info.timing[0]+' 组全清</span>。另改伤害、移动、接敌等参数时，'+info.stress[0]+' / '+info.stress[1]+' 组通过。测试数量不代表实战胜率。</p>'+(info.updated?'<p>已在国服数据 '+esc(info.updated)+' 复算，五步操作和额外扰动结果一致。</p>':'')+'<p>去掉第一开，模型漏 '+info.misses[0][0]+' 只。去掉第二开，归鲨触发替身，超出本条限制。既有深海三人作品，本条不主张人数纪录。</p>':'';
  const labels=D.labels??(D.fire?'深海三人 · 全地面':D.code==='H6-2'?'开服三狙 · 同排忍宗':D.code==='H8-4'?'黑蛇 · 平民救援':'深海猎人 · 爱国者');
  const downloadable=!standalone&&D.eligible;
  const quick=standalone?'':command(icon('back',21),'back','backlink','aria-label="回到攻略库"');
  const right=standalone?'':command(icon('star',19),'fav','icon'+(card?.shelf?.saved?' on':''),'aria-label="收藏" id="watchfav"');
  const name=D.code;
  const share=!standalone&&D.eligible?command('手机打开','transfer','bordered phone-share'):'';
  const header='<div class="stagehead"><div class="headname">'+quick+'<h1><b>'+esc(name)+'</b>'+labels+'</h1></div><div class="actions">'+share+right+
    command(icon('steps',16)+(D.fire?'练度 '+roles.map(o=>o.potential).join('/'):'练度'),'prep','bordered')+(!downloadable?'':command(icon('download',16),'download','icon','aria-label="导出单文件" title="导出单文件"'))+'</div></div>';
  const pick=command('逐步跟打','guide','chosen')+command('回看','time','');
  const nav='<div class="practiceNav">'+command(icon('prev',17)+'上一步','prev')+command('已完成 · 下一步 '+icon('next',17),'next','solid')+command(icon('loop',16)+'看示范','demo')+'</div>';
  const travel='<div class="trace-controls"><div class="seekwrap"><input type="range" id="playtime" min="0" max="'+Math.round(D.time*30)+'" step="1" value="0" aria-label="战斗进度">'+D.actions.map(s=>'<i style="left:'+Math.min(100,100*s.at/D.time)+'%"></i>').join('')+'</div><div class="watch-bar">'+
    command(icon('play',17),'play','solid','aria-label="播放暂停"')+command('−5s','minus')+command('+5s','plus')+'<span class="timelineclock" id="timelineclock"></span><select id="rate" aria-label="播放速度">'+[.25,.5,1,2,4,8].map(k=>'<option '+(k===1?'selected ':'')+'value="'+k+'">'+k+'×</option>').join('')+'</select>'+command('开局','zero')+'</div><div class="moments">'+D.highlights.map(a=>command(esc(a.label),'moment','','data-at="'+a.at+'"')).join('')+'</div></div>';
  const status=D.eligible?D.low!=null&&D.low<.15?'<div class="warnbox">该潜能组合在基准中全清，但最低血量只有 '+Math.round(D.low*100)+'%，建议先演习。</div>':'':'<div class="warnbox" role="alert"><b>这组潜能未通过，已暂停跟打。</b><p>'+esc(D.warnings.join(' '))+'</p> '+command('重新选潜能','prep','bordered')+' '+command('恢复原攻略','restore','bordered')+'</div>';
  const notice=D.fire?'全部精二 90、满信赖、专三，按实际潜能检查。':D.note;
  const details='<div class="analysis-block"><details class="proof"><summary>复核结果与适用条件</summary><p>'+esc(D.note)+' '+esc(D.modelRisk)+'</p>'+about+'<p>模拟结算 '+D.kills+' / '+D.total+'。数据快照 '+esc(D.rev.slice(0,8))+' · '+esc(D.model)+'。本页不读取游戏画面，也不操作游戏。</p></details></div>';
  const pocket=pocketAvailable(D)?'<div class="save-pocket">'+command(icon('download',17)+'打开速查图','pocket','bordered')+'<small>站位和五步操作都在一张图里</small></div><dialog class="pocket-view" id="pocket-view"><div class="row-line"><b>长按图片保存到相册</b>'+command(icon('close',23),'closePocket','icon','aria-label="关闭速查图"')+'</div><img alt="H7-4 三人站位与五步操作" id="sheet"><a download="H7-4-手机速查.png" class="solid" id="save-sheet">下载速查图</a></dialog>':'';
  const navLinks=standalone?'':'<div class="full-tools"><a class="bordered" href="/manage#guide/'+D.id+'/'+D.revision+'">原版详情</a>'+(D.status?.changed?'<small>练度已调整，不能将本次结果归入原版。</small>':'<a class="bordered" href="/manage#trial/'+D.id+'/'+D.revision+'">记录实战</a>')+(downloadable&&card?.canReplay!==false&&!D.status?.changed?'<a class="bordered" target="_blank" rel="noopener" href="/replay/'+D.id+'/'+D.revision+'">单独打开回放 '+icon('door',14)+'</a>':'')+'</div>';
  return header+(D.estimateText||D.prepare?.length?'<div class="warnbox">'+(D.prepare?.length?'<b>开局前请确认　'+esc(D.prepare.join('，'))+'。</b> ':'')+(D.estimateText?'练度待确认。'+esc(D.estimateText):'')+'</div>':'')+status+'<div class="app-grid"><div class="focus-area"><section id="screenbox" class="screenbox hide-scrubber"><div class="screenhead"><div class="guide-toggles">'+pick+'</div><div class="readout"><span id="cashlabel">部署前</span><b id="cash"></b><span>已清<b id="count"></b></span></div></div>'+
    '<div class="progress-row mobile-only">'+thumbs+'</div><div class="maparea"><canvas id="battle" aria-label="关卡示意图与操作指示，点击可放大"></canvas></div>'+
    '<div class="legend"><span><i style="--dot:#fb8273"></i>入口</span><span><i style="--dot:#71bbff"></i>蓝门</span><span><i style="--dot:#92efd1"></i>操作格</span><span class="wide">左上 A1 · 含外圈</span>'+command('放大局部','zoom','')+command('预显站位','preview','active')+command('射程','range','')+command('实景示意','detail','active')+'</div>'+
    travel+'<div class="trigger-board"><div class="hand-head"><span id="indexline"></span><small class="rehearsal-badge">'+(D.status?.playtest==='passed'?'实战通过':D.status?.playtest==='failed'?'实战失败':'模拟 · 待演习')+'</small></div><div class="spotstep" aria-live="polite"><div class="keycue"><small id="keytype"></small><strong id="keyvalue"></strong></div><div class="prompt" id="prompt"></div></div>'+nav+'<div class="stephelp" id="stephelp"></div></div></section>'+pocket+details+navLinks+'</div>'+
    '<aside class="agenda"><div class="statbar"><h2>操作顺序</h2><small>点任一步看落点</small></div><div class="progress-row">'+thumbs+'</div><div id="chapters">'+lines+'</div>'+
    '<div class="rosterName statrow"><h2>出战编队</h2>'+command(D.fire?'调整潜能':'查看练度','prep','tiny-action')+'</div>'+actorCards+
    '<small>'+esc(notice)+'</small><span class="watch-status">数值模拟 · '+(D.status?.playtest==='passed'?'有通过记录':D.status?.playtest==='failed'?'有失败反馈':'实战待验')+'　/　左上角 A1</span></aside></div>'+
    '<dialog id="prep-dialog" class="wide-setup"><div class="statbar"><h2>'+(D.fire?'按你的潜能复算':'练度与编队')+'</h2>'+command(icon('close'),'close','icon','aria-label="关闭练度"')+'</div>'+
    '<p class="subtle">'+esc(D.fire?'仅需这三人，精二 90、满信赖、技能专三。三人的模组必须与下列配置一致。':'确认技能、练度与部署顺序。')+'</p>'+
    (D.fire?'<form id="profile" class="prep-form">'+roles.map((u,i)=>'<label><div><b>'+esc(u.name)+' · S'+u.skill+' '+esc(u.skillName)+'</b><small>'+esc(u.gear+'　'+u.moduleName)+'</small></div><select aria-label="'+esc(u.name)+'潜能">'+[1,2,3,4,5,6].map(k=>'<option value="'+k+'" '+(k===u.potential?'selected':'')+'>'+k+' 潜</option>').join('')+'</select></label>').join('')+
    '<p id="profile-note">按上方顺序选择潜能。改动会重算部署前费用、击杀数、开技时机和最终结果。</p><button type="submit" class="solid">按这组潜能复算</button>'+
    command('恢复原攻略','restore','bordered')+'</form>':actorCards+'<p class="subtle" style="margin-top:14px">'+esc(D.note)+'</p>'+command('返回跟打','close','solid','style="width:100%;margin-top:16px"'))+
    '<p class="compact-warning">模拟仍有误差。请在演习中确认，不用盯着秒表。</p></dialog>';
}
export function startPractice(root,D,ctx){
  root.innerHTML=practiceHtml(D,ctx.standalone,ctx.card);
  if(!D.eligible)root.querySelector('.app-grid').hidden=true;
  const get=id=>root.querySelector('#'+id),cmd=key=>root.querySelector('[data-flow="'+key+'"]');
  const canvas=get('battle'),paint=boardPainter(canvas,D),A=D.actions,F=D.frames,N=A.length,slider=get('playtime');
  let chosen=0,t=0,state='guide',playing=false,raf=0,last=0,zoom=false,showAll=true,range=false,until=null,auto=false;
  let lastPaint='',lastPrompt='',detail=true;
  const dialog=get('prep-dialog'),signal=new AbortController();
  const bot=(k,fn)=>root.addEventListener(k,fn,{signal:signal.signal});
  const elements=Array.from(root.querySelectorAll('[data-step]'));
  const timeCtrl=t=>{slider.value=Math.round(t*30);slider.style.setProperty('--fill',100*t/D.time+'%');get('timelineclock').textContent=sec(t)+' / '+clock(D.time)};
  function pause(){playing=false;cancelAnimationFrame(raf);last=0;cmd('play').innerHTML=icon('play',17)}
  function current(t){return A.findIndex(x=>t<x.at+.65)}
  function frame(){
    const a=A[chosen],guide=state==='guide',end=state==='end'||state==='time'&&t>=D.time-.01;
    let fi=end?F.length-1:seekIndex(F,t);
    // A hit can fall between visual samples. On a cue only show post-hit HP.
    if(!end&&D.fire&&F[fi+1]&&D.contacts.some(x=>x>F[fi][0]&&x<=t+.005))fi++;
    let f=F[fi];
    const next=F[fi+1];
    if(detail&&next&&next[0]>f[0]&&t>f[0]){
      const q=Math.min(1,(t-f[0])/(next[0]-f[0]));
      const foes=new Map(next[4].map(v=>[v[0],v]));
      f=[...f];f[4]=f[4].map(v=>{
        const e=foes.get(v[0]);if(!e||Math.hypot(v[2]-e[2],v[3]-e[3])>1.4)return v;
        return [v[0],v[1],v[2]+(e[2]-v[2])*q,v[3]+(e[3]-v[3])*q,v[4],Math.abs(e[2]-v[2])+Math.abs(e[3]-v[3])>.001];
      });
      if(f[3]&&next[3]&&f[3][4]===next[3][4]){
        const p=f[3],n=next[3];f[3]=[p[0]+(n[0]-p[0])*q,p[1]+(n[1]-p[1])*q,...p.slice(2)];
      }
    }
    const live=current(t),pos=guide||auto?chosen:live<0?N-1:live;
    const step=A[pos],cue=D.annotations[pos];
    // Skip duplicate redraws between sampled frames on high-refresh displays.
    const paintKey=[detail?Math.round(t*30):fi,detail,pos,guide,showAll,range,zoom,end,D.fire&&step.cueAt<=t,D.fire&&step.at<=t].join('|');
    if(paintKey!==lastPaint){paint(f,t,pos,guide&&!end,showAll,range,zoom,detail);lastPaint=paintKey;}
    get('cashlabel').textContent=guide&&!end&&land(a)?'部署前':'余费';
    get('cash').textContent=guide&&!end&&land(a)?a.dp:f[1];
    get('count').textContent=((guide&&!end?a.kills:null)??f[2])+'/'+D.total;
    timeCtrl(t);
    const promptKey=[state,pos,auto,end,live<0,zoom].join('|');
    if(!end&&lastPrompt===promptKey){
      if(!guide&&!auto&&live<0)get('keyvalue').textContent=f[2]+'/'+D.total;
      return;
    }
    lastPrompt=promptKey;
    cmd('guide').classList.toggle('chosen',guide||state==='end');cmd('time').classList.toggle('chosen',!guide&&state!=='end');
    get('screenbox').classList.toggle('hide-scrubber',guide||state==='end');
    elements.forEach(b=>{const n=+b.dataset.step;b.classList.toggle('selected',n===pos&&!end);b.classList.toggle('done',n<pos||end);
      b.setAttribute('aria-current',n===pos&&!end?'step':'false')});
    const done=end||!guide&&!auto&&live<0;
    get('indexline').textContent=done?(D.eligible?'手动操作完成':'模拟未过，停止照抄'):(guide?'操作 ':'回看 · ')+(pos+1)+' / '+N+'　·　'+cue.kind;
    get('keytype').textContent=done?'已清敌人':cue.target;
    get('keyvalue').textContent=done?f[2]+'/'+D.total:cue.key;
    if(done){
      get('prompt').innerHTML='<h2>'+(D.eligible?(end?'模拟全清':'等待清场'):'未通过')+'</h2><p>'+esc(!D.eligible?D.warnings.join(' '):D.fire?'爱国者复活后有无敌期。全员在地面，投枪没有高台目标。':'无需继续手动操作。')+'</p>';
      get('stephelp').textContent=D.eligible?'数值推演 · 请以演习结果为准。':'请更换配置后重试。';
    }else{
      const u=D.units[step.index],dir=land(step)?(arrows[step.facing]??'')+' '+dirLabel(step):'';
      const ttl=step.action==='skill'?step.name+' · S'+u?.skill+' 开技':titleStep(step);
      const repeat=land(step)&&cue.trigger.includes(cue.key);
      get('prompt').innerHTML='<h2>'+esc(ttl)+'　<em>'+esc(step.cell+' '+dir)+'</em></h2>'+
        (repeat?'':'<div class="focus-label">'+esc(cue.trigger)+'</div>')+'<p>'+esc(cue.detail)+'</p>';
      get('stephelp').textContent=cue.caution;
    }
    cmd('prev').disabled=guide&&pos===0;
    cmd('next').innerHTML=end?'重新跟打 '+icon('loop',17):done?'看结算 '+icon('next',17):pos===N-1?'已完成 · 看结算 '+icon('check',17):'已完成 · 下一步 '+icon('next',17);
    cmd('demo').innerHTML=icon('loop',16)+(auto?'停止示范':'看示范');
    cmd('zoom').textContent=zoom?'看全图':'放大局部';
  }
  function go(i,scroll=false){
    pause();until=null;auto=false;state=i>=N?'end':'guide';chosen=clamp(i,0,N-1);
    const step=A[chosen];
    t=state==='end'?D.time:land(step)?Math.max(0,step.at-.04):Math.max(0,step.cueAt??step.at);
    frame();
    if(scroll&&window.innerWidth<880)root.scrollIntoView({behavior:'instant',block:'start'});
  }
  function seek(s){
    pause();auto=false;until=null;state='time';t=clamp(s,0,D.time);
    chosen=current(t)<0?N-1:current(t);frame();
  }
  function loop(tick){
    if(!playing)return;
    if(last)t+=(tick-last)/1000*(auto?1:+get('rate').value);
    last=tick;t=Math.min(until??D.time,D.time,t);
    if(auto&&until!=null&&t>=until-.001){go(chosen);return;}
    if(t>=D.time-.001)pause();
    if(!auto){const i=current(t);chosen=i<0?N-1:i}
    frame();if(playing)raf=requestAnimationFrame(loop);
  }
  function play(){if(playing){pause();return}if(t>=D.time){t=0;chosen=0}state='time';playing=true;last=0;cmd('play').innerHTML=icon('pause',17);raf=requestAnimationFrame(loop)}
  function showDemo(){
    if(auto){go(chosen);return}
    const a=A[chosen],m=D.annotations[chosen];
    pause();auto=true;until=Math.min(D.time,a.at+1.25);
    t=m.start??Math.max(0,a.at-3.5);state='time';frame();play();
  }
  function toggleZoom(){zoom=!zoom;frame()}
  async function runLevels(potential){
    const form=get('profile'),submit=form.querySelector('[type=submit]');submit.disabled=true;pause();
    get('profile-note').textContent='正在复算这组潜能…';
    try{await ctx.replace(potential)}catch(e){get('profile-note').textContent=e.message;submit.disabled=false}
  }
  bot('submit',e=>{if(e.target.id==='profile'){e.preventDefault();runLevels([...e.target.querySelectorAll('select')].map(o=>+o.value))}});
  bot('click',async e=>{
    const b=e.target.closest('[data-flow]');if(!b||b.disabled)return;
    const key=b.dataset.flow;
    if(!D.eligible&&!['prep','close','restore','back','fav'].includes(key))return;
    if(key==='step')return go(+b.dataset.step,true);
    if(key==='prev')return go(state==='end'||t>=D.time?N-1:chosen-1);
    if(key==='next')return go(state==='end'||t>=D.time-.01?0:chosen+1);
    if(key==='pocket'&&pocketAvailable(D)){
      pause();
      const img=get('sheet');
      if(!img.hasAttribute('src'))img.src=get('save-sheet').href=pocketCard(D).toDataURL('image/png');
      get('pocket-view').showModal();return;
    }
    if(key==='closePocket'){get('pocket-view').close();return;}
    if(key==='prep'){pause();dialog.showModal();return}
    if(key==='close'){dialog.close();return}
    if(key==='restore')return runLevels(null);
    if(key==='guide')return go(chosen);
    if(key==='time')return seek(t);
    if(key==='play')return play();
    if(key==='demo')return showDemo();
    if(key==='zero')return seek(0);
    if(key==='minus'||key==='plus')return seek(t+(key==='minus'?-5:5));
    if(key==='moment'){seek(+b.dataset.at-2);return play()}
    if(key==='zoom')return toggleZoom();
    if(key==='range'){range=!range;b.classList.toggle('active',range);return frame()}
    if(key==='detail'){detail=!detail;b.classList.toggle('active',detail);b.textContent=detail?'实景示意':'简图';return frame()}
    if(key==='preview'){showAll=!showAll;b.classList.toggle('active',showAll);return frame()}
    if(key==='back'){location.hash=ctx.returnTo??'home';return}
    if(key==='transfer'){try{await ctx.transfer()}catch(err){ctx.toast(err.message)}return}
    if(key==='fav'||key==='download'){b.disabled=true;try{await ctx[key]()}catch(err){ctx.toast(err.message)}finally{b.disabled=false}}
  });
  canvas.onclick=toggleZoom;slider.oninput=()=>seek(slider.value===slider.max?D.time:+slider.value/30);
  const keyboard=e=>{
    if(!D.eligible||root.querySelector('dialog[open]')||e.target.tagName==='SELECT'||e.altKey||e.ctrlKey||e.metaKey)return;
    if(['ArrowRight','ArrowLeft',' '].includes(e.key))e.preventDefault();
    if(e.key===' ')play();
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      const diff=e.key==='ArrowRight'?1:-1;
      if(state==='time')seek(t+diff);else go(state==='end'?N-1:chosen+diff);
    }
    if(/^[1-9]$/.test(e.key)&&+e.key<=N)go(+e.key-1);
    if(e.key==='Escape'&&!ctx.standalone)location.hash='home';
  };
  window.addEventListener('keydown',keyboard,{signal:signal.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal:signal.signal});
  const at=ctx.at;
  if(D.eligible){if(Number.isFinite(at))seek(at);else go(0);}
  if(ctx.prep)dialog.showModal();
  return {close(){pause();signal.abort();if(dialog.open)dialog.close()},favorite(g){get('watchfav')?.classList.toggle('on',g.shelf.saved)}};
}
export async function mount(root,ctx){
  const {api,id,revision,toast,active}=ctx;
  const data=await api('rehearsal',{id,revision});
  if(!active())return;
  let card=ctx.card;
  if(!card||card.revision!==data.revision){
    const r=await api('gallery',{stage:data.code,scope:'all'});card=r.items.find(x=>x.id===id&&x.revision===data.revision);
    if(!card){
      const saved=await api('gallery',{stage:data.code,scope:'saved'});card=saved.items.find(x=>x.id===id&&x.revision===data.revision);
    }
  }
  if(!active())return;
  let ui,custom=null;
  const display=(D,prep=false)=>{
    ui?.close();document.title=D.code+' · 跟打 | 作战档案';
    ui=startPractice(root,D,{prep,card,standalone:false,toast,returnTo:ctx.returnTo,
      fav:async()=>{if(card)await ctx.onSave(card);else toast('原版存档缺失，请刷新后重新打开')},
      transfer:async()=>{const {copyToPhone}=await import('/transfer.js');return copyToPhone(root,custom,{id:data.id,revision:data.revision,stage:data.code})},
      download:async()=>{
        const r=await fetch('/api/track',{method:'POST',headers:{'content-type':'application/json','x-ark-local':document.querySelector('meta[name="ark-local"]').content},
          body:JSON.stringify({id,revision:data.revision,...(custom?{potential:custom}:{})})});
        if(!r.ok)throw Error((await r.json()).error);
        if(!active())return;
        const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download=D.code+'-手机跟打.html';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),20000);
        toast('已生成本机文件，可发到手机浏览器打开');
      },
      replace:async potential=>{
        const next=potential?await api('rehearsal',{id,revision:data.revision,potential}):data;
        if(!active())return;
        custom=potential;display(next);toast(next.eligible?'基准全清 · 已更新费用和画面':'此配置未通过，先核对练度');
      }});
  };
  display(data,ctx.prep);
  if(ctx.share)root.querySelector('[data-flow="transfer"]')?.click();
  return {close(){ui?.close()},favorite(g){ui?.favorite(g)}};
}
