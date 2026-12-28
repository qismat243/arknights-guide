import {esc as e} from './atlas.js';
const names={m:'近战位',h:'高台位','+':'两用位','.':'通道','#':'不可部署','!':'装置或禁用位',S:'敌方入口',F:'空中入口',E:'保护目标'};
const str=(k,t)=>'<span>'+e(k)+'</span> '+e(t);
const colName=x=>x<26?String.fromCharCode(65+x):String.fromCharCode(64+Math.floor(x/26))+String.fromCharCode(65+x%26);
const axis=(x,y,text)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central">'+text+'</text>';
function point(cell){
  const z=/^([A-Z]+)(\d+)$/i.exec(String(cell));if(!z)return null;
  const x=[...z[1]].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0)-1;
  return [x*44+48,(Number(z[2])-1)*44+48];
}
function gates(k,x,y){
  const color=k==='E'?'#56bffa':'#ff6249';
  const mark=k==='E'?'<path d="M0 -13 11 -9 10 4 0 13 -10 4 -11 -9Z M-4 0l3 4 6-7"/>':k==='F'?'<path d="m-14 -5 14 4 14-4-14 15Z"/>':'<path d="m-10 -9 9 9 -9 9m11 -18 9 9 -9 9"/>';
  return '<g transform="translate('+x+' '+y+')" stroke="'+color+'" fill="none" stroke-width="2.7"><rect x="-19" y="-19" width="38" height="38" fill="'+color+'" fill-opacity=".18"/>'+mark+'</g>';
}
export function layoutMap(stage,route){
  const grid=stage.map?.symbols??[];
  const w=grid[0]?.length??0,h=grid.length,wide=w>16||h>13;
  if(!h||!w)return '<div class="no-layout">无可用地形</div>';
  const frag=[],labels=[],special=new Map((stage.map.special??[]).map(o=>[o.cell,o.tile]));
  const placements=new Set((stage.mechanics?.placements??[]).filter(x=>!x.hidden).map(t=>t.cell));
  const palette={m:'#59616a',h:'#99a6ac','+':'#778993','.':'#393f47','#':'#22282f','!':'#795542'};
  for(let x=0;x<w;x++)labels.push(axis(48+44*x,12,colName(x)));
  for(let y=0;y<h;y++){
    const cy=48+44*y;
    labels.push(axis(10,cy,y+1));
    for(let x=0;x<w;x++){
      const cx=48+44*x,k=grid[y][x],cell=colName(x)+(y+1);
      const tile=stage.tiles?.[stage.indices?.[y]?.[x]];
      const text=names[k]??'地块';
      frag.push('<g data-cell="'+cell+'" class="field-cell"><title>'+e([cell,text,special.has(cell)?tile?.name:''].filter(Boolean).join(' '))+'</title>');
      if('SEF'.includes(k))frag.push(gates(k,cx,cy));
      else{
        const high=k==='h';
        frag.push('<rect x="'+(cx-21)+'" y="'+(cy-21)+'" width="42" height="42" fill="'+(palette[k]??palette['#'])+'"/>');
        if(high)frag.push('<path d="M'+(cx-21)+' '+(cy+18)+'h42" stroke="#556270" stroke-width="6"/><path d="M'+(cx-21)+' '+(cy-20)+'h42" stroke="#c8d2d6" stroke-width="2"/>');
        if(k==='#'||k==='.')frag.push('<rect x="'+(cx-21)+'" y="'+(cy-21)+'" width="42" height="42" fill="url(#ref-slopes)"/>');
        if(placements.has(cell)||special.has(cell))frag.push('<path d="M'+cx+' '+(cy-11)+'l11 11 -11 11 -11 -11Z" stroke="#ffcd88" stroke-width="2" fill="#46372d"/>');
      }
      frag.push('</g>');
    }
  }
  if(route){
    const a=[route.start,...(route.points??[]).map(p=>typeof p[1]==='string'?p[1]:p.cell),route.end].map(point).filter(Boolean);
    if(a.length>1)frag.push('<g pointer-events="none"><polyline points="'+a.map(v=>v.join(',')).join(' ')+'" stroke="#ffdf7e" stroke-width="3.8" fill="none" stroke-dasharray="8 6" class="route-path"/>'+a.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4.5" fill="#fdd155" stroke="#714620"/>').join('')+'</g>');
  }
  return '<div class="map-viewport"><svg class="stage-layout" role="img" aria-label="'+e(stage.code||stage.name)+' 关卡地形" viewBox="0 0 '+(w*44+34)+' '+(h*44+34)+'" style="min-width:'+Math.min(1330,wide?w*24:0)+'px"><defs><pattern id="ref-slopes" patternUnits="userSpaceOnUse" width="9" height="9"><path d="M0 9 9 0" stroke="#718496" stroke-opacity=".17" stroke-width="1.2"/></pattern></defs>'+labels.join('')+frag.join('')+'</svg></div>';
}
export function cellDetail(s,cell){
  const pos=point(cell);if(!pos)return '';
  const x=(pos[0]-48)/44,y=(pos[1]-48)/44,key=s.map.symbols[y]?.[x],tile=s.tiles?.[s.indices?.[y]?.[x]];
  const placed=s.mechanics.placements.filter(x=>x.cell===cell&&!x.hidden).map(x=>x.name);
  const special=s.map.special?.some(t=>t.cell===cell);
  return str(cell,[names[key],...placed,...special?[tile?.name,tile?.description]:[]].filter(Boolean).join('　'));
}
export function attackRange(points){
  if(!points?.length)return '';
  const x=[0,...points.map(o=>o[0])],y=[0,...points.map(o=>o[1])],left=Math.min(...x),right=Math.max(...x),top=Math.min(...y),bottom=Math.max(...y);
  let all='';const cells=new Set(points.map(o=>o.join(',')));
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const fill=i===0&&j===0?'#78dfca':cells.has([i,j].join(','))?'#c9d2d7':'transparent';
    all+='<rect x="'+(i-left)*15+'" y="'+(bottom-j)*15+'" width="13" height="13" fill="'+fill+'"/>';
  }
  const w=(right-left+1)*15,h=(bottom-top+1)*15;
  return '<svg aria-label="攻击范围，朝右" role="img" class="range-grid" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+all+'</svg>';
}
