// Original low-poly actors for an orthographic tactical board.
// Axes are right, away, up. Cache by pose, never by wall-clock time.
export function battleModels(ctx,data,X,Y,cellSize){
  const sat=x=>Math.max(0,Math.min(1,x)),PI=Math.PI,cos=Math.cos,sin=Math.sin;
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>scale(a,1/(Math.hypot(...a)||1));
  const shade=(hex,k)=>{
    const c=parseInt(hex.slice(1),16);
    return 'rgb('+[c>>16,c>>8&255,c&255].map(t=>Math.round(Math.min(255,Math.max(0,t*k+Math.max(0,k-1)*22)))).join(',')+')';
  };
  const cache=new Map(),MAX=280;
  const facing={E:0,S:-1,W:2,N:1};
  const uid=t=>[...String(t??'')].reduce((v,k)=>(v*17+k.codePointAt(0))%4093,5);
  const view=norm([0,-.91,.44]),light=norm([-.43,-.35,1]);
  function model(type,a,color,seed,turn,pose,stance){
    const key=[type,a,color,seed,turn,pose,stance].join(':');
    if(cache.has(key))return cache.get(key);
    const shell='#27313f',white='#e9f1f4',carbon='#151d27',steel='#7f98ac',gold='#ffce78';
    const team=a==='ally',chief=a==='chief';
    const skin=['#efbd99','#ffddbd','#c68a6c','#f3cab0'][seed%4];
    const hair=['#dcdce3','#535c72','#99675f','#25625f','#e0b077','#c0ccdb','#7a6285','#473c43'][seed%8];
    const accent=team?color:chief?'#f0904c':type==='civil'?'#82ddff':type==='shield'?'#efc180':'#fb846e';
    const armor=team?'#455365':chief?'#554349':type==='civil'?'#759cad':'#643941';
    const dark=team?'#152639':'#271e2a',hood=type==='caster'||type==='sniper';
    const sprite=document.createElement('canvas');sprite.width=224;sprite.height=208;
    const c=sprite.getContext('2d'),faces=[];
    const theta=turn*PI*.5,rot=v=>[v[0]*cos(theta)-v[1]*sin(theta),v[0]*sin(theta)+v[1]*cos(theta),v[2]];
    const screen=p=>[p[0],-.91*p[2]-.44*p[1]];
    function poly(points,mid,col,glow=0){
      const center=scale(points.reduce(add,[0,0,0]),1/points.length);
      let n=norm(cross(sub(points[1],points[0]),sub(points[2],points[0])));
      if(dot(n,sub(center,mid))<0)n=scale(n,-1);
      const angle=dot(n,view);if(angle<-.01)return;
      const k=glow?1.15:.64+.52*Math.max(0,dot(n,light))+.12*(1-angle);
      faces.push({p:points.map(screen),z:dot(center,view)+glow,fill:shade(col,k)});
    }
    function solid(rings,center,color,glow){
      const rr=rings.map(r=>r.map(rot)),mid=rot(center),n=rr[0].length;
      for(let i=1;i<rr.length;i++)for(let j=0;j<n;j++)poly([rr[i-1][j],rr[i-1][(j+1)%n],rr[i][(j+1)%n],rr[i][j]],mid,color,glow);
      for(const ring of [rr[0],rr.at(-1)])poly(ring,mid,color,glow);
    }
    function rod(p,q,w,col,u=w,sides=6,glow=0){
      const z=norm(sub(q,p)),x=norm(cross(z,Math.abs(z[2])>.89?[0,1,0]:[0,0,1])),y=cross(z,x);
      const ring=(v,r)=>Array.from({length:sides},(_,j)=>{const ang=PI*(2*j+1)/sides;
        return add(v,add(scale(x,r*cos(ang)),scale(y,r*sin(ang))))});
      solid([ring(p,w),ring(q,u)],scale(add(p,q),.5),col,glow);
    }
    function block(p,w,d,h,col,taper=1,glow=0){
      const ring=(z,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(p,[w*x*k/2,d*y*k/2,z]));
      solid([ring(-h/2,1),ring(h/2,taper)],p,col,glow);
    }
    function orb(p,w,d,h,col){
      const rings=[[-.96,.32],[-.53,.85],[.04,1],[.64,.81],[.98,.3]].map(([k,r])=>
        Array.from({length:8},(_,i)=>add(p,[w*r*cos(i*PI/4),d*r*sin(i*PI/4),h*k])));
      solid(rings,p,col,0);
    }
    function blade(p,q,width,col){
      const v=sub(q,p),z=norm(v),side=scale(norm(cross(z,[0,1,0])),width);
      rod(add(p,scale(z,-6)),add(p,scale(z,4)),2.4,carbon);
      rod(add(p,scale(side,-1.3)),add(p,scale(side,1.3)),1.8,gold);
      const m=add(p,scale(v,.68));
      rod(p,m,width,col,width*.94,4);rod(m,q,width*.94,white,.25,4);
      rod(add(p,scale(side,.61)),add(m,scale(side,.62)),.84,accent,.68,4,.35);
    }
    const cycle=PI*2*pose/12,walk=stance==='move'?sin(cycle):0,wind=stance==='attack'?sat(pose/4):0;
    const strike=stance==='attack'?sin(PI*sat((pose-3)/8)):0,hit=stance==='hit'?1:0;
    const height=stance==='move'?Math.abs(walk)*2:sin(cycle)*1.05;
    const bob=height+1.9*strike-1.6*hit;
    const tilt=(strike*6-2*wind-hit*3);
    const pair=[-1,1];
    if(type==='hound'){
      for(const i of pair)for(const j of pair){
        const gait=(i*j)*walk,h=[j*11,i*6,16+bob],k=[j*12+gait*6,i*7,10+Math.max(0,gait*4)],f=[j*14-gait*9,i*7,3+Math.max(0,gait*7)];
        rod(h,k,4.5,armor,3.5);rod(k,f,2.6,carbon,2);block(f,7,5,4,steel);
      }
      rod([-17,0,17+bob],[14,0,19+bob],8.3,shell,10);
      rod([-15,0,18+bob],[-28,1,28+bob-walk*4],3,steel,.8);
      block([4,0,23+bob],18,17,9,armor,.78);
      block([17+tilt,0,24+bob],17,15,14,steel,.8);
      block([24+tilt,0,19+bob],13,11,8,carbon,.85);
      for(let j of pair){
        rod([13,j*4,28+bob],[8,j*6,39+bob],4,carbon,.45,4);
        block([21+tilt,j*7,25+bob],8,2.5,3,accent,1,1);
        block([6,j*8,19+bob],8,2,9,accent);
      }
    }else if(type==='drone'){
      const lift=31+sin(cycle)*3;
      orb([0,0,lift],15,11,11,steel);
      block([7,0,lift],20,15,12,carbon,.73);
      block([17,0,lift],4,13,5,accent,1,1);
      for(const i of pair){
        const h=[i*19,i*10,lift+6],wing=[cos(cycle*2)*12,sin(cycle*2)*12,0];
        rod([0,0,lift],h,4,carbon,3);rod(h,add(h,[0,0,7]),6,armor,7);
        rod(add(h,add([0,0,9],wing)),add(h,sub([0,0,9],wing)),1.9,white);
      }
    }else if(type==='bug'){
      for(const j of pair)for(const i of [-1,0,1]){
        const a=[i*9,6*j,10],b=[i*15,j*14,11+walk*j*3],k=[i*17+walk*(i||1)*6,j*18,1];rod(a,b,2.3,armor);rod(b,k,2,shell,.7);
      }
      orb([0,0,13+bob],18,14,12,'#725778');
      for(let i of [-1,0,1])rod([i*8,0,19+bob],[i*9-5,0,31+bob-i*i*5],4,accent,.25,5,.25);
      for(const j of pair)block([16,j*5,14+bob],5,5,3,gold,1,.6);
    }else{
      const bulk=chief?1.19:type==='shield'||type==='TANK'?1.11:1;
      const body=pos=>[pos[0]+tilt,pos[1],pos[2]+bob];
      for(const j of pair){
        const h=body([0,j*6,25]),bend=sat(-j*walk),knee=[5+walk*5*j,j*6,14+5*bend],foot=[j*walk*11+(strike?j*4:0),j*6,3+bend*5];
        rod(h,knee,5.2,carbon,4.6);rod(knee,foot,4.7,steel,3.9,5);
        block(add(foot,[2,0,1]),13,9,7,carbon,.82);
        block(add(knee,[3,0,0]),6,8,5,team?armor:dark);
      }
      rod(body([0,0,20]),body([0,0,38]),12*bulk,armor,13*bulk,7);
      block(body([-9,0,29]),11,22,21,dark,.83);block(body([-14,0,32]),5,14,13,steel,.88);
      block(body([4,0,29]),15,23*bulk,16,team?'#b1c6ce':armor,.77);
      block(body([0,0,23]),21,24,5,carbon);block(body([10,0,23]),4,9,4,accent);
      for(const j of pair){
        rod(body([-7,j*6,36]),body([-14-strike*8,j*9,14+walk*j*3]),4,team?accent:dark,6,4);
        block(body([2,j*12*bulk,36]),15,10*bulk,10,team?white:steel,.78);
      }
      const head=body([1,0,51]);
      if(team){
        orb(head,14.5,15,15,hair);
        orb(add(head,[6,0,-2]),11,13.6,11,skin);
        for(const j of pair){
          block(add(head,[9,j*10.1,-2]),4,3,5,carbon);
          block(add(head,[11,j*9.6,-.9]),1.2,2,1.7,white,1,1);
          rod(add(head,[0,j*12.6,6]),add(head,[5,j*14,-10]),6.3,hair,1.3,5);
          rod(add(head,[-2,j*12.6,4]),add(head,[-3,j*14,-7]),4.4,carbon,4.2,5);
          block(add(head,[-3,j*16,1]),6,3,5,accent,.87,.7);
          if(seed%3!==2)rod(add(head,[-8,j*8,0]),add(head,[-14-walk*4,j*10,-18]),6,hair,.8);
        }
        for(let i=-2;i<=2;i++)rod(add(head,[7,5*i,10]),add(head,[16-Math.abs(i)*2.2,i*5+1,2+sin(i*3+seed)*3]),5.6,hair,1.3,5);
        block(add(head,[-1,0,11]),20,22,8,dark,.82);
        block(add(head,[10,0,9]),14,26,2.5,armor);
        block(add(head,[9,0,12]),3,12,4,accent,1,.45);
        if(seed%3===1)rod(add(head,[-6,-9,7]),add(head,[-12,-12,22]),1.2,steel,.8);
      }else{
        orb(head,14,14,14,hood?dark:steel);
        block(add(head,[6,0,-1]),18,28,16,carbon,.9);
        block(add(head,[14,0,0]),4,23,4,accent,1,1.5);
        for(const j of pair){
          block(add(head,[9,j*13.4,.2]),13,2,4,accent,1,1.5);
          block(add(head,[2,j*13,-4]),9,4,9,armor);
        }
        if(chief){
          block(add(head,[-4,0,14]),16,16,7,armor,.7);
          for(const j of pair)rod(add(head,[-4,9*j,7]),add(head,[-12,14*j,23]),4,gold,.6,5);
        }else if(hood)rod(add(head,[-6,0,6]),add(head,[-13,0,13]),10,armor,3.2);
      }
      rod(body([1,0,37]),body([1,0,42]),14,accent,13,7);
      rod(body([-8,4,41]),body([-23-strike*7,4,36+walk*5]),3.4,accent,2.3,4);
      const healer=type==='MEDIC',bolt=['sniper','SNIPER'].includes(type),caster=['CASTER','SUPPORT','caster'].includes(type)||healer;
      const shield=type==='shield'||type==='TANK'||chief;
      for(const j of pair){
        const shoulder=body([2,j*13,35]),elbow=body([3+strike*7-walk*4*j,j*15,24+8*strike]);
        const hand=body([bolt?13+j*7:12+8*strike-walk*3*j,j*(bolt?4:12),bolt?29+4*wind:26+6*strike]);
        rod(shoulder,elbow,5.1,dark,4.2);rod(elbow,hand,4.7,steel,3.9);block(hand,7,7,7,carbon);
        if(j===1&&shield){
          const guard=add(hand,[6,0,2]);
          block(guard,7,24,38,carbon,.95);block(add(guard,[4,0,1]),3,20,34,armor);
          block(add(guard,[6,0,-2]),2,5,27,accent);block(add(guard,[6,0,5]),2,16,4,white);
        }
        if(j!==-1||type==='civil')continue;
        if(bolt){
          const grip=body([7-strike*5,-5,31+wind*4]),tip=add(grip,[34,0,-5+wind*6]);
          rod(add(grip,[-13,0,3]),tip,3.9,carbon,2.5,5);
          block(grip,20,7,10,steel,.8);
          block(add(grip,[3,0,-6]),5,5,10,dark);
          block(add(grip,[3,0,6]),10,5,4,accent,1,.7);block(tip,6,6,6,carbon);
          if(seed%2===0)rod(add(grip,[17,-14,0]),add(grip,[17,14,0]),1.8,accent);
          if(strike>.75)orb(add(tip,[5,0,0]),5,4,5,gold);
        }else if(caster){
          const tip=add(hand,[7+15*strike,0,24-10*strike]);
          rod(add(hand,[-4,0,-16]),tip,2.4,white);orb(tip,5,5,6,healer?'#7cffb7':'#b894fe');
          if(healer){block(add(tip,[0,-4,0]),16,3,5,white);block(add(tip,[0,-4,0]),5,3,16,white)}
          else for(const i of pair)rod(add(tip,[0,0,-8]),add(tip,[i*8,0,6]),2.1,accent);
        }else{
          const swing=1.02+.62*wind-1.9*strike;
          const end=add(hand,[31*cos(swing),0,31*sin(swing)]);
          if(type==='SPECIAL'||chief){
            rod(add(hand,[-11,0,-14]),end,2,steel);
            const dir=norm(sub(end,hand));blade(end,add(end,scale(dir,12)),4.5,white);
          }else blade(hand,end,chief||type==='WARRIOR'?7.8:4.1,steel);
        }
      }
    }
    c.translate(100,166);c.scale(1.87,1.87);c.lineJoin='round';
    faces.sort((a,b)=>a.z-b.z);
    for(const {p,fill}of faces){
      c.beginPath();for(let i=0;i<p.length;i++)i?c.lineTo(...p[i]):c.moveTo(...p[i]);c.closePath();
      c.fillStyle=fill;c.strokeStyle=fill;c.lineWidth=.65;c.fill();c.stroke();
    }
    if(cache.size>MAX)cache.delete(cache.keys().next().value);
    cache.set(key,sprite);
    return sprite;
  }
  function identity(tag,description){
    if(tag==='civil')return tag;
    if(/犬|狼|dog|hound/.test(tag+description))return 'hound';
    if(/无人机|飞行|drone/.test(tag+description))return 'drone';
    if(/源石虫|虫群|slime/.test(tag+description))return 'bug';
    if(/盾|重装|shield/.test(tag+description))return 'shield';
    if(/射手|投掷|狙击|弓手|弩手|炮手|sniper|rageth/.test(tag+description))return 'sniper';
    if(/术师|法师|caster/.test(tag+description))return 'caster';
    return 'foot';
  }
  const enemyHits=new Set(['enemy','hit',2,3,'flame']);
  const hits=[...(data.hits??[])].sort((a,b)=>a[0]-b[0]);
  let now=0,events=[],previous=new Map();
  function begin(t,prev){
    now=t;
    let l=0,h=hits.length;while(l<h){const m=(l+h)>>1;if(hits[m][0]<t-.35)l=m+1;else h=m}
    events=[];while(l<hits.length&&hits[l][0]<=t+.42)events.push(hits[l++]);
    previous=new Map((prev?.[4]??[]).map(u=>[u[0],u]));if(prev?.[3])previous.set('boss',[0,'',...prev[3]]);
  }
  function pose(x,y,role,key,direction,kind,color,seed,moving){
    const ours=role==='ally',boss=role==='chief';
    const hit=events.find(([at,sx,sy,tx,ty,k])=>enemyHits.has(k)!==ours&&Math.hypot(x-sx,y-sy)<(ours?.08:.54));
    const impact=events.some(([at,sx,sy,tx,ty,k])=>k!=='heal'&&enemyHits.has(k)===ours&&at<=now&&at>now-.11&&Math.hypot(tx-x,ty-y)<.42);
    const prev=previous.get(key),dx=prev?x-prev[2]:0,dy=prev?y-prev[3]:0;
    const displacement=Math.abs(dx)+Math.abs(dy)>.002;
    let turn=direction,anim=moving||displacement?'move':'idle';
    let n=Math.floor((now*(anim==='move'?17:4)+seed)%12);
    function aim(x,y,fallback){if(Math.abs(x)+Math.abs(y)<.04)return fallback;return Math.abs(x)>=Math.abs(y)?x<0?2:0:y<0?1:-1}
    if(displacement&&!ours)turn=aim(dx,dy,turn);
    if(hit){
      n=Math.min(11,Math.floor(12*sat((now-hit[0]+.4)/.62)));
      anim='attack';turn=aim(hit[3]-x,hit[4]-y,turn);
    }else if(impact)anim='hit';
    if(anim==='idle'&&kind!=='drone')n=Math.floor(n/3)*3;
    // A three-quarter angle preserves weapon silhouettes in vertical lanes.
    const yaw=turn===2?2.26:turn===1?.64:turn===-1?-1.34:-.26;
    const sprite=model(kind,role,color,ours?seed:0,yaw,n,anim);
    const factor=(boss?1.52:ours?1.20:kind==='hound'||kind==='bug'?1.22:kind==='civil'?.87:1.05)*cellSize/106;
    return {sprite,impact,factor,hit,anim};
  }
  function shadeFloor(c,x,y,w,h,color){
    c.beginPath();c.ellipse(x,y,w,h,0,0,PI*2);c.fillStyle=color;c.fill();
  }
  function draw({key,x,y,role,type,seed=0,turn=2,color='#f9907b',moving=false,arrival=5,active=false,dead=false,overlap=0,shiftX=0}){
    const c=ctx,boss=role==='chief',ours=role==='ally';
    const {sprite,impact,factor,anim}=pose(x,y,role,key,turn,type,color,seed,moving);
    const p=sat(arrival/.33),sx=X(x)+shiftX,sy=Y(y)+(ours?30:boss?37:23)-overlap;
    const scale=factor/1.87;
    c.save();
    c.translate(sx,sy);
    shadeFloor(c,3,0,30*factor,10*factor,'#050a10a6');
    if(dead){c.globalAlpha=.48;c.scale(1,.5)}
    if(active||ours&&p<1){
      const glow=active?'#7dffdb':'#acffef',r=active?38+2*sin(now*6):37+(1-p)*14;
      c.beginPath();c.ellipse(0,-1,r,r*.36,0,0,2*PI);c.strokeStyle=glow;c.lineWidth=2.8;c.stroke();
      for(let i=0;i<7;i++){
        const z=(now*1.1+i*.17)%1,px=cos(i*1.7)*32;
        c.fillStyle=glow;c.globalAlpha=.68*(1-z);c.fillRect(px,-57*z,3,10);
      }
      c.globalAlpha=1;
    }
    if(ours&&p<1){c.translate(0,-36*(1-p)**2);c.globalAlpha=.36+.64*p}
    if(impact&&type!=='civil')c.filter='brightness(1.7)';
    c.drawImage(sprite,-100*scale,-166*scale,224*scale,208*scale);c.filter='none';
    if(impact){
      c.strokeStyle='#fff2cc';c.lineWidth=2;c.beginPath();c.moveTo(-9,-24);c.lineTo(10,-43);c.moveTo(-8,-38);c.lineTo(10,-29);c.stroke();
    }
    if(anim==='attack'&&['foot','WARRIOR','SPECIAL','PIONEER','TANK','shield','boss'].includes(type)){
      c.beginPath();c.arc(0,-26,32*factor,turn===2?PI*.7:-1.1,turn===2?PI*1.48:1.0);
      c.strokeStyle=ours?color:'#eba37c';c.lineWidth=3.2;c.globalAlpha=.85;c.stroke();
    }
    c.restore();
  }
  function enemy(u,info){
    const type=identity(u.kind,info?.name??'');
    draw({key:u.id,x:u.x,y:u.y,type,role:'enemy',moving:u.moving,seed:uid(u.id),turn:u.x>data.grid[0].length/2?2:0,shiftX:u.shiftX??0});
  }
  function unit(u,x,y,color,active){
    draw({key:u.name,x,y,type:u.job??'WARRIOR',role:'ally',color,seed:uid(u.operatorId??u.name),turn:facing[u.facing]??0,arrival:now-u.at,active});
  }
  function chief(head){
    const [x,y,,,phase]=head;
    draw({key:'boss',x,y,type:'boss',role:'chief',turn:2,dead:phase==='重生中'||phase==='重生'});
  }
  function actionEffects(){
    const c=ctx;
    for(const a of data.actions){
      const dt=now-a.at;if(dt<0||dt>1.2||!a.cell)continue;
      const x=X(a.cell.charCodeAt(0)-65),y=Y(+a.cell.slice(1)-1);
      const trigger=['skill','stop'].includes(a.action),retreat=a.action==='retreat';
      const col=trigger?'#ffce6d':retreat?'#a4c2f0':'#77f3cf',k=sat(dt/.86);
      c.save();c.globalAlpha=1-k;
      if(trigger){
        c.strokeStyle=col;c.lineWidth=4;c.beginPath();c.arc(x,y-10,25+60*k,0,2*PI);c.stroke();
      }
      for(let i=0;i<11;i++){
        const angle=2*PI*i/11,r=19+(i%4)*7+k*16;
        c.fillStyle=col;c.fillRect(x+cos(angle)*r,y+sin(angle)*r*.48+(retreat?-65*k:trigger?-45*k:-76*(1-k)),3,23*(1-k)+6);
      }
      c.restore();
    }
  }
  return {begin,unit,enemy,chief,actionEffects};
}
