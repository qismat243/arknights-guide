// Geometry is always [column, row] in screen space, with the outer ring.
export const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
export const clock=t=>Number.isFinite(+t)?[Math.floor(t/60),Math.floor(t%60)].map(v=>('0'+v).slice(-2)).join(':'):'—';
export const arrows={N:'↑',S:'↓',W:'←',E:'→'};
export const dirs={N:'向上',S:'向下',E:'向右',W:'向左'};
export const ink={H:'#a3d3ff',B:'#65e5fd',U:'#8af5cf',P:'#d7afff',T:'#ff9069'};
export const palette=['#69e6fa','#97f2c4','#deb1ff','#f7bd7f','#ffc2d7','#97bafd','#ebe196','#c7d8ea'];
const paths={
  play:'<path d="M6 4 20 12 6 20Z" fill="currentColor" stroke="none"/>',
  next:'<path d="m8 5 7 7-7 7"/>',prev:'<path d="m16 5-7 7 7 7"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',back:'<path d="M20 12H4m6-6-6 6 6 6"/>',
  star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.5 1 6.3-5.6-3-5.6 3 1-6.3-4.5-4.5 6.3-.9Z"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  check:'<path d="m4 12 5 5L20 6"/>',plus:'<path d="M12 4v16M4 12h16"/>',
  book:'<path d="M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3V4m9 2v15"/>',
  tag:'<path d="M3 4h8l10 10-7 7L3 10V4Z"/><circle cx="7.5" cy="8" r="1"/>',
  door:'<path d="M13 4h7v7m0-7L9 15M9 5H4v15h15v-5"/>',
  menu:'<path d="M4 5h16M4 12h16M4 19h16"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  loop:'<path d="M4 9a8 8 0 1 1 1 8M4 3v6h6"/>',volume:'<path d="M3 9h4l5-5v16l-5-5H3zm13-1a6 6 0 0 1 0 8"/>',
  grid:'<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>',
  filter:'<path d="M3 6h6m4 0h8M3 18h11m4 0h3M3 12h2m4 0h12"/><circle cx="11" cy="6" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  focus:'<circle cx="12" cy="12" r="7"/><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/><circle cx="12" cy="12" r="1"/>',
  steps:'<path d="m4 5 2 2 3-4m3 3h8M4 13l2 2 3-4m3 3h8M5 20h15"/>',
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dot:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
export const icon=(k,n=19)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+(paths[k]??'')+'</svg>';
export function xy(cell){
  const a=/^([A-Z]+)(\d+)$/.exec(cell||'A1');return a?[[...a[1]].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1,+a[2]-1]:[0,0];
}
export function cellName(x,y){
  let out='';for(let n=Math.round(x)+1;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out+(Math.round(y)+1);
}
export const colors={fire:'#7ceacf',ice:'#81c9ff',black:'#ff9079',ore:'#f8ca77',ash:'#cfa7ff'};
export const accent=code=>code==='H7-4'?'fire':code==='H8-4'?'black':code==='7-18'?'ore':code==='H6-2'?'ice':'ash';
const polygon=(points,fill,stroke='',extra='')=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" '+(stroke?'stroke="'+stroke+'" stroke-width="1"':'')+' '+extra+'/>';
// Isometric sleeves: use actual high and low tiles, manually deployed cells
// and the boss's forward route only up to first contact. No invented art.
export function cover(g,{hero=false}={}){
  const d=g.diagram,grid=d?.grid;
  if(!grid?.length)return '<div class="no-grid">'+esc(g.stage)+'</div>';
  const a=colors[accent(g.stage)],H=grid.length,W=grid[0].length;
  const v=(x,y,z=0)=>[+(40*x-23*y).toFixed(1),+(12*x+25*y-z).toFixed(1)];
  const pts=(x,y,z)=>[v(x,y,z),v(x+.96,y,z),v(x+.96,y+.96,z),v(x,y+.96,z)];
  const variant=accent(g.stage);
  const tone=({fire:['#203b42','#3d6064','#2f4f54'],ice:['#223a52','#446581','#2b465b'],black:['#4b3131','#785457','#493b43'],ore:['#443f35','#665b52','#51493d'],ash:['#35364a','#535574','#373e58']})[variant];
  const placed=new Map((g.placements??[]).map((u,i)=>[u.cell,{...u,i}]));
  const zAt=(x,y)=>grid[y]?.[x]==='h'?13:0;
  const flow=d.bossPaths?.[0]?.points??[];
  const lines=[],cells=[],spot=[],pins=[];
  const front=variant==='fire'?flow.slice(0,10):flow.slice(0,12);
  if(variant==='fire')for(let x=3;x<=5;x++)for(let y of [2,3,4]){
    if(y===3&&x===3)continue;
    const [px,py]=v(x+.5,y+.5);
    spot.push('<path transform="translate('+px+','+py+')" d="M-9 -16 0 -20 9 -15 8 -5 0 2-8-4Z" fill="#172029" stroke="#ff996d" stroke-width="1.6"/><path d="m'+(px-5)+' '+(py-11)+' 5 4 5-4" stroke="#ff996d" fill="none" stroke-width="2"/>');
  }
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const t=grid[y][x],z=zAt(x,y),u=placed.get(cellName(x,y)),p=pts(x,y,z),[x0,y0]=v(x+.5,y+.5,z);
    const isExit=t==='E'||t==='B',isStart=t==='S'||t==='F';
    const flat=t==='#'?null:t==='h'?tone[1]:t==='m'||t==='+'?tone[0]:tone[2];
    if(!flat)continue;
    const edge=u?a:isExit?'#6bbdff':isStart?'#f9796b':t==='!'?'#ffc55d':t==='h'?'#ffffff40':'#d3eef51c';
    const base=u?a+'66':isExit?'#154b83':isStart?'#873b38':t==='!'?'#946435':flat;
    const foot=pts(x,y,-7);
    cells.push(polygon([p[2],foot[2],foot[3],p[3]],'#11202d','#182932')+polygon([p[1],foot[1],foot[2],p[2]],'#182a36','#20323e')+polygon(p,base,edge));
    if(t==='h')cells.push('<path d="m'+(x0-5)+' '+(y0-1.5)+' 10 3 m-2 -5 -6 7" stroke="#ffffff61" stroke-width="1.3"/>');
    if(isStart||isExit)cells.push('<path d="m'+(x0-7)+' '+(y0-6)+' 13 7-11 4" fill="none" stroke="'+edge+'" stroke-width="3"/>');
    if(u){
      const col=palette[u.i%palette.length];
      pins.push('<g transform="translate('+x0+','+y0+')"><path d="M0 1v-28" stroke="'+col+'" stroke-width="2"/><ellipse rx="12" ry="6" fill="'+col+'" opacity=".88"/><circle cy="-33" r="15.5" fill="#061617" stroke="'+col+'" stroke-width="2"/><text text-anchor="middle" x="0" y="-27" font-size="18" fill="'+col+'" font-weight="850">'+(u.i+1)+'</text></g>');
    }
  }
  if(front.length>1){
    lines.push('<polyline fill="none" stroke="#ffa16d" stroke-dasharray="6 5" stroke-width="3" points="'+front.map(([x,y])=>v(x+.5,y+.5).join(',')).join(' ')+'"/>');
    const [x,y]=front.at(-1),[bx,by]=v(x+.5,y+.5,3);
    spot.push('<g transform="translate('+bx+','+by+')"><path d="M0 -36 18 -18 0 0-18-18Z" fill="#bf4734" stroke="#ffbd89" stroke-width="2.5"/><path d="m-9-23 4 5 5-8 5 8 4-5-2 10H-7Z" fill="#ffefd0"/></g>');
  }else if(variant==='ice'){
    for(let y of [2,4,6]){
      const path=y===6?[[11,6],[1,6]]:y===2?[[0,2],[6,2],[6,4],[10,4],[10,6],[1,6]]:[[0,4],[6,4],[6,2],[11,2]];
      lines.push('<polyline fill="none" stroke="#f9ae77" stroke-width="2" stroke-dasharray="6 6" points="'+path.map(([x,r])=>v(x+.5,r+.5).join(',')).join(' ')+'"/>');
    }
  }
  const corners=grid.flatMap((row,y)=>[...row].flatMap((t,x)=>t==='#'?[]:pts(x,y,zAt(x,y))));
  const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1]);
  const left=Math.min(...xs)-25,top=Math.min(...ys)-50;
  return '<svg class="cover-map" viewBox="'+[left,top,Math.max(...xs)-left+22,Math.max(...ys)-top+28].join(' ')+'" aria-label="'+esc(g.stage)+' 地形与站位示意" role="img">'+cells.join('')+lines.join('')+spot.join('')+pins.join('')+'</svg>';
}
