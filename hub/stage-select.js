import {esc as e,icon} from './atlas.js';
import {layoutMap} from './maps.js';
const path=id=>'#plan/'+encodeURIComponent(id);
const dataPath=id=>'#database/stage/'+encodeURIComponent(id);
const fmt=n=>Number(n).toLocaleString('zh-CN');
const trimCode=s=>String(s??'').replaceAll('　',' ').trim();
const tabs=[['all','全部作战'],['hard','绝境'],['boss','首领'],['main','主线'],['activity','活动'],['daily','物资']];
const quick=(code,title)=>'<button class="quick-entry" data-lookup="'+e(code)+'">'+e(title)+'</button>';
const match=(arr,id)=>arr.some(t=>t.id===id);
export function chooseStage(root,{api,active,close,selected,ref,filter:initialFilter,keyword}){
  const d=document.createElement('dialog');
  d.className='choose-stage';d.setAttribute('aria-label','切换关卡');
  d.innerHTML='<div class="modal-title"><h2>切换关卡</h2><button class="icon" data-exit aria-label="关闭">'+icon('close')+'</button></div>'+
    '<label class="find">'+icon('search',19)+'<input type="search" id="stageSearch" aria-label="搜索关卡" autocomplete="off" placeholder="关卡号、名称、活动或首领"></label>'+
    '<div class="stage-tabs">'+tabs.map(([id,title])=>'<button data-filter="'+id+'">'+title+'</button>').join('')+'</div>'+
    '<div class="stage-count"><span role="status"></span><button data-reset class="link" hidden>重置</button></div><div class="stage-results"></div>';
  root.append(d);
  const $=key=>d.querySelector(key),out=$('.stage-results'),input=$('input'),head=$('[role=status]');
  let filter=tabs.some(([k])=>k===initialFilter)?initialFilter:'all',n=0,timer,items=[],offset=0,total=0,reading=false,current=-1,pendingEnter=false;
  const usable=()=>active()&&d.isConnected&&d.open;
  if(keyword)input.value=keyword;
  const selectedLabel=o=>o.id===selected?o.level+' · 当前':o.level;
  function show(a){
    return '<button class="stage-option can-run" data-record="'+e(a.id)+'" aria-label="'+e((a.code||a.modeName)+' '+(a.name||a.id)+' '+a.level+' '+(a.topic||''))+'"><b>'+e(a.code||a.modeName)+'</b><span>'+e(a.name||a.id)+'<small>'+e(a.topic||a.modeName)+'</small></span><em>'+e(selectedLabel(a))+'</em>'+icon('next',16)+'</button>';
  }
  function footer(){
    if(offset<total)out.insertAdjacentHTML('beforeend','<button class="stage-more" data-more>加载更多</button>');
  }
  async function read(append=false){
    if(append&&reading)return;
    const run=++n,query=trimCode(input.value);
    reading=true;current=-1;
    if(!append){offset=0;out.scrollTop=0;items=[];out.innerHTML='';head.textContent='搜索中…';}
    else $('[data-more]')?.remove();
    $('[data-reset]').hidden=!query&&filter==='all';
    for(const el of d.querySelectorAll('[data-filter]'))el.setAttribute('aria-pressed',String(filter===el.dataset.filter));
    const args={kind:'stage',battle:true,query,limit:50,offset,ref};
    if(filter==='boss')args.boss=true;
    if(['hard','main','activity','daily'].includes(filter))args.mode=filter;
    try{
      const r=await api('catalog_search',args);
      if(!usable()||run!==n)return;
      total=r.total;
      let rows=r.items;
      rows=rows.filter(o=>!match(items,o.id));items.push(...rows);
      offset=r.offset+r.items.length;
      head.textContent=fmt(total)+' 条作战记录';
      out.insertAdjacentHTML('beforeend',rows.map(show).join(''));
      footer();
      if(pendingEnter){pendingEnter=false;if(items.length)choose(items[0].id)}
      if(!total)out.innerHTML='<div class="db-empty">没有找到关卡'+(filter!=='all'?quick('all','在全部作战中搜索'):'<a class="link" href="#database/stage">查询数据库</a>')+'</div>';
    }catch(err){if(usable()&&n===run){head.textContent=err.message;footer()}}
    finally{if(n===run)reading=false}
  }
  function choose(id){
    if(!items.some(o=>o.id===id))return;
    const hash=path(id);d.close();
    if(id!==selected||location.hash!==hash)location.hash=hash;
  }
  d.addEventListener('click',ev=>{
    const b=ev.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-exit'))return d.close();
    if(b.hasAttribute('data-more'))return void read(true);
    if(b.dataset.record)return choose(b.dataset.record);
    if(b.dataset.filter||b.dataset.lookup||b.hasAttribute('data-reset')){
      if(b.hasAttribute('data-reset'))input.value='';
      pendingEnter=false;filter=b.dataset.filter??'all';clearTimeout(timer);void read();input.focus();
    }
  });
  input.oninput=()=>{n++;pendingEnter=false;reading=true;clearTimeout(timer);out.innerHTML='';head.textContent='搜索中…';timer=setTimeout(()=>read(),130)};
  input.onkeydown=ev=>{
    if(ev.isComposing)return;
    if(ev.key==='Enter'){ev.preventDefault();if(reading)pendingEnter=true;else if(items.length)choose(items[Math.max(0,current)].id);return}
    if(!['ArrowDown','ArrowUp'].includes(ev.key)||!items.length||reading)return;
    ev.preventDefault();current=Math.max(0,Math.min(items.length-1,current+(ev.key==='ArrowUp'?-1:1)));
    [...d.querySelectorAll('[data-record]')].forEach((node,i)=>{
      node.classList.toggle('key-focus',i===current);if(i===current)node.scrollIntoView({block:'nearest'});
    });
  };
  d.onclose=()=>{n++;clearTimeout(timer);d.remove();close?.()};
  d.showModal();input.focus();void read();return d;
}
const hints={multiwave:'多波调度',branches:'分支脚本',terrain:'特殊地形',runes:'环境词条',enemy_overrides:'敌人属性覆盖',conditional:'条件出怪',predefined:'预置装置',extra_motion:'特殊路线',flying:'空中路线'};
export async function unmodeled(root,ctx,ref,stage,activate){
  root.innerHTML='<div class="flow-title"><h1>生成攻略</h1></div><div class="db-reading">正在读取关卡…</div>';
  let o;
  try{o=await ctx.api('catalog_detail',{kind:'stage',id:stage,ref})}
  catch(err){
    if(!ctx.active())return;
    root.innerHTML='<div class="flow-title"><h1>生成攻略</h1></div><p class="ref-prose">'+e(err.message)+'</p><button type="button" class="bordered" data-choose>搜索关卡</button>';
    root.querySelector('[data-choose]').onclick=()=>activate();return;
  }
  if(!ctx.active())return;
  if(['approximate','compile'].includes(o.support)&&o.id!==stage){location.replace(path(o.id));return}
  const risk=listFlags(o);
  const info=o.kind==='story'?'剧情节点，无战斗可计算。':o.kind==='unresolved'?'当前版本缺少独立地图。':!o.map?.symbols?.length?'这条记录没有独立作战地图。':
    risk?'待适配　'+risk:'这关尚未接入战斗模型。';
  const others=o.alternatives.map(s=>'<a class="link" href="'+path(s.id)+'">'+e(s.mode)+'</a>').join('');
  const data=o.summary;
  root.innerHTML='<div class="flow-title"><h1>生成攻略</h1></div><div class="planner stage-inactive"><section class="scenario">'+
    '<div class="scene-top"><span>'+e(o.topic||o.modeName)+'</span><a class="link" href="'+dataPath(o.id)+'">关卡详情 '+icon('next',15)+'</a></div>'+
    '<div class="scene-heading"><h2>'+e(o.code||o.modeName)+'</h2><strong>'+e(o.name)+'</strong></div>'+
    '<div class="study-map">'+(o.map?.symbols?.length?layoutMap(o):'<strong>'+e(o.levelName)+'</strong>')+'</div>'+
    '<button data-choose class="open-stages">'+icon('search')+' 搜索或切换关卡 '+icon('next',16)+'</button></section>'+
    '<section class="order plan-input"><div class="panel-title"><b>'+e(o.levelName)+'　无法独立作战</b></div><p>'+e(info)+'</p>'+
    (others?'<div class="flow-actions">'+others+'</div>':'')+
    (data?'<div class="field-facts">'+[data.waveCount+' 波',data.nominalTargets+' 个表内目标',data.characterLimit+' 个部署位'].map(e).join('　')+'</div>':'')+
    (o.bosses?.length?'<p>首领　'+e(o.bosses.join('、'))+'</p>':'')+
    '<div class="flow-actions"><a href="'+dataPath(o.id)+'" class="solid">地图与敌人</a><button data-ready class="bordered">重新选关</button></div></section></div>';
  root.querySelector('[data-choose]').onclick=()=>activate();
  root.querySelector('[data-ready]').onclick=()=>activate('all');
}
function listFlags(o){
  const known=(o.summary?.flags??[]).map(k=>hints[k]).filter(Boolean);
  if(o.difficulty==='FOUR_STAR')known.unshift('突袭条件');
  if(o.difficulty==='SIX_STAR')known.unshift('险地词条');
  if(o.bosses?.length)known.unshift('首领机制');
  return known.slice(0,3).join('、');
}
