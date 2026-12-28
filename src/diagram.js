import {directions} from './stage.js';
export const xml=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const colors=['#1463c7','#087965','#b55a0b','#7a43b9','#9c3560','#355d83','#257383','#994628','#34495e','#8d3789'];
const dim='#536b78',ink='#122f3e',white='#ffffff',line='#d9e2e4',green='#056d58';
const font='Microsoft YaHei, Noto Sans SC, Noto Sans CJK SC, sans-serif';
function txt(x,y,content,size=20,fill=ink,weight=400,anchor='start',family=font){
  return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+fill+'" font-weight="'+weight+'" font-family="'+family+'">'+xml(content)+'</text>';
}
const num=(x,y,c,n,color=ink,w=700,a='start')=>txt(x,y,c,n,color,w,a,'Arial, Microsoft YaHei, sans-serif');
const rect=(x,y,w,h,fill,r=0,stroke='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const path=(d,color,stroke='none',w=0)=>'<path d="'+d+'" fill="'+color+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>';
const shift=(x,y,s,angle=0)=>'<g transform="translate('+x+' '+y+') rotate('+angle+')">'+s+'</g>';
const circ=(x,y,r,fill,stroke='none')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const arrow=(x,y,d,fill,scale=1)=>shift(x,y,'<g transform="scale('+scale+')">'+path('M-15 -4 H1 V-12 L16 0 1 12 V4 H-15Z',fill)+'</g>',{E:0,W:180,N:-90,S:90}[d]);
const seatColor=i=>colors[i%colors.length];
export const trainingLabel=p=>'精'+['零','一','二'][p.elite]+' '+p.level+' 级';
export const skillLabel=p=>!p.skillName?'无技能':p.skillType==='MANUAL'?'一技能不按':'一技能自动';
export const modeLabel=a=>a.allPassed?'全部通过':'部分通过';
const horizontal=(x,y,w)=>path('M'+x+' '+y+' h'+w,'none',line,1);
const gridLandmark=(s,step)=>{
  const d=s.devices.find(d=>d.id==='trap_002_emp');
  if(s.code==='1-7'&&d){
    const dy=step.row-d.row,dx=step.col-d.col;
    if(dx===-2&&Math.abs(dy)===1)return '蓝门右一格，再往'+(dy>0?'上':'下')+'一格';
    if(dx===-1&&dy===0)return '紧贴装置左侧的路口';
    if(dx===0&&Math.abs(dy)===2)return '装置正'+(dy>0?'上':'下')+'方第二格高台';
  }
  return '从上数第 '+(s.grid.length-step.row)+' 行，从左数第 '+(step.col+1)+' 列';
};
export {gridLandmark};
export function guideSVG(s,a,options={}){
  const {main:r}=a;
  const steps=r.steps, until=options.until??steps.length;
  const w=1600,h=Math.max(990,390+steps.length*143);
  const gridTop=234,gridLeft=84,gridWidth=863;
  const rowCount=s.grid.length,colCount=s.grid[0].length;
  const unit=Math.min(83,Math.floor(gridWidth/colCount),Math.floor(600/rowCount));
  const x0=gridLeft+Math.round((gridWidth-unit*colCount)/2),y0=gridTop+Math.round((555-unit*rowCount)/2);
  const center=p=>[x0+(p.col+.5)*unit,y0+(rowCount-p.row-.5)*unit];
  const theme=options.variant==='low'?'三星方案':options.variant==='auto'?'全自动技能方案':options.variant==='three'?'三人方案':'部署方案';
  const allSame=steps.every(p=>p.elite===steps[0].elite&&p.level===steps[0].level);
  const levels=allSame?'全员'+trainingLabel(steps[0]):'按右侧练度';
  const rank=[...new Set(steps.filter(p=>p.skillType==='AUTO').map(p=>p.skillLevel))];
  const skills=rank.length===1?'自动技能 '+rank[0]+' 级':'技能见步骤';
  const list=[];
  list.push('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" role="img" aria-labelledby="title desc">');
  list.push('<title id="title">'+xml(s.code+' '+s.name+' '+theme)+'</title><desc id="desc">'+xml(steps.map(p=>p.n+' '+p.name+' '+p.cell+' '+directions[p.facing]).join('，'))+'</desc>');
  list.push('<defs><pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="#c0ccd0" stroke-width="2"/></pattern></defs>');
  list.push(rect(0,0,w,h,'#f5f7f5'),rect(0,0,w,137,ink),rect(0,0,11,137,'#22c7a2'));
  list.push(num(48,84,s.code,66,white),txt(58+43*s.code.length,80,s.name+'  /  '+theme,39,white,700),
    txt(50,116,'普通难度    ·    '+levels+'    ·    '+skills+'    ·    无需手动开技能',21,'#c1d9dd',400));
  list.push(txt(1030,47,'模型结果  /  未实测',20,'#9cc4c9',500));
  list.push(num(1028,103,r.kills+' / '+r.total,49,'#74ecd1'),txt(1192,100,'击杀',22,white,600),
    txt(1286,100,r.leaks+' 漏怪',23,white,600),txt(1415,100,r.casualties.length+' 倒下',23,white,600));
  list.push(rect(32,163,938,h-264,white,15,line),rect(990,163,578,h-264,white,15,line));
  for(let col=0;col<colCount;col++)list.push(num(x0+(col+.5)*unit,y0-16,String.fromCharCode(65+col),20,dim,700,'middle'));
  for(let i=0;i<rowCount;i++){
    list.push(num(x0-25,y0+unit*(i+.5)+7,i+1,20,dim,700,'middle'));
    for(let j=0;j<colCount;j++){
      const tile=s.tiles[s.grid[i][j]],key=tile.tileKey.slice(5);
      const x=x0+unit*j+2,y=y0+unit*i+2,size=unit-4,mx=x+size/2,my=y+size/2;
      const device=s.devices.some(p=>p.row===rowCount-1-i&&p.col===j);
      if(device){
        list.push(rect(x,y,size,size,'#223c49',7),circ(mx,my,22,'#364e59','#93a7ae'),path('M'+(mx+3)+' '+(my-16)+' l-13 20 h9 l-1 12 13 -20 h-10z','#f1c456'));continue;
      }
      if(key==='forbidden'){
        list.push(rect(x,y,size,size,'#eef1ef',5),circ(mx,my,1.7,'#d1dadb'));continue;
      }
      if(key==='balloon'||key==='balloon_fbd'){
        list.push(rect(x,y,size,size,'#dcf2f5',6,'#6da0af',2),txt(mx,my+7,key==='balloon'?'浮空':'气球',17,'#315966',700,'middle'));continue;
      }
      if(key==='flystart'||key.startsWith('act56side_dream_')){
        const air=key==='flystart',fg=air?'#97305b':'#604383';
        list.push(rect(x,y,size,size,air?'#ffe4ed':'#ede6fa',6,fg,2),txt(mx,my+7,air?'空降':tile.buildableType==='RANGED'?'梦域台':'梦域路',18,fg,700,'middle'));continue;
      }
      if(key==='start'||key==='end'){
        const isEnd=key==='end',fg=isEnd?'#1567aa':'#ae3c3d';
        list.push(rect(x,y,size,size,isEnd?'#d7eafa':'#fee1df',6,fg,2.5),txt(mx,my+7,isEnd?'蓝门':'红门',20,fg,700,'middle'));continue;
      }
      if(tile.buildableType==='RANGED'){
        list.push(rect(x,y+3,size,size-3,'#9db4bf',6),rect(x,y,size,size-5,'#d3e3ea',6,'#b4c9d3'),
          shift(x+9,y+10,path('M0 8 L8 0 L16 8 M0 14 L8 6 L16 14','none','#95adb9',2.1)));continue;
      }
      list.push(rect(x,y,size,size,'#f8f2df',6,'#e2d9be'));
      if(tile.buildableType==='NONE')list.push(rect(x,y,size,size,'url(#hatch)',5));
    }
  }
  // Mark actual entries and exits using source coordinates; directions on numbered cells are operator facings.
  for(const p of steps){
    if(p.n>until)continue;
    const [cx,cy]=center(p),color=seatColor(p.n-1);
    const dx=(p.facing==='E'?1:p.facing==='W'?-1:0),dy=(p.facing==='S'?1:p.facing==='N'?-1:0);
    list.push(rect(cx-unit/2+1,cy-unit/2+1,unit-2,unit-2,color,9,white,2));
    list.push(num(cx-12*dx,cy-12*dy+12,p.n,36,white,700,'middle'),arrow(cx+dx*21,cy+dy*21,p.facing,white,.87));
  }
  const ky=h-176,legend=(x,fill,desc,stroke='none')=>list.push(rect(x,ky-17,22,22,fill,4,stroke),txt(x+31,ky+2,desc,19,dim,500));
  legend(66,'#d3e3ea','高台','#adbfca');legend(182,'#f8f2df','地面','#d9ceb0');legend(296,'#eef1ef','禁放','#d8dfdf');
  if(s.devices.length)legend(408,'#223c49','装置不点');
  list.push(txt(936,ky+1,'数字为顺序，箭头为朝向',20,ink,700,'end'));
  list.push(txt(64,h-126,'从左上角 A1 开始数，最外圈灰格也算。',20,dim));
  list.push(txt(1022,212,'按顺序部署',30,ink,700),txt(1532,208,steps.length+' 人  /  '+a.cost+' 费',21,dim,600,'end'));
  const stepH=Math.min(144,Math.floor((h-415)/steps.length));
  for(const [i,p] of steps.entries()){
    const y=236+i*stepH,color=seatColor(i);
    list.push(horizontal(1020,y,514),rect(1021,y+22,46,46,color,8),
      num(1044,y+54,p.n,28,white,700,'middle'),txt(1085,y+56,p.name,29,ink,700),
      num(1330,y+56,p.cell,29,color),arrow(1408,y+46,p.facing,color,.92),txt(1530,y+54,p.cost+' 费',24,ink,700,'end'),
      txt(1085,y+91,gridLandmark(s,p),20,dim),
      txt(1085,y+122,trainingLabel(p)+'  ·  '+skillLabel(p),18,dim),txt(1530,y+122,'约 '+p.at+' 秒',18,dim,500,'end'));
  }
  const finish=steps.at(-1)?.at;
  list.push(rect(1015,h-187,527,63,'#e6f4ed',9),txt(1037,h-146,'末位落地后挂机',23,green,700),txt(1520,h-146,'约 '+finish+' 秒摆完',21,green,600,'end'));
  list.push(txt(43,h-50,options.custom?'自定义部署时序。请按图示时间和费用依次下人，时间按一倍速估算。':'按实际费用下人。时间按一倍速、潜能一估算，低费干员也可等到图示时刻再下。',20,dim,500));
  list.push(txt(1558,h-50,(options.custom?'自定义时间 · 仅基准模拟':'模拟检查  '+a.held+' / '+a.checks.length)+'   ·   '+(options.commit??'').slice(0,8),20,dim,600,'end'));
  list.push('</svg>');
  return list.join('\n');
}
