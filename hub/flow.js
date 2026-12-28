import {esc as e,cover,icon,clock,dirs} from './atlas.js';
const links=()=>document.getElementById('accountLink');
const el=(p,k)=>p.querySelector('#'+k);
const uniq=xs=>[...new Set(xs)];
const token=document.querySelector('meta[name=ark-local]').content;
const request=async(path,action,body={})=>{
  const r=await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json','x-ark-local':token},body:JSON.stringify({...body,action})});
  const data=await r.json();if(!r.ok||data.error)throw Error(data.error||'未能完成本次操作。');
  return data;
};
const account=(a,x)=>request('crew',a,x),model=(a,x)=>request('ai',a,x);
const link=(label,url,cl='bordered')=>'<a class="'+cl+'" href="'+e(url)+'">'+label+'</a>';
const btn=(label,key,cl='bordered',extra='')=>'<button type="button" data-do="'+key+'" class="'+cl+'" '+extra+'>'+label+'</button>';
const options=(list,current)=>list.map(([k,v])=>'<option '+(String(k)===String(current)?'selected ':'')+'value="'+e(k)+'">'+e(v)+'</option>').join('');
const num=(from,to)=>Array.from({length:1+to-from},(_,i)=>from+i);
const numberOptions=(a,b,post='')=>num(a,b).map(n=>[n,n+post]);
const check=(name,label,v)=>'<label class="tick"><input type="checkbox" id="'+name+'" '+(v?'checked':'')+'>'+e(label)+'</label>';
const field=(label,x,style='')=>'<label class="entry-field '+style+'"><span>'+e(label)+'</span>'+x+'</label>';
const sel=(id,opts,value)=>'<select id="'+id+'">'+options(opts,value)+'</select>';
const pill=(s,cl='')=>'<span class="pill '+cl+'">'+e(s)+'</span>';
const date=t=>t?new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'未检查';
const tier=n=>['未精英化','精一','精二'][n];
const src={file:'表格导入',manual:'手动维护',screenshots:'截图识别',skland:'森空岛'};
const cls={PIONEER:'先锋',WARRIOR:'近卫',TANK:'重装',SNIPER:'狙击',CASTER:'术师',MEDIC:'医疗',SUPPORT:'辅助',SPECIAL:'特种'};
const geom={PIONEER:'M4 8 18 2M4 14 19 8M4 20 19 14',WARRIOR:'m5 4 14 14 1 3-4-1L3 7ZM4 11l7-7',TANK:'M12 3 21 7 18 17 12 22 6 17 3 7ZM12 7v10',SNIPER:'M5 4q12 3 14 15M4 20 18 6M6 5l12 13',CASTER:'M8 4a4 4 0 1 0 .1.1M11 11l10 10M14 11l7 7',MEDIC:'M12 2v20M3 6l18 12M21 6 3 18',SUPPORT:'M4 4h16v16H4ZM7 4v16M17 4v16M8 6l8 12',SPECIAL:'M12 3 2 21h20ZM12 10l-3 6h6Z'};
const badge=(o)=>'<svg aria-hidden="true" class="occ" viewBox="0 0 24 24"><path d="'+(geom[o]??geom.SPECIAL)+'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="bevel"/></svg>';
function statusBar(D){
  return '<div class="profile-line"><div><b>'+e(D.profile?.label??'本机访客')+'</b> '+pill(D.profile?D.profile.server+' · '+D.profile.count+' 人':'未导入')+'</div><div class="profile-buttons">'+
  (D.players.length?sel('profile-choice',[['','本机访客'],...D.players.map(a=>[a.id,a.label+' · '+a.server])],D.active??''):'')+
    link('森空岛扫码','/connect','bordered')+btn('导入干员表','import','solid')+'</div></div>';
}
function renderMessage(root,key,text,kind=''){const node=el(root,key);if(node){node.hidden=!text;node.textContent=text;node.className='flow-info '+kind}}
function formModal(root,title,content,actions){
  const d=document.createElement('dialog');d.className='flow-dialog';
  d.innerHTML='<div class="modal-title"><h2>'+e(title)+'</h2>'+btn(icon('close'),'dismiss','icon','aria-label="关闭"')+'</div>'+content+
    '<p id="modal-msg" class="flow-info" hidden></p><div class="flow-actions">'+actions+'</div>';
  root.append(d);d.onclose=()=>d.remove();d.showModal();return d;
}
function tableName(u){return e(u?.label??u?.name??'')}
function tools(onlyOwned=false){
  return '<div class="crew-search"><label class="find">'+icon('search')+'<input id="keyword" placeholder="干员姓名或编号" type="search" aria-label="搜索干员"></label>'+
    sel('job',[['','所有职业'],...Object.entries(cls)],'')+sel('stars',[['','全部星级'],...numberOptions(1,6,' 星').reverse()],'')+
    (onlyOwned?'':sel('owned-filter',[['mine','已拥有'],['all','资料库'],['missing','待补录'],['modeled','常规模型']],'mine'))+
    '<small id="total"></small></div>';
}
function gearText(op){
  const known=Object.entries(op.modules??{}).map(([k,n])=>k+n);
  return known.length?known.join(' / '):op.shownModule&&op.shownModule!=='none'?op.shownModule+' · 等级待核':op.observed&&op.shownModule==='none'?'当前未装':'未记录模组';
}
function crewLabel(o,t){
  if(!t)return '未录入';
  if(t.skillLevel==null)return t.shownSkill?'当前 S'+t.shownSkill+' · 等级待核':'技能待核';
  if(!o.skills?.length)return '无技能';
  const s=t.mastery?.map((n,i)=>n?'S'+(i+1)+'专'+n:'').filter(Boolean)??[];
  return '技能 '+t.skillLevel+(s.length?' · '+s.join(' '):'');
}
function download(obj,filename){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
  a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),25000);
}
function optionList(box,list){
  const w=el(box,'keyword')?.value.trim().toLowerCase()??'',job=el(box,'job')?.value,stars=Number(el(box,'stars')?.value);
  return list.filter(x=>(!w||(x.label+' '+x.id).toLowerCase().includes(w))&&(!stars||x.stars===stars)&&(!job||x.job===job));
}
function editFields(op,t){
  const v=t??{elite:0,level:1,potential:1,mastery:[],modules:{},trust:null,skillLevel:null};
  return '<div class="editor-grid">'+field('精英阶段',sel('edit-elite',op.levels.map((n,i)=>[i,tier(i)]),v.elite))+
    field('等级','<input type="number" min="1" max="'+op.levels[v.elite]+'" value="'+v.level+'" id="edit-level">')+
    field('潜能',sel('edit-pot',numberOptions(1,6,' 潜'),v.potential))+
    field('信赖 %','<input type="number" id="edit-trust" min="0" max="200" placeholder="未知" value="'+(v.trust??'')+'">')+
    (op.skills.length?field('通用技能等级',sel('edit-sl',[['','待确认'],...numberOptions(1,7,' 级')],v.skillLevel??'')):'')+
    op.skills.map((s,i)=>s.max?field('S'+(i+1)+' '+s.name,sel('edit-m'+i,[[0,'未计专精'],[1,'专一'],[2,'专二'],[3,'专三']],v.mastery?.[i]??0)):'').join('')+
    op.modules.map(m=>field(m.letter+' · '+m.name,sel('edit-mod'+m.letter,[[0,'未计入'],...numberOptions(1,3,' 级')],v.modules?.[m.letter]??0))).join('')+'</div>'+
    '<p class="subtle">'+e((t?.observed?'来自截图。'+(t.shownSkill?'当前 S'+t.shownSkill+' '+op.skills[t.shownSkill-1].name+'。':'')+gearText(v)+'。':'')+'确认后按填写值计算。暂不确定的专精或模组可保持未计入。')+'</p>';
}
function captureEditor(d,op){
  const v=id=>el(d,'edit-'+id)?.value;
  return {id:op.id,elite:+v('elite'),level:+v('level'),potential:+v('pot'),trust:v('trust')===''?null:+v('trust'),
    skillLevel:op.skills.length?v('sl')===''?null:+v('sl'):0,mastery:op.skills.map((_,i)=>Number(v('m'+i)??0)),
    modules:Object.fromEntries(op.modules.map(m=>[m.letter,+v('mod'+m.letter)]).filter(([,n])=>n>0))};
}
async function readUpload(file){
  if(!file||file.size>4*1024*1024)throw Error('请选择 4 MB 以内的 XLSX、CSV 或 JSON 文件');
  if(/\.xlsx$/i.test(file.name)){
    const bytes=new Uint8Array(await file.arrayBuffer());let bin='';
    for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return {format:'xlsx',data:btoa(bin)};
  }
  return {format:'json',data:await file.text()};
}
export async function mount(root,ctx){
  const signal=new AbortController();
  const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:signal.signal});
  const $=id=>el(root,id);
  let sequence=0,timer,modal,unit,preview,activeStage,models,profile,platform='deepseek',closed=false;
  let allowed=new Set(),required=new Set(),excluded=new Set(),mode='open',whichSet='required',ideas=[],busy=false,lastProposal='';
  const sheets=new Map();
  let observer;
  const close=()=>{
    signal.abort();closed=true;clearTimeout(timer);modal?.close();observer?.disconnect();
    for(const promise of sheets.values())promise.then(url=>{if(url)URL.revokeObjectURL(url)});
    sheets.clear();
  };
  const live=()=>ctx.active()&&!closed;
  const [D,V]=await Promise.all([account('info'),ctx.page!=='system'?account('crew'):null]);
  if(!live())return {close};
  if(V&&((D.profile?.id??null)!==(V.profile?.id??null)||D.profile?.revision!==V.profile?.revision||D.ref!==V.ref))throw Error('档案已更新，请重新加载');
  profile=D.profile;
  links().textContent='我的干员'+(profile?' · '+profile.count:'');
  document.getElementById('version').textContent='国服快照　'+D.ref.slice(0,8);
  const owned=new Map((V?.owned??[]).map(o=>[o.id,o]));
  const portrait=(o,small=false)=>{
    const rect=owned.has(o.id)&&V?.portraits?.[o.id];
    if(!rect)return small?badge(o.job):'';
    const [index,x,y,w,h]=rect;
    return '<span class="portrait'+(small?' thumb':'')+'" aria-hidden="true"><img alt="" decoding="async" data-sheet="'+index+'" style="left:'+(-100*x/w)+'%;top:'+(-100*y/h)+'%;width:'+(100/w)+'%;height:'+(100/h)+'%"></span>';
  };
  const reveal=async node=>{
    const index=Number(node.dataset.sheet);
    if(!sheets.has(index))sheets.set(index,fetch('/api/crew',{method:'POST',headers:{'content-type':'application/json','x-ark-local':token},
      body:JSON.stringify({action:'sheet',index,expectedProfile:D.active}),signal:signal.signal})
      .then(r=>r.ok?r.blob():null).then(b=>b&&live()?URL.createObjectURL(b):null).catch(()=>null));
    const url=await sheets.get(index);
    if(live()&&node.isConnected){if(url)node.src=url;else node.parentNode.hidden=true}
  };
  function showFaces(host){
    observer?.disconnect();
    observer=new IntersectionObserver(entries=>{
      for(const item of entries)if(item.isIntersecting){observer.unobserve(item.target);void reveal(item.target)}
    },{rootMargin:'220px'});
    for(const node of host.querySelectorAll('[data-sheet]'))observer.observe(node);
  }
  const all=(V?.all??[]).sort((a,b)=>{
    const x=owned.get(a.id),y=owned.get(b.id);return Number(!!y)-Number(!!x)||(y?.elite??0)-(x?.elite??0)||(y?.level??0)-(x?.level??0)||b.stars-a.stars||a.name.localeCompare(b.name,'zh-CN');
  });
  const byId=new Map(all.map(o=>[o.id,o]));
  const reload=async(message='')=>{modal?.close();ctx.reset();if(message)ctx.toast(message);await ctx.route()};
  const rowText=(x)=>x.name+'　'+tier(x.elite)+' '+x.level+'　'+x.potential+' 潜';
  function showImport(){
    preview=null;
    modal=formModal(root,'导入干员表',
      '<p class="subtle">支持一图流 Excel、MAA 干员识别 JSON、CSV 和本工具导出的 JSON。只保留可识别的练度字段，请不要粘贴登录凭据。</p>'+
      field('选择本机文件','<input type="file" id="import-file" accept=".xlsx,.csv,.json,.txt,.tsv">')+
      '<div class="editor-grid">'+field('档案名','<input id="import-label" value="'+e(profile?.label??'我的 B 服')+'" maxlength="35">')+
      field('服务器',sel('import-server',[['B服','B服'],['官服','官服'],['个人','其他']],profile?.server??'B服'))+'</div>'+
      (profile?field('保存位置',sel('import-mode',[['new','新建独立档案'],['merge','合并到当前档案'],['replace','替换当前练度，保留上版']],'new')):'')+
      check('assume-trust','缺失信赖时，按我确认的 100% 录入',false)+
      '<div id="import-preview" class="preview-list"></div>',
      btn('检查文件','preview')+btn('确认导入','saveImport','solid','disabled'));
    on(el(modal,'import-file'),'change',()=>{preview=null;modal.querySelector('[data-do=saveImport]').disabled=true;el(modal,'import-preview').replaceChildren()});
    on(el(modal,'assume-trust'),'change',()=>{preview=null;modal.querySelector('[data-do=saveImport]').disabled=true;el(modal,'import-preview').replaceChildren()});
  }
  function edit(id){
    unit=byId.get(id);if(!unit)return;
    const t=owned.get(id);
    modal=formModal(root,(t?'编辑 ':'录入 ')+unit.label,
      (!profile?'<div class="editor-grid">'+field('档案名','<input id="import-label" value="我的 B 服" maxlength="35">')+
        field('服务器',sel('import-server',[['B服','B服'],['官服','官服'],['个人','其他']],'B服'))+'</div>':'')+
      editFields(unit,t),link('查看干员资料','/manage#entity/operator/'+encodeURIComponent(id),'bordered')+btn('保存练度','saveUnit','solid'));
    on(el(modal,'edit-elite'),'change',ev=>{
      const level=el(modal,'edit-level'),max=unit.levels[+ev.target.value];level.max=max;level.value=Math.min(Number(level.value),max);
    });
  }
  function crew(){
    const now=V.owned,groups=[['已录入',now.length],['六星',now.filter(o=>byId.get(o.id)?.stars===6).length],['精二',now.filter(o=>o.elite===2).length],['技能等级待核',profile?.unknownSkills??0]];
    root.innerHTML='<div class="flow-title"><div><div class="overline">ROSTER　/　个人档案</div><h1>我的干员</h1></div>'+link('生成攻略','#plan','solid')+'</div>'+statusBar(D)+
      (profile?'<div class="roster-stat">'+groups.map(([k,n])=>'<div><span>'+k+'</span><b>'+n+'</b></div>').join('')+'</div>'+
        (now.some(o=>o.observed)?'<p class="subtle">截图中识别到 '+now.filter(o=>o.shownSkill).length+' 个携带技能、'+now.filter(o=>o.shownModule&&o.shownModule!=='none').length+' 个已装备模组分支。点击干员补录等级、专精和信赖。</p>':'')+
        '<div class="crew-tools"><p class="subtle">'+e(src[profile.source]??'本地档案')+' · 第 '+profile.revision+' 版　'+date(profile.updated)+'　·　账号数据保存在这台电脑</p><div class="flow-actions">'+btn('导出练度','exportBox','link')+
        (profile.revision>1?btn('撤回上次修改','undo','link'):'')+btn('切换到访客','logout','link')+btn('移除练度','forget','link danger')+'</div></div>':
        '<div class="flow-info"><b>没有森空岛也能用。</b> 浏览下方干员资料，点击一个名字填写练度即可创建档案，或直接使用示例编队。</div>')+
      tools()+'<div class="op-grid" id="roster"></div>';
    if(!profile)$('owned-filter').value='all';
    function filter(){
      let data=optionList(root,all),v=$('owned-filter').value;
      if(v!=='all')data=data.filter(o=>owned.has(o.id));
      if(v==='missing')data=data.filter(o=>{const x=owned.get(o.id);return x.skillLevel==null||x.trust==null||x.unconfirmed});
      if(v==='modeled')data=data.filter(o=>o.general);
      $('total').textContent=data.length+' 名';
      $('roster').innerHTML=data.map(o=>{
        const t=owned.get(o.id),g=t?gearText(t):'';
        return btn(portrait(o)+'<span class="ophead">'+badge(o.job)+'<span class="opstars">'+'★'.repeat(o.stars)+'</span><small>'+e(cls[o.job])+'</small></span><b>'+tableName(o)+'</b>'+
          '<span class="level">'+(t?tier(t.elite)+' <strong>'+t.level+'</strong>  ·  '+t.potential+' 潜':'录入练度')+'</span>'+
          '<small>'+e(crewLabel(o,t))+'</small><small>'+e(g)+(t?.trust!=null?'　'+t.trust+'%':'')+'</small>',
          'edit','op-card tier-'+o.stars+(t?'':' vacant'),'data-id="'+e(o.id)+'"');
      }).join('')||'<p class="subtle">没有符合筛选的干员。</p>';
      showFaces($('roster'));
    }
    for(const key of ['keyword','job','stars','owned-filter'])on($(key),'input',filter);
    filter();
  }
  const ui={stage:ctx.id?decodeURIComponent(ctx.id):null};
  let picker;
  const source=()=>el(root,'source')?.value??(profile?'personal':'example');
  function chosen(){
    const labels={required:'必上',exclude:'禁用',allow:'备选'};
    return [['required',required],['allow',allowed],['exclude',excluded]].flatMap(([key,set])=>
      [...set].map(s=>btn(e(labels[key]+' '+s)+' ×','remove','chip mark-'+key,'data-key="'+key+'" data-name="'+e(s)+'"'))).join('');
  }
  function showPicks(){
    if(!$('selections'))return;
    $('selections').innerHTML=chosen()||'<span class="subtle">未指定干员，允许求解器自由选人</span>';
    $('allow-group').hidden=!allowed.size;
    $('selected-num').textContent=uniq([...required,...allowed]).length+' 人已选';
  }
  const listByKey=key=>({required,allow:allowed,exclude:excluded})[key];
  function openPicker(){
    const personal=source()==='personal';
    const filter=()=>{
      const allowedList=all.filter(o=>!o.form&&(!personal||owned.has(o.id)));
      const rows=optionList(modal,allowedList);
      el(modal,'total').textContent=rows.length+' 人';
      el(modal,'oper-list').innerHTML=rows.map(o=>{
        const t=owned.get(o.id);
        const set=['required','allow','exclude'].find(n=>listByKey(n).has(o.name));
        const val=set?({required:'必上',allow:'备选',exclude:'禁用'})[set]:'';
        return btn((personal?portrait(o,true):badge(o.job))+'<span><b>'+e(o.name)+'</b><small>'+e((personal&&t?tier(t.elite)+' '+t.level+' · '+t.potential+'潜':cls[o.job]+' · '+o.stars+'星'))+'</small></span><em>'+e(val)+'</em>',
          'pickop','pickop '+(set?'mark-'+set:''),'data-name="'+e(o.name)+'" aria-pressed="'+!!set+'"');
      }).join('')||'<p class="subtle">没有可选干员。请检查档案或筛选条件。</p>';
      showFaces(el(modal,'oper-list'));
      el(modal,'picker-picked').innerHTML=chosen();
      for(const b of modal.querySelectorAll('[data-do="mode"]'))b.classList.toggle('sel',b.dataset.key===whichSet);
      showPicks();
    };
    modal=formModal(root,'选择出战干员',
      '<div class="choice-bar">'+[['required','必须上场'],['allow','允许挑选'],['exclude','禁止编入']].map(([k,v])=>btn(v,'mode','chip','data-key="'+k+'"')).join('')+'</div>'+
      '<p class="subtle">点选干员设定条件，再点同一项取消。指定备选后，只从必上和备选中组队。当前仅适配原版阿米娅。</p>'+
      tools(true)+'<div id="picker-picked" class="selection"></div><div class="picker-grid" id="oper-list"></div>',
      btn('清空选人','clearPicks','bordered')+btn('完成选择','dismiss','solid'));
    picker=filter;for(const key of ['keyword','job','stars'])on(el(modal,key),'input',filter);filter();
  }
  function selectMode(value){
    mode=value;
    root.querySelectorAll('[data-do=preset]').forEach(b=>{
      b.classList.toggle('sel',b.dataset.key===mode);b.setAttribute('aria-pressed',String(b.dataset.key===mode));
    });
    $('mode-desc').textContent=D.presets.find(t=>t.id===mode)?.definition??'';
    $('core-wrap').hidden=mode!=='single_core';
    scheduleCheck();
  }
  function pickStage(){
    const current=$('stage').value;
    activeStage=D.stages.find(o=>o.id===current)??D.stages[0];
    $('stage-code').textContent=activeStage.code;
    $('stage-topic').textContent=activeStage.topic;
    $('stage-name').textContent=activeStage.name;
    $('stage-boss').textContent=activeStage.bosses.length?'首领　'+activeStage.bosses.join(' / '):'标准作战';
    $('stage-about').href='/manage#stage/'+encodeURIComponent(activeStage.id);
    $('stage-note').textContent=activeStage.note;
    const selected=activeStage.id;
    $('stage-art').innerHTML='<span class="subtle">加载地形…</span>';
    account('map',{stage:selected}).then(d=>{
      if(!live()||selected!==activeStage.id)return;
      $('stage-art').innerHTML=cover({stage:activeStage.code,diagram:d,placements:[]},{hero:true});
      $('grid-size').textContent=d.grid[0].length+' × '+d.grid.length+'　/　地形预览';
    }).catch(()=>{if(live()&&$('stage-art')&&activeStage?.id===selected)$('stage-art').textContent='暂未读到地图'});
    $('result').innerHTML='';
    $('nomodule-wrap').hidden=activeStage.code!=='H6-2';$('noModules').checked=false;
    root.querySelectorAll('[data-do=preset]').forEach(b=>{
      const ok=activeStage.modes.includes(b.dataset.key);b.classList.toggle('unavailable',!ok);
      b.title=ok?'':activeStage.note;
    });
    selectMode(mode);
  }
  function payload(){
    const limit=+$('limit').value,stars=+$('rarity').value,maxActions=+$('max-actions').value;
    const q={ref:D.ref,stage:$('stage').value,source:source(),preset:mode,
      prefer:$('goal').value,noRng:$('rng').checked,noRetreat:$('noRetreat').checked,noManual:$('noManual').checked,
      noModules:$('noModules').checked,assumption:$('approx').value,
      required:[...required],exclude:[...excluded],allow:allowed.size||$('locked').checked?uniq([...allowed,...required]):[],locked:$('locked').checked,
      effort:$('depth').value,idea:$('idea').value.trim()};
    if(profile&&q.source==='personal')q.revision=profile.revision;
    if(mode==='single_core'&&$('core').value)q.core=$('core').value;
    if(limit)q.maxOperators=limit;if(stars)q.maxRarity=stars;if(maxActions)q.maxActions=maxActions;
    if($('class').value)q.onlyClasses=[$('class').value];
    return q;
  }
  function previewText(v){
    const warn=v.issues?.length>0;
    const rows=new Map();
    for(const o of v.issues??[]){
      if(!rows.has(o.name))rows.set(o.name,[]);
      rows.get(o.name).push(o.reason);
    }
    const content=[...rows].map(([n,list])=>'<p><b>'+e(n)+'</b>　'+e(list.join('，'))+'</p>').join('');
    const skips=v.skips??v.skipped??[];
    return (warn?'<b class="warn">练度或限制还不满足</b>'+content:'<b>'+e(v.available??0)+' 名干员符合当前模型和名单</b>')+
      (v.info??[]).map(t=>'<p>'+e(t)+'</p>').join('')+
      (skips.length?'<details><summary>未纳入或需注意的干员</summary>'+skips.map(o=>'<p>'+e(o.name+' · '+o.reason)+'</p>').join('')+'</details>':'');
  }
  async function runPreview(n){
    if(!live()||n!==sequence||busy)return;
    const {effort,...q}=payload();
    try{
      const v=await ctx.api('plan_check',q,D.active??'guest');
      if(!live()||n!==sequence)return;
      $('explain').innerHTML=previewText(v);
      $('go').disabled=!v.ready;
    }catch(err){
      if(live()&&n===sequence){$('explain').textContent=err.message;$('go').disabled=true}
    }
  }
  function scheduleCheck(){
    if(busy||!$('go'))return;
    clearTimeout(timer);
    $('result').innerHTML='';
    $('go').disabled=true;$('explain').textContent='正在核对名单与规则…';
    $('guest-note').hidden=source()!=='example';
    $('estimate-wrap').hidden=source()!=='personal'||!(profile?.unknownSkills||profile?.unknownTrust);
    const n=++sequence;
    timer=setTimeout(()=>void runPreview(n),320);
  }
  function showSolution(s){
    const v=$('result');
    if(!s.saved){v.innerHTML='<div class="result-empty"><b>暂时没有合格的解法</b><p>'+e(s.note)+'</p>'+(s.issues?.length?previewText(s):'')+'</div>';return}
    const x=s.saved,ref='#watch/'+x.id+'/'+x.revision,hold=a=>a?.[1]?a.join(' / '):'未测';
    const actionText=t=>({deploy:'部署',redeploy:'再部署',skill:'开技能',retreat:'撤退',device:'放地雷',stop:'关技能'})[t.action]??'操作';
    const stamp=s.audit.counts;
    v.innerHTML='<article class="flow-result"><div class="result-top"><div><div class="overline">模拟全清　/　'+e(s.kills)+' 只敌人</div><h2>'+e(s.title)+'</h2></div>'+
      '<span class="num verdict">'+clock(s.time)+'</span></div>'+
      '<div class="pills">'+s.tags.filter(v=>!['模拟通过','需复核'].includes(v)).slice(0,9).map(t=>pill(t)).join('')+'</div>'+
      '<div class="result-data"><div><small>手动操作</small><b>'+s.actions.length+' 步</b></div><div><small>专项检查</small><b>'+hold(s.checks)+'</b></div><div><small>交叉检查</small><b>'+hold(s.grid)+'</b></div></div>'+
      (s.switchSkill?.length?'<p class="warn">开局前　'+e(s.switchSkill.join('，'))+'</p>':'')+
      (s.estimates?.length?'<p class="warn">估算使用了未确认练度　'+e(s.estimates.join('、'))+'。'+e(s.estimateText??'')+'</p>':'')+
      '<p>'+e(s.state==='fragile'?'已保存为待复核候选。先演习，再记录实战。':'数值验证通过，仍需演习核对。')+'</p>'+
      '<div class="flow-actions">'+link(icon('play',17)+'动态跟打',ref+'/plan','solid')+link('手机打开',ref+'/phone')+link('记录与依据','#mine')+'</div>'+
      '<details><summary>查看动作与风险</summary>'+
      s.actions.map((t,i)=>'<div class="action-row"><span class="num">'+(i+1)+'</span><b>'+e(actionText(t)+' · '+t.name)+'</b><span>'+e(t.cell+' '+(dirs[t.facing]??''))+'</span><small>'+e(t.dp!=null&&['deploy','redeploy','device'].includes(t.action)?t.dp+' 费':t.kills!=null?t.kills+' 杀':clock(t.at))+'</small></div>').join('')+
      '<p>部署位峰值 '+e(s.audit.peak)+'　·　撤退 '+stamp.retreats+'　·　再部署 '+stamp.redeployments+'　·　'+e(s.search?.screened??s.search?.generated??0)+' 组初筛</p>'+
      '<p>'+e(s.risks?.length?'未通过的条件　'+s.risks.join('、'):s.note)+'</p></details></article>';
    v.focus({preventScroll:true});window.scrollTo({top:Math.max(0,v.getBoundingClientRect().top+window.scrollY-90),behavior:'smooth'});
  }
  function plan(){
    const st=D.stages.find(s=>s.id===ui.stage||s.code===ui.stage)??D.stages[0];
    const srcOpt=profile?[['personal',profile.label+' · '+profile.count+' 人'],['example','示例练度']]:[['example','示例练度']];
    root.innerHTML='<div class="flow-title"><div><div class="overline">OPERATIONS　/　本机推演</div><h1>生成攻略</h1></div><div class="flow-actions">'+
      link('切换档案','#crew','bordered')+link('干员与地图','/manage#stages','bordered')+'</div></div>'+
      '<div class="planner"><div class="scenario"><div class="scene-top"><small id="stage-topic"></small><a id="stage-about" href="/manage#stages">关卡资料 '+icon('door',14)+'</a></div>'+
      '<div class="scene-heading"><h2 id="stage-code"></h2><strong id="stage-name"></strong></div><div id="stage-boss"></div>'+
      '<div id="stage-art"></div><div id="grid-size"></div>'+
      '<div class="scene-controls">'+field('选择关卡　·　已适配 '+D.stages.length+' 关',sel('stage',D.stages.map(s=>[s.id,s.code+'　'+s.name]),st.id))+
      '<p id="stage-note" class="subtle"></p>'+field('出战档案',sel('source',srcOpt,profile?'personal':'example'))+
      '<p id="guest-note" class="subtle">当前用示例练度，'+link('导入我的干员','#crew','link')+' 后可按账号计算。</p>'+
      '<div class="flow-actions">'+link('全部关卡与资料','/manage#stages','link')+link('检查更新','#system','link')+'</div></div></div>'+
      '<div class="order"><div class="panel-title"><b>打法预设</b>'+link('规则口径','#rules','link')+'</div>'+
      '<div class="modes">'+D.presets.map(o=>btn(e(o.label),'preset','chip','data-key="'+o.id+'"')).join('')+'</div>'+
      '<p class="subtle" id="mode-desc"></p><div class="twoc">'+field('人数上限',sel('limit',[['0','不限'],...numberOptions(1,12,' 人')],0))+
      field('优先考虑',sel('goal',[['auto','关卡推荐'],['safe','稳定'],['few','少人'],['show','观赏性'],['low','低星'],['early','早摆完']],'auto'))+'</div>'+
      '<div class="panel-title"><b>出战干员</b><span id="selected-num"></span></div><div class="selection" id="selections"></div>'+
      '<div class="selection-bar">'+btn(icon('plus',15)+'选干员','picker')+check('locked','锁定整队，每人都上',false)+'</div><p class="subtle" hidden id="allow-group">备选名单生效，只从必上＋备选中挑人。</p>'+
      '<div id="core-wrap" hidden>'+field('指定核心',sel('core',[['','自动'],...all.filter(o=>o.stars===6&&!o.form&&(!profile||owned.has(o.id))).map(o=>[o.name,o.name])],''))+'</div>'+
      '<div class="more-conditions"><details><summary>更多限制与搜索强度</summary><div class="twoc">'+
        field('职业',sel('class',[['','不限'],...Object.entries(cls)],''))+field('星级上限',sel('rarity',[['0','不限'],...numberOptions(1,6,' 星')],0))+
        field('操作上限',sel('max-actions',[['0','不限'],...numberOptions(1,30,' 步')],0))+field('搜索强度',sel('depth',[['fast','标准'],['deep','深入搜索']],'fast'))+
        '</div><div class="choice-bar">'+check('rng','不靠随机',false)+check('noManual','禁手动技能',false)+check('noRetreat','禁撤退',false)+
        '<span id="nomodule-wrap">'+check('noModules','零模组',false)+'</span></div></details></div>'+
        '<div id="estimate-wrap" hidden>'+field('截图缺失项　·　只用于本次推演',sel('approx',[['confirmed','仅用已填数值'],['standard','试算　技能 7 级 / 信赖 100%'],['specialized','试算　精二所用技能专精上限 / 信赖 100%'],['minimum','试算　技能 1 级 / 信赖 0%']],'confirmed'))+'</div>'+
      '<div class="panel-title"><label for="idea"><b>补充想法</b></label>'+link('模型设置','#system','link')+'</div>'+
      '<textarea id="idea" placeholder="例如 最多3人，必带克洛丝，禁用医疗" maxlength="480"></textarea>'+
      '<div class="model-line">'+sel('provider',[['local','本机规则'],['deepseek','DeepSeek Harness'],['codex','Codex CLI'],['compatible','兼容接口']],'local')+
      btn('请 AI 拆解','suggest','bordered','disabled')+'</div><small id="model-tip">本机规则只接受短句。需要理解自然语言时，可选择模型。</small><div id="proposals"></div>'+
      '<div class="check-area" id="explain" role="status"></div><div class="launch">'+btn(icon('play',19)+'开始计算','solve','solid','id="go" disabled')+
      '<small>只保存通过核验的方案。点击跟打时再生成动态画面。</small></div></div></div><section id="result" tabindex="-1"></section>';
    showPicks();pickStage();
    on($('stage'),'change',pickStage);
    on($('provider'),'change',()=>{
      const local=$('provider').value==='local';root.querySelector('[data-do=suggest]').disabled=local;
      $('model-tip').textContent=local?'仅按本机规则解析短句。':'只发送关卡、打法预设和上方文字，不发送完整档案。选择建议后可继续调整。';
    });
    for(const key of ['limit','rarity','max-actions','class','approx','rng','noManual','noRetreat','noModules','depth','locked','core','goal','source','idea']){
      on($(key),'input',scheduleCheck);
    }
  }
  async function system(){
    const [M,ver]=await Promise.all([model('status'),account('versions')]);if(!live())return;models=M;
    root.innerHTML='<div class="flow-title"><div><div class="overline">SETTINGS　/　运行环境</div><h1>模型与资料</h1></div>'+link('返回生成攻略','#plan','solid')+'</div>'+
      '<div class="settings-grid"><section class="order"><h2>模型调用</h2><p>模拟和动态回放可完全在本机完成。模型负责把自然语言转成几组可检验的条件。确认方案后再计算。</p>'+
      field('选择模型来源',sel('ai-choice',Object.entries(M).map(([k,v])=>[k,v.name]),platform))+
      '<div id="connection"></div><p id="config-msg" hidden></p>'+
      '<details><summary>让 Codex 直接使用本项目</summary><p>在项目文件夹里打开 Codex，告诉它关卡和限制。也可在终端执行以下命令获取 MCP 配置。</p><code>node ai/cli.mjs config</code><p>例如「用我的练度解 SK-1，自忍，最多三人。先报一个方案，等我选中再生成动态回放」。</p></details></section>'+
      '<section class="order"><h2>关卡与干员数据</h2><div class="result-data"><div><small>关卡文件</small><b>'+D.count+'</b></div><div><small>可获取干员</small><b>'+D.operatorCount+'</b></div><div><small>已适配关卡</small><b>'+D.stages.length+'</b></div></div>'+
      '<p>国服社区快照 <code>'+e(D.ref.slice(0,8))+'</code><br>最后检查 '+date(ver.last)+'　·　'+(ver.available?'检测到更新':'本机共 '+ver.history.length+' 个版本')+'</p>'+
      (!ver.history.some(r=>r.rev===ver.examples)?'<div class="flow-info"><b>精选攻略所需的旧版资料尚未载入</b><p>可先生成自己的攻略。补充历史版本后可播放示例，不会切换当前快照。</p>'+btn('补充示例数据','installExamples','bordered')+'</div>':'')+
      '<div class="twoc">'+field('中枢运行期间',sel('policy',[['check','只检查更新'],['sync','同步并校验'],['manual','手动更新']],D.sync.mode))+
      field('检查间隔',sel('hours',[[6,'每 6 小时'],[12,'每 12 小时'],[24,'每天'],[72,'每 3 天'],[168,'每周']],D.sync.hours))+'</div>'+
      '<div class="flow-actions">'+btn('保存设置','settings','bordered')+btn('立即检查','checkData','bordered')+btn('同步数据','syncData','solid')+'</div>'+
      '<p class="subtle">自动检查只涉及公开关卡、干员等资料。个人练度需主动扫码或重新导入。新关需单独适配，旧攻略和旧版本会保留。</p>'+
      '<p id="update-msg" class="flow-info" '+(ver.failed||ver.syncing?'':'hidden')+'>'+e(ver.syncing?'正在同步…':ver.reason??'')+'</p>'+
      '<div class="flow-actions">'+link('查看版本差异','/manage#versions','link')+link('干员资料','/manage#entities','link')+link('地图资料','/manage#stages','link')+'</div></section></div>';
    const connection=()=>{
      platform=$('ai-choice').value;const v=models[platform],codex=platform==='codex';
      $('connection').innerHTML='<p class="flow-info">'+e(codex?v.ready?'已找到 Codex CLI，使用本机登录。':'请安装 Codex CLI 并登录。':platform==='deepseek'?v.ready?'本机已配置 DeepSeek Key。':'已内置 DeepSeek Harness 官方模型组件，使用前需配置自己的 Key。':v.ready?'模型主机　'+v.host:'启动前设置 ARK_MODEL_BASE_URL 指向兼容接口。')+'</p>'+
        field('模型名','<input id="model-name" value="'+e(localStorage.getItem('ark-model-'+platform)??v.model)+'" placeholder="'+(codex?'沿用 Codex 默认模型':'请输入模型名')+'" maxlength="100">')+
        (!codex?field('本次运行的 API Key','<input id="ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="留空则沿用已配置的密钥">'):'')+
        '<div class="flow-actions">'+btn('保存模型选择','setKey','solid')+(!codex?btn('清除本次密钥','clearKey','bordered'):'')+'</div>'+
        '<p class="subtle">'+(codex?'只读临时对话，使用已登录的 Codex 额度。':'输入的密钥仅在当前服务进程保留。也可在启动前配置 '+(platform==='deepseek'?'DEEPSEEK_API_KEY':'ARK_MODEL_API_KEY')+'。模型调用可能收费。')+'</p>';
    };
    on($('ai-choice'),'change',connection);connection();
  }
  function warning(msg){
    if(modal?.open)return renderMessage(modal,'modal-msg',msg,'warn');
    if($('explain')){$('explain').textContent=msg;return}
    ctx.toast(msg);
  }
  async function action(b){
    const k=b.dataset.do,op=b.dataset.name,key=b.dataset.key;
    if(k==='dismiss')return modal.close();
    if(k==='edit')return edit(b.dataset.id);
    if(k==='import')return showImport();
    if(k==='preview'){
      const data=await readUpload(el(modal,'import-file').files[0]);
      preview=await account('preview',{...data,assumeTrust:el(modal,'assume-trust').checked});
      el(modal,'import-preview').innerHTML='<b>可入库 '+preview.operators.length+' 人</b> · 未拥有 '+preview.absent+' · 跳过 '+preview.skipped.length+
        '<p>信赖未知 '+preview.unknownTrust+' 人，技能待核 '+preview.unknownSkills+' 人。</p>'+
        preview.skipped.slice(0,6).map(v=>'<p>第 '+v.row+' 行　'+e(v.reason)+'</p>').join('')+
        preview.operators.slice(0,8).map(v=>'<p>'+e(rowText(v))+'</p>').join('');
      modal.querySelector('[data-do=saveImport]').disabled=false;return;
    }
    if(k==='saveImport'||k==='saveUnit'){
      const manual=k==='saveUnit',mode=manual?'merge':$('import-mode')?.value??'new',up=mode!=='new'&&!!profile;
      if(!manual&&!preview)throw Error('请先检查导入文件');
      if(!manual&&preview.skipped.length&&mode==='replace')throw Error('预览中存在无效行，请合并有效行或新建档案。');
      const name=$('import-label')?.value??profile?.label,server=$('import-server')?.value??profile?.server;
      const saved=await account('store',{manual,label:name,server,mode:up?mode:'replace',
        ...(up?{id:profile.id,revision:profile.revision}:{}),operators:manual?[captureEditor(modal,unit)]:preview.operators});
      return reload('已保存 '+saved.count+' 名干员');
    }
    if(k==='exportBox')return download(await account('portable'),'我的干员.json');
    if(k==='undo'||k==='forget'){
      if(!confirm(k==='undo'?'还原上一次导入或编辑前的练度？':'移除当前档案的练度及上一版？此操作无法撤销。已生成的本地攻略仍保留在数据目录。'))return;
      await account(k,{id:profile.id,revision:profile.revision});return reload('档案已更新');
    }
    if(k==='logout'){await account('choose',{id:null});return reload('已切换到访客')}
    if(k==='preset'){selectMode(key);return}
    if(k==='picker')return openPicker();
    if(k==='mode'){whichSet=key;return picker()}
    if(['pickop','clearPicks','remove'].includes(k)){
      if(k==='clearPicks'){allowed.clear();required.clear();excluded.clear();$('locked').checked=false}
      if(k==='pickop'){
        const had=listByKey(whichSet).has(op);
        required.delete(op);allowed.delete(op);excluded.delete(op);
        if(!had)listByKey(whichSet).add(op);
      }
      if(k==='remove')listByKey(key).delete(op);
      if(modal?.open)picker();else showPicks();scheduleCheck();return;
    }
    if(k==='solve'){
      const q=payload();busy=true;clearTimeout(timer);sequence++;
      const initial=b.innerHTML;const tic=performance.now();
      const setProgress=()=>{b.textContent='正在推演　'+((performance.now()-tic)/1000).toFixed(1)+' 秒'};
      setProgress();const tracking=setInterval(setProgress,300);
      $('explain').textContent='按当前练度筛选、模拟并核对操作。未生成画面。';
      root.querySelectorAll('input,select,textarea,[data-do]').forEach(node=>{if(!node.disabled){node.disabled=true;node.dataset.lockedForRun='yes'}});
      try{
        const r=await ctx.api('plan_solve',{...q,save:true},D.active??'guest');
        if(!live())return;
        $('explain').textContent=r.saved?'已入库，未渲染。选择动态跟打即可播放。':r.note;
        showSolution(r);
      }finally{
        busy=false;clearInterval(tracking);b.innerHTML=initial;
        if(live())for(const node of root.querySelectorAll('[data-locked-for-run]')){node.disabled=false;delete node.dataset.lockedForRun}
      }
      return;
    }
    if(k==='suggest'){
      const q=payload(),provider=$('provider').value;
      const body={idea:q.idea,preset:q.preset,stage:activeStage.code,provider,model:localStorage.getItem('ark-model-'+provider)||''};
      if(!q.idea)throw Error('请先写下想法。');
      $('proposals').textContent='模型正在整理想法，尚未调用求解器。';
      try{
        const x=await model('advise',body);if(!live())return;
        ideas=x.strategies;lastProposal=JSON.stringify(body);
        $('proposals').innerHTML='<p class="subtle">AI 建议，请检查条件。选择一条后再按「开始计算」。</p>'+
          x.missing.map(t=>'<p class="warn">未支持　'+e(t)+'</p>').join('')+
          ideas.map((v,i)=>btn('<b>'+e(D.presets.find(o=>o.id===v.preset)?.label)+'　'+(v.maxOperators?'最多 '+v.maxOperators+' 人':'')+'</b><span>'+e(v.reason)+'</span><small>'+e([v.extras,...v.required.map(t=>'必上 '+t),...v.exclude.map(t=>'禁用 '+t)].filter(Boolean).join(' · '))+'</small>','apply','proposal','data-key="'+i+'"')).join('');
      }catch(err){$('proposals').textContent=err.message}
      return;
    }
    if(k==='apply'){
      const orig=JSON.parse(lastProposal);if(orig.stage!==activeStage.code||orig.idea!==$('idea').value.trim())throw Error('关卡或描述已改动，请重新请求建议。');
      const v=ideas[+key];
      if(mode!=='open'&&v.preset!=='open'&&v.preset!==mode)throw Error('建议与当前预设不同，请先手动调整预设。');
      if(v.maxOperators)$('limit').value=String(Math.min(v.maxOperators,+$('limit').value||12));
      for(const n of v.required)required.add(n);
      for(const n of v.exclude)excluded.add(n);
      $('goal').value=v.prefer;
      if(!$('proposals').querySelector('.original'))$('proposals').prepend(Object.assign(document.createElement('p'),{className:'original',textContent:'原想法　'+orig.idea}));
      $('idea').value=v.extras;showPicks();selectMode(mode==='open'?v.preset:mode);
      ctx.toast('已填入条件，请确认后开始计算');return;
    }
    if(k==='setKey'||k==='clearKey'){
      const value=$('ai-key')?.value??'';
      if(k==='clearKey'||value)models=await model('key',{provider:platform,value:k==='clearKey'?'':value});
      if($('ai-key'))$('ai-key').value='';
      const name=$('model-name').value.trim();
      if(name)localStorage.setItem('ark-model-'+platform,name);else localStorage.removeItem('ark-model-'+platform);
      localStorage.setItem('ark-selected-provider',platform);
      renderMessage(root,'config-msg',k==='clearKey'?'本次输入的 Key 已清除。环境变量不受影响。':'已保存选择。仅主动点击「请 AI 拆解」才会调用模型。');return;
    }
    if(k==='settings'){
      await account('settings',{mode:$('policy').value,hours:+$('hours').value});return renderMessage(root,'update-msg','更新设置已保存。');
    }
    if(k==='installExamples'){
      renderMessage(root,'update-msg','正在下载示例所需的附加资料。你可以继续使用当前版本。');
      try{await account('installExamples');if(live())return reload('示例所需数据已补齐。')}
      catch(err){if(live())renderMessage(root,'update-msg',err.message,'warn')}
      return;
    }
    if(k==='checkData'||k==='syncData'){
      renderMessage(root,'update-msg',k==='checkData'?'正在比对国服快照…':'正在下载和校验新资料，请保留服务窗口…');
      try{
        const r=await ctx.api(k==='syncData'?'sync':'check',{});
        if(!live())return;
        const msg=({installed:'新资料已启用，原版已保留。',unchanged:'当前已是上游最新快照。',available:'有新快照，可以同步。',already_imported:'此版本已在本机，可到管理库查看。'})[r.state]??'操作已完成。';
        if(r.state==='installed')return reload(msg);
        renderMessage(root,'update-msg',msg);
      }catch(err){renderMessage(root,'update-msg',err.message,'warn')}
    }
  }
  on(root,'click',async ev=>{
    const b=ev.target.closest('button[data-do]');if(!b||b.disabled||busy)return;
    const id=b.dataset.do;const lock=['preview','saveImport','saveUnit','suggest','checkData','syncData','installExamples','settings','solve','setKey'].includes(id);
    if(lock)b.disabled=true;
    try{await action(b)}catch(err){warning(err.message)}finally{if(lock)b.disabled=false}
  });
  if(ctx.page==='plan'){
    plan();
    const p=localStorage.getItem('ark-selected-provider');
    if(p&&['deepseek','compatible','codex'].includes(p)){$('provider').value=p;$('provider').dispatchEvent(new Event('change'))}
  }
  if(ctx.page==='crew')crew();
  if(ctx.page==='system'){platform=localStorage.getItem('ark-selected-provider')||'deepseek';await system()}
  if($('profile-choice'))on($('profile-choice'),'change',async ev=>{
    await account('choose',{id:ev.target.value||null});await reload('已切换本地档案');
  });
  return {close};
}
