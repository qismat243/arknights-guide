import {esc,icon} from './atlas.js';
const normalize=t=>String(t??'').normalize('NFKC').replace(/[‐–—－]/g,'-').trim().toLowerCase();
const path=s=>'#stage/'+encodeURIComponent(s.id);
const searchable=(group,chapter,s)=>[group.title,chapter.title,s.code,s.name,s.level,...s.bosses].join(' ');
function filtered(data,q,mode){
  const words=normalize(q).split(/\s+/).filter(Boolean);
  const exact=w=>/^[a-z]*\d*-(?:[a-z]+-)?\d+$/i.test(w);
  let count=0,stages=0;
  const sections=[];
  for(const section of data.sections){
    if(mode&&section.id!==mode)continue;
    let n=0,subtotal=0;const groups=[];
    for(const chapter of section.groups){
      const selected=[];
      for(const entry of chapter.stages){
        const key=normalize(searchable(section,chapter,entry));
        const plans=entry.plans.filter(p=>{
          const title=normalize([key,p.title,...p.operators,...p.tags].join(' '));
          return words.every(w=>exact(w)?normalize(entry.code)===w:title.includes(w));
        });
        if(!plans.length)continue;
        selected.push({...entry,plans,allCount:entry.plans.length});count+=plans.length;stages++;n++;subtotal+=plans.length;
      }
      if(selected.length)groups.push({...chapter,stages:selected});
    }
    if(n)sections.push({...section,groups,stages:n,count:subtotal});
  }
  return {sections,stages,count};
}
function stageRow(s,chapter,focus){
  const label=[s.code,s.name,s.level,chapter].filter(Boolean).join(' ');
  const matchCount=s.allCount>s.plans.length?s.plans.length+' / '+s.allCount:s.plans.length;
  const secondary=[chapter,...s.bosses.filter(x=>!s.name.includes(x))].filter(Boolean).join('　');
  return '<a class="dir-row" aria-label="'+esc(label)+' '+(s.allCount>s.plans.length?'匹配 '+s.plans.length+' 套，共 ':'')+s.allCount+' 套攻略" href="'+path(s)+'"'+(focus===s.id?' data-highlight':'')+'>'+
    '<strong>'+esc(s.code||s.name)+'</strong><span class="dir-stage">'+
    '<span>'+esc(s.name||s.code)+(s.level?'<em>'+esc(s.level)+'</em>':'')+'</span>'+
    (secondary?'<span class="dir-sub">'+esc(secondary)+'</span>':'')+'</span>'+
    '<span class="dir-n"'+(s.allCount>s.plans.length?' title="匹配数 / 本关总数"':'')+'>'+matchCount+' 套</span>'+icon('next',16)+'</a>';
}
function sectionRows(s,focus){
  const chaptered=s.id==='main'||s.groups.some(g=>g.stages.length>1)&&s.groups.length>1;
  const parts=s.groups.map(g=>{
    const name=g.title!==s.title?g.title:'';
    return (chaptered&&name?'<h3>'+esc(name)+'</h3>':'')+
      g.stages.map(t=>stageRow(t,chaptered?'':name,focus)).join('');
  }).join('');
  return '<section class="dir-section"><h2>'+esc(s.title)+'<span>'+s.stages+' 关</span></h2><div class="dir-list">'+parts+'</div></section>';
}

export function drawDirectory(root,data,state,query,focus){
  const result=filtered(data,query,state.mode);
  const menu='<select aria-label="攻略分类" id="dir-group"><option value="">全部分类</option>'+
    data.sections.map(o=>'<option value="'+esc(o.id)+'" '+(o.id===state.mode?'selected':'')+'>'+esc(o.title)+'</option>').join('')+'</select>';
  const actions='<div class="dir-controls">'+menu+'<span role="status">'+result.stages+' 关　'+result.count+' 套攻略</span>'+
    (query||state.mode?'<button data-cmd="clear-directory" class="link">重置</button>':'')+'</div>';
  const empty='<section class="empty"><h2>'+(data.count?'没有匹配的攻略':'还没有攻略')+'</h2><a class="solid" href="#plan">去生成攻略</a></section>';
  root.innerHTML='<div class="directory">'+actions+(result.count?result.sections.map(s=>sectionRows(s,focus)).join(''):empty)+'</div>';
  const list=new Map();
  for(const section of result.sections)for(const group of section.groups)for(const stage of group.stages)list.set(stage.id,{stage,chapter:group.title,section:section.title});
  return list;
}
export function stageHeading(item,plans){
  const first=plans[0],name=item?.stage?.name??first?.name??'',code=item?.stage?.code??first?.stage??'';
  const level=item?.stage?.level??'',mode=item?.section??first?.target?.title??'',chapter=item?.chapter??first?.target?.topic??'';
  const trail=[mode,chapter].filter((s,i,v)=>s&&v.indexOf(s)===i).map(s=>'<span>'+icon('next',14)+esc(s)+'</span>').join('');
  return '<div class="dir-trail"><a href="#directory">'+icon('back',17)+' 返回目录</a>'+trail+'</div>'+
    '<div class="dir-heading"><h2>'+esc(code)+'<span>'+esc([name,level].filter(Boolean).join(' · '))+'</span></h2>'+
    (first?.stageId?'<a class="bordered" href="#plan/'+encodeURIComponent(first.stageId)+'/new">'+icon('plus',16)+' 计算新方案</a>':'')+'</div>';
}
