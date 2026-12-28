import {esc,icon,cover,clock,colors,accent} from './atlas.js';
const $=id=>document.getElementById(id),root=$('portal'),query=$('query'),token=document.querySelector('meta[name=ark-local]').content;
const refOf=c=>({id:c.id,revision:c.revision});
const attrs=g=>'data-id="'+esc(g.id)+'" data-rev="'+g.revision+'"';
const savedTitle=g=>g.shelf.saved?'移出收藏':'加入收藏';
const star=(g,hero=false)=>'<button class="'+(hero?'icon':'mark')+(g.shelf.saved?' on':'')+'" data-cmd="save" aria-label="'+savedTitle(g)+'" title="'+savedTitle(g)+'" aria-pressed="'+g.shelf.saved+'" '+attrs(g)+'>'+icon('star')+'</button>';
const pill=(s,cl='')=>'<span class="pill '+cl+'">'+esc(s)+'</span>';
const msg=g=>g.playtest==='failed'?['实战失败','danger']:g.playtest==='passed'?['实战通过','verified']:g.stale?['版本待核','warn']:g.playtest==='inconclusive'?['反馈待确认','warn']:g.needsReview?['模拟有风险','warn']:['模拟待验',''];
const count=v=>'<span>'+v+'</span>';
const selected=new Set(),cache=new Map();
let page='home',serial=0,index=0,debounce,shelfEdit,offset=0,mode='absolute',watch=null,currentScope='priority';
let current=[],toastTimer=0,localData=null,workflow=null;
const scopeText={priority:'高难与首领',saved:'我的收藏',all:'全部存档',hidden:'已隐藏',mine:'个人攻略'};
async function api(name,args={},expectedProfile){
  const r=await fetch('/api/call',{method:'POST',headers:{'Content-Type':'application/json','X-Ark-Local':token},body:JSON.stringify({name,args,expectedProfile})});
  const v=await r.json();if(!r.ok||v.error)throw Error(v.error??'读取失败');return v;
}
function toast(s){
  $('notice').textContent=s;$('notice').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').hidden=true,3100);
}
const go=(g)=>g.canFollow?'#watch/'+g.id+'/'+g.revision+(page==='mine'?'/mine':''):g.canReplay?'/replay/'+g.id+'/'+g.revision:'/manage#guide/'+g.id+'/'+g.revision;
const badgeList=(g,n=4)=>{
  const first=['深海猎人','全地面','全狙击','忍宗','自忍','零模组','摆完挂机','平民无伤','换位','关卡装置','单核','单人','禁手动技能','低星队','零阻挡','同排'];
  const tags=first.filter(t=>g.kinds.includes(t));
  const labels=g.shelf.labels??[],limit=labels.length?Math.max(1,n-1):n;
  return '<div class="pills">'+tags.slice(0,limit).map(k=>pill(k)).join('')+
    labels.slice(0,1).map(k=>pill('# '+k,'personal')).join('')+'</div>';
};
const button=(label,action,cls='bordered',data='')=>'<button class="'+cls+'" data-cmd="'+action+'" '+data+'>'+label+'</button>';
const stepInfo=g=>g.evidence?(g.evidence.actions+' 步'+(g.evidence.counts?.devices?' · '+g.evidence.counts.devices+' 枚地雷':g.automated?' · 只部署':g.evidence.counts?.manual?' · 开技 '+g.evidence.counts.manual+' 次':'')):'文字记录';
function feature(g,total){
  const next='<div class="slide"><span class="num"><b>'+String(index+1).padStart(2,'0')+'</b> / '+String(total).padStart(2,'0')+'</span>'+button(icon('prev',17),'prev','icon','aria-label="上条精选"')+button(icon('next',17),'next','icon','aria-label="下条精选"')+'</div>';
  return '<section class="hero" style="--tone:'+colors[accent(g.stage)]+'"><div class="hero-copy">'+
    '<div class="mini">本期精选　/　'+esc(g.target.type)+'</div><div class="hero-code"><strong>'+esc(g.stage)+'</strong><span>'+esc(g.name)+'</span></div>'+
    '<h1>'+esc(g.title)+'</h1><p>'+esc(g.text||g.operators.join('、'))+'</p>'+
    '<div class="pills">'+pill(stepInfo(g),'verified')+pill(g.target.bosses?.[0]||g.target.title)+pill(g.total+' 个敌人')+pill(...msg(g))+'</div>'+
    '<div class="actions"><a class="solid" href="'+go(g)+'">'+icon('play',20)+(g.canFollow?'开始跟打':g.canReplay?'打开回放':'查看攻略')+'</a>'+(g.canFollow?'<a class="ghost" href="'+go(g)+'/prep">'+icon('steps',18)+'查看练度</a>':'')+star(g,true)+'</div></div>'+
    '<div class="hero-art">'+cover(g,{hero:true})+'</div><div class="hero-side">作战地形　/　站位示意</div>'+(total>1?next:'')+'</section>';
}
const titleOf=(g)=>g.title.replace(new RegExp('^'+g.stage.replace(/[^A-Za-z0-9-]/g,'')+' *[·|｜] *'),'').replace(/ · [a-f0-9]{6}$/,'');
const shortTitle=g=>titleOf(g)||g.title;
function card(g){
  const safe=go(g),tag=g.featured?'精选':g.kind==='guide'?'手记':g.target?.type==='高难首领'?'首领研究':g.target?.boss?'先例对照':g.target?.hard?'高难变体':'普通存档';
  const meta=g.evidence?g.n+' 人 · '+stepInfo(g):g.kind==='guide'?'攻略笔记':'未复核';
  return '<article class="guide-card" style="--tone:'+colors[accent(g.stage)]+'">'+
    '<a class="sleeve" href="'+safe+'" aria-label="'+esc(g.stage+' '+g.title)+'">'+cover(g)+'<span class="s-code">'+esc(g.stage)+'<small>'+esc(g.target?.bosses?.[0]??g.target?.title??g.name)+'</small></span>'+
    '<span class="s-kind">'+tag+'</span>'+(g.duration?'<span class="duration">▶　'+clock(g.duration)+'</span>':'')+'</a>'+
    star(g)+'<h3><a href="'+safe+'">'+esc(shortTitle(g))+'</a></h3><div class="desc">'+esc(meta)+'</div><div class="card-foot">'+badgeList(g,3)+'</div>'+
    '<div class="row-line card-acts"><button class="link" data-cmd="labels" '+attrs(g)+'>'+icon('tag',14)+'标签</button>'+(g.evidence?button('看依据','evidence','link',attrs(g)):'')+'<small class="'+msg(g)[1]+'">'+msg(g)[0]+'</small></div></article>';
}
function evidence(g){
  const d=document.createElement('dialog'),e=g.evidence,c=e.counts??{},p=g.policies;
  d.setAttribute('aria-labelledby','evidence-title');d.className='evidence-dialog';
  const pair=arr=>arr?.[1]?arr[0]+' / '+arr[1]:'未测';
  const row=(a,b)=>'<div class="row-line"><span>'+esc(a)+'</span><b>'+esc(b??'未测')+'</b></div>';
  const hit=e.firstDamage;
  const source=p?.source&&/^https:\/\/(www\.)?(bilibili\.com|youtube\.com)\//.test(p.source)?'<a rel="noopener noreferrer" target="_blank" href="'+esc(p.source)+'">同图 '+p.comparison+' 人先例 ↗</a>':'';
  const reason=g.reason??(g.featured?'符合当前选题，保留同一限制下的代表作。':'符合选题，同类方案已合并显示。');
  d.innerHTML='<div class="section-title"><h2 id="evidence-title">'+esc(g.stage)+' · 筛选依据</h2><button type="button" class="icon" aria-label="关闭依据">'+icon('close')+'</button></div>'+
    '<h3>'+esc(g.title)+'</h3><p>'+esc(reason)+' '+source+'</p>'+
    '<div class="pills">'+g.kinds.map(k=>pill(k)).join('')+'</div>'+
    row('编队含后备',g.n+' 人 · 后备 '+(g.bench?.length??0)+' 人')+row('部署位峰值',e.peak)+
    row('部署总数 / 撤退 / 再部署',(c.deployments??'—')+' / '+(c.retreats??'—')+' / '+(c.redeployments??'—'))+
    row('手动技能 / 装置',(c.manual??'—')+' / '+(c.devices??'—'))+row('最后部署后再操作',c.afterLast)+
    row('常规攻击次数',e.basics)+row('友方受伤事件',e.damageEvents)+row('规避事件',e.mitigations)+
    (hit?'<p>首次受伤　'+esc(hit.name)+' 被'+esc(hit.cause)+'命中，损失 '+esc(hit.loss)+' 点生命。</p>':'')+
    row('专项检查',pair(e.checks))+row('交叉检查',pair(e.grid))+(e.extra?row('额外扰动',pair([e.extra.held,e.extra.total])):'')+
    '<p>'+esc(msg(g)[0])+' · '+esc(g.ref.slice(0,8))+(g.freshness?.state==='revalidated'?' → '+esc(g.freshness.rev.slice(0,8))+' 复算一致':'')+'。测试组数只反映模型中的条件变化，不能换算为实战胜率。</p>'+
    '<a class="solid" href="'+go(g)+'">'+(g.canFollow?'开始跟打':'打开存档')+'</a>';
  document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.querySelector('.solid').onclick=()=>d.close();
  d.onclose=()=>d.remove();d.showModal();
}
function chips(list){
  return '<div class="tagbar" id="tags">'+list.map(([a,b])=>button(esc(b),'filter','chip '+((a?selected.has(a):!selected.size)?'sel':''),'data-value="'+esc(a)+'" aria-pressed="'+(a?selected.has(a):!selected.size)+'"')).join('')+'</div>';
}
const activeFilters=()=>query.value.trim()||selected.size;
const empty=(title,note,action=true)=>'<div class="empty"><h2>'+esc(title)+'</h2><p>'+esc(note)+'</p>'+(action?button('清空筛选','clear','solid'):'')+'</div>';
const listing=all=>'<div class="cards">'+all.map(card).join('')+'</div>';
function mountGallery(){
  const all=localData?.items??[],promos=all.filter(g=>g.featured&&!g.shelf.hidden);
  const words=query.value.trim().toLowerCase().split(/\s+/);
  const matched=all.filter(g=>{
    const search=[g.stage,g.name,g.title,...g.operators,...g.kinds,...g.shelf.labels,...(g.target?.bosses??[]),g.target?.topic,...g.original??[]].join(' ').toLowerCase();
    return words.every(w=>search.includes(w))&&[...selected].every(t=>t.startsWith('# ')?g.shelf.labels.includes(t.slice(2)):g.kinds.includes(t));
  });
  const discover=page==='home'&&!activeFilters(),more=page==='saved'?'':button('全部存档 '+icon('next',14),'catalog','link');
  const groups=['高难首领','首领战','绝境作战','少人','摆完挂机','忍宗','自忍','全狙击','深海猎人','零模组','全地面','换位','关卡装置'];
  const custom=[...new Set(all.flatMap(g=>g.shelf.labels))];
  index=promos.length?index%promos.length:0;
  let out=discover&&promos.length?feature(promos[index],promos.length):'';
  if(page!=='home'){
    out+='<div class="heading split"><div><h1>'+esc(scopeText[currentScope])+'</h1><p>点击标签叠加筛选，收藏保存在本机。</p></div><a class="link" href="#home">返回发现 '+icon('next',15)+'</a></div>';
  }
  for(const v of selected)if(!v.startsWith('# ')&&!groups.includes(v))groups.push(v);
  const allPills=[['','全部'],...groups.map(t=>[t,t]),...custom.map(t=>['# '+t,'# '+t])];
  out+='<div class="section-title"><h2>'+(page==='home'?'高难与首领':'选择攻略')+count(activeFilters()?matched.length+' 条匹配':'')+'</h2>'+more+'</div>'+chips(allPills);
  if(selected.size)out+='<div class="inline" style="margin:0 0 14px"><small>同时满足　'+[...selected].map(esc).join('　+　')+'</small>'+button('清空 ×','clear','link')+'</div>';
  const cards=[...matched];
  if(discover){
    // Separate pure challenge selections and supporting research. Always
    // preserve the fact that a prior exists for the ordinary Patriot map.
    const rows=cards.filter(o=>o.featured);
    const displayed=new Set(rows.map(o=>o.stageId));
    const references=['example-h84-duet','example-718-device'].map(id=>cards.find(o=>o.id===id)).filter(Boolean);
    for(const g of references.concat(cards))if(!displayed.has(g.stageId)&&g.evidence){
      displayed.add(g.stageId);rows.push(g);
    }
    const rest=cards.filter(o=>!rows.includes(o));
    if(rows.length)out+=listing(rows);
    if(!cards.length)out+=empty('暂时没有高难存档','可在高难选题中查看已适配关卡。',false);
    if(rest.length)out+='<div class="section-title"><h2>同关变体与对照'+count(rest.length+' 条')+'</h2><span class="subtle">保留研究，不计为纪录</span></div>'+listing(rest);
  }else if(cards.length)out+=listing(cards);
  else if(page==='saved'&&!activeFilters())out+=empty('还没有收藏','在封面点星标，攻略和自定义标签会留在这里。',false)+'<div class="actions"><a class="solid more" href="#home">去发现攻略</a></div>';
  else if(selected.has('自忍')&&page==='home')out+=empty('这批高难关还没有合格的自忍','需要同时满足全程无伤、无规避和最多一部署位。没有用普通关或仅无伤的队伍补位。');
  else out+=empty('没有符合条件的记录','可以取消部分标签或更换关键词。');
  if(localData.total>all.length)out+=button('加载更多','more','bordered more');
  root.innerHTML=out;
}
async function cards(scope,more=false){
  const run=++serial;
  if(!more){root.innerHTML='<div class="loading">核对关卡与流派…</div>';currentScope=scope}
  const data=await api('gallery',{scope,offset:more?current.length:0,limit:100});
  if(run!==serial)return;
  current=more?[...current,...data.items]:data.items;
  for(const c of current)cache.set(c.id+'@'+c.revision,c);
  localData={...data,items:current};$('version').textContent='国服快照　'+data.ref.slice(0,8);
  mountGallery();
}
async function goals(more=false){
  const run=++serial;
  if(!more){offset=0;current=[]}
  const args={query:query.value.trim(),offset,limit:24};
  if(mode==='absolute')Object.assign(args,{mode:'hard',bossOnly:true});
  if(mode==='boss')Object.assign(args,{hardOnly:true,bossOnly:true});
  if(mode==='new')Object.assign(args,{mode:'activity',hardOnly:true});
  if(mode==='story')Object.assign(args,{mode:'main',bossOnly:true});
  if(mode==='ready')args.adapted=true;
  const r=await api('challenge_targets',args);
  if(run!==serial)return;
  current=[...current,...r.items];offset=current.length;
  root.innerHTML='<div class="heading"><h1>高难选题</h1><p>从版本库的出怪记录识别首领。资料关可看地图、敌人和波次，只有已适配的关卡能推演。</p></div>'+
   '<div class="tagbar">'+[['absolute','绝境首领'],['boss','全部高难首领'],['new','活动高难'],['story','主线首领'],['ready','已适配'],['any','全部选题']].map(([a,b])=>button(b,'target','chip '+(a===mode?'sel':''),'data-value="'+a+'"')).join('')+'</div>'+
   '<div class="section-title"><h2>关卡列表'+count(r.total+' 条　·　'+r.adapted+' 条已适配')+'</h2></div>'+
   (current.length?'<div class="table">'+current.map(z=>'<div class="entry"><div class="num">'+esc(z.stage)+'</div><div><b>'+esc(z.bosses.join('、')||z.name)+'</b><div class="hint">'+esc(z.title+' · '+z.topic+' · '+z.waves+' 波')+(z.comparison?'　已有 '+z.comparison+' 人作品':'')+'</div></div><div class="right">'+
    (z.adapted?'<a class="solid" href="#plan/'+encodeURIComponent(z.stageId)+'">求解</a><a class="bordered" href="#stage/'+encodeURIComponent(z.stageId)+'">看攻略</a>':'<span class="pill">仅资料</span>')+'<a class="bordered" href="/manage#stage/'+encodeURIComponent(z.stageId)+'">关卡资料</a></div></div>').join('')+'</div>':empty('没有匹配的关卡','检查关卡编号或切换分区。'))+
    (current.length<r.total?button('加载更多','more-target','bordered more'):'');
}
async function rules(){
  const id=++serial,r=await api('styles');
  if(id!==serial)return;
  const set=r.items.concat(r.timingRules??[]);
  const order=['ninja','one_slot','relay','idle','after_setup','no_manual','no_devices','no_basics','skills_only','no_a_team','island','island_ninja','one_second','one_hit','no_rng'];
  const first=k=>order.includes(k)?order.indexOf(k):50;
  set.sort((a,b)=>first(a.id)-first(b.id));
  root.innerHTML='<div class="heading"><h1>流派规则</h1><p>攻略里的标签由操作轴或战斗事件核验。个人标签只用于查找。选择一条规则可查看对应的高难存档。</p></div>'+
    '<div class="block"><h3>什么样的解进精选</h3><p>先看高难和首领，再看同关人数、职业与整局限制。已有单人作品的 7-18，双人通关只作对照。相同限制合并后，才比较关键操作和容错。全程无伤需要检查自损、友伤和用免伤抵消的伤害，资料缺项不予认证。</p>'+
    '<p>定义参考 <a href="https://prts.wiki/w/明日方舟黑话·梗·成句/队伍搭配/自限型编队" target="_blank" rel="noopener">PRTS 自限型编队 ↗</a>。不同作者的挂机用法不完全一致，本库用严格条件。</p></div>'+
    '<div class="section-title"><h2>可核验的限制'+count(set.length+' 条')+'</h2></div><div class="category">'+set.map(t=>'<div class="block"><div class="row-line"><h3>'+esc(t.name)+'</h3>'+button('筛选 '+icon('arrow',15),'rule','link','data-value="'+esc(t.name)+'"')+'</div><p>'+esc(t.definition)+'</p></div>').join('')+'</div>';
}
async function changeCard(g,values){
  const x=await api('shelf_set',{...refOf(g),...values,index:g.shelf.index});
  g.shelf={index:x.index,saved:x.saved,hidden:x.hidden,labels:x.labels};cache.set(g.id+'@'+g.revision,g);
  if(watch)watch.favorite?.(g);
  else if(page==='saved'&&!g.shelf.saved)await cards('saved');
  else mountGallery();
  toast(g.shelf.saved?'已收藏到本机':'已移出收藏');
}
async function route(){
  const [key,id,rev,sub]=location.hash.slice(1).split('/');
  if(watch){watch.close();watch=null;}
  const hasQuery=key==='stage'||key==='tag';
  page=['home','boss','saved','rules','all','watch','mine','hidden','stage','tag','plan','crew','system'].includes(key)?key:'home';
  workflow?.close?.();workflow=null;
  const flow=['plan','crew','system'].includes(page);
  document.body.classList.toggle('flowing',flow);
  serial++;clearTimeout(debounce);selected.clear();index=0;
  if(!hasQuery&&page!=='watch')query.value='';
  if(page==='tag'){selected.add(decodeURIComponent(id));page='home';query.value=''}
  if(page==='stage'){query.value='';page='home'}
  document.body.classList.toggle('watching',page==='watch');
  for(const a of $('nav').children){
    if(a.hash==='#'+page||(page==='watch'&&a.hash==='#home'))a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  $('finder').hidden=page==='rules'||page==='watch'||flow;window.scrollTo(0,0);
  document.title=({home:'精选',boss:'高难选题',saved:'我的收藏',all:'全部存档',watch:'跟打',rules:'流派规则',mine:'我的攻略',hidden:'已隐藏',plan:'生成攻略',crew:'我的干员',system:'设置'})[page]+' · 作战档案';
  if(flow){
    const task=serial;root.innerHTML='<div class="loading">读取本机档案…</div>';
    const module=await import('./flow.js');
    if(task!==serial)return;
    const view=await module.mount(root,{page,id,api,toast,active:()=>task===serial,reset:()=>{cache.clear();localData=null;current=[]},route});
    if(task===serial)workflow=view;else view?.close?.();
    return;
  }
  if(page==='boss'){mode='absolute';return goals()}
  if(page==='rules')return rules();
  if(page==='watch'){
    const task=++serial;root.innerHTML='<div class="loading">正在读取画面提示…</div>';
    const module=await import('./practice.js');
    if(task!==serial)return;
    const selectedCard=cache.get(id+'@'+rev);
    const ui=await module.mount(root,{id,revision:Number(rev)||undefined,prep:sub==='prep',share:sub==='phone',returnTo:sub==='plan'?'plan':sub==='mine'?'mine':'home',api,toast,card:selectedCard,active:()=>task===serial,onSave:g=>changeCard(g,{saved:!g.shelf.saved})});
    if(task===serial)watch=ui;else ui?.close?.();
    return;
  }
  if(key==='stage'){
    const data=await api('gallery',{stage:decodeURIComponent(id)});
    if(!data.items.length){location.href='/manage#stage/'+id;return}
    query.value=data.items[0].stage;
    localData=data;current=data.items;currentScope='priority';current.forEach(c=>cache.set(c.id+'@'+c.revision,c));mountGallery();return;
  }
  return cards(page==='home'?'priority':page);
}
function fail(e){
  root.innerHTML=empty('暂时无法读取',e.message,false)+'<div class="actions"><button class="bordered more" data-cmd="reload">重新载入</button><a class="link" href="/manage#guides">管理攻略</a></div>';
}
$('searchicon').innerHTML=icon('search');
query.oninput=()=>{
  clearTimeout(debounce);debounce=setTimeout(()=>{index=0;if(page==='boss')goals().catch(fail);else if(['home','saved','all','mine','hidden'].includes(page)&&localData)mountGallery()},100);
};
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-cmd]');if(!b||b.disabled)return;
  const cmd=b.dataset.cmd,val=b.dataset.value,g=cache.get(b.dataset.id+'@'+b.dataset.rev);
  try{
    if(cmd==='reload')return await route();
    if(cmd==='catalog'){location.hash='all';return}
    if(cmd==='target'){mode=val;return await goals()}
    if(cmd==='more-target')return await goals(true);
    if(cmd==='more')return await cards(currentScope,true);
    if(cmd==='rule'){location.hash='tag/'+encodeURIComponent(val);return}
    if(cmd==='save'&&g){
      b.disabled=true;await changeCard(g,{saved:!g.shelf.saved});return;
    }
    if(cmd==='evidence'&&g?.evidence)return evidence(g);
    if(cmd==='labels'&&g){shelfEdit=g;$('tagInput').value=g.shelf.labels.join('　');$('shelfItem').textContent=g.stage+' · '+g.title;$('shelfDialog').showModal();return}
    if(cmd==='close-tag'){$('shelfDialog').close();return}
    if(cmd==='prev'||cmd==='next'){
      const n=localData.items.filter(c=>c.featured).length;
      index=(index+(cmd==='prev'?-1:1)+n)%n;mountGallery();return;
    }
    if(cmd==='clear'){selected.clear();query.value='';if(page==='boss')return await goals();if(location.hash.startsWith('#stage/')||location.hash.startsWith('#tag/')){location.hash='home';return}mountGallery();return}
    if(cmd==='filter'){
      if(!val)selected.clear();else if(selected.has(val))selected.delete(val);else selected.add(val);
      index=0;mountGallery();
    }
  }catch(err){toast(err.message)}finally{b.disabled=false}
});
$('shelfForm').onsubmit=async e=>{
  e.preventDefault();if(!shelfEdit)return;const labels=$('tagInput').value.trim().split(/[、,，\s]+/).filter(Boolean);
  try{await changeCard(shelfEdit,{labels,saved:true});$('shelfDialog').close()}catch(err){toast(err.message)}
};
window.addEventListener('hashchange',()=>route().catch(fail));
route().catch(fail);
