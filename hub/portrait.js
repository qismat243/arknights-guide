// Keep screenshots local. Mount only sheets intersecting the visible list.
import {esc as e} from './atlas.js';
export function portraits(account,signal){
  const all=account?.portraits??{},cache=new Map();
  const read=async index=>{
    if(!cache.has(index)){
      cache.set(index,fetch('/api/crew',{method:'POST',headers:{'content-type':'application/json','x-ark-local':document.querySelector('meta[name=ark-local]').content},
        body:JSON.stringify({action:'sheet',index,expectedProfile:account.profile?.id}),signal})
        .then(res=>res.ok?res.blob():null).then(blob=>blob&&!signal.aborted?URL.createObjectURL(blob):null).catch(()=>null));
    }
    return cache.get(index);
  };
  const observe=new IntersectionObserver(entries=>{
    for(const a of entries)if(a.isIntersecting){
      const img=a.target;observe.unobserve(img);
      read(Number(img.dataset.sheet)).then(url=>{if(url&&img.isConnected&&!signal.aborted)img.src=url});
    }
  },{rootMargin:'140px'});
  signal.addEventListener('abort',()=>{observe.disconnect();for(const p of cache.values())p.then(url=>{if(url)URL.revokeObjectURL(url)})},{once:true});
  return {
    image(id,cl='',fallback=''){
      const v=all[id];if(!v)return fallback;
      const [index,x,y,w,h]=v;
      return '<span class="portrait '+e(cl)+'" aria-hidden="true"><img alt="" decoding="async" data-sheet="'+index+'" style="left:'+(-100*x/w)+'%;top:'+(-100*y/h)+'%;width:'+(100/w)+'%;height:'+(100/h)+'%"></span>';
    },
    scan(el){for(const img of el.querySelectorAll('[data-sheet]:not([src])'))observe.observe(img)},
    release(el){for(const img of el.querySelectorAll('[data-sheet]'))observe.unobserve(img)}
  };
}
