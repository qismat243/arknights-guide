// Original tactical glyphs. All motion uses battle time, including seeking.
export function tacticalGlyphs(c,X,Y,box,circle,stroke,say){
  function poly(points,color,edge,width=2){
    c.beginPath();for(const [i,p]of points.entries())i?c.lineTo(...p):c.moveTo(...p);
    c.closePath();c.fillStyle=color;c.fill();
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
  }
  function enemy(kind,desc,t,serial,moving=true){
    const dog=kind==='dog'||kind==='hound'||/犬|狼/.test(desc);
    const shield=kind==='shield'||/盾|重装/.test(desc);
    const wing=kind==='drone'||/飞机|无人机|飞行|飞兵|浮空/.test(desc);
    const shot=kind==='sniper'||/狙击|投掷|射手|弩手|炮手/.test(desc);
    const caster=kind==='caster'||/术师|法师|术士/.test(desc);
    const elite=kind==='leader'||/组长|队长|狂暴/.test(desc);
    const insect=/源石虫|虫群|爬行/.test(desc);
    const civil=kind==='civil';
    const col=civil?'#b5ebff':shield?'#ffd294':shot||caster?'#ebbcff':elite?'#ffb077':'#ff9389';
    const edge='#0b141d',fill=civil?'#294859':shield?'#644532':shot||caster?'#503560':'#67353e';
    const step=moving?Math.sin(t*(dog?18:11)+serial*3):0;
    c.save();c.fillStyle='#071219a3';c.beginPath();c.ellipse(0,22,28,9,0,0,Math.PI*2);c.fill();
    c.translate(0,-2-Math.abs(step)*2.5);
    if(dog){
      for(const k of [-1,1])stroke([[k*11,5],[k*12+step*6,18],[k*12+step*6-6,18]],col,5);
      poly([[-28,-6],[-20,-23],[-12,-11],[8,-12],[26,-20],[17,0],[14,9],[-12,9],[-15,2],[-30,0]],fill,col,3);
      stroke([[-24,-7],[-18,-8]],'#fff3cb',3);
    }else if(insect){
      for(const k of [-1,1])for(const i of [-1,0,1])stroke([[i*11,k*6],[i*13+step*3,k*16],[i*14-4,k*18]],col,3);
      poly([[-25,2],[-14,-12],[6,-15],[22,0],[11,14],[-10,12]],fill,col,3);
      poly([[-6,-6],[6,-7],[11,1],[0,7]],col);circle(-17,0,3,'#ffe4ad');
    }else if(wing){
      c.translate(0,-7+Math.sin(t*6+serial)*3);
      stroke([[-25,-5],[25,-5]],col,4);
      for(const k of [-18,18]){circle(k,-7,10,fill,col);stroke([[k-12,-16],[k+12,-16]],col,3)}
      poly([[-15,0],[0,-12],[15,0],[5,12],[-5,12]],fill,col,3);circle(0,0,4,col);
    }else{
      for(const k of [-1,1])stroke([[k*7,5],[k*8+step*k*5,19]],col,6);
      poly([[-14,-9],[11,-10],[18,10],[5,15],[-16,11]],fill,col,2.5);
      circle(-3,-16,13,fill,col,3);stroke([[-13,-17],[3,-17]],edge,7);stroke([[-11,-17],[-3,-17]],col,3);
      if(civil){stroke([[-6,0],[6,0]],'#effaff',3);stroke([[0,-6],[0,6]],'#effaff',3)}
      else if(shield){
        poly([[-25,-9],[0,-8],[0,16],[-11,23],[-25,14]],'#402a26',col,3);
        stroke([[-21,3],[-14,9],[-5,1]],col,3);
      }else if(caster){stroke([[21,-11],[19,20]],col,4);poly([[21,-24],[28,-16],[21,-8],[14,-16]],col)}
      else if(shot){stroke([[-30,0],[8,3],[18,-3]],edge,9);stroke([[-30,-1],[5,3],[18,-3]],col,4);circle(-13,1,5,fill,col)}
      else{stroke([[12,4],[24,-13]],col,5);stroke([[9,-3],[19,4]],col,3)}
      if(elite)poly([[-10,-31],[0,-39],[10,-31],[0,-34]],col);
    }
    c.restore();
  }
  function unit(x,y,u,t,accent,active,casting){
    c.save();c.translate(x,y);const kind=u.job??'';
    if(casting){circle(0,0,47+2*Math.sin(t*6),'#82ffe518','#9bffe3',3)}
    c.translate(0,active?Math.sin(t*4+x)*1.6:0);
    const edge='#102531',fill='#375869';
    poly([[-23,-9],[-11,-17],[0,-10],[11,-17],[23,-9],[16,14],[7,19],[-7,19],[-16,14]],fill,accent,3);
    circle(0,-21,14,edge,accent,3);stroke([[-9,-22],[7,-22]],'#d5fff4',4);
    if(kind==='MEDIC'){stroke([[-8,2],[8,2]],accent,5);stroke([[0,-6],[0,10]],accent,5)}
    else if(kind==='SNIPER'){stroke([[-31,3],[19,-1],[30,-16]],accent,5);circle(8,-4,5,edge,accent,2)}
    else if(kind==='CASTER'||kind==='SUPPORT'){stroke([[21,-10],[22,17]],accent,4);poly([[21,-23],[30,-15],[21,-7],[12,-15]],accent)}
    else if(kind==='TANK'){poly([[-23,-9],[5,-4],[5,11],[-8,21],[-23,9]],edge,accent,3)}
    else{stroke([[7,10],[27,-17]],accent,5);stroke([[8,0],[18,8]],accent,4)}
    c.restore();
  }
  function pulse(hits,t){
    if(!hits?.length)return;
    let left=0,right=hits.length;
    while(left<right){const m=(left+right)>>1;if(hits[m][0]<t-.24)left=m+1;else right=m}
    for(let k=left;k<hits.length&&hits[k][0]<=t+.23;k++){
      const [at,x,y,a,b,kind]=hits[k],p=(t-at+.23)/.23;
      const col=kind==='heal'?'#96ffd7':['hit','enemy',2,3,'flame'].includes(kind)?'#ff816c':[4,'skill'].includes(kind)?'#ffda84':'#bbebff';
      const x1=X(x),x2=X(a),y1=Y(y),y2=Y(b);
      c.save();
      if(p<=1){
        const u=Math.max(0,p-.28);
        c.globalAlpha=.58;
        stroke([[x1+(x2-x1)*u,y1+(y2-y1)*u],[x1+(x2-x1)*p,y1+(y2-y1)*p]],col,kind===4?5:3.7);
        c.globalAlpha=1;circle(x1+(x2-x1)*p,y1+(y2-y1)*p,6,'#fcffff',col,3);
      }else{
        c.globalAlpha=Math.max(0,2-p);
        circle(x2,y2,9+21*(p-1),null,col,4);
        for(let j=0;j<5;j++){
          const angle=j*Math.PI*.4+at%2,dx=Math.cos(angle),dy=Math.sin(angle);
          stroke([[x2+dx*17,y2+dy*17],[x2+dx*34,y2+dy*34]],col,3);
        }
      }
      c.restore();
    }
  }
  return {enemy,unit,pulse};
}
