import {arrows,xy} from './atlas.js';
// A one-screen reference card that can be saved to a phone's camera roll.
// This is a tactical diagram. Everything visible is drawn from numerical data.
export function pocketAvailable(D){
  return D.fire&&D.eligible&&D.signal?.hits===3&&D.actions.length===5&&
    D.actions[3].signal==='boss'&&D.actions[4].signal==='ready'&&
    D.units.map(o=>o.name+o.cell+o.facing).join('/')==='歌蕾蒂娅B5E/乌尔比安D3S/归溟幽灵鲨D5N';
}
export function pocketCard(D){
  const canvas=document.createElement('canvas');
  canvas.width=900;canvas.height=1578;
  const c=canvas.getContext('2d');
  const white='#f1f6f7',muted='#b7c7ce',mint='#93f9d2',gold='#ffce77',ink='#0b131c';
  const card='#162431',mark=['#76dfff',mint,'#dfb8ff'];
  const txt=(text,x,y,color=white,size=30,w=600,align='left')=>{
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
    c.font=w+' '+size+'px "Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif';
    c.fillText(text,x,y);
  };
  const box=(x,y,w,h,fill,border,r=6,lw=2)=>{
    c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
    if(fill){c.fillStyle=fill;c.fill()}if(border){c.strokeStyle=border;c.lineWidth=lw;c.stroke()}
  };
  function path(p,fill,stroke,n=4){
    c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=n;c.stroke()}
  }
  c.lineJoin='round';c.lineCap='round';
  c.fillStyle=ink;c.fillRect(0,0,900,1578);
  box(34,39,8,103,mint,null,0);
  txt(D.code,64,70,white,76,800);
  txt(D.name,289,72,mint,33);
  txt('模拟 · 待演习',859,65,gold,28,600,'right');
  txt('深海三人   /   全地面   /   5 步',64,131,white,32,700);
  txt('左上 A1，外圈也算',859,133,muted,26,500,'right');
  const cell=60,X=i=>73+cell*i+30,Y=j=>220+cell*j+30;
  box(32,173,836,607,'#0f1a24','#2c4252',12);
  for(let i=0;i<13;i++)txt(String.fromCharCode(i+65),X(i),199,i===1||i===3?mint:muted,24,700,'center');
  D.grid.forEach((row,j)=>{
    txt(j+1,51,Y(j),j===2||j===4?mint:muted,24,700,'center');
    [...row].forEach((ch,i)=>{
      const x=X(i),y=Y(j),high=ch==='h',wall=ch==='#',blue=ch==='E',red=ch==='S';
      const color=blue?'#16436a':red?'#602b36':high?'#465b6b':wall?'#13212e':ch==='!'?'#443058':ch==='.'?'#1c2b39':'#273d4d';
      box(x-28,y-28,56,56,color,blue?'#7ccaff':red?'#ff837b':null,2);
      if(high)txt('+',x,y,'#a6bbc9',24,500,'center');
      if(blue)path([[x,y-15],[x+13,y-10],[x+10,y+8],[x,y+16],[x-10,y+8],[x-13,y-10],[x,y-15]],null,'#91d8ff',3);
      if(red){c.save();c.translate(x,y);c.rotate((i===4?-.5:1)*Math.PI);txt('»',0,0,'#ffb0a2',39,700,'center');c.restore();}
      if(ch==='!')txt('◇',x,y,'#eac7ff',35,700,'center');
    });
  });
  const bx=X(3),by=Y(3);
  path([[bx,by-28],[bx+28,by],[bx,by+28],[bx-28,by],[bx,by-28]],'#713021','#ffb364',3);
  txt('王',bx,by,gold,24,700,'center');
  path([[bx+31,by],[bx+105,by]],null,gold,3);
  box(bx+105,by-22,236,44,'#302b1f',gold,4);
  txt('D4  留给爱国者',bx+223,by+1,gold,27,650,'center');
  D.units.forEach((u,i)=>{
    const [col,row]=xy(u.cell),x=X(col),y=Y(row),m=mark[i];
    box(x-27,y-27,54,54,ink,m,5,4);
    txt(i+1,x,y,m,37,800,'center');
    c.save();c.translate(x,y);c.rotate(({E:0,S:1,W:2,N:3})[u.facing]*Math.PI/2);
    path([[24,-14],[43,0],[24,14]],m,ink,2);c.restore();
  });
  txt('部署前费用',37,819,muted,26,500);
  txt('全员精二 90  /  满信赖  /  专三',860,819,muted,26,500,'right');
  D.units.forEach((u,i)=>{
    const y=893+i*90,m=mark[i],cost=D.actions[i].dp;
    box(32,y-41,836,83,card,null,7);
    box(52,y-24,48,48,m,null,5);txt(i+1,76,y+1,ink,32,800,'center');
    txt(cost+' 费',123,y,gold,36,700);
    txt(u.name,258,y,white,33,700);
    txt('S'+u.skill+'  '+u.gear+'  '+u.potential+'潜',475,y,muted,29,600);
    txt(u.cell+' '+arrows[u.facing],836,y,m,42,800,'right');
  });
  box(32,1135,836,118,'#252820','#6a603b',7);
  txt('乌尔比安亮卡就下，先截住上路第一只猎犬',57,1171,gold,32,700);
  txt(D.proof?'23 费时猎犬约在 E3，拖到 25 费会漏。别等击杀数变化。':'盯住费用，别等击杀数变化。潜能会影响开局费用。',57,1219,'#ebdcb6',26,500);
  const first=D.actions[3],again=D.actions[4];
  for(const [i,a,head,hint] of [
    [4,first,'第 3 次命中爱国者，开归鲨 S3','只数乌尔比安打在首领身上的那几下。'],
    [5,again,'归鲨 S3 再次亮起就开','爱国者还在重生也开，之后等清场。']
  ]){
    const y=i===4?1314:1429;
    box(32,y-44,836,105,card,null,7);box(52,y-23,48,48,gold,null,5);
    txt(i,76,y+2,ink,32,800,'center');
    txt(head,126,y-9,white,33,700);
    txt('约 '+a.kills+'/96',844,y-9,gold,28,700,'right');
    txt(hint,126,y+34,muted,27,500);
  }
  txt('击杀数只作参考。以费用、首领血条和技能标志为准。',34,1538,'#b1c3d1',26,500);
  return canvas;
}
