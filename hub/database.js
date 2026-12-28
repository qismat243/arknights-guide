import {esc as e,icon} from './atlas.js';
import {player} from './shell.js';
import {portraits} from './portrait.js';
import {detail} from './data-detail.js';
const fmt=n=>Number(n).toLocaleString('zh-CN');
const kinds={stage:'关卡',operator:'干员',enemy:'敌人',skill:'技能',module:'模组',event:'活动',rogueItem:'藏品与道具',tile:'地形'};
const tips={stage:'关卡号、名称、活动或首领',operator:'干员名、职业、阵营或技能',enemy:'敌人名或编号',skill:'技能名或干员名',module:'模组名、分支或干员名'};
const path=(kind,id='')=>'#database/'+kind+(id?'/'+encodeURIComponent(id):'');
const pageSize=40;
const choice=(key,label,opts,value)=>'<select data-filter="'+key+'" aria-label="'+label+'"><option value="">'+label+'</option>'+
  opts.map(([k,n])=>'<option value="'+e(k)+'" '+(String(k)===String(value)?'selected':'')+'>'+e(n)+'</option>').join('')+'</select>';
const link=(id,label,current)=>'<a href="'+path(id)+'" '+(current===id?'aria-current="page"':'')+'>'+e(label)+'</a>';
function filters(kind,s,o){
  const sel=(k,t,items)=>choice(k,t,items,o[k]);
  if(kind==='stage')return sel('mode','全部玩法',s.modes.map(v=>[v.id,v.name]))+
    sel('level','难度',[...['普通','标准','绝境','磨难','突袭','险地','剧情体验','剧情']].map(a=>[a,a]))+
    sel('view','全部关卡',[['boss','首领关'],['model','作战关卡'],['maps','有地图'],['absent','缺地图']]);
  if(kind==='operator')return sel('job','全部职业',Object.entries(s.jobs))+sel('rarity','全部星级',[6,5,4,3,2,1].map(a=>[a,a+' 星']))+
    sel('category','全部干员',[['obtainable','可获取'],['form','其他形态'],['special','特殊记录']]);
  if(kind==='enemy')return sel('levelType','全部级别',[['BOSS','首领'],['ELITE','精英'],['NORMAL','普通']]);
  return '';
}
function params(state,kind,ref){
  const {view,query='',offset=0,...picked}=state,q={kind,query,offset,ref,limit:pageSize};
  for(const k of ['mode','level','job','rarity','levelType','category','group'])if(picked[k])q[k]=k==='rarity'?Number(picked[k]):picked[k];
  if(view==='boss')q.boss=true;
  if(view==='model')q.battle=true;
  if(view==='maps')q.map=true;
  if(view==='absent')q.category='unresolved';
  return q;
}
const desc=o=>o.category==='story'?'剧情':o.category==='unresolved'?'缺图':o.category==='metadata'?'资料':o.level;
const short=o=>o.name||o.code||o.id;
function item(o,id,photos,owned){
  const main=o.kind==='stage',unit=o.kind==='operator';
  const image=unit?photos.image(o.id,'db-mug','<span class="job-token">'+e(o.job)+'</span>'):'';
  const tag=o.category==='special'?'特殊':o.category==='form'?'异形态':'';
  const line=main?e(o.topic||o.modeName):unit?e(o.sub+(tag?' / '+tag:'')):e(o.sub||o.id);
  return '<a class="ref-row '+(main?'level-row':unit?'unit-row':'plain-row')+'" href="'+path(o.kind,o.id)+'" data-row="'+e(o.id)+'" '+(o.id===id?'aria-current="true"':'')+'>'+
    (main?'<span class="ref-code">'+e(o.code||o.modeName)+'</span>':image)+
    '<span class="ref-text"><b>'+e(short(o))+'</b><small>'+line+'</small></span>'+
    (main?'<span class="ref-level'+(['approximate','compile'].includes(o.support)?' runnable':'')+'">'+e(desc(o))+'</span>':unit?'<span class="ref-stars">'+o.rarity+' ★'+(owned?.has(o.id)?'<i aria-label="已拥有"></i>':'')+'</span>':icon('next',16))+'</a>';
}
const historyByKind=new Map();
export function clearBrowser(){historyByKind.clear()}
export async function mount(root,ctx){
  const kind=Object.hasOwn(kinds,ctx.id)?ctx.id:'stage',key=ctx.rev?decodeURIComponent(ctx.rev):'';
  const ctl=new AbortController(),signal=ctl.signal;
  let timer,n=0,openToken=0,data,display='',sub=null,typist=false;
  const lasts=historyByKind.get(kind)??{};
  const state={...lasts,query:lasts.query??'',offset:lasts.offset??0};
  const live=()=>ctx.active()&&!signal.aborted;
  function close(){clearTimeout(timer);ctl.abort();sub?.close?.()}
  const api=ctx.api;
  const [res,v]=await Promise.all([api('catalog_search',params(state,kind)),kind==='operator'?player('crew'):null]);
  if(!live())return {close};
  const photos=portraits(v,signal),owned=new Map((v?.owned??[]).map(o=>[o.id,o]));
  const main=['stage','operator','enemy'],small=!main.includes(kind),more=Object.keys(kinds).filter(k=>!main.includes(k));
  const savedLink=key&&!res.items.some(o=>o.id===key);
  const useId=key||res.items.find(o=>o.id===state.focused)?.id||res.items[0]?.id;
  const subheading=main.map(k=>link(k,kinds[k],kind)).join('')+
    '<details class="db-other"><summary '+(small?'class="chosen"':'')+'>'+(small?kinds[kind]:'更多')+icon('next',14)+'</summary><div>'+more.map(v=>link(v,kinds[v],kind)).join('')+'</div></details>';
  root.innerHTML='<div class="catalog-heading"><h1>数据库</h1><div class="db-actions"><button class="link" data-refresh>'+icon('loop',17)+'检查更新</button><a href="#system" aria-label="版本设置">'+icon('filter',19)+'</a></div></div>'+
    '<div id="db-update" role="status" hidden></div><div class="db-types">'+subheading+'</div>'+
    '<div class="db-tools"><label class="db-search">'+icon('search')+'<input type="search" value="'+e(state.query)+'" autocomplete="off" placeholder="'+e(tips[kind]??'搜索名称或编号')+'" aria-label="搜索'+kinds[kind]+'"></label>'+
    '<div class="db-filters">'+filters(kind,res,state)+'</div><button class="link" data-clear hidden>重置</button></div>'+
    '<div class="catalog-body"><section class="db-index" aria-label="检索结果"><div class="list-count"><span id="found"></span><div class="db-pages"></div></div><div class="db-list"></div></section>'+
    '<section class="ref-content" tabindex="-1" aria-label="资料详情"></section></div>';
  const $=s=>root.querySelector(s),on=(el,t,f)=>el.addEventListener(t,f,{signal});
  const list=$('.db-list'),view=$('.ref-content'),input=$('.db-search input');
  const phone=matchMedia('(max-width: 850px)');
  const focusRow=()=>{
    for(const el of list.querySelectorAll('[data-row]')){
      if(el.dataset.row===display)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current');
    }
  };
  const mobile=()=>{
    const mode=!!key&&phone.matches&&!typist;
    root.classList.toggle('reading-record',mode);
    view.hidden=phone.matches&&!mode;
  };
  on(phone,'change',()=>{mobile();if(!phone.matches&&!display&&data?.items[0])open(data.items[0].id)});
  function pageList(r,keep=false){
    data=r;photos.release(list);
    const pages=Math.max(1,Math.ceil(r.total/pageSize)),page=1+Math.floor(state.offset/pageSize);
    const filtered=Object.entries(state).some(([k,v])=>!['offset','focused','scroll'].includes(k)&&v);
    $('[data-clear]').hidden=!filtered;
    $('#found').textContent=kinds[kind]+'　'+fmt(r.total)+(filtered?' / '+fmt(r.totals[kind]):'');
    $('.db-pages').innerHTML=pages<2?'':'<button aria-label="上一页" data-page="-1" '+(page===1?'disabled':'')+'>'+icon('prev',16)+'</button><label><input type="number" inputmode="numeric" max="'+pages+'" min="1" value="'+page+'" aria-label="跳至页码"> / '+pages+'</label><button aria-label="下一页" data-page="1" '+(page===pages?'disabled':'')+'>'+icon('next',16)+'</button>';
    list.innerHTML=r.items.length?r.items.map(t=>item(t,display,photos,owned)).join(''):'<div class="db-empty">没有匹配的'+kinds[kind]+'<button class="link" data-clear>清空条件</button></div>';
    photos.scan(list);list.scrollTop=keep?lasts.scroll??0:0;
  }
  async function open(id){
    const seq=++openToken;
    sub?.close?.();display=id;focusRow();photos.release(view);
    if(!id){view.innerHTML='<p class="db-empty">没有匹配记录</p>';return}
    state.focused=id;historyByKind.set(kind,state);view.scrollTop=0;
    if(phone.matches&&!root.classList.contains('reading-record'))return;
    view.innerHTML='<div class="db-reading" role="status">读取详情…</div>';
    try{
      const o=await api('catalog_detail',{kind,id,ref:res.rev});
      if(!live()||seq!==openToken)return;
      sub=await detail(view,o,{kind,api,signal,photos,owned,source:res,active:()=>live()&&seq===openToken,toast:ctx.toast,path});
    }catch(e1){if(live()&&seq===openToken)view.innerHTML='<div class="db-empty">'+e(e1.message)+'<a href="'+path(kind)+'" data-return>返回列表</a></div>'}
  }
  const remember=()=>{state.scroll=list.scrollTop;historyByKind.set(kind,state)};
  function listUrl(){
    if(location.hash!==path(kind))history.replaceState(null,'',path(kind));
    typist=true;mobile();
  }
  async function search(){
    const run=++n;listUrl();
    state.query=input.value.trim();state.focused='';state.scroll=0;
    for(const s of root.querySelectorAll('[data-filter]'))state[s.dataset.filter]=s.value;
    historyByKind.set(kind,state);
    try{
      const r=await api('catalog_search',params(state,kind,res.rev));
      if(!live()||run!==n)return;
      display='';pageList(r);await open(r.items[0]?.id??'');
    }catch(err){if(live()&&run===n)ctx.toast(err.message)}
  }
  on(input,'input',()=>{n++;clearTimeout(timer);state.offset=0;timer=setTimeout(search,170)});
  on(input,'keydown',ev=>{if(ev.key==='Enter'){clearTimeout(timer);state.offset=0;search()}});
  on(list,'scroll',remember);
  on(root,'change',ev=>{
    if(ev.target.dataset.filter){state.offset=0;clearTimeout(timer);search()}
    if(ev.target.matches('.db-pages input')){
      state.offset=(Math.min(Number(ev.target.max),Math.max(1,Math.round(Number(ev.target.value)||1)))-1)*pageSize;search();
    }
  });
  on(root,'click',async ev=>{
    const a=ev.target.closest('a[data-row]');
    if(a&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey){
      ev.preventDefault();remember();
      if(phone.matches){location.hash=path(kind,a.dataset.row);return}
      clearTimeout(timer);n++;
      if(!location.hash.startsWith('#database/'+kind+'/'))history.pushState(null,'',a.hash);else history.replaceState(null,'',a.hash);
      await open(a.dataset.row);return;
    }
    const b=ev.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-clear')){
      input.value='';for(const el of root.querySelectorAll('[data-filter]'))el.value='';
      clearTimeout(timer);state.offset=0;delete state.group;await search();input.focus();return;
    }
    if(b.dataset.page){state.offset=Math.max(0,state.offset+pageSize*Number(b.dataset.page));clearTimeout(timer);await search();return}
    if(b.hasAttribute('data-refresh')||b.hasAttribute('data-sync')||b.hasAttribute('data-extra')){
      const msg=$('#db-update');msg.hidden=false;b.disabled=true;
      const check=b.hasAttribute('data-refresh'),extra=b.hasAttribute('data-extra');
      msg.textContent=check?'正在检查…':'正在补充资料，完成前可以继续浏览';
      try{
        const z=extra?await player('reference',{ref:res.rev}):await api(check?'check':'sync');
        if(!live())return;
        if(z.state==='installed'||z.state==='ready'){historyByKind.clear();ctx.toast('资料已更新');await ctx.route();return}
        msg.innerHTML=z.state==='available'?'发现新版本 <button class="solid" data-sync>立即同步</button>':z.state==='unchanged'?'国服资料已是最新版本':e(z.hint??'检查完成');
      }catch(err){if(live())msg.textContent=err.message}finally{b.disabled=false}
    }
  });
  on(document,'click',ev=>{if(!ev.target.closest('.db-other'))$('.db-other').open=false});
  mobile();pageList(res,!savedLink);await open(useId??'');
  if(savedLink&&key)list.scrollTop=0;
  return {close:()=>{close();root.classList.remove('reading-record')}};
}
