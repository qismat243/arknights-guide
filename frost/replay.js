(()=>{
'use strict';
const el=id=>document.getElementById(id),D=JSON.parse(el('payload').textContent);
const {hz,last,units:U,events:A,tracks:T,ends,shots}=D,hot=D.labels[0];
const canvas=el('board'),c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
const hue={蓝毒:'#70e3f7',能天使:'#ffa181',白金:'#e5d4ff'},arrow={E:'→',W:'←',S:'↓',N:'↑'},dirs={E:0,S:1,W:2,N:3};
const size=115,ox=90,oy=54,X=v=>ox+size*(v+.5),Y=v=>oy+size*(v+.5);
const clip=(n,a,b)=>Math.max(a,Math.min(b,n)),pad=n=>String(n).padStart(2,'0');
const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
let tick=0,playing=false,focus=null,preview=true,stamp=0,rest=0,slow=null,frameId=0,chosen=-1;
const readTime=()=>tick/hz;
const format=n=>clock(n)+'.'+Math.floor(n*10+1e-5)%10;
const name=a=>a.action==='deploy'?'部署'+a.name:'蓝毒开二技能';
const direction=a=>({S:'向下',N:'向上',E:'向右',W:'向左'})[a.facing];
const isDefault=A.map(a=>a.at).join(',')==='12,37,39,133,204'&&U.map(a=>a.cell+a.face).join()==='F4E,H4S,C4S';
const notes=isDefault?['F4 朝右，放下前 22 费。场上只留蓝毒，等能天使。','H4 朝下。蓝毒与能天使之间空一格，让祝福给蓝毒。','C4 朝下。三人都在第 4 行，之后只操作蓝毒。','约 14/36。左侧中路来的组长走到蓝毒右邻 G4，正往上转。','约 29/36。左侧两路同时出组长，走到 B 列附近。确认技能已亮。']:[];
if(A.length!==5){el('stepsTitle').textContent=A.length+' 步操作';document.title='H6-2 · 零模组同排忍宗'}
if(U.some(u=>u.potential!==1))el('pot').textContent=U.map(u=>u.name+u.potential+'潜').join('、');
const stepButtons=[],rosterUI=[];
for(const [i,a] of A.entries()){
  const u=U[a.index],deploy=a.action==='deploy',b=document.createElement('button');
  b.className='step';b.style.setProperty('--c',hue[a.name]);
  const sub=deploy?'落地前 '+a.dp+' 费 · '+direction(a):'约 '+a.count+' / '+D.total+' · 毒液散射';
  b.innerHTML='<time>'+clock(a.at)+'</time><span><b>'+name(a)+'</b><small>'+sub+'</small></span><span class="pos">'+(deploy?a.cell+' '+arrow[a.facing]:'S'+u.skill)+'</span>';
  b.onclick=()=>{jump(i);if(innerWidth<=850)el('map').scrollIntoView({block:'nearest'})};b.title='定位到 '+clock(a.at);el('steps').append(b);stepButtons.push(b);
  const mark=document.createElement('i');mark.style.left=(100*a.at*hz/last)+'%';mark.style.setProperty('--c',hue[u.name]);el('markers').append(mark);
}
for(const [i,u] of U.entries()){
  const row=document.createElement('div');row.className='ro';row.style.setProperty('--c',hue[u.name]);
  row.innerHTML='<button class="badge" title="查看射程">'+u.name[0]+'</button><div><div class="bar"><b>'+u.name+' · '+u.level+'级</b><span>S'+u.skill+' '+u.skillName+'</span></div><div class="progress"><div></div></div><div class="bar"><span>'+u.cell+' '+arrow[u.face]+'　'+(u.name==='蓝毒'?'手动':'自动')+'</span><span></span></div></div>';
  row.querySelector('button').onclick=()=>select(i);
  el('roster').append(row);
  rosterUI.push([row.querySelector('.progress div'),row.querySelector('.bar:last-child span:last-child')]);
}
el('seek').max=last;el('length').textContent=' / '+clock(Math.ceil(last/hz));
el('note').textContent='演习提示　祝福目标只有蓝毒。'+(D.holdout?'参数扰动通过 '+D.holdout.join(' / ')+' 组，实战时序可能有差异。':'请根据实际潜能核对费用与伤害。');
el('climax').hidden=!hot;
function rect(x,y,w,h,r,fill,stroke,lw=2){
  c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke()}
}
function line(pts,col,lw=2){
  c.strokeStyle=col;c.lineWidth=lw;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
}
function circle(x,y,r,col,stroke,lw=2){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(col){c.fillStyle=col;c.fill()}if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke()}
}
function text(s,x,y,col,n=24,w=650,align='center'){
  c.fillStyle=col;c.font=w+' '+n+'px "Segoe UI","Microsoft YaHei",sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillText(s,x,y);
}
function chevron(x,y,r,rot,col){
  c.save();c.translate(x,y);c.rotate(rot*Math.PI/2);line([[-r*.45,-r],[r*.46,0],[-r*.45,r]],col,r*.42);c.restore()
}
function paintMap(){
  c.fillStyle='#0a141e';c.fillRect(0,0,W,H);
  for(let i=0;i<12;i++)text(String.fromCharCode(i+65),X(i),27,'#9ab2c5',26);
  for(let y=0;y<8;y++){
    const col=y===3?'#8df8d6':'#9ab2c5';
    for(const x of [47,W-47])text(1+y,x,Y(y),col,28);
    for(let x=0;x<12;x++){
      const k=D.grid[y][x],cx=X(x),cy=Y(y);
      const base=k==='#'?'#101d29':k==='h'?'#3e576c':k==='-'?'#1c2d3a':'#213646';
      rect(cx-56,cy-56,112,112,4,base,k==='#'?'#172634':'#34495a',1);
      if(k==='h'){
        rect(cx-55,cy+41,110,14,3,'#263e50');
        line([[cx-53,cy-49],[cx+53,cy-49]],'#648095',4);
        for(const i of [-1,1])for(const j of [-1,1])circle(cx+i*42,cy+j*35,3,'#233d51');
        line([[cx-10,cy-3],[cx+10,cy-3]],'#62839a',3);
        line([[cx,cy-13],[cx,cy+7]],'#62839a',3);
      }else if(k==='S'||k==='B'){
        const start=k==='S',clr=start?'#ff7976':'#67b9ff';
        rect(cx-52,cy-52,104,104,6,start?'#472b36':'#153a5c',clr,5);
        const rot=start?(x===0?0:2):(x===0?2:0);
        if(start){chevron(cx-6,cy,23,rot,clr);chevron(cx+14,cy,23,rot,clr)}
        else{
          line([[cx,cy-29],[cx+24,cy-20],[cx+21,cy+9],[cx,cy+28],[cx-21,cy+9],[cx-24,cy-20],[cx,cy-29]],clr,6);
          line([[cx-10,cy-3],[cx-1,cy+6],[cx+12,cy-9]],clr,5)
        }
      }else if(k==='!'){
        rect(cx-49,cy-49,98,98,6,'#443729','#b78648',3);
        for(let i=-1;i<2;i++){c.save();c.translate(cx+19*i,cy+4+7*Math.abs(i));c.rotate(i*.35);line([[0,-30],[10,0],[0,24],[-9,0],[0,-30]],'#e9bd65',4);c.restore()}
      }else if(k==='#'||k==='-'){
        c.save();c.beginPath();c.rect(cx-52,cy-52,104,104);c.clip();
        for(let i=-100;i<104;i+=20)line([[cx+i-52,cy+52],[cx+i+52,cy-52]],k==='#'?'#182734':'#2a3a48',2);
        c.restore();
      }else{
        for(const [sx,sy] of [[-1,-1],[1,1]])line([[cx+sx*34,cy+sy*45],[cx+sx*45,cy+sy*45],[cx+sx*45,cy+sy*34]],'#344a5c',2);
      }
    }
  }
  for(const x of [2,5,7])text(String.fromCharCode(x+65),X(x),27,'#bbebf4',28,750);
  for(const [x,y,k] of [[1,2,0],[3,2,0],[1,4,0],[3,4,0],[6,3,3],[10,2,0],[10,5,1],[9,6,2],[6,6,2],[3,6,2],[1,6,2]])chevron(X(x),Y(y),11,k,'#506a7c');
}
paintMap();
const bg=document.createElement('canvas');bg.width=W;bg.height=H;bg.getContext('2d').drawImage(canvas,0,0);
function select(i){focus=focus===i?null:i;el('range').checked=focus!=null;draw()}
function unitState(u,t){
  if(t<u.at)return {on:false,label:'待部署',amount:0};
  const at=u.triggers.findLast(s=>s<=t);
  const active=at!=null&&(!u.duration||t<at+u.duration);
  if(active)return {on:true,label:u.duration?'生效 '+Math.ceil(at+u.duration-t)+'s':'天马视域 · 永续',amount:u.duration?(at+u.duration-t)/u.duration:1};
  const available=at==null?u.at+u.sp-u.initial:at+u.duration+u.sp;
  return {on:false,label:t>=available?'技能就绪':'就绪还需 '+Math.ceil(available-t)+'s',amount:clip(1-(available-t)/u.sp,0,1)}
}
function drawUnit(u,i,t,active,marked){
  const future=t<u.at;if(future&&!el('ghost').checked&&!marked)return;
  const x=X(u.col),y=Y(u.row),col=hue[u.name],rot=dirs[u.face];
  c.save();
  if(future)c.setLineDash([9,6]);
  rect(x-51,y-52,102,100,8,future?'#152837':'#102b35',col,marked?6:3);
  c.setLineDash([]);
  if(active){rect(x-45,y-46,90,88,6,col+'30');circle(x+36,y-37,7,'#ffdd76')}
  if(marked){
    const r=57+Math.sin(t*5)*3;
    for(const k of [-1,1])for(const h of [-1,1])line([[x+k*(r-15),y+h*r],[x+k*r,y+h*r],[x+k*r,y+h*(r-15)]],'#edffff',5);
  }
  if(!future){rect(x-41,y-45,82,5,2,'#83f4c4')}
  text(u.name,x,y-7,col,u.name.length===3?28:32,750);
  text((i+1)+' · '+u.cell,x,y+25,'#e1f1fa',23,700);
  c.translate(x,y);c.rotate(Math.PI*.5*rot);
  c.beginPath();c.moveTo(50,-20);c.lineTo(78,0);c.lineTo(50,20);c.closePath();c.lineWidth=4;c.strokeStyle='#10222c';c.stroke();c.fillStyle=col;c.fill();
  c.restore()
}
function location(track,n){
  const i=clip(n-track.from,0,track.points.length/3-1)*3;
  return [X(track.points[i]/1000),Y(track.points[i+1]/1000),track.points[i+2]];
}
function foe(e,x,y,hp,highlight){
  const elite=e.kind==='enemy_1062_rager_2',arch=e.kind==='enemy_1063_rageth',r=elite?24:arch?21:18;
  const ink=elite?'#ffc08c':arch?'#f6a0e2':'#e1b8ad';
  c.save();c.translate(x,y);
  if(highlight)circle(0,0,38,'#ffbc6030','#ffdb90',3);
  circle(0,5,r+4,'#08141dbc');
  if(elite||arch){
    c.rotate(Math.PI/4);rect(-r,-r,r*2,r*2,5,elite?'#893e34':'#652757',ink,3);c.rotate(-Math.PI/4);
  }else circle(0,0,r,e.max>5000?'#583e4d':'#663d3f',ink,3);
  if(elite){line([[-13,-7],[0,1],[13,-7]],ink,5);line([[-13,4],[0,12],[13,4]],ink,5)}
  else if(arch){circle(0,0,11,null,ink,3);circle(0,0,4,ink)}
  else{line([[-9,0],[9,0]],ink,5)}
  const w=elite?72:54,bar=-r-17;
  rect(-w/2-2,bar-2,w+4,12,4,'#101822');rect(-w/2,bar,Math.max(1,w*hp/e.max),8,3,hp/e.max<.15?'#ffcd6d':'#fb7970');
  if(highlight){const top=e.id===34?-78:59;rect(-56,top-21,112,42,8,'#14212e','#f0b873',2);text(hp.toLocaleString('zh-CN'),0,top,'#ffe1a1',26,750)}
  c.restore()
}
function draw(){
  const t=readTime(),end=tick===last,states=U.map(u=>unitState(u,t));
  const next=A.findIndex(a=>a.at>t+.00001),recent=A.findLastIndex(a=>a.at<=t+.00001&&t-a.at<1.35);
  const marker=chosen>=0?chosen:recent>=0?recent:next;
  const target=A[marker],finale=hot&&t>=hot.from&&t<=hot.end+2.65;
  c.drawImage(bg,0,0);
  if(el('range').checked)for(const [i,u] of U.entries()){
    if(focus!=null&&focus!==i)continue;
    for(const [x,y] of states[i].on?u.active:u.normal){
      if(x<0||x>11||y<0||y>7)continue;
      rect(X(x)-54,Y(y)-54,108,108,4,hue[u.name]+'28',hue[u.name]+'89',2);
    }
  }
  const visible=[];
  T.forEach((e,i)=>{if(tick>=e.from&&tick<ends[i])visible.push([e,...location(e,tick)])});
  for(let j=0;j<visible.length;j++){
    const [e,x,y,h]=visible[j],same=visible.slice(0,j).filter(([,a,b])=>Math.hypot(x-a,y-b)<36).length;
    const near=hot&&t>=hot.from-4&&t<hot.end+1&&[29,34].includes(e.id);
    foe(e,x+(same?14:0),y+(same%2?20:0),h,near);
  }
  for(const [start,due,owner,id,strong] of shots){
    if(tick<start||tick>due||tick>ends[id])continue;
    const u=U[owner],x=X(u.col),y=Y(u.row),[tx,ty]=location(T[id],Math.min(due,ends[id]-1)),k=(tick-start)/(due-start),k0=Math.max(0,k-.29),col=hue[u.name];
    line([[x+(tx-x)*k0,y+(ty-y)*k0],[x+(tx-x)*k,y+(ty-y)*k]],col,strong?5:3);
    circle(x+(tx-x)*k,y+(ty-y)*k,strong?6:4,'#fff');
  }
  for(const [i,u] of U.entries()){
    const state=states[i],mark=focus===i||target?.index===i&&(chosen>=0||recent>=0||target.at-t<=5);
    drawUnit(u,i,t,state.on,mark);
    const [bar,label]=rosterUI[i];bar.style.width=100*state.amount+'%';label.textContent=state.label;label.style.color=state.on?'#9aeed6':'';
  }
  for(const [i,e] of T.entries()){
    const diff=tick-ends[i];if(diff<0||diff>13)continue;
    const [x,y]=location(e,tick);c.save();c.globalAlpha=1-diff/14;circle(x,y,20+diff*1.8,null,'#ffc382',4);c.restore();
  }
  if(finale){
    const hx=hot,hp=String(hx.hp);
    if(t>=hx.other){rect(X(9)-136,Y(1)-26,272,52,9,'#183038','#96efd2',2);text('右上 · 蓝毒收掉组长',X(9),Y(1),'#abffe0',25)}
    if(t>=hx.at){rect(X(2)-155,Y(7)-32,310,54,9,'#372d25','#ffcb7d',2);text(t>=hx.end?'左下 · 自身流失退场':'左下 · 仅剩 '+hp+' 生命',X(2),Y(7)-5,'#ffdc96',25)}
  }
  const score=ends.filter(t=>t<=tick).length;
  el('dp').textContent=D.fund.findLast(f=>f[0]<=tick)[1];el('kills').textContent=score+' / '+D.total;
  el('mode').textContent=end?'已全清':preview?'布阵预览':playing?(slow!=null?'双门慢放 '+(t<hot.other-.75?'1':'0.25')+'×':'演习播放'):'已暂停';
  el('time').textContent=format(t);el('seek').value=tick;el('seek').style.setProperty('--progress',100*tick/last+'%');
  el('seek').setAttribute('aria-valuetext',format(t));
  stepButtons.forEach((b,i)=>{b.classList.toggle('current',i===marker&&!end);b.classList.toggle('done',t>=A[i].at&&i!==marker);b.setAttribute('aria-current',i===marker?'step':'false')});
  const a=target,now=el('now'),tip=el('tip'),when=el('when');
  if(finale){when.textContent='双门';now.textContent='右上看蓝毒，左下看白金';tip.textContent=t<hot.at?'两名组长同时逼近出口。慢放可查看门前剩余生命。':'白金最后一箭后剩 '+hot.hp+' 血，组长随后因自身生命流失退场。'}
  else if(end){when.textContent='全清';now.textContent='模拟结束 · '+score+' / '+D.total;tip.textContent='零漏怪，三人无伤。点任意操作可以回看。'}
  else if(a){
    when.textContent=clock(a.at);now.textContent=(t>=a.at?'此时 · ':'下一步 · ')+name(a)+(a.action==='deploy'?'　'+a.cell+' '+arrow[a.facing]:'');
    tip.textContent=notes[marker]??(a.action==='deploy'?'部署前 '+a.dp+' 费，'+direction(a)+'。':'技能就绪后开启。');
  }else{when.textContent='完成';now.textContent='操作已结束，等待清场';tip.textContent=hot?'约 03:40 留意右上和左下蓝门。':'无需再手动操作。'}
  el('next').innerHTML=next<0?'回到第一步':'下个操作　→';
  el('play').textContent=playing?'Ⅱ 暂停':end?'↻ 重播':'▶ 播放';
}
function stop(){playing=false;cancelAnimationFrame(frameId);stamp=0;rest=0}
function seek(n,mark=-1){
  stop();slow=null;preview=false;chosen=mark;tick=clip(Math.round(n),0,last);draw();
}
function jump(i){focus=null;seek(A[i].at*hz,i)}
function run(ms){
  if(!playing)return;
  const elapsed=stamp?Math.max(0,ms-stamp)/1000:0;stamp=ms;
  const speed=slow!=null?(readTime()<hot.other-.75?1:.25):Number(el('speed').value);
  rest+=elapsed*speed*hz;let next=Math.min(last,tick+Math.floor(rest));rest%=1;
  const hold=el('hold').checked&&slow==null?A.find(a=>tick<Math.round(a.at*hz)&&Math.round(a.at*hz)<=next):null;
  if(hold){next=Math.round(hold.at*hz);chosen=A.indexOf(hold);stop()}
  if(slow!=null&&next>=slow){next=slow;stop();slow=null}
  if(next===last)stop();
  if(next!==tick||!playing){tick=next;draw()}
  if(playing)frameId=requestAnimationFrame(run);
}
function play(){
  if(playing){stop();draw();return}
  if(tick>=last){tick=0;slow=null}
  chosen=-1;preview=false;playing=true;stamp=0;draw();frameId=requestAnimationFrame(run)
}
el('play').onclick=play;el('seek').oninput=e=>seek(+e.target.value);
el('before').onclick=()=>seek(tick-hz*5);el('after').onclick=()=>seek(tick+hz*5);
el('reset').onclick=()=>{focus=null;preview=true;chosen=-1;tick=0;stop();slow=null;draw()};
el('next').onclick=()=>{const i=A.findIndex(a=>a.at>readTime());jump(i<0?0:i)};
el('speed').onchange=()=>{slow=null;stamp=0};
el('climax').onclick=()=>{if(!hot)return;focus=null;seek(hot.from*hz);slow=Math.min(last,Math.round((hot.end+1.2)*hz));play()};
el('range').onchange=()=>{focus=null;draw()};el('ghost').onchange=draw;
canvas.onclick=e=>{
  const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width,y=(e.clientY-b.top)*H/b.height;
  const i=U.findIndex(a=>Math.abs(X(a.col)-x)<57&&Math.abs(Y(a.row)-y)<57);
  if(i>=0)select(i);else{focus=null;el('range').checked=false;draw()}
};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT'||(e.target.type==='checkbox'&&e.key===' '))return;
  if(e.key===' '){e.preventDefault();play()}else if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();seek(tick+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:hz));
  }else if(/^[1-5]$/.test(e.key)&&+e.key<=A.length)jump(+e.key-1);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){stop();draw()}});
function linkedTime(){
  const val=new URLSearchParams(window.location.hash.slice(1)).get('t');
  if(val!=null&&Number.isFinite(Number(val)))seek(+val*hz,A.findIndex(a=>a.at===+val));
  else draw();
}
addEventListener('hashchange',linkedTime);linkedTime();
})();
