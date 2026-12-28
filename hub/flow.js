import {chooseStage,unmodeled} from './stage-select.js';
import {esc as e,cover,icon,clock,dirs} from './atlas.js';
const el=(p,k)=>p.querySelector('#'+k);
const drafts=new Map();
export const forgetDrafts=()=>drafts.clear();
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
  if(t.skillLevel==null)return t.shownSkill?'S'+t.shownSkill+' '+(o.skills[t.shownSkill-1]?.name??''):'技能未录入';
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
    if(!closed&&ctx.page==='plan'&&activeStage)remember();
    signal.abort();closed=true;clearTimeout(timer);modal?.close();observer?.disconnect();
    for(const promise of sheets.values())promise.then(url=>{if(url)URL.revokeObjectURL(url)});
    sheets.clear();
  };
  const live=()=>ctx.active()&&!closed;
  const [D,V]=await Promise.all([account('info'),ctx.page!=='system'?account('crew'):null]);
  if(!live()){close();return {close}}
  if(V&&((D.profile?.id??null)!==(V.profile?.id??null)||D.profile?.revision!==V.profile?.revision||D.ref!==V.ref))throw Error('档案已更新，请重新加载');
  profile=D.profile;
  ctx.syncProfile?.(D);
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
  const reload=async(message='')=>{modal?.close();ctx.reset();if(message)ctx.toast(message);if(ctx.page==='crew'&&ctx.id)history.replaceState(null,'','#crew');await ctx.route()};
  const rowText=(x)=>x.name+'　'+tier(x.elite)+' '+x.level+'　'+x.potential+' 潜';
  let scanIndex=0;
  async function inspectUpload(){
    const d=modal,n=++scanIndex,file=el(d,'import-file').files[0],paste=el(d,'import-text').value.trim();
    preview=null;
    const button=d.querySelector('[data-do=saveImport]'),previewBox=el(d,'import-preview');
    button.disabled=true;previewBox.replaceChildren();
    renderMessage(d,'modal-msg','');
    if(!file&&!paste)return;
    previewBox.textContent='正在核对名单…';
    try{
      const data=file?await readUpload(file):{format:'json',data:paste};
      const res=await account('preview',{...data,assumeTrust:false});
      if(!d.open||!live()||n!==scanIndex)return;
      preview=res;
      previewBox.innerHTML='<b>识别到 '+res.operators.length+' 名干员</b>'+
        (res.absent?'<span>　未拥有 '+res.absent+' 名</span>':'')+
        (res.skipped.length?'<p class="warn">跳过 '+res.skipped.length+' 行</p>'+res.skipped.slice(0,4).map(t=>'<p>第 '+t.row+' 行　'+e(t.reason)+'</p>').join(''):'')+
        (res.unknownTrust||res.unknownSkills?'<p>'+[res.unknownTrust?'信赖未知 '+res.unknownTrust+' 人':'',res.unknownSkills?'技能待核 '+res.unknownSkills+' 人':''].filter(Boolean).join('，')+'</p>':'')+
        '<details><summary>预览名单</summary>'+res.operators.map(v=>'<p>'+e(rowText(v))+'</p>').join('')+'</details>';
      button.disabled=false;
    }catch(err){if(live()&&d.open&&n===scanIndex){previewBox.replaceChildren();renderMessage(d,'modal-msg',err.message,'warn')}}
  }
  function showImport(){
    preview=null;
    modal=formModal(root,'导入干员',
      field('JSON、CSV 或 XLSX','<input type="file" id="import-file" accept=".xlsx,.csv,.json,.txt,.tsv">')+
      '<details class="paste-text"><summary>粘贴名单</summary><textarea aria-label="名单内容" id="import-text" rows="4" placeholder="粘贴干员表格或 JSON"></textarea></details>'+
      (profile?field('保存到',sel('import-mode',[['new','新建账号'],['merge','合并到当前账号'],['replace','替换当前练度']],'new')):'')+
      '<div class="editor-grid">'+field('账号名称','<input id="import-label" value="'+e(profile?'账号 '+(D.players.length+1):'我的 B 服')+'" maxlength="35">')+
      field('服务器',sel('import-server',[['B服','B服'],['官服','官服'],['个人','其他']],profile?.server??'B服'))+'</div>'+
      '<div id="import-preview" class="preview-list" role="status"></div>',
      btn('取消','dismiss')+btn('确认导入','saveImport','solid','disabled'));
    const d=modal,label=el(d,'import-label'),channel=el(d,'import-server'),newLabel=label.value;
    if(profile)on(el(d,'import-mode'),'change',ev=>{
      const locked=ev.target.value!=='new';label.disabled=channel.disabled=locked;
      label.value=locked?profile.label:newLabel;if(locked)channel.value=profile.server;
    });
    let pasted=0;
    on(el(d,'import-file'),'change',()=>{clearTimeout(pasted);el(d,'import-text').value='';void inspectUpload()});
    on(el(d,'import-text'),'input',()=>{
      clearTimeout(pasted);el(d,'import-file').value='';scanIndex++;preview=null;
      d.querySelector('[data-do=saveImport]').disabled=true;
      pasted=setTimeout(()=>{if(d.open&&live())void inspectUpload()},220);
    });
    d.addEventListener('close',()=>{if(live()&&location.hash==='#crew/import')history.replaceState(null,'','#crew')},{once:true});
  }
  function edit(id){
    unit=byId.get(id);if(!unit)return;
    const t=owned.get(id);
    modal=formModal(root,(t?'编辑 ':'录入 ')+unit.label,
      (!profile?'<div class="editor-grid">'+field('档案名','<input id="import-label" value="我的 B 服" maxlength="35">')+
        field('服务器',sel('import-server',[['B服','B服'],['官服','官服'],['个人','其他']],'B服'))+'</div>':'')+
      editFields(unit,t),link('查看干员资料','#database/operator/'+encodeURIComponent(id),'bordered')+btn('保存练度','saveUnit','solid'));
    on(el(modal,'edit-elite'),'change',ev=>{
      const level=el(modal,'edit-level'),max=unit.levels[+ev.target.value];level.max=max;level.value=Math.min(Number(level.value),max);
    });
  }
  function crew(){
    const now=V.owned,groups=[['干员',now.length],['六星',now.filter(o=>byId.get(o.id)?.stars===6).length],['精二',now.filter(o=>o.elite===2).length]];
    root.innerHTML='<div class="flow-title"><h1>个人信息</h1><div class="flow-actions">'+btn(icon('loop',17)+'切换账号','accounts','bordered')+
      '<details class="account-more"><summary aria-label="账号管理">'+icon('dot',21)+'</summary><div>'+
      '<a href="/connect">森空岛扫码</a>'+btn('导入练度','import','link')+(profile?btn('修改名称','rename','link')+btn('导出练度','exportBox','link')+
      (profile.revision>1?btn('撤回上次修改','undo','link'):'')+btn('移除练度','forget','link danger'):'')+'</div></details></div></div>'+
      (profile?'<section class="operator-summary"><div><b>'+e(profile.label)+'</b><span>'+e(profile.server)+'</span></div><div class="summary-counts">'+
        groups.map(([k,n])=>'<span>'+k+' <b>'+n+'</b></span>').join('')+'</div></section>':
        '<section class="no-account"><h2>本机访客</h2><p>导入名单或点选干员，建立自己的档案。</p><div class="flow-actions">'+link('森空岛扫码','/connect')+btn('导入练度','import','solid')+'</div></section>')+
      '<h2 class="crew-title">我的干员</h2>'+tools()+'<div class="op-grid" id="roster"></div>';
    const more=root.querySelector('.account-more');
    on(document,'click',ev=>{if(!ev.target.closest('.account-more summary'))more.open=false});
    if(!profile)$('owned-filter').value='all';
    function filter(){
      let data=optionList(root,all),v=$('owned-filter').value;
      if(v!=='all')data=data.filter(o=>owned.has(o.id));
      if(v==='missing')data=data.filter(o=>{const x=owned.get(o.id);return x.skillLevel==null||x.trust==null||x.unconfirmed});
      if(v==='modeled')data=data.filter(o=>o.general);
      $('total').textContent=data.length+' 名';
      $('roster').innerHTML=data.map(o=>{
        const t=owned.get(o.id),g=t?Object.keys(t.modules).length?gearText(t):t.shownModule&&t.shownModule!=='none'?({D:'Δ',A:'α',B:'β'})[t.shownModule]??t.shownModule:'':'';
        return btn(portrait(o)+'<span class="ophead">'+badge(o.job)+'<span class="opstars">'+'★'.repeat(o.stars)+'</span><small>'+e(cls[o.job])+'</small></span><b>'+tableName(o)+'</b>'+
          '<span class="level">'+(t?tier(t.elite)+' <strong>'+t.level+'</strong>  ·  '+t.potential+' 潜':'录入练度')+'</span>'+
          (t?'<small class="card-skill">'+e(crewLabel(o,t))+'</small>':'')+(g?'<span class="card-gear" title="截图分支或已录入的模组">'+e(g)+'</span>':''),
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
    $('selections').innerHTML=chosen()||btn(icon('plus',18)+'选择干员','picker','choose-roster');
    $('allow-group').hidden=!allowed.size;
    const valid=allowed.size+required.size>0;$('lock-wrap').hidden=!valid;$('pick-more').hidden=!valid&&!excluded.size;if(!valid)$('locked').checked=false;
  }
  const listByKey=key=>({required,allow:allowed,exclude:excluded})[key];
  const stageSkill=o=>activeStage.skills?.[o.name]??activeStage.skillIds?.[o.id]??(!activeStage.skills&&!activeStage.skillIds&&o.general?(source()==='personal'&&owned.get(o.id)?.elite===0?1:o.generalSkill??1):null);
  function blocked(op){
    if(!stageSkill(op))return '此关暂未适配';
    if(activeStage.bans?.includes(op.job)||activeStage.banIds?.includes(op.id))return '本关禁用';
    if($('class').value&&op.job!==$('class').value||mode==='snipers'&&op.job!=='SNIPER')return '职业不符';
    if(+$('rarity').value&&op.stars>+$('rarity').value)return '星级超限';
    if(source()==='personal'){
      const x=owned.get(op.id);
      if(!x)return '未拥有';
      if((activeStage.skills||activeStage.skillIds)&&x.elite<2)return '本关需要精二';
      if(assumption==='confirmed'&&(x.skillLevel==null||x.trust==null))return '待补练度';
    }
    if(checkView?.id===activeStage.id){
      const omitted=checkView.skips?.find(s=>s.name===op.name);
      if(omitted)return omitted.reason;
      if(!allowed.size&&!$('locked').checked&&!excluded.has(op.name)&&!$('idea').value.trim()&&checkView.candidates&&!checkView.candidates.includes(op.name))return '与当前条件冲突';
    }
    return '';
  }
  function openPicker(){
    const personal=source()==='personal';
    const filter=()=>{
      const allowedList=all.filter(o=>!o.form&&(!personal||owned.has(o.id)));
      const query=el(modal,'keyword').value.trim();
      const rows=optionList(modal,allowedList).filter(o=>query||!blocked(o)||required.has(o.name)||allowed.has(o.name)||excluded.has(o.name))
        .sort((a,b)=>Number(!!blocked(a))-Number(!!blocked(b)));
      el(modal,'total').textContent=rows.filter(o=>!blocked(o)).length+' 人可选';
      el(modal,'oper-list').innerHTML=rows.map(o=>{
        const t=owned.get(o.id);
        const set=['required','allow','exclude'].find(n=>listByKey(n).has(o.name));
        const val=set?({required:'必上',allow:'备选',exclude:'禁用'})[set]:'';
        const why=blocked(o),k=stageSkill(o);
        const skill=activeStage.code==='H6-2'&&o.name==='蓝毒'&&mode==='idle'?1:k;
        const mark=why||(personal&&t?tier(t.elite)+' '+t.level:cls[o.job]+' · '+o.stars+'星')+(o.skills?.length?' · S'+skill:'');
        return btn((personal?portrait(o,true):badge(o.job))+'<span><b>'+e(o.name)+'</b><small>'+e(mark)+'</small></span><em>'+e(val)+'</em>',
          'pickop','pickop '+(set?'mark-'+set:''),'data-name="'+e(o.name)+'" aria-pressed="'+!!set+'" '+(why&&!set?'disabled':'')+' title="'+e(why||o.skills?.[skill-1]?.name||o.name)+'"');
      }).join('')||'<p class="subtle">'+(query?'没有找到这名干员。':'没有符合限制的干员。请检查练度或筛选条件。')+'</p>';
      showFaces(el(modal,'oper-list'));
      el(modal,'picker-picked').innerHTML=chosen();
      for(const b of modal.querySelectorAll('[data-do="mode"]'))b.classList.toggle('sel',b.dataset.key===whichSet);
      showPicks();
    };
    modal=formModal(root,activeStage.code+'　选择干员',
      '<div class="choice-bar">'+[['required','必须上场'],['allow','备选范围'],['exclude','禁止编入']].map(([k,v])=>btn(v,'mode','chip','data-key="'+k+'"')).join('')+'</div>'+
      '<p class="subtle">只指定必上时，系统会自动补人。选了备选后，只在这两组里找。</p>'+
      tools(true)+'<div id="picker-picked" class="selection"></div><div class="picker-grid" id="oper-list"></div>',
      btn('清空选人','clearPicks','bordered')+btn('完成选择','dismiss','solid'));
    picker=filter;for(const key of ['keyword','job','stars'])on(el(modal,key),'input',filter);filter();
    el(modal,'keyword').focus();
  }
  function selectMode(value){
    mode=value;
    root.querySelectorAll('[data-do=preset]').forEach(b=>{
      b.classList.toggle('sel',b.dataset.key===mode);b.setAttribute('aria-pressed',String(b.dataset.key===mode));
    });
    $('core-wrap').hidden=mode!=='single_core';
    const limited=mode==='line'&&activeStage.formation==='frost';
    $('pair-limits').hidden=$('line-note').hidden=$('pick-area').hidden=$('slot-head').hidden=limited;
    if(limited)$('line-note').textContent='白金、能天使、蓝毒　·　搜索站位与开技时机';
    scheduleCheck();
  }
  function pickStage(resuming=false){
    const restored=resuming?currentDraft:null;
    const current=$('stage').value;
    activeStage=D.stages.find(o=>o.id===current)??D.stages[0];
    $('stage-code').textContent=activeStage.code;
    $('change-level').title='搜索关卡号、名称、活动或首领';
    $('stage-topic').textContent=activeStage.topic;
    const badgeName=activeStage.difficulty==='FOUR_STAR'?'突袭':activeStage.difficulty==='SIX_STAR'?'险地':activeStage.environment==='TOUGH'?'磨难':activeStage.environment==='NORMAL'?'标准':'';
    $('stage-name').textContent=(badgeName?badgeName+'　':'')+activeStage.name;
    $('stage-boss').textContent=activeStage.bosses.length?'首领　'+activeStage.bosses.join(' / '):'';
    $('stage-boss').hidden=!activeStage.bosses.length;
    $('stage-about').href='#database/stage/'+encodeURIComponent(activeStage.id);
    const selected=activeStage.id;
    $('stage-art').innerHTML='<span class="subtle">加载地形…</span>';
    account('map',{stage:selected}).then(d=>{
      if(!live()||selected!==activeStage.id)return;
      $('stage-art').innerHTML=cover({stage:activeStage.code,diagram:d,placements:[]},{hero:true});
      $('stage-art').title=d.grid[0].length+' × '+d.grid.length;
    }).catch(()=>{if(live()&&$('stage-art')&&activeStage?.id===selected)$('stage-art').textContent='暂未读到地图'});
    $('result').innerHTML='';
    $('nomodule-wrap').hidden=activeStage.formation==='rescue';if(!resuming)$('noModules').checked=false;
    root.querySelectorAll('[data-do=preset]').forEach(b=>{
      const ok=activeStage.modes.includes(b.dataset.key);b.classList.toggle('unavailable',!ok);
      b.hidden=!ok;b.disabled=!ok;b.title=D.presets.find(z=>z.id===b.dataset.key)?.definition??'';
    });
    const solo=activeStage.modes.length===1;
    $('stage-plan-mode').textContent=activeStage.formation==='rescue'?'救援与换位':'打法';
    const cap=['hard_07-04','main_07-16'].includes(activeStage.id)?9:12;
    for(const x of $('limit').options)x.disabled=x.hidden=Number(x.value)>cap;
    if(Number($('limit').value)>cap)$('limit').value='0';
    $('limit').options[0].textContent=cap<12?'不限（最多 '+cap+' 人）':'不限';
    $('class').querySelectorAll('option').forEach(o=>{o.disabled=!!activeStage.bans?.includes(o.value)});
    root.querySelector('.modes').hidden=solo;root.querySelector('.plan-input>.panel-title').hidden=solo;
    const concern=activeStage.blocked||activeStage.gaps?.length&&('试算缺少'+activeStage.gaps.slice(0,2).join('、')+(activeStage.gaps.length>2?'等机制':'')+'，仅输出战术草稿。');
    $('stage-scope').hidden=!solo&&!concern;
    $('stage-scope').textContent=concern||activeStage.note||'';
    selectMode(activeStage.modes.includes(mode)?mode:'open');
    if(restored){currentDraft=restored;showSolution(restored,false)}
  }
  function payload(){
    const limit=mode==='line'?3:+$('limit').value,stars=+$('rarity').value,maxActions=+$('max-actions').value;
    const q={ref:D.ref,stage:$('stage').value,source:source(),preset:mode,
      prefer:$('goal').value,noRng:$('rng').checked,noRetreat:$('noRetreat').checked,noManual:$('noManual').checked,
      noModules:$('noModules').checked,assumption,
      required:[...required],exclude:[...excluded],allow:allowed.size||$('locked').checked?uniq([...allowed,...required]):[],locked:$('locked').checked,
      effort:$('depth').value,idea:$('idea').value.trim()};
    if(mode==='line')Object.assign(q,{allow:[],required:[],exclude:[],locked:false});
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
  let checkView=null,assumption=profile?.unknownSkills||profile?.unknownTrust?'standard':'confirmed';
  function detailsView(){
    const v=checkView;if(!v)return;
    const canEstimate=source()==='personal'&&!!(profile?.unknownSkills||profile?.unknownTrust);
    const issues=v.issues??[],skips=v.skips??v.skipped??[];
    const names=uniq(issues.concat(skips).map(t=>t.name)).filter(n=>all.some(o=>o.name===n&&owned.has(o.id)));
    const choices=[['confirmed','按已录入练度'],['standard','技能 7 级，信赖 100%'],['specialized','精二技能专精上限，信赖 100%'],['minimum','技能 1 级，信赖 0%']];
    modal=formModal(root,'核对练度',
      (canEstimate?field('缺少的练度',sel('estimate-choice',choices,assumption))+'<p>试算仅补未知值，模组等级保持原样。</p>':'')+
      '<div class="check-detail">'+previewText({...v,info:v.ready?v.info:[]})+'</div>'+
      (names.length?'<div class="selection">'+names.map(n=>link(e(n)+'　补录','#crew/'+encodeURIComponent(all.find(o=>o.name===n&&owned.has(o.id)).id),'chip')).join('')+'</div>':''),
      btn('返回','dismiss')+(canEstimate?btn('应用','applyEstimate','solid'):''));
  }
  function hint(v){
    const problems=uniq((v.issues??[]).map(o=>o.name)).filter(n=>byId.size&&all.some(a=>a.name===n));
    const count=v.available??0;
    const available=source()==='personal'&&(profile?.unknownSkills||profile?.unknownTrust);
    const text=v.ready?(v.usesEstimates?count+' 人 · 含估算':count+' 人可选'):problems.length?problems.slice(0,3).join('、')+(problems.length>3?' 等':'')+' 需核对':available?'补录或试算练度':'查看限制';
    return btn(e(text)+icon('next',16),'issueDetails','link'+(!v.ready?' warn':''));
  }
  async function runPreview(n){
    if(!live()||n!==sequence||busy)return;
    const {effort,...q}=payload();
    try{
      const v=await ctx.api('plan_check',q,D.active??'guest');
      if(!live()||n!==sequence)return;
      checkView=v;$('explain').innerHTML=hint(v);
      $('go').disabled=!v.ready;
      $('go').innerHTML=icon('play',19)+(activeStage.gaps?.length?'试算草稿':v.usesEstimates?'开始试算':'开始计算');
      if(modal?.open&&picker&&el(modal,'oper-list'))picker();
    }catch(err){
      if(live()&&n===sequence){$('explain').textContent=err.message;$('go').disabled=true}
    }
  }
  function scheduleCheck(){
    if(busy||!$('go'))return;
    clearTimeout(timer);
    currentDraft=null;$('result').innerHTML='';
    checkView=null;$('go').disabled=true;$('explain').textContent='核对中…';
    const missing=source()==='personal'&&(profile?.unknownSkills||profile?.unknownTrust);
    $('estimate-run').hidden=!missing;
    $('estimate-run').textContent=({confirmed:'仅用已录入练度',standard:'缺失练度按七级、信赖 100% 试算',specialized:'缺失项按精二专精上限、信赖 100% 试算',minimum:'缺失项按技能 1 级、信赖 0% 试算'})[assumption];
    $('go').innerHTML=icon('play',19)+(activeStage.gaps?.length?'试算草稿':missing&&assumption!=='confirmed'?'开始试算':'开始计算');
    const n=++sequence;
    if(activeStage.blocked){$('explain').textContent='无法建立完整路线';return}
    timer=setTimeout(()=>void runPreview(n),320);
  }
  function searchText(s){
    const r=s.search??{};
    if(!r.screened)return '';
    const n=r.teams?'搜索 '+r.teams+' 队，'+r.screened+' 个方案':'已试 '+r.screened+' 个方案';
    return n+(r.screenPass!=null?'，'+r.screenPass+' 个通过初筛':'');
  }
  function showSolution(s,move=true){
    const v=$('result');
    if(!s.saved){
      const near=s.search?.closest;
      const closest=near?.total&&s.search.method!=='formation'?'最佳尝试 '+near.kills+'/'+near.total+'，'+near.reason+'。':'';
      v.innerHTML='<div class="result-empty"><b>本轮未找到符合条件的解法</b><p>'+e([searchText(s),closest||s.note].filter(Boolean).join('。'))+'</p>'+(s.issues?.length?previewText(s):'')+'</div>';
      if(move)v.scrollIntoView({block:'nearest'});return;
    }
    const x=s.saved,ref='#watch/'+x.id+'/'+x.revision,hold=a=>a?.[1]?a.join(' / '):'未测';
    const tag=s.state==='draft'?'战术草稿':s.usesEstimates?'含估算':s.risks?.length?'查看复测':s.estimates?.length?'核对练度':s.state==='fragile'?'查看复测':'模拟通过';
    const notes=[s.gaps?.length?'未计入 '+s.gaps.join('、'):null,...s.switchSkill??[],s.estimateText,s.checkNote].filter(Boolean);
    v.innerHTML='<article class="answer-line"><div class="answer-brief"><h2>'+e(s.stage)+'　'+e(s.team.join('、'))+'</h2>'+
      '<div>'+e(s.kills+'/'+s.total+' 击杀　'+s.actions.length+' 步　'+clock(s.time))+'</div>'+(searchText(s)?'<div class="search-summary">'+e(searchText(s))+'</div>':'')+'</div>'+
      '<div class="answer-tools">'+btn(e(tag),'proofResult',['fragile','draft'].includes(s.state)?'link warn':'link')+
      link(icon('play',18)+'播放攻略',ref+'/plan','solid')+'</div></article>';
    const b=v.querySelector('[data-do=proofResult]');
    b.onclick=()=>{
      modal=formModal(root,'复核结果',
        '<div class="check-detail"><p>'+e(s.title)+'</p>'+notes.map(z=>'<p>'+e(z)+'</p>').join('')+
        '<p>复测 '+hold(s.checks)+'　交叉复测 '+hold(s.grid)+(s.search?.minHP!=null?'　最低血量 '+Math.round(100*s.search.minHP)+'%':'')+'</p><p>'+e(s.risks?.length?'未通过的条件　'+s.risks.join('、'):s.note)+'</p></div>',
        link('我的攻略','#mine')+link('手机打开',ref+'/phone','solid'));
    };
    if(move){v.focus({preventScroll:true});v.scrollIntoView({block:'nearest',behavior:'smooth'})}
  }
  const stashKey=(D.active??'guest')+'/'+D.ref;
  const bag=drafts.get(stashKey)??{last:'',stages:new Map()};
  let currentDraft=null;
  function remember(){
    if(ctx.page!=='plan'||!activeStage||!$('go'))return;
    const stage=activeStage.id,fields={};
    for(const id of ['goal','source','core','limit','class','rarity','depth','max-actions','noModules','rng','noRetreat','noManual','locked','idea','provider']){
      const field=$(id);if(field)fields[id]=field.type==='checkbox'?field.checked:field.value;
    }
    const version=profile?.revision??0;
    const fresh={fields,version,mode,allowed:[...allowed],required:[...required],excluded:[...excluded],assumption,result:currentDraft};
    bag.last=stage;bag.stages.set(stage,fresh);
    if(drafts.size>7)drafts.delete(drafts.keys().next().value);
    drafts.set(stashKey,bag);
  }
  function restore(id){
    if(ctx.fresh){
      history.replaceState(null,'','#plan/'+encodeURIComponent(id));
      bag.stages.delete(id);showPicks();return;
    }
    const entry=bag.stages.get(id);
    if(!entry){showPicks();return}
    for(const [k,v] of Object.entries(entry.fields)){
      if(!$(k)||k==='provider')continue;
      if($(k).type==='checkbox')$(k).checked=v;
      else if($(k).tagName!=='SELECT'||[...$(k).options].some(o=>o.value===v))$(k).value=v;
    }
    allowed=new Set(entry.allowed);required=new Set(entry.required);excluded=new Set(entry.excluded);
    if(entry.version===(profile?.revision??0)){
      assumption=entry.assumption;
      currentDraft=entry.result;
    }
    mode=entry.mode;showPicks();
  }
  function openStages(filter='all',keyword=''){
    modal=chooseStage(root,{api:ctx.api,active:live,selected:activeStage?.id??ui.stage,ref:D.ref,filter,keyword});
  }
  async function plan(){
    const selected=ui.stage||bag.last;
    let st=D.stages.find(s=>s.id===selected);
    if(!st&&selected){
      try{
        const resp=await ctx.api('plan_options',{stage:selected,ref:D.ref});
        if(!live())return;
        st=resp.stages[0];
      }catch(err){if(live())ctx.toast(err.message)}
      if(!st){await unmodeled(root,ctx,D.ref,selected,openStages);return}
      D.stages.push(st);
    }
    st??=D.stages[0];
    if(!st){root.innerHTML='<button class="bordered" id="change-level">搜索或切换关卡</button>';on($('change-level'),'click',()=>openStages());return}
    const srcOpt=profile?[['personal',profile.label+' · '+profile.count+' 人'],['example','示例练度']]:[['example','示例练度']];
    root.innerHTML='<div class="flow-title"><h1>生成攻略</h1></div>'+
      '<div class="planner"><section class="scenario"><div class="scene-top"><span id="stage-topic"></span><a class="link" id="stage-about" href="#database/stage">关卡详情 '+icon('next',15)+'</a></div>'+
      '<div class="scene-heading"><h2 id="stage-code"></h2><strong id="stage-name"></strong></div><div id="stage-boss"></div>'+
      '<div id="stage-art"></div><div class="scene-controls"><input type="hidden" id="stage" value="'+e(st.id)+'">'+
      '<button class="open-stages" id="change-level" aria-label="搜索或切换关卡" type="button">'+icon('search',19)+'<span>搜索或切换关卡</span>'+icon('next',16)+'</button>'+field('练度',sel('source',srcOpt,profile?'personal':'example'))+btn('','issueDetails','estimate-run','id="estimate-run" hidden')+'</div></section>'+
      '<section class="order plan-input"><div class="panel-title"><b id="stage-plan-mode">打法</b>'+link('流派规则','#rules','link')+'</div>'+
      '<div id="stage-scope" hidden></div><div class="modes">'+D.presets.map(o=>btn(e(o.label),'preset','chip','data-key="'+o.id+'" title="'+e(o.definition)+'"')).join('')+'</div>'+
      '<div id="line-note" hidden></div><div class="twoc" id="pair-limits">'+field('人数上限',sel('limit',[['0','不限'],...numberOptions(1,12,' 人')],0))+
      field('优先考虑',sel('goal',[['auto','关卡推荐'],['safe','稳定'],['few','少人'],['show','观赏性'],['low','低星'],['early','早摆完']],'auto'))+'</div>'+
      '<div id="slot-head" class="panel-title"><b id="slot-header">出战干员</b>'+btn('调整','picker','link','id="pick-more" hidden')+'</div>'+
      '<div id="pick-area"><div class="selection" id="selections"></div><div class="selection-bar" id="lock-wrap" hidden>'+check('locked','锁定整队',false)+'<span hidden id="allow-group">仅从必上和备选中组队</span></div></div>'+
      '<div id="core-wrap" hidden>'+field('指定核心',sel('core',[['','自动'],...all.filter(o=>o.stars===6&&!o.form).map(o=>[o.name,o.name])],''))+'</div>'+
      '<div class="more-conditions"><details><summary>更多限制</summary><div class="twoc">'+
        field('职业',sel('class',[['','不限'],...Object.entries(cls)],''))+field('星级上限',sel('rarity',[['0','不限'],...numberOptions(1,6,' 星')],0))+
        field('操作上限',sel('max-actions',[['0','不限'],...numberOptions(1,30,' 步')],0))+field('搜索强度',sel('depth',[['fast','标准'],['deep','深入搜索']],'fast'))+
        '</div><div class="choice-bar">'+check('rng','不靠随机',false)+check('noManual','禁手动技能',false)+check('noRetreat','禁撤退',false)+
        '<span id="nomodule-wrap">'+check('noModules','零模组',false)+'</span></div></details></div>'+
      '<div class="ideas"><textarea aria-label="补充想法" id="idea" placeholder="还有什么要求？例如，禁用医疗" maxlength="480"></textarea>'+
        '<div class="model-line">'+sel('provider',[['local','本机规则'],['deepseek','DeepSeek Harness'],['codex','Codex CLI'],['compatible','兼容接口']],'local')+
        btn('AI 拆解','suggest','bordered','disabled hidden')+'</div></div><div id="proposals"></div>'+
      '<div class="launch"><div id="explain" role="status"></div>'+btn(icon('play',19)+'开始计算','solve','solid','id="go" disabled')+
      '</div></section></div><section id="result" tabindex="-1"></section>';
    $('provider').setAttribute('aria-label','模型来源');restore(st.id);pickStage(true);
    on($('change-level'),'click',()=>openStages());
    on($('provider'),'change',()=>{
      const local=$('provider').value==='local';root.querySelector('[data-do=suggest]').disabled=local;
      const button=root.querySelector('[data-do=suggest]');button.hidden=local;button.title='只发送关卡、预设和输入的文字';
    });
    for(const key of ['limit','rarity','max-actions','class','rng','noManual','noRetreat','noModules','depth','locked','core','goal','source','idea']){
      on($(key),'input',scheduleCheck);
    }
  }
  async function system(){
    const [M,ver]=await Promise.all([model('status'),account('versions')]);if(!live())return;models=M;
    root.innerHTML='<div class="flow-title"><h1>设置</h1></div>'+
      '<div class="prefs"><section class="prefs-section"><h2>模型</h2>'+
      field('调用方式',sel('ai-choice',Object.entries(M).map(([k,v])=>[k,v.name]),platform))+
      '<div id="connection"></div><p id="config-msg" hidden></p>'+
      '<details class="cli-config"><summary>连接 Codex 与 MCP</summary><code>node ai/cli.mjs config</code></details></section>'+
      '<section class="prefs-section"><h2>数据库</h2>'+
      '<div class="pref-row"><span>国服 '+e(D.ref.slice(0,8))+'</span><span>'+e(ver.available?'有可用更新':ver.last?'上次检查 '+date(ver.last):'尚未检查')+'</span></div>'+
      (!ver.history.some(r=>r.rev===ver.examples)?btn('补充示例数据','installExamples','bordered'):'')+
      '<div class="twoc">'+field('更新方式',sel('policy',[['check','仅检查'],['sync','自动同步'],['manual','手动更新']],D.sync.mode))+
      field('运行期间',sel('hours',[[6,'每 6 小时'],[12,'每 12 小时'],[24,'每天'],[72,'每 3 天'],[168,'每周']],D.sync.hours))+'</div>'+
      '<div class="flow-actions">'+btn('保存','settings','bordered')+btn('检查更新','checkData','bordered')+btn('立即同步','syncData','solid')+'</div>'+
      '<p id="update-msg" class="flow-info" '+(ver.failed||ver.syncing?'':'hidden')+'>'+e(ver.syncing?'正在同步…':ver.reason??'')+'</p>'+
      '<details class="cli-config"><summary>版本与维护</summary><div class="flow-actions">'+link('版本对比','/manage#versions','link')+link('存档管理','/manage#guides','link')+'</div></details></section></div>';
    const connection=()=>{
      platform=$('ai-choice').value;const v=models[platform],codex=platform==='codex';
      $('connection').innerHTML='<p class="flow-info">'+e(codex?v.ready?'已找到 Codex CLI，使用本机登录。':'请安装 Codex CLI 并登录。':platform==='deepseek'?v.ready?'本机已配置 DeepSeek Key。':'连接 DeepSeek 需要自己的密钥。':v.ready?'模型主机　'+v.host:'启动前设置 ARK_MODEL_BASE_URL 指向兼容接口。')+'</p>'+
        field('模型名','<input id="model-name" value="'+e(localStorage.getItem('ark-model-'+platform)??v.model)+'" placeholder="'+(codex?'沿用 Codex 默认模型':'请输入模型名')+'" maxlength="100">')+
        (!codex?field('API Key','<input id="ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="留空则沿用已配置的密钥">'):'')+
        '<div class="flow-actions">'+btn('保存','setKey','solid')+(!codex?btn('清除密钥','clearKey','bordered'):'')+'</div>'+
        '<p class="subtle">'+(codex?'只读临时对话，使用已登录的 Codex 额度。':'密钥仅本次有效，调用可能产生费用。')+'</p>';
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
    if(k==='dismiss'){if(ctx.page==='crew'&&ctx.id)history.replaceState(null,'','#crew');return modal.close()}
    if(k==='accounts')return ctx.openAccount();
    if(k==='rename'){
      modal=formModal(root,'修改名称',field('账号名称','<input id="newname" value="'+e(profile.label)+'" maxlength="35">'),btn('取消','dismiss')+btn('保存','changeName','solid'));return;
    }
    if(k==='changeName'){
      await account('rename',{id:profile.id,revision:profile.revision,label:el(modal,'newname').value.trim(),expectedProfile:D.active});
      return reload('名称已更新');
    }
    if(k==='edit')return edit(b.dataset.id);
    if(k==='import')return showImport();
    if(k==='saveImport'||k==='saveUnit'){
      const manual=k==='saveUnit',mode=manual?'merge':$('import-mode')?.value??'new',up=mode!=='new'&&!!profile;
      if(!manual&&!preview)throw Error('请先检查导入文件');
      if(!manual&&preview.skipped.length&&mode==='replace')throw Error('预览中存在无效行，请合并有效行或新建档案。');
      const name=$('import-label')?.value??profile?.label,server=$('import-server')?.value??profile?.server;
      const original=unit&&owned.get(unit.id);
      const prior=original?.observed?{observed:true,shownModule:original.shownModule,shownSkill:original.shownSkill}:{};
      const saved=await account('store',{manual,label:name,server,mode:up?mode:'replace',expectedProfile:D.active??'guest',
        ...(up?{id:profile.id,revision:profile.revision}:{}),operators:manual?[{...prior,...captureEditor(modal,unit)}]:preview.operators});
      return reload('已保存 '+saved.count+' 名干员');
    }
    if(k==='exportBox')return download(await account('portable',{expectedProfile:D.active}),'我的干员.json');
    if(k==='undo'||k==='forget'){
      if(!confirm(k==='undo'?'还原上一次导入或编辑前的练度？':'移除当前档案的练度及上一版？此操作无法撤销。已生成的本地攻略仍保留在数据目录。'))return;
      await account(k,{id:profile.id,revision:profile.revision,expectedProfile:D.active});return reload('档案已更新');
    }
    if(k==='issueDetails'){if(!checkView&&$('estimate-run')===b)checkView={issues:[],skips:[],available:0};return detailsView()}
    if(k==='applyEstimate'){assumption=el(modal,'estimate-choice').value;modal.close();scheduleCheck();return}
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
      $('result').innerHTML='';currentDraft=null;root.querySelector('.planner').classList.add('solving');
      $('explain').textContent=mode==='line'?'正在搜索站位与时机…':'正在搜索阵容与站位…';
      root.querySelectorAll('input,select,textarea,button').forEach(node=>{if(!node.disabled){node.disabled=true;node.dataset.lockedForRun='yes'}});
      try{
        const r=await ctx.api('plan_solve',{...q,save:true},D.active??'guest');
        if(!live())return;
        $('explain').innerHTML=checkView?hint(checkView):'';
        currentDraft=r;showSolution(r);remember();
      }finally{
        busy=false;clearInterval(tracking);b.innerHTML=initial;
        if(live())root.querySelector('.planner')?.classList.remove('solving');
        if(live()){
          for(const node of root.querySelectorAll('[data-locked-for-run]')){node.disabled=false;delete node.dataset.lockedForRun}
          if(!currentDraft)$('explain').innerHTML=checkView?hint(checkView):'';
        }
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
      renderMessage(root,'config-msg',k==='clearKey'?'本次输入的 Key 已清除。环境变量不受影响。':'模型选择已保存。');return;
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
    const id=b.dataset.do;const lock=['saveImport','saveUnit','suggest','checkData','syncData','installExamples','settings','solve','setKey'].includes(id);
    if(lock)b.disabled=true;
    try{await action(b)}catch(err){warning(err.message)}finally{if(lock)b.disabled=false}
  });
  if(ctx.page==='plan'){
    await plan();if(!live())return {close};
    const p=localStorage.getItem('ark-selected-provider');
    if($('provider')&&p&&['deepseek','compatible','codex'].includes(p)){$('provider').value=p;$('provider').dispatchEvent(new Event('change'))}
  }
  if(ctx.page==='crew'){crew();if(ui.stage==='import')showImport();else if(byId.has(ui.stage))edit(ui.stage)}
  if(ctx.page==='system'){platform=localStorage.getItem('ark-selected-provider')||'deepseek';await system()}
  return {close};
}
