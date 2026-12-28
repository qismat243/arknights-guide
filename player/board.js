// SVG is a coordinate diagram. All dots and links are driven by captured numerical state.
function makeBoard(root,hint){
  const tile=86,padX=44,padY=39,unitColors=['#1969bf','#087b63','#b85a16','#8154b3','#a63d62','#446a8a','#127889','#994628'];
  const f2=n=>Math.round(n*10)/10;
  const group=(x,y,body,attr='')=>'<g transform="translate('+x+' '+y+')" '+attr+'>'+body+'</g>';
  const box=(x,y,w,h,fill,rad=6,stroke='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rad+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
  const text=(x,y,s,n,c='#d5e7ed',weight=500,cls='')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-size="'+n+'" font-weight="'+weight+'" text-anchor="middle" class="'+cls+'">'+xml(s)+'</text>';
  const curve=(d,c,width=2,fill='none')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round" fill="'+fill+'"/>';
  const dot=(x,y,r,fill,stroke='none',width=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
  let stage,film,handler,paths,mask,pieces,foes,lines,focus=-1,showArea=false,showPath=false,pausedAt=0,hintTimer;
  const cx=c=>f2(padX+(c+.5)*tile), cy=r=>f2(padY+(stage.grid.length-r-.5)*tile);
  const point=p=>cx(p.x??p.col)+','+cy(p.y??p.row);
  const boardPos=(id)=>({col:id%stage.grid[0].length,row:Math.floor(id/stage.grid[0].length)});
  function popup(content){
    clearTimeout(hintTimer);hint.textContent=content;hint.hidden=false;
    hintTimer=setTimeout(()=>{hint.hidden=true;},3600);
  }
  function base(t,r,c){
    const k=t.tileKey.replace('tile_','');
    const device=stage.devices.some(p=>p.row===r&&p.col===c);
    const b=tile/2-2,wide=b*2;
    if(device)return box(-b,-b,wide,wide,'#2b4552',8,'#738993',1.5)+
      dot(0,0,26,'#1b3343','#91a4aa',2)+dot(0,0,21,'#344d56')+
      curve('M4 -17 L-11 2 H-2 L-5 17 L11 -4 H2 Z','#ffda82',1,'#ffda82');
    if(k==='forbidden')return box(-b,-b,wide,wide,'#1e3948',5)+dot(0,0,2.2,'#405964');
    if(k==='balloon_fbd')return box(-b,-b,wide,wide,'#234755',7,'#417785',2)+
      dot(0,-9,15,'#30697d','#9bdee5',2)+curve('M-7 5L-3 15H3L7 5','#9bdee5',2)+box(-6,14,12,7,'#9bdee5',2);
    if(k==='balloon')return box(-b,-b,wide,wide,'#668e99',7,'#9cdae3',2)+
      curve('M-14 2L0 -9L14 2 M-14 12L0 1L14 12','#baeff1',3);
    if(k==='flystart'||(k==='start'&&stage.sky))return box(-b+1,-b+1,wide-2,wide-2,'#613a55',7,'#ffb0c9',2.4)+
      curve('M-21 -3L0 -22L21 -3L0 -10Z','#ffb0c9',2,'#ffb0c9')+text(0,25,'空降',18,'#ffe7ef',700);
    if(k.startsWith('act56side_dream_')){
      const isHigh=t.buildableType==='RANGED';
      return box(-b,-b,wide,wide,'#554970',7,'#b7a6ed',1.8)+
        curve('M-4 -28 Q-12 -5 14 -10 A16 16 0 1 1 -4 -28','#ffe4a6',2,'#ffe4a6')+
        text(0,24,isHigh?'梦域台':'梦域路',15,'#f4e7ff',700);
    }
    if(k==='start'||k==='end'){
      const end=k==='end',fg=end?'#80c9ff':'#ff967e',bg=end?'#204e74':'#693c3c';
      const mirror=c>stage.grid[0].length/2;
      const rotation=end?(mirror?0:180):(mirror?180:0);
      let icon='<g transform="translate(0 -10) rotate('+rotation+')">'+curve('M-13 -11 L-3 0 L-13 11 M1 -11 L11 0 L1 11',fg,4.5)+'</g>';
      return box(-b+1,-b+1,wide-2,wide-2,bg,7,fg,2.4)+icon+text(0,25,end?'蓝门':'红门',18,fg,700);
    }
    if(t.buildableType==='RANGED'){
      return box(-b,-b+6,wide,wide-6,'#3d5d6d',7)+box(-b,-b,wide,wide-8,'#7695a3',7,'#9dbac3',1.6)+
        box(-b+7,-b+7,wide-14,wide-22,'#6e8b99',5,'#86a5b1',1)+
        curve('M-11 -2 L0 -11 L11 -2 M-11 8 L0 -1 L11 8','#9db9c3',3);
    }
    const empty=t.buildableType==='NONE';
    return box(-b,-b,wide,wide,empty?'#a49d86':'#ded4b6',6)+
        (empty?box(-b,-b,wide,wide,'url(#diagonal)',6):dot(-b+7,-b+7,1.6,'#bdb597')+dot(b-7,b-7,1.6,'#bdb597'));
  }
  function routeLines(){
    const unique=new Set(),res=[];
    for(const e of film.ctx.events){
      const d='M'+e.path.map(point).join(' L'),color=e.enemy.flying?'#a24193':'#845c2d';
      if(unique.has(d))continue;unique.add(d);
      const on=e.path.slice(1,-1).map((p,i)=>{
        const next=e.path[i+2];
        const deg=Math.atan2(cy(next.row)-cy(p.row),cx(next.col)-cx(p.col))*180/Math.PI;
        return group(cx(p.col),cy(p.row),'<g transform="rotate('+deg+')">'+curve('M-4 -6L3 0 -4 6',color,3)+'</g>');
      }).join('');
      res.push('<path d="'+d+'" stroke="'+color+'" stroke-width="2.4" stroke-dasharray="5 8" opacity=".72" fill="none"/>'+on);
    }
    return res.join('');
  }
  function build(movie,onSelect){
    film=movie;stage=movie.ctx.s;handler=onSelect;focus=-1;
    const W=stage.grid[0].length*tile+2*padX,H=stage.grid.length*tile+2*padY;
    root.setAttribute('viewBox','0 0 '+W+' '+H);
    root.style.aspectRatio=W+' / '+H;
    let out='<defs><pattern id="diagonal" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="#c7c4ab" stroke-width="3"/></pattern></defs>';
    for(let j=0;j<stage.grid[0].length;j++){
      out+=text(cx(j),26,String.fromCharCode(65+j),21,'#b7cbd4',600,'numeric');
    }
    for(let i=0;i<stage.grid.length;i++){
      const r=stage.grid.length-i-1;
      out+=text(20,cy(r)+7,i+1,21,'#b7cbd4',600,'numeric');
      for(let j=0;j<stage.grid[i].length;j++){
        const t=stage.tiles[stage.grid[i][j]];
        out+=group(cx(j),cy(r),base(t,r,j),'data-cell="'+label(stage,{row:r,col:j})+'"');
      }
    }
    out+='<g id="paths">'+routeLines()+'</g><g id="range-layer"></g><g id="players"></g><g id="mob-layer"></g><g id="links" pointer-events="none"></g>';
    root.innerHTML=out;
    paths=root.querySelector('#paths');mask=root.querySelector('#range-layer');pieces=root.querySelector('#players');
    foes=root.querySelector('#mob-layer');lines=root.querySelector('#links');
    paths.style.display=showPath?'':'none';
    clearTimeout(hintTimer);hint.hidden=true;
  }
  function setLayer(r,a,index){
    showPath=r;showArea=a;focus=index;paths.style.display=r?'':'none';
    const u=film.units[focus],s=stage;
    mask.innerHTML=!a||!u?'':Array.from(u.mask).map((value,id)=>{
      if(!value||id===u.loc)return '';
      const p=boardPos(id);
      return group(cx(p.col),cy(p.row),'<rect x="-39" y="-39" width="78" height="78" rx="6" fill="#129163" fill-opacity=".24" stroke="#34d594" stroke-width="3.5" stroke-dasharray="8 4"/>');
    }).join('');
  }
  function ally(u,state,t){
    if(state?.[4]==='retired'||!state&&(u.relay||u.maneuver)&&film.units.some(v=>v.loc===u.loc&&v.idx!==u.idx&&film.track.steps[v.idx].at<=t&&t<(v.retreatAt??Infinity)))return '';
    const hue=unitColors[u.idx%unitColors.length];
    const idx=u.idx+1, picked=u.idx===focus;
    const just=state&&t-film.track.steps[u.idx].at<1.3;
    const a=({E:0,W:180,N:-90,S:90})[u.facing];
    let body='';
    if(state&&state[0]<=0)return group(cx(u.col),cy(u.row),text(0,9,'×',36,'#cb4941',800));
    if(!state){
      if(u.idx!==film.track.steps.findIndex(p=>p.at>t+1e-5)&&!picked)return '';
      body='<rect x="-35" y="-36" width="70" height="70" rx="10" fill="#122a36" fill-opacity=".75" stroke="#c3f5df" stroke-dasharray="7 4" stroke-width="3"/>'+
        text(0,-1,idx,32,'#fff',700,'numeric')+text(0,22,'待放',17,'#c3f5df',500);
    }else{
      if(just||picked||state[4]==='buff')body+=box(-41,-42,82,82,'none',11,state[4]==='buff'?'#ffcf66':just?'#fff7c9':'#b2fae0',3);
      body+=box(-36,-37,72,68,hue,9,'#ebfff8',2).replace('<rect','<rect class="body"')+
        text(-12,-5,idx,32,'#fff',700,'numeric')+
        '<g transform="translate(14 -14) rotate('+a+')">'+curve('M-11 -3H0V-9L12 0L0 9V3H-11Z','white',1,'white')+'</g>'+
        text(0,20,u.name,u.name.length>3?15.5:19,'white',700)+
        box(-32,33,64,5,'#153841',2)+box(-32,33,64*state[0]/u.stats.hp,5,state[0]<.35*u.stats.hp?'#ff8e6f':'#91ecc1',2);
      if(state[1])body+=dot(-31,-32,12,'#1a2d38','#e1f5fb',1)+text(-31,-26,state[1],15,'#fff',700);
      if(state[4]==='buff')body+=box(-34,-62,68,22,'#ffce6a',5)+text(0,-45,'技能中',15,'#4c3017',700);
      if(state[3]>0)body+=box(-35,-35,70,35,'#463767',7,'#eddaff',1.5)+text(0,-12,'睡 '+Math.ceil(state[3])+'s',18,'#ffe4a6',700);
    }
    return group(cx(u.col),cy(u.row),'<title>'+xml(idx+' '+u.name+' '+u.cell+' '+directions[u.facing]+(state?' 生命 '+state[0]+'/'+u.stats.hp:' 待部署'))+'</title>'+body,
      'class="agent" data-agent="'+u.idx+'" aria-label="'+xml(u.name)+'"');
  }
  function enemy(e,k){
    const [id,c,r,hp,block]=e, entry=film.ctx.events[id-1],v=entry.enemy;
    const ratio=hp/v.maxHp;
    const major=v.maxHp>=4500,small=v.maxHp<=1100,rad=major?20:small?12:15.5;
    const glyph=v.soda?'汽':v.bomb?'包':v.flying?'飞':v.arts?'术':v.name.includes('拾荒')?'拾':v.radius>0?'投':v.def>=220?'盾':v.name.replace(/[“”「」]/g,'')[0];
    const skin=v.flying?'#813e85':major?'#984332':v.radius>0?'#963946':'#ac4636';
    let left=cx(c),top=cy(r);
    if(block>=0){
      const who=film.units[block],n=k.get(block)??0;k.set(block,n+1);
      const dy=-(r-who.row),dx=c-who.col;
      const norm=Math.hypot(dy,dx)||1;
      left=cx(who.col)+51*dx/norm+n*10;top=cy(who.row)+51*dy/norm-n*7;
    }
    const body=dot(1,3,rad+2,'#142d3c3d')+
      (major?box(-rad,-rad,2*rad,2*rad,skin,8,'#5b2b23',2):dot(0,0,rad,skin,'#632b25',2)).replace(/^<(\w+)/,'<$1 class="skin"')+
      (small&&!v.flying?dot(0,0,5.3,'#ffd1b6'):text(0,6,glyph,major?19:16,'#ffefe1',700))+
      (ratio<1?box(-rad,-rad-9,rad*2,5,'#5b2722',1.5)+box(-rad,-rad-9,rad*2*ratio,5,'#ff9268',1.5):'');
    return group(left,top,'<title>'+xml(v.name)+' · '+hp+' / '+v.maxHp+'</title>'+body,'class="enemy" data-foe="'+id+'"');
  }
  function render(t,frame){
    pausedAt=t;
    pieces.innerHTML=film.units.map((u,i)=>ally(u,frame.allies[i],t)).join('');
    const offsets=new Map();foes.innerHTML=frame.foes.map(e=>enemy(e,offsets)).join('');
    const fx=[];
    for(const [when,c,r,tc,tr,type] of film.track.hits){
      if(when>t+1e-6)break;
      if(t-when>.25)continue;
      const power=type==='skill',opacity=1-(t-when)/.25;
      const tone=type==='heal'?'#76e996':type==='enemy'?'#ec6849':power?'#fff7c2':'#daffff';
      const d='M'+cx(c)+' '+cy(r)+'L'+cx(tc)+' '+cy(tr);
      fx.push('<g opacity="'+f2(opacity)+'">'+curve(d,'#27485875',power?8:5)+curve(d,tone,power?4:2.5)+dot(cx(tc),cy(tr),power?13:9,'none',tone,3)+'</g>');
    }
    lines.innerHTML=fx.join('');
  }
  root.addEventListener('click',e=>{
    const a=e.target.closest('[data-agent]'),f=e.target.closest('[data-foe]');
    if(a)handler(+a.dataset.agent);
    else if(f){
      const id=+f.dataset.foe,frame=frameAt(film,pausedAt),v=film.ctx.events[id-1].enemy;
      const foe=frame.foes.find(e=>e[0]===id);
      if(foe)popup(v.name+' · 生命 '+foe[3]+' / '+v.maxHp+(foe[4]<0?'':'  ·  被'+film.units[foe[4]].name+'阻挡'));
    }
  });
  return {build,render,setLayer,popup,unitColors};
}
