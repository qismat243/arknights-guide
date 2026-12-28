import {xml} from '../src/diagram.js';
const txt=(x,y,value,size,fill='#193540',weight=500,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif" font-size="'+size+'" fill="'+fill+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+xml(value)+'</text>';
const rect=(x,y,w,h,f,r=8,s='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const line=(d,c,w=2,f='none')=>'<path d="'+d+'" fill="'+f+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>';
const C=['#176ac0','#087763','#ac4b12'],white='#fff',dark='#112f3b',muted='#516975',mint='#a9efce';
const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
export function diagram718(data,card){
  const s=card.baseline,ps=s.phases;
  const width=1660,height=1030;
  const o=['<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="7-18 三人挂机站位与时间" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">',
    '<defs><pattern id="lines" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="#c6bda0" stroke-width="3"/></pattern></defs>'];
  o.push(rect(0,0,width,height,'#f4f7f6',0),rect(0,0,width,140,dark,0),rect(0,0,12,140,'#60d9b1',0),
    txt(46,82,'7-18',68,white,700),txt(253,76,'爱国者之死',43,white,700),
    txt(47,118,'普通难度    /    三人同排    /    摆完挂机    /    不放地雷',22,'#c4dbe1'),
    txt(1600,57,'近似模拟 · 未实战',22,'#c4dbe1',500,'end'),txt(1600,108,'45 / 45 击杀    ·    0 漏怪    ·    0 倒下',34,mint,700,'end'));
  o.push(rect(37,172,1004,701,white,17,'#d9e4e1'),rect(1063,172,560,701,white,17,'#d9e4e1'));
  o.push(txt(63,217,'三人都在倒数第二行',26,dark,700),txt(1009,217,'从左上角 A1 数，最外圈也算',20,muted,500,'end'));
  const x0=101,y0=275,tile=75;
  for(let c=0;c<12;c++)o.push(txt(x0+tile*(c+.5),262,String.fromCharCode(65+c),21,muted,700,'middle'));
  const cell=67;
  for(const [r,cells] of data.grid.entries()){
    const y=y0+cell*r,mid=y+cell/2;
    o.push(txt(73,mid+7,r+1,21,muted,700,'middle'));
    for(const [j,k] of [...cells].entries()){
      const x=x0+tile*j,m=x+tile/2,pos=String.fromCharCode(65+j)+(r+1);
      const p=card.units.findIndex(e=>e.cell===pos);
      if(p>=0){
        o.push(rect(x+1,y+1,tile-2,cell-2,C[p],7),
          txt(m-11,mid-3,p+1,26,white,700,'middle'),
          '<g transform="translate('+(m+13)+' '+(mid-13)+') rotate('+(p===0?0:-90)+')">'+line('M-10 -3H0V-9L10 0L0 9V3H-10Z',white,1,white)+'</g>',
          txt(m,mid+21,card.units[p].name,16,white,700,'middle'));
        continue;
      }
      let fill=({E:'#dceefd',S:'#fce5de',h:'#d1e1e8',m:'#f5edda','#':'#e9efee','.':'#f1eedf','!':'#e4dcf7'})[k];
      const special=pos==='H7';
      const stroke=special?'#b77911':k==='E'?'#2567a7':k==='S'?'#bf533c':'none';
      o.push(rect(x+2,y+2,tile-4,cell-4,special?'#fff2cc':fill,6,stroke,special?3:2));
      if(k==='.')o.push(rect(x+2,y+2,tile-4,cell-4,'url(#lines)',6));
      if(k==='h')o.push(line('M'+(m-9)+' '+mid+'l9 -9 9 9m-18 9 9 -9 9 9','#80a1b1',2.6));
      if(k==='S'||k==='E'||k==='!')o.push(txt(m,mid+6,k==='S'?'红门':k==='E'?'蓝门':'祭坛',18,k==='!'?'#574681':stroke,700,'middle'));
      if(special)o.push(txt(m,mid-4,'停留',17,'#815517',600,'middle'),txt(m,mid+19,'17 秒',17,'#815517',700,'middle'));
    }
  }
  o.push(txt(65,849,'B7 紧贴左下蓝门，D7 与 B7 中间空一格，G7 在紫色祭坛正下方两格。',21,muted,500));
  o.push(txt(1091,217,'按费用依次部署',27,dark,700),txt(1594,215,'1 倍速',19,muted,500,'end'));
  const tags=['朝右','朝上','朝上'];
  for(const [i,u] of card.units.entries()){
    const y=241+i*150;
    o.push(line('M1091 '+y+'H1594','#dbe5e3',1.5),rect(1093,y+22,42,42,C[i],8),
      txt(1114,y+52,i+1,24,white,700,'middle'),txt(1150,y+54,u.name,29,dark,700),
      txt(1595,y+53,u.cell+'  '+tags[i],26,C[i],700,'end'),
      txt(1150,y+93,clock(u.at)+'   ·   '+u.cost+' 费   ·   精二 '+u.level+'   ·   '+(i===0?'二技能专三':i===1?'一技能 7 级':'一技能不按'),20,dark,600),
      txt(1150,y+128,u.gear+'  '+u.moduleName,20,muted,500));
  }
  o.push(rect(1089,704,508,140,'#e2f5ec',11),
    txt(1111,747,'约 '+s.finish+' 秒摆完，全程不按技能',24,'#065b45',700),
    txt(1111,786,'满信赖、一潜估算。潜能减费可等到图示秒数。',19,'#245848'),
    txt(1111,818,'斯卡蒂用原版近卫，三人都不撤退。',19,'#245848'));
  const steps=[['满层',s.stacksAt],['技能自动开启',ps.skill],['接敌',ps.block],['第一条血清空',ps.first],['复活',ps.rise],['无敌结束',ps.vulnerable],['首领退场',ps.end],['全清',s.time]];
  o.push(rect(37,894,1586,100,dark,14));
  for(const [i,[label,at]]of steps.entries()){
    const x=65+i*195;
    o.push(txt(x,930,label,18,'#cfe3e7',500),txt(x,970,clock(at),28,mint,700));
    if(i<steps.length-1)o.push(line('M'+(x+161)+' 918v52','#3e5d67',1.5));
  }
  o.push(txt(1619,1019,'模型 '+data.model+'   ·   CN '+data.rev.slice(0,8)+'   ·   实战以费用和阶段为准',15,muted,400,'end'),'</svg>');
  return o.join('\n')+'\n';
}
