import {esc,icon,cover,clock,colors,accent} from './atlas.js';
import {drawDirectory,stageHeading} from './directory.js';
import {portraits} from './portrait.js';
import {shell,player} from './shell.js';
const $=id=>document.getElementById(id),root=$('portal'),query=$('query'),token=document.querySelector('meta[name=ark-local]').content;
const refOf=c=>({id:c.id,revision:c.revision});
const attrs=g=>'data-id="'+esc(g.id)+'" data-rev="'+g.revision+'"';
const savedTitle=g=>g.shelf.saved?'移出收藏':'加入收藏';
const star=(g,hero=false)=>'<button class="'+(hero?'icon':'mark')+(g.shelf.saved?' on':'')+'" data-cmd="save" aria-label="'+savedTitle(g)+'" title="'+savedTitle(g)+'" aria-pressed="'+g.shelf.saved+'" '+attrs(g)+'>'+icon('star')+'</button>';
const pill=(s,cl='')=>'<span class="pill '+cl+'">'+esc(s)+'</span>';
const msg=g=>g.provisional?['未计入全部机制','warn']:g.playtest==='failed'?['实战失败','danger']:g.playtest==='passed'?['实战通过','verified']:g.stale?['版本待核','warn']:g.playtest==='inconclusive'?['反馈待确认','warn']:g.usesEstimates?['含估算','warn']:g.skillGrid?.enabled?.[0]>0&&g.skillGrid.enabled[0]===g.skillGrid.enabled[1]&&g.controlOnly?['实战待验','warn']:g.needsReview?['模拟有风险','warn']:['模拟待验',''];
const count=v=>'<span>'+v+'</span>';
const selected=new Set(),cache=new Map();
let page='home',serial=0,debounce,shelfEdit,offset=0,mode='absolute',watch=null,currentScope='priority';
let current=[],toastTimer=0,localData=null,workflow=null,media=null,faces=null;
const scopeText={stage:'本关攻略',featured:'精选攻略',priority:'高难与首领',saved:'我的收藏',all:'全部存档',hidden:'已隐藏',mine:'个人攻略'};
function clearData(){resetDirectory();cache.clear();localData=null;current=[];selected.clear();query.value='';shelfEdit=null}
const app=shell({toast,switchTo:async d=>{
  clearData();
  toast(d.active?'已切换账号':'已切换为访客');
  if(page==='watch'||location.hash.startsWith('#crew/'))location.hash='crew';
  else await route();
}});
async function api(name,args={},expectedProfile){
  if(expectedProfile===undefined&&['shelf_set','guide_directory','gallery','rehearsal','guide_read','plan_check','plan_solve'].includes(name))expectedProfile=app.id();
  const r=await fetch('/api/call',{method:'POST',headers:{'Content-Type':'application/json','X-Ark-Local':token},body:JSON.stringify({name,args,expectedProfile})});
  const v=await r.json();if(!r.ok||v.error)throw Error(v.error??'读取失败');return v;
}
function toast(s){
  $('notice').textContent=s;$('notice').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').hidden=true,3100);
}
const go=(g)=>g.canFollow?'#watch/'+g.id+'/'+g.revision+(page==='stage'?'/stage/'+encodeURIComponent(g.stageId):['mine','saved','all','featured','hidden'].includes(page)?'/'+page:''):g.canReplay?'/replay/'+g.id+'/'+g.revision:'/manage#guide/'+g.id+'/'+g.revision;
const badgeList=(g,n=4)=>{
  const first=['深海猎人','全地面','全狙击','忍宗','自忍','零模组','摆完挂机','平民无伤','换位','关卡装置','单核','单人','禁手动技能','低星队','零阻挡','同排'];
  const tags=first.filter(t=>g.kinds.includes(t));
  const labels=g.shelf.labels??[],limit=labels.length?Math.max(1,n-1):n;
  return '<div class="pills">'+tags.slice(0,limit).map(k=>pill(k)).join('')+
    labels.slice(0,1).map(k=>pill('# '+k,'personal')).join('')+'</div>';
};
const button=(label,action,cls='bordered',data='')=>'<button class="'+cls+'" data-cmd="'+action+'" '+data+'>'+label+'</button>';
const stepInfo=g=>g.evidence?(g.evidence.actions+' 步'+(g.evidence.counts?.devices?' · '+g.evidence.counts.devices+' 枚地雷':g.automated?' · 只部署':g.evidence.counts?.manual?' · 开技 '+g.evidence.counts.manual+' 次':'')):'文字记录';
const position={mode:'',query:'',y:0,focus:null},directoryCache={data:null,index:null};
let selectedStage=null,stageKey=null;
function resetDirectory(){
  Object.assign(position,{mode:'',query:'',y:0,focus:null});
  directoryCache.data=directoryCache.index=null;
  selectedStage=null;stageKey=null;
}
function showDirectory(){
  if(!directoryCache.data||page!=='directory')return;
  position.query=query.value;
  directoryCache.index=drawDirectory(root,directoryCache.data,position,position.query,position.focus);
  root.querySelector('#dir-group').onchange=ev=>{
    position.mode=ev.target.value;position.y=0;position.focus=null;showDirectory();
    root.querySelector('#dir-group')?.focus({preventScroll:true});
  };
}
async function openDirectory(){
  const run=++serial;query.value=position.query;
  root.innerHTML='<div class="loading">整理攻略目录…</div>';
  const data=await api('guide_directory');
  if(run!==serial)return;
  directoryCache.data=data;
  if(!data.sections.some(o=>o.id===position.mode))position.mode='';
  $('version').textContent='国服快照　'+data.ref.slice(0,8);
  showDirectory();
  if(position.focus){
    const row=root.querySelector('[data-highlight]');
    window.scrollTo(0,position.y);
    if(row&&(row.getBoundingClientRect().top<30||row.getBoundingClientRect().bottom>innerHeight))row.scrollIntoView({block:'center'});
  }
}
async function openStage(id){
  const run=++serial;stageKey=decodeURIComponent(id);selectedStage=directoryCache.index?.get(stageKey);
  query.value='';
  position.focus=stageKey;
  root.innerHTML='<div class="loading">读取本关攻略…</div>';
  const data=await api('gallery',{stage:stageKey,scope:'all',limit:100});
  if(run!==serial)return;
  if(!data.items.length){
    root.innerHTML=empty('本关还没有存档','可以用当前练度计算新方案。',false)+
      '<div class="actions"><a class="bordered" href="#directory">返回目录</a><a class="solid" href="#plan/'+encodeURIComponent(stageKey)+'">生成攻略</a></div>';return;
  }
  if(selectedStage&&selectedStage.stage.allCount>selectedStage.stage.plans.length){
    const matches=new Set(selectedStage.stage.plans.map(k=>k.id));
    data.items.sort((a,b)=>Number(matches.has(b.id))-Number(matches.has(a.id)));
  }
  currentScope='stage';current=data.items;localData=data;
  for(const g of current)cache.set(g.id+'@'+g.revision,g);
  mountGallery();
}
const titleOf=g=>(g.title.startsWith(g.stage+' ')?g.title.slice(g.stage.length).trim():g.title).replace(/^[·|｜] */,'').replace(/ · [a-f0-9]{6}$/,'');
const shortTitle=g=>titleOf(g)||g.title;
function squad(g){
  if(!g.lineup?.length)return '';
  const part=g.lineup.slice(0,6).map((v,i)=>{
    const avatar=faces?.image(v.operatorId,'squad-photo','')??'';
    const loadout=[v.skillLevel===0?'':v.skill?'S'+v.skill:'',v.gear&&v.gear!=='none'?v.gear:''].filter(Boolean).join('　');
    return '<span class="squad-person">'+(avatar||'<span class="squad-index">'+String(i+1).padStart(2,'0')+'</span>')+
      '<span class="squad-text"><b>'+esc(v.name)+'</b>'+(loadout?'<small>'+esc(loadout)+'</small>':'')+'</span></span>';
  }).join('');
  return '<div class="spot-squad">'+part+'</div>';
}
function spotlight(g,total){
  const title=shortTitle(g),short=title.split(' · ').filter(t=>!t.includes(' / ')).join(' · ');
  const label=short||title;
  const note=[g.n&&!label.includes(g.n+' 人')?g.n+' 人':null,stepInfo(g),g.duration?clock(g.duration):null].filter(Boolean).join('　');
  const url=go(g);
  return '<article class="spotlight" style="--tone:'+colors[accent(g.stage)]+'">'+
    '<div class="spot-info"><div class="spot-code">'+esc(g.stage)+'<span>'+esc(g.name)+'</span></div>'+
    '<h2>'+esc(label)+'</h2><p>'+esc(note)+(g.needsReview||g.stale||g.playtest!=='unverified'?'　<span class="'+msg(g)[1]+'">'+esc(msg(g)[0])+'</span>':'')+'</p>'+
    squad(g)+'<div class="actions"><a class="solid" href="'+url+'">'+icon('play',18)+(g.canFollow?'播放攻略':'查看攻略')+'</a>'+
    (g.canFollow?'<a class="bordered" href="'+url+'/prep">阵容</a>':'')+star(g,true)+(total>1?'<a class="other-plays" href="#stage/'+encodeURIComponent(g.stageId)+'">共 '+total+' 套'+icon('next',14)+'</a>':'')+'</div></div>'+
    '<a class="spot-map" href="'+url+'" aria-label="'+esc(g.stage+' '+title)+'">'+cover(g,{hero:true})+'</a></article>';
}
function frontRows(all){
  const ordered=all.filter(v=>!v.shelf.hidden&&!v.provisional&&v.canFollow&&v.playtest!=='failed');
  const top=ordered.filter(v=>v.featured);
  const mine=ordered.filter(v=>v.personal).sort((a,b)=>b.stamp.localeCompare(a.stamp));
  const seen=new Set(),rows=[];
  for(const v of [...mine,...top,...ordered]){
    if(seen.has(v.stageId))continue;
    const group=ordered.filter(x=>x.stageId===v.stageId);
    const best=mine.find(x=>x.stageId===v.stageId)??group.find(x=>x.featured)??group.find(x=>x.moment)??group[0];
    rows.push({g:best,count:group.length});seen.add(v.stageId);
  }
  if(!rows.length)return '';
  const [hero,...more]=rows;
  return spotlight(hero.g,hero.count)+(more.length?'<div class="front-cards">'+more.slice(0,8).map(({g,count})=>
    '<article class="guide-card" style="--tone:'+colors[accent(g.stage)]+'">'+
    '<a class="sleeve" href="'+go(g)+'" aria-label="'+esc(g.stage+' '+shortTitle(g))+'">'+cover(g)+
    '<span class="s-code">'+esc(g.stage)+'</span><span class="duration">'+clock(g.duration)+'</span></a>'+star(g)+
    '<h3><a href="'+go(g)+'">'+esc(shortTitle(g))+'</a></h3>'+
    '<div class="front-meta"><span>'+esc(g.n+' 人 · '+stepInfo(g))+'</span><a href="#stage/'+encodeURIComponent(g.stageId)+'" aria-label="查看 '+esc(g.stage)+' 的所有方案">'+count+' 套'+icon('next',14)+'</a></div></article>').join('')+'</div>':'');
}
function card(g){
  const safe=go(g);
  const meta=g.evidence?g.n+' 人 · '+stepInfo(g):g.kind==='guide'?'攻略笔记':'未复核';
  return '<article class="guide-card" style="--tone:'+colors[accent(g.stage)]+'">'+
    '<a class="sleeve" href="'+safe+'" aria-label="'+esc(g.title.startsWith(g.stage)?g.title:g.stage+' '+g.title)+'">'+cover(g)+'<span class="s-code">'+esc(g.stage)+'<small>'+esc(g.target?.bosses?.[0]??g.target?.title??g.name)+'</small></span>'+
    (g.duration?'<span class="duration">▶　'+clock(g.duration)+'</span>':'')+'</a>'+
    star(g)+'<h3><a href="'+safe+'">'+esc(shortTitle(g))+'</a></h3><div class="desc">'+esc(meta)+'</div><div class="card-foot">'+badgeList(g,3)+'</div>'+
    '<div class="row-line card-acts">'+(g.shelf.hidden?button('恢复到攻略库','unhide','link',attrs(g)):button('标签','labels','link',attrs(g))+(g.evidence?button('复核','evidence','link',attrs(g)):'')+button('隐藏','hide','link',attrs(g)))+(g.needsReview||g.stale||g.playtest!=='unverified'?'<small class="'+msg(g)[1]+'">'+msg(g)[0]+'</small>':'')+'</div></article>';
}
function evidence(g){
  const d=document.createElement('dialog'),e=g.evidence,c=e.counts??{},p=g.policies;
  d.setAttribute('aria-labelledby','evidence-title');d.className='evidence-dialog';
  const pair=arr=>arr?.[1]?arr[0]+' / '+arr[1]:'未测';
  const row=(a,b)=>'<div class="row-line"><span>'+esc(a)+'</span><b>'+esc(b??'未测')+'</b></div>';
  const hit=e.firstDamage;
  const source=p?.source&&/^https:\/\/(www\.)?(bilibili\.com|youtube\.com)\//.test(p.source)?'<a rel="noopener noreferrer" target="_blank" href="'+esc(p.source)+'">同图 '+p.comparison+' 人先例 ↗</a>':'';
  const reason=g.personal?(g.controlOnly?'本轮失败项均为关闭技能的对照。实战请按阵容携带技能。':'使用本机档案计算。'):(g.reason??'');
  d.innerHTML='<div class="section-title"><h2 id="evidence-title">'+esc(g.stage)+' · '+(g.personal?'方案复测':'筛选依据')+'</h2><button type="button" class="icon" aria-label="关闭依据">'+icon('close')+'</button></div>'+
    '<h3>'+esc(g.personal?shortTitle(g):g.title)+'</h3>'+(reason||source?'<p>'+esc(reason)+' '+source+'</p>':'')+
    '<div class="pills">'+g.kinds.filter(t=>!g.personal||!['高难作战','高难','布阵后挂机','禁手动技能','禁装置','无后备'].includes(t)).map(k=>pill(k)).join('')+'</div>'+
    row('编队含后备',g.n+' 人 · 后备 '+(g.bench?.length??0)+' 人')+row('部署位峰值',e.peak)+
    row('部署总数 / 撤退 / 再部署',(c.deployments??'—')+' / '+(c.retreats??'—')+' / '+(c.redeployments??'—'))+
    row('手动技能 / 装置',(c.manual??'—')+' / '+(c.devices??'—'))+row('最后部署后再操作',c.afterLast)+
    (g.personal?'<details class="proof-extra"><summary>战斗统计</summary>':'')+row('常规攻击次数',e.basics)+row('友方受伤事件',e.damageEvents)+row('规避事件',e.mitigations)+(g.personal?'</details>':'')+
    (hit?'<p>首次受伤　'+esc(hit.name)+' 被'+esc(hit.cause)+'命中，损失 '+esc(hit.loss)+' 点生命。</p>':'')+
    row('专项检查',pair(e.checks))+(g.skillGrid?row('交叉检查 · 保留技能',pair(g.skillGrid.enabled))+row('对照 · 关闭技能',pair(g.skillGrid.disabled)):row('交叉检查',pair(e.grid)))+(e.extra?row('额外扰动',pair([e.extra.held,e.extra.total])):'')+
    '<p>'+esc(msg(g)[0])+' · '+esc(g.ref.slice(0,8))+(g.freshness?.state==='revalidated'?' → '+esc(g.freshness.rev.slice(0,8))+' 复算一致':'')+'。测试组数只反映模型中的条件变化，不能换算为实战胜率。</p>'+
    '<a class="solid" href="'+go(g)+'">'+(g.canFollow?'播放攻略':'打开存档')+'</a>';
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
  const all=localData?.items??[];
  if(['home','featured'].includes(page)&&!activeFilters()){
    if(page==='home'&&!all.length){
      root.innerHTML=empty('还没有攻略','选好关卡和出战条件，计算出的方案会出现在这里。',false)+'<div class="actions"><a class="solid more" href="#plan">生成攻略</a></div>';
      return;
    }
    const simple=frontRows(all);
    if(simple){root.innerHTML=simple;faces?.scan(root);return}
  }
  const words=query.value.trim().toLowerCase().split(/\s+/);
  const matched=all.filter(g=>{
    const search=[g.stage,g.name,g.title,...g.operators,...g.kinds,...g.shelf.labels,...(g.target?.bosses??[]),g.target?.topic,...g.original??[]].join(' ').toLowerCase();
    return words.every(w=>search.includes(w))&&[...selected].every(t=>t.startsWith('# ')?g.shelf.labels.includes(t.slice(2)):g.kinds.includes(t));
  });
  const groups=['高难首领','首领战','绝境作战','少人','摆完挂机','忍宗','自忍','全狙击','深海猎人','零模组','全地面','换位','关卡装置'];
  const custom=[...new Set(all.flatMap(g=>g.shelf.labels))];
  let out=page==='stage'?stageHeading(selectedStage,all):'';
  for(const v of selected)if(!v.startsWith('# ')&&!groups.includes(v))groups.push(v);
  const tags=[...groups.filter(t=>selected.has(t)||all.some(g=>g.kinds?.includes(t))).map(t=>[t,t]),...custom.map(t=>['# '+t,'# '+t])];
  out+='<div class="section-title tight-row"><h2>'+esc(scopeText[currentScope])+count(matched.length+' 条')+'</h2>'+
    (tags.length?'<details class="filters"><summary>'+icon('filter',16)+' 筛选'+(selected.size?' ('+selected.size+')':'')+'</summary>'+chips([['','全部'],...tags])+'</details>':'')+'</div>';
  if(selected.size)out+='<div class="active-tags">'+[...selected].map(t=>button(esc(t)+' ×','filter','chip sel','data-value="'+esc(t)+'"')).join('')+'</div>';
  if(matched.length)out+=listing(matched);
  else if(page==='featured'&&!activeFilters())out+=empty('暂时没有精选攻略','可在目录中查看全部已保存的关卡。',false);
  else if(page==='mine'&&!activeFilters())out+=empty('还没有自己的攻略','计算完成后会自动保存在这里。',false)+'<div class="actions"><a class="solid more" href="#plan">选择关卡</a></div>';
  else if(page==='hidden'&&!activeFilters())out+=empty('没有隐藏的攻略','可以从「我的攻略」或「全部攻略」隐藏旧方案。',false);
  else if(page==='saved'&&!activeFilters())out+=empty('还没有收藏','在封面点星标，攻略和自定义标签会留在这里。',false)+'<div class="actions"><a class="solid more" href="#home">去发现攻略</a></div>';
  else if(selected.has('自忍')&&page==='featured')out+=empty('这批高难关还没有合格的自忍','需要同时满足全程无伤、无规避和最多一部署位。没有用普通关或仅无伤的队伍补位。');
  else out+=empty('没有符合条件的记录','可以取消部分标签或更换关键词。');
  if(localData.total>all.length)out+=button('加载更多','more','bordered more');
  root.innerHTML=out;
}
async function cards(scope,more=false){
  const run=++serial;
  if(!more){root.innerHTML='<div class="loading">读取攻略…</div>';currentScope=scope}
  const [data,view]=await Promise.all([
    api('gallery',{...(scope==='stage'?{scope:'all',stage:stageKey}:{scope}),...query.value.trim()?{query:query.value.trim()}:{},offset:more?current.length:0,limit:100}),
    page==='home'&&!activeFilters()?player('crew').catch(()=>null):null
  ]);
  if(run!==serial)return;
  media?.abort();media=null;faces=null;
  if(view?.profile?.id&&view.profile.id===app.id()){media=new AbortController();faces=portraits(view,media.signal)}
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
  root.innerHTML=
   '<div class="tagbar">'+[['absolute','绝境首领'],['boss','全部高难首领'],['new','活动高难'],['story','主线首领'],['ready','已适配'],['any','全部选题']].map(([a,b])=>button(b,'target','chip '+(a===mode?'sel':''),'data-value="'+a+'"')).join('')+'</div>'+
   '<div class="section-title"><h2>关卡列表'+count(r.total+' 条　·　'+r.adapted+' 条已适配')+'</h2></div>'+
   (current.length?'<div class="table">'+current.map(z=>'<div class="entry"><div class="num">'+esc(z.stage)+'</div><div><b>'+esc(z.bosses.join('、')||z.name)+'</b><div class="hint">'+esc(z.title+' · '+z.topic+' · '+z.waves+' 波')+(z.comparison?'　已有 '+z.comparison+' 人作品':'')+'</div></div><div class="right">'+
    (z.battle?'<a class="solid" href="#plan/'+encodeURIComponent(z.stageId)+'">求解</a>':'')+'<a class="bordered" href="#database/stage/'+encodeURIComponent(z.stageId)+'">关卡资料</a></div></div>').join('')+'</div>':empty('没有匹配的关卡','检查关卡编号或切换分区。'))+
    (current.length<r.total?button('加载更多','more-target','bordered more'):'');
}
async function rules(){
  const id=++serial,r=await api('styles');
  if(id!==serial)return;
  const set=r.items.concat(r.timingRules??[]);
  const order=['ninja','one_slot','relay','idle','after_setup','no_manual','no_devices','no_basics','skills_only','no_a_team','island','island_ninja','one_second','one_hit','no_rng'];
  const first=k=>order.includes(k)?order.indexOf(k):50;
  set.sort((a,b)=>first(a.id)-first(b.id));
  root.innerHTML='<div class="category">'+set.map(t=>'<div class="block"><div class="row-line"><h3>'+esc(t.name)+'</h3>'+button('筛选 '+icon('arrow',15),'rule','link','data-value="'+esc(t.name)+'"')+'</div><p>'+esc(t.definition)+'</p></div>').join('')+'</div>';
}
async function changeCard(g,values){
  const x=await api('shelf_set',{...refOf(g),...values,index:g.shelf.index});
  g.shelf={index:x.index,saved:x.saved,hidden:x.hidden,labels:x.labels};cache.set(g.id+'@'+g.revision,g);
  if('hidden' in values){
    resetDirectory();
    localData.items=localData.items.filter(c=>c.id!==g.id||c.revision!==g.revision);
    localData.total=Math.max(0,localData.total-1);
    current=localData.items;
    if(!current.length)await cards(currentScope);
    else mountGallery();
    toast(g.shelf.hidden?'已移至「更多 → 已隐藏」':'已恢复到攻略库');return;
  }
  if(watch)watch.favorite?.(g);
  else if(page==='saved'&&!g.shelf.saved)await cards('saved');
  else mountGallery();
  toast(g.shelf.saved?'已收藏到本机':'已移出收藏');
}
async function route(){
  const [key,id,rev,sub,back]=location.hash.slice(1).split('/');
  if(page==='directory'&&directoryCache.data){position.y=scrollY;position.query=query.value}
  if(key==='directory'&&!['stage','watch','directory'].includes(page))resetDirectory();
  media?.abort();media=null;faces=null;
  if(watch){watch.close();watch=null;}
  const hasQuery=key==='stage'||key==='tag';
  page=['home','directory','featured','boss','saved','rules','all','watch','mine','hidden','stage','tag','plan','crew','system','database'].includes(key)?key:'plan';
  workflow?.close?.();workflow=null;
  const flow=['plan','crew','system'].includes(page);
  document.body.classList.toggle('flowing',flow);
  serial++;clearTimeout(debounce);selected.clear();
  if(!hasQuery&&page!=='watch')query.value='';
  for(const stale of document.querySelectorAll('.evidence-dialog'))stale.close();
  if(page==='tag'){selected.add(decodeURIComponent(id));page='all';query.value=''}
  if(page==='stage')query.value='';
  document.body.classList.toggle('watching',page==='watch');
  for(const a of $('nav').children){
    if(a.hash==='#'+page||(page==='watch'&&a.hash==='#home'))a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  $('finder').hidden=page==='rules'||page==='watch'||flow;window.scrollTo(0,0);
  document.title=({home:'攻略库',directory:'攻略目录',stage:'本关攻略',featured:'精选',boss:'高难选题',saved:'我的收藏',all:'全部存档',watch:'跟打',rules:'流派规则',mine:'我的攻略',hidden:'已隐藏',plan:'生成攻略',crew:'我的干员',system:'设置',database:'数据库'})[page]+' · 作战档案';
  app.show(page);
  if(page==='database'){
    const task=serial;
    $('finder').hidden=true;
    root.innerHTML='<div class="loading">读取数据库…</div>';
    const module=await import('./database.js');
    if(task!==serial)return;
    const view=await module.mount(root,{page,id,rev,api,toast,active:()=>task===serial,route,app});
    if(task===serial)workflow=view;else view?.close?.();
    return;
  }
  if(flow){
    const task=serial;root.innerHTML='<div class="loading">读取本机档案…</div>';
    const module=await import('./flow.js');
    if(task!==serial)return;
    const view=await module.mount(root,{page,id,fresh:rev==='new',api,toast,active:()=>task===serial,reset:clearData,route,syncProfile:app.syncProfile,openAccount:app.openAccount});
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
    const ui=await module.mount(root,{id,revision:Number(rev)||undefined,prep:sub==='prep',guide:sub==='steps',share:sub==='phone',returnTo:sub==='stage'&&back?'stage/'+back:['plan','mine','saved','all','featured','hidden'].includes(sub)?sub:'home',api,toast,card:selectedCard,active:()=>task===serial,onSave:g=>changeCard(g,{saved:!g.shelf.saved})});
    if(task===serial)watch=ui;else ui?.close?.();
    return;
  }
  if(page==='stage')return openStage(id);
  if(page==='directory')return openDirectory();
  return cards(['home','featured'].includes(page)?'priority':page);
}
function fail(e){
  root.innerHTML=empty('暂时无法读取',e.message,false)+'<div class="actions"><button class="bordered more" data-cmd="reload">重新载入</button><a class="link" href="/manage#guides">管理攻略</a></div>';
}
$('openDirectory').insertAdjacentHTML('afterbegin',icon('menu',17));
$('searchicon').innerHTML=icon('search');
query.oninput=()=>{
  clearTimeout(debounce);debounce=setTimeout(()=>{if(page==='directory'){position.focus=null;position.y=0;showDirectory()}else if(['home','featured'].includes(page))cards(query.value.trim()?'all':'priority').catch(fail);else if(page==='boss')goals().catch(fail);else if(['stage','featured','saved','all','mine','hidden'].includes(page)&&localData)mountGallery()},100);
};
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-cmd]');if(!b||b.disabled)return;
  const cmd=b.dataset.cmd,val=b.dataset.value,g=cache.get(b.dataset.id+'@'+b.dataset.rev);
  try{
    if(cmd==='reload'){await app.refresh();clearData();return await route()}
    if(cmd==='catalog'){location.hash='all';return}
    if(cmd==='target'){mode=val;return await goals()}
    if(cmd==='more-target')return await goals(true);
    if(cmd==='more')return await cards(currentScope,true);
    if(cmd==='rule'){location.hash='tag/'+encodeURIComponent(val);return}
    if((cmd==='hide'||cmd==='unhide')&&g){
      b.disabled=true;await changeCard(g,{hidden:cmd==='hide'});return;
    }
    if(cmd==='save'&&g){
      b.disabled=true;await changeCard(g,{saved:!g.shelf.saved});return;
    }
    if(cmd==='evidence'&&g?.evidence)return evidence(g);
    if(cmd==='labels'&&g){shelfEdit=g;$('tagInput').value=g.shelf.labels.join('　');$('shelfItem').textContent=g.stage+' · '+g.title;$('shelfDialog').showModal();return}
    if(cmd==='close-tag'){$('shelfDialog').close();return}
    if(cmd==='clear-directory'){query.value='';position.query='';position.mode='';position.focus=null;position.y=0;showDirectory();return}
    if(cmd==='clear'){selected.clear();query.value='';if(['home','featured'].includes(page))return cards('priority');if(page==='boss')return await goals();if(location.hash.startsWith('#tag/')){location.hash='all';return}mountGallery();return}
    if(cmd==='filter'){
      if(!val)selected.clear();else if(selected.has(val))selected.delete(val);else selected.add(val);
      mountGallery();
    }
  }catch(err){toast(err.message)}finally{b.disabled=false}
});
$('shelfForm').onsubmit=async e=>{
  e.preventDefault();if(!shelfEdit)return;const labels=$('tagInput').value.trim().split(/[、,，\s]+/).filter(Boolean);
  try{await changeCard(shelfEdit,{labels,saved:true});$('shelfDialog').close()}catch(err){toast(err.message)}
};
window.addEventListener('hashchange',()=>route().catch(fail));
app.refresh().catch(err=>toast(err.message));
let comparing=false;
async function rejoin(){
  if(comparing||document.hidden)return;
  comparing=true;
  try{
    const next=await player('accounts'),before=app.id(),id=next.active??'guest';
    const changed=app.revision()!==next.players.find(o=>o.id===next.active)?.revision;
    if(before!==undefined&&(id!==before||changed)){
      clearData();app.syncProfile(next);$('shelfDialog').close();
      if(page==='watch'||page==='crew'&&location.hash.includes('/'))location.hash='crew';
      else await route();
      toast(id!==before?'当前账号已切换':'当前档案已更新');
    }
  }catch{/* Remain usable offline if the console has just closed. */}
  finally{comparing=false}
}
window.addEventListener('focus',rejoin);
document.addEventListener('visibilitychange',rejoin);
route().catch(fail);
