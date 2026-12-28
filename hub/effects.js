// Original tactical glyphs. All motion uses battle time, including seeking.
export function tacticalGlyphs(c,X,Y,box,circle,stroke,say){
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
  return {pulse};
}
