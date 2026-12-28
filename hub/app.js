const $=id=>document.getElementById(id);
const token=document.querySelector('meta[name=ark-local]').content;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const tag=(label,scheme='')=>'<span class="chip '+scheme+'">'+esc(label)+'</span>';
const icon=k=>'<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none">'+({
  play:'<path d="M6 4L19 12L6 20Z" fill="currentColor"/>',plus:'<path d="M12 4V20M4 12H20"/>',
  reload:'<path d="M20 10a8 8 0 1 0 -1 6M20 4v6h-6"/>',open:'<path d="M5 19 18 6M8 6h10v10"/>',
  run:'<path d="M5 4h5v5H5zM14 15h5v5h-5zM7 9v8h7M16 11V4m-3 3 3-3 3 3"/>',
  save:'<path d="M4 14v6h16v-6M12 3v12m-5-5 5 5 5-5"/>'
})[k]+'</svg>';
const btn=(action,label,cls='',data={},glyph)=>'<button type="button" class="'+cls+'" data-action="'+action+'" '+Object.entries(data).map(([k,v])=>'data-'+k+'="'+esc(v)+'"').join(' ')+'>'+(glyph?icon(glyph):'')+esc(label)+'</button>';
const item=(id,label,selected)=>'<option value="'+esc(id)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
const select=(key,title,choices,value='')=>'<select data-filter="'+key+'" aria-label="'+esc(title)+'">'+(title?item('',title,!value):'')+choices.map(([k,t])=>item(k,t,k===value)).join('')+'</select>';
const empty=(title,text='')=>'<div class="empty"><b>'+esc(title)+'</b>'+esc(text)+'</div>';
const raw=(obj,title='查看结构化数据')=>'<details><summary>'+esc(title)+'</summary><pre>'+esc(JSON.stringify(obj,null,2))+'</pre></details>';
const sub=t=>'<span class="sub">'+esc(t)+'</span>';
const clock=t=>Number.isFinite(t)?String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0'):'—';
const date=v=>v?new Date(typeof v==='number'?v*1000:v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'暂无';
const digits=v=>v?.toLocaleString('zh-CN')??'—';
const explain={NORMAL:'普通',FOUR_STAR:'突袭',SIX_STAR:'高难'};
const difficulty=s=>(explain[s.difficulty]??s.difficulty)+({NONE:'',NORMAL:' · 标准',EASY:' · 剧情',TOUGH:' · 磨难',ALL:''}[s.environment]??'');
const support=s=>s.support==='approximate'?tag('可模拟','ok'):s.kind==='story'?tag('剧情'):s.kind==='unresolved'?tag('缺地图','warn'):tag(s.hasMap?'仅资料':'仅元数据');
const trials={unverified:'待实战',passed:'玩家通过',failed:'玩家失败',inconclusive:'待确认'};
const fresh={current:'当前版本','same-inputs':'相关数据未变',revalidated:'新版复算一致',review:'待复核',missing:'目标版本缺关卡'};
const modeKey=x=>({main:'主线',activity:'活动',daily:'物资筹备'}[x]??info?.modes.find(m=>m.mode===x)?.label??x);
const entityNames={operator:'干员',enemy:'敌人',skill:'技能',module:'模组',event:'活动',rogueItem:'集成战略道具',tile:'地形'};
const routes={guides:'攻略库',stages:'关卡',entities:'干员与资料',versions:'数据版本'};
const skillType=k=>({MANUAL:'手动',AUTO:'自动',PASSIVE:'被动',NONE:'无'}[k]??k);
const kindOf=g=>g.kind==='simulation'?'模拟':g.kind==='negative'?'失败样例':'攻略笔记';
const robust=g=>g.summary?.eligible&&g.summary.checks[0]===g.summary.checks[1]&&g.summary.grid?.[0]===g.summary.grid?.[1]&&(!g.summary.sensitivity||g.summary.sensitivity.held===g.summary.sensitivity.total);
const grade=g=>g.kind==='guide'?tag('手记','sky'):g.kind==='negative'?tag('模拟失败','bad'):robust(g)?tag('模拟通过','ok'):tag('部分未过','warn');
const testTag=g=>tag(trials[g.playtest],g.playtest==='passed'?'ok':g.playtest==='failed'?'bad':'');
const stale=g=>['review','missing'].includes(g.freshness.state);
const who=g=>({id:g.id,revision:g.revision});
const ops=(arr=[])=>[...new Set(arr)].join('、');
let info,page,seq=0,modalSeq=0,toastHandle,debounce,guide=null,stage=null,featured,track,trackStep=0;
const perPage=12,filters={guides:{},stages:{},entities:{kind:'operator'},versions:{kind:'stage'}};
const byRev=()=>info?.rev;
async function api(name,args={}){
  const r=await fetch('/api/call',{method:'POST',headers:{'Content-Type':'application/json','X-Ark-Local':token},body:JSON.stringify({name,args})});
  let obj;
  try{obj=await r.json();}catch{throw Error('本地服务连接已改变，请刷新页面。');}
  if(!r.ok||obj.error)throw Object.assign(Error(obj.error||'读取失败'),obj);
  return obj;
}
function toast(s){
  clearTimeout(toastHandle);$('toast').textContent=s;$('toast').hidden=false;
  toastHandle=setTimeout(()=>{$('toast').hidden=true;},4300);
}
function display(title,html){
  $('sheet-title').textContent=title;$('body').innerHTML=html;
  if(!$('sheet').open)$('sheet').showModal();
  $('sheet').scrollTop=0;
}
function dismiss(){modalSeq++;$('sheet').close();}
function play(url,title){
  $('save-frame').disabled=true;
  $('movie').src=url;$('open-player').href=url;$('player-title').textContent=title??'动态回放';
  $('player').showModal();
}
let pendingFrame;
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==$('movie').contentWindow||!$('player').open)return;
  if(e.data?.type==='ark-ready')$('save-frame').disabled=false;
  if(e.data?.type==='ark-layout'&&pendingFrame){
    const resolve=pendingFrame;pendingFrame=null;resolve(e.data);
  }
});
async function captureFrame(){
  const frame=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pendingFrame=null;reject(Error('无法取得回放状态，请重新打开。'));},4000);
    pendingFrame=value=>{clearTimeout(timer);resolve(value);};
    $('movie').contentWindow.postMessage({type:'ark-request-layout'},location.origin);
  });
    if(frame.compare)throw Error('当前正在对照试算，切回原方案后可存为攻略。');
    const {request,stage,ref,plan}=frame;
    const s=await api('simulate',{stage,ref,plan,request,save:true,title:request.stage+' · '+(new Set(plan.map(p=>p.name)).size+(request.bench?.length??0))+' 人 · '+(frame.custom?'调整时间':'回放存档'),
    notes:'来自回放页。已按此版本的费用和顺序重新计算。未实战。'});
  if(!s.saved)throw Error(s.note??'这套布局无法保存');
  $('player').close();
  await refresh();spotlight();renderList();await showGuide(s.saved.id,s.saved.revision);
}
$('player').onclose=()=>{$('movie').removeAttribute('src');};
for(const d of [$('sheet'),$('player')])d.addEventListener('click',e=>{
  if(e.target!==d)return;
  const r=d.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
});
function errorView(e){
  const choices=(e.candidates??[]).filter(c=>c.mode).map(c=>'<div class="line row"><div><b>'+esc(c.code+' '+c.name)+'</b>'+sub(c.topic+' · '+difficulty(c))+'</div>'+btn('stage','查看','small',{id:c.id})+'</div>').join('');
  display('需要核对','<div class="banner warn">'+esc(e.message)+'</div>'+choices+(!info?btn('sync','下载国服数据','main',{},'reload'):''));
}
const heading=(keys,cls)=>'<div class="tr th '+cls+'">'+keys.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>';
function column(n){let v='';do{v=String.fromCharCode(n%26+65)+v;n=Math.floor(n/26)-1;}while(n>=0);return v;}
function drawMap(s,steps=[],hero=false){
  const map=s.map;if(!map?.symbols?.length)return '';
  const h=map.symbols.length,w=map.symbols[0].length,unit=42,pad=hero?9:27;
  const special=new Set(map.special.map(x=>x.cell));
  const specialKey=new Map(map.special.map(x=>[x.cell,x.tile]));
  const fill={m:'#d9d2b7',h:'#748f9d','+':'#9bb5aa','#':'#213c49','.':'#9d9785',F:'#73395a',S:'#763e3b',E:'#205780','!':'#415561'};
  const arrow={N:'↑',S:'↓',W:'←',E:'→'},colors=['#236bb2','#0b8066','#ad5b1a','#7852a8','#a63c5c','#31748a'];
  const text=(x,y,v,sz=14,c='#d5e6e9',bold=500)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+c+'" font-size="'+sz+'" font-weight="'+bold+'">'+esc(v)+'</text>';
  let out='<svg role="img" aria-label="'+esc(s.code+' 关卡示意图')+'" class="'+(hero?'mapart':'mini')+'" viewBox="0 0 '+(pad*2+w*unit)+' '+(pad*2+h*unit)+'">';
  if(!hero)for(let c=0;c<w;c++)out+=text(pad+(c+.5)*unit,18,column(c));
  for(const [r,line] of map.symbols.entries()){
    if(!hero)out+=text(11,pad+r*unit+26,r+1);
    for(const [c,k] of [...line].entries()){
      const pos=column(c)+(r+1),x=pad+unit*c+1,y=pad+unit*r+1;
      const p=steps.find(t=>t.cell===pos),sp=special.has(pos),tile=sp?'#64547e':fill[k]??'#25434f';
      const glyph=p?String(p.n)+arrow[p.facing]:({F:'飞',S:'入',E:'终','!':'×','+':'＋','#':'·',h:'⌃',m:'', '.':'／'}[k]??'');
      const border=p?'#f4fffb':({F:'#ffa7d1',S:'#ff9784',E:'#8acfff'}[k]??(sp?'#d3bcff':'none'));
      out+='<g data-map-cell="'+pos+'" transform="translate('+x+' '+y+')"><title>'+esc(pos+(p?' '+p.name:''))+'</title>'+
        '<rect x="1" y="1" width="38" height="38" rx="4" fill="'+(p?colors[(p.n-1)%colors.length]:tile)+'" stroke="'+border+'" stroke-width="1.5"/>'+
        text(20,26,p?glyph:specialKey.get(pos)==='tile_balloon_fbd'?'◯':sp?'◇':glyph,17,p?'white':k==='#'?'#526b76':k==='S'?'#ffcbbd':k==='E'?'#b5defd':'#dbe9ee',650)+'</g>';
    }
  }
  return out+'</svg>';
}
async function loadSpot(){
  const focus='example-h74-hunters';
  try{
    const g=await api('guide_read',{id:focus,revision:1,ref:byRev()});
    const s=await api('stage_detail',{stage:g.stageId,view:'map',ref:g.rev});
    featured={s,g};
  }catch{featured=null;}
}
function spotlight(){
  const host=$('spot');host.hidden=page!=='guides'||!featured;
  if(host.hidden)return;
  const {s,g}=featured;
  host.innerHTML='<div class="spot-text"><div class="eyebrow">'+esc('绝境首领　/　'+s.topic)+'</div><h2><span class="code">'+esc(s.code)+'</span>'+esc(s.name)+'</h2>'+
    '<p>'+esc(ops(g.operators))+'</p><p class="sub">'+esc('深海三人　·　全地面夹击爱国者　·　'+(stale(g)?'旧版待复核':trials[g.playtest]))+'</p>'+
    '<div class="actions">'+'<a class="button main" href="/#watch/example-h74-hunters">看三人夹击</a>'+btn('rescue','H8-4 对照','',{title:'H8-4'},'play')+
    btn('patriot','7-18 爱国者','',{title:'7-18 爱国者'})+
    btn('challenges','自忍与单核','',{title:'挑战回放'})+'</div></div>'+drawMap(s,g.steps.filter(p=>!g.steps.some(n=>n.name===p.name&&n.n>p.n)),true);
}
async function refresh(){
  info=await api('status');
  const different=info.remote&&info.remote!==info.active;
  $('version').innerHTML='<i class="'+(different?'amber':'')+'"></i>'+(different?'版本有差异':'国服数据')+' <span class="mono">'+esc(info.rev.slice(0,8))+'</span>';
  $('foot').textContent='模拟器 v'+info.model+'　·　'+info.adapted.length+' 关可算　·　高难攻略见精选页';
  await loadSpot();
}
function navigate(key,f){
  if(f)filters[key]=f;
  dismiss();
  if(location.hash==='#'+key)route();else location.hash=key;
}
function pageHead(){
  const f=filters[page],count=info.stats;
  const modeChoices=info.modes.toSorted((a,b)=>Number(!['activity','main'].includes(a.mode))-Number(!['activity','main'].includes(b.mode))).map(x=>[x.mode,x.label]);
  const search=hint=>'<div class="search"><input id="search" type="search" value="'+esc(f.query)+'" placeholder="'+esc(hint)+'" aria-label="'+esc(hint)+'" autocomplete="off"></div>';
  const check=(k,t)=>'<label class="check"><input data-filter="'+k+'" type="checkbox" '+(f[k]?'checked':'')+'>'+esc(t)+'</label>';
  const filterMode=()=>select('mode','全部玩法',modeChoices,f.mode);
  $('title').textContent=routes[page];
  $('kicker').textContent='';$('head-actions').innerHTML='';$('filters').innerHTML='';
  if(page==='guides'){
    $('head-actions').innerHTML=btn('note','记攻略','',{},'plus')+btn('solve','按条件求解','main',{},'run');
    $('filters').innerHTML=search('搜关卡、干员或攻略内容')+filterMode()+select('kind','全部类型',[['simulation','模拟方案'],['guide','攻略笔记'],['negative','失败样例']],f.kind)+
      select('playtest','实战状态',Object.entries(trials),f.playtest)+select('freshness','版本状态',Object.entries(fresh),f.freshness);
  }
  if(page==='stages'){
    $('kicker').textContent=digits(count.stageRecords)+' 条索引　·　'+digits(count.withGrid)+' 张有地形的地图　·　'+info.adapted.length+' 关可算';
    $('head-actions').innerHTML=btn('check','检查更新','',{},'reload');
    $('filters').innerHTML=search('搜代号、名称、活动名或唯一 ID')+filterMode()+select('difficulty','全部难度',Object.entries(explain),f.difficulty)+
      select('environment','全部环境',[['NORMAL','标准'],['EASY','剧情'],['TOUGH','磨难']],f.environment)+check('adapted','只看可模拟');
  }
  if(page==='entities'){
    $('kicker').textContent=digits(count.obtainable)+' 位可获取干员　·　'+digits(count.enemy)+' 个敌人条目　·　'+digits(count.skill)+' 个技能条目';
    $('filters').innerHTML=search('搜名称、分支或唯一 ID')+select('kind','',Object.entries(entityNames),f.kind)+
      (f.kind==='operator'?select('rarity','全部星级',[6,5,4,3,2,1].map(k=>[String(k),k+' 星']),String(f.rarity??''))+check('modeled','只看已建模'):'');
  }
  if(page==='versions'){
    $('kicker').textContent='国服社区数据　/　按需同步';
    $('head-actions').innerHTML=btn('check','检查更新','',{},'reload')+btn('sync','同步数据','main',{},'save');
  }
}
function route(){
  const name=location.hash.slice(1);
  if(name.startsWith('guide/')){page='guides';const [,id,rev]=name.split('/');showGuide(id,Number(rev)||undefined).catch(errorView);}
  else if(name.startsWith('entity/operator/')){page='entities';showEntity('operator',decodeURIComponent(name.slice(16))).catch(errorView);}
  else if(name.startsWith('stage/')){page='stages';showStage(decodeURIComponent(name.slice(6))).catch(errorView);}
  else if(name.startsWith('trial/')){page='guides';const [,id,rev]=name.split('/');showGuide(id,Number(rev)||undefined).then(()=>editTrial()).catch(errorView);}
  else{page=Object.hasOwn(routes,name)?name:'guides';if($('sheet').open)dismiss();}
  clearTimeout(debounce);
  for(const a of $('nav').children){if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  document.title=routes[page]+' · 明日方舟';
  spotlight();pageHead();renderList();window.scrollTo({top:0});
}
function guideRow(g){
  const s=g.summary,v=who(g),hasSim=g.canReplay;
  const left='<span class="code">'+esc(g.stage||'—')+'</span><span class="entry">'+esc(g.name)+'</span>'+sub(modeKey(g.mode)+' · '+difficulty(g)+' · v'+g.revision);
  const mid='<span class="entry">'+esc(g.title)+'</span>'+sub(ops(g.operators)||g.tags.join(' · ')||g.topic);
  const right=s?'<span class="step-time mono">'+clock(s.actions?.at(-1)?.at??s.finish)+'</span> '+(s.actions?'末操作':'摆完')+sub(s.kills+'/'+s.total+' 击杀 · '+s.leaks+' 漏怪'):tag('未模拟')+sub(date(g.saved));
  return '<div class="tr guides" data-action="guide" data-id="'+esc(g.id)+'" data-revision="'+g.revision+'"><div>'+left+'</div><div>'+mid+'</div><div>'+right+'</div><div class="status">'+
    (stale(g)?tag(fresh[g.freshness.state],'warn'):grade(g))+sub(trials[g.playtest])+'</div><div class="actioncol">'+
    btn('guide','详情','link',v)+(hasSim?btn('play','回放','small',{...v,title:g.stage+' '+g.name},'play'):btn('guide','打开','small',v))+'</div></div>';
}
function stageRow(s){
  return '<div class="tr stages" data-action="stage" data-id="'+esc(s.id)+'"><div><span class="code">'+esc(s.code||'—')+'</span><b>'+esc(s.name)+'</b>'+sub(s.id)+'</div><div>'+esc(s.topic||s.group_id)+sub(s.modeName)+'</div><div>'+esc(difficulty(s))+'</div><div>'+support(s)+'</div><div class="go">'+btn('stage','查看','small',{id:s.id})+'</div></div>';
}
function entityRow(e){
  const main=e.kind==='operator',event=e.kind==='event';
  const mid=main?e.job+' · '+e.branch:event?date(e.start)+' 开放':e.ownerName||e.topic||e.category;
  const last=main?e.rarity+' 星　'+({obtainable:'可获取',special:'特殊',form:'形态'}[e.category]??''):
    event?date(e.end)+' 结束':e.kind==='enemy'?e.levelType:e.levels?e.levels+' 级':e.owner;
  const mark=main?(e.modeled?tag('已建模','ok'):tag('仅资料')):tag(entityNames[e.kind]);
  return '<div class="tr entities" data-action="entity" data-kind="'+e.kind+'" data-id="'+esc(e.id)+'"><div><b>'+esc(e.name||'—')+'</b>'+sub(e.id)+'</div><div>'+esc(mid)+'</div><div>'+esc(last)+'</div><div>'+mark+'</div><div class="go">'+btn('entity','详情','small',{kind:e.kind,id:e.id})+'</div></div>';
}
function versionCard(){
  const v=info,st=v.stats,current=v.versions.find(x=>x.rev===v.active);
  const stats=[[st.levelFiles,'关卡文件'],[st.obtainable,'可获取干员'],[st.enemy,'敌人条目'],[st.module,'战斗模组']];
  const state=!v.remote?'尚未联网检查':v.remote===v.active?'与上次查询的源版本一致':'上游与当前版本不同';
  const revs=v.versions.map(x=>'<div class="line row"><div><span class="mono">'+x.rev.slice(0,10)+'</span>　'+esc(x.data_version||'未标注资源号')+sub('入库 '+date(x.built))+'</div>'+(x.rev===v.active?tag('当前','ok'):btn('compare','与当前比较','small',{ref:x.rev}))+'</div>').join('');
  return '<section class="panel" id="versions"><div class="row"><div><h3>当前快照　<span class="code">'+v.active.slice(0,10)+'</span></h3>'+sub('资源号 '+(current.data_version??'未知')+'　·　提交 '+date(current.source_date))+'</div>'+tag(state,v.remote===v.active?'ok':'warn')+'</div>'+
    '<div class="stats">'+stats.map(([n,t])=>'<div><b>'+digits(n)+'</b><small>'+t+'</small></div>').join('')+'</div>'+
    '<p class="muted">最近检查 '+esc(date(v.lastChecked))+'（北京时间）　·　<a target="_blank" rel="noreferrer" href="'+esc(v.source)+'">查看源提交 ↗</a></p>'+
    '<div id="client-info" class="line sub">正在读取本机资源号…</div>'+
    '<p class="sub">数据来自公开国服仓库，可能晚于 B 服。更新会保留旧版和个人存档。模型支持范围另行维护。</p>'+
    '<div class="sub">另有 '+st.special+' 条特殊干员记录和 '+st.form+' 条转职形态。'+st.unresolvedRecords+' 条引用缺少相应地图，未替换为同名普通关。</div></section>'+
    '<section class="panel"><div class="row"><h3>快照记录</h3>'+btn('review','待复核攻略 '+(v.guides.review+v.guides.missing),'small')+'</div>'+revs+'</section>';
}
function diffRows(data,kind){
  const label={added:'新增',removed:'移除',modified:'变化'};
  const contents=data.items.map(x=>{
    const go=kind==='file'?'':x.change==='modified'?btn('fields','对比','small',{id:x.id,kind,from:data.from,to:data.to}):
      btn(kind==='stage'?'stage':'entity','查看','small',{id:x.id,kind,ref:x.change==='removed'?data.from:data.to});
    return '<div class="tr change"><div>'+tag(label[x.change],x.change==='added'?'ok':x.change==='removed'?'bad':'sky')+'</div><div><b>'+esc([x.code,x.name].filter(Boolean).join('　')||'—')+'</b></div><div class="muted">'+esc(x.id)+'</div><div class="go">'+go+'</div></div>';
  }).join('');
  return '<div class="row" style="margin:15px 0"><div><h3>这次变更了什么</h3>'+sub(data.from.slice(0,8)+' → '+data.to.slice(0,8)+'　·　新增 '+(data.counts.added??0)+'　变化 '+(data.counts.modified??0)+'　移除 '+(data.counts.removed??0))+'</div>'+
    select('kind','',Object.entries({stage:'关卡',...entityNames,file:'源文件'}),kind)+'</div>'+
    (data.total?'<div class="grid">'+heading(['变更','名称','唯一 ID',''],'change')+contents+'</div>':empty('该分类没有变更'));
}
function pagination(total,offset){
  $('pager').innerHTML=total<=perPage?'':(offset?btn('page','上一页','small',{offset:Math.max(0,offset-perPage)}):'')+
    '<span>'+(Math.floor(offset/perPage)+1)+' / '+Math.ceil(total/perPage)+'</span>'+(offset+perPage<total?btn('page','下一页','small',{offset:offset+perPage}):'');
}
function quickButtons(all){
  const f=filters[page];
  let html='';
  if(page==='stages'||page==='guides'){
    const options=page==='guides'?[['','全部'],['activity','活动'],['main','主线'],['mine','我的攻略']]:
      [['','全部'],['activity','活动新关'],['main','主线'],['adapted','可挂机求解']];
    const active=f.mine?'mine':f.adapted?'adapted':f.mode??'';
    html='<div class="quick">'+options.map(([k,t])=>btn('quick',t,'',{key:k}).replace('<button ','<button aria-pressed="'+(active===k)+'" ')).join('')+'</div>';
  }
  if(filters[page].stage||filters[page].group||filters[page].needsReview)html+=btn('clear','清除限定','small');
  return html+'<span>共 '+digits(all)+' 条'+(page==='stages'?'　·　普通、突袭及环境分开计数':'')+'</span>';
}
async function renderList(){
  const step=++seq,tab=page,f={...filters[tab]},offset=Number(f.offset??0);
  const args={...f,offset,limit:perPage};
  $('pager').innerHTML='';$('bar').innerHTML='';
  try{
    let data,html;
    if(tab==='versions'){
      const from=f.from??info.previous;
      html=versionCard();
      if(from){
        data=await api('diff',{from,to:info.active,kind:f.kind,offset,limit:perPage});
        html+=diffRows(data,f.kind);
      }else html+='<p class="empty">首次入库。下一次同步后可查看差异。</p>';
    }else{
      data=await api(tab==='guides'?'guide_list':tab,{...args,ref:byRev()});
      if(step!==seq)return;
      $('bar').innerHTML=quickButtons(data.total);
      const labels=tab==='guides'?['关卡','方案与阵容','模拟结果','验证状态','']:tab==='stages'?['关卡','所属玩法','难度','支持范围','']:['名称','分类','信息','收录状态',''];
      html=data.total?'<div class="grid">'+heading(labels,tab)+data.items.map(tab==='guides'?guideRow:tab==='stages'?stageRow:entityRow).join('')+'</div>':
        empty('没有匹配的记录',tab==='guides'?'可以调整筛选条件，或按限制求解后存入攻略库。':'请调整筛选条件，或检查数据版本。');
    }
    if(step!==seq)return;
    $('list').innerHTML=html;
    pagination(data?.total??0,offset);
    if(tab==='versions'){
      try{
        const v=await api('client_version',{ref:byRev()});
        if(step===seq)$('client-info').textContent=v.available?(v.channel==='other'?'其他安装（未核对 B 服）　':'本机游戏　')+(v.hotUpdate??v.install)+'　·　'+(v.exact?'完整标记相同':v.dateMatches?'日期相同，完整资源号不同':'日期不同或未知')+'。仅用于版本对照。':v.note;
      }catch{if(step===seq)$('client-info').textContent='无法读取本机资源号，不影响在线数据同步。';}
    }
  }catch(e){if(step===seq)$('list').innerHTML=empty('查询未完成',e.message);}
}
function actionRows(g){
  const face={N:'↑',S:'↓',W:'←',E:'→'};
  const actions={deploy:'部署',redeploy:'再部署',stop:'提前收技',skill:'开技能',retreat:'撤退',device:'点装置',note:'备注',shop:'商店',select:'选择',wait:'等待'};
  const canPlay=g.canReplay;
  if(!g.steps.length)return '';
  const seq=g.summary?.actions?.map(a=>['deploy','redeploy'].includes(a.action)?{...g.steps[a.index],action:a.action,
      memo:a.action==='redeploy'?a.from+' → '+a.cell+'，间隔 '+a.waited+' 秒，冷却 '+a.cooldown+' 秒':''}:
    {...a,skill:undefined,memo:a.action==='retreat'?'退回 '+a.refund+' 费'+(a.readyAt?'，'+clock(a.readyAt)+' 就绪':''):
       (a.skill??'')+(a.after&&a.after!=='start'?' · '+({boss:'首领登场',first:'首次归零',return:'首领重现',open:'无敌结束',second:'二次归零'})[a.after]+'约 '+a.delta+' 秒后':'')})??g.steps.concat(
      (g.summary?.devices??[]).map(a=>({name:'干扰地雷',cost:a.cost,at:a.at,cell:a.cell,memo:'预计 '+clock(a.trigger)+' 起效'})));
  return '<ol class="steps">'+seq.map((p,i)=>{
    const lv=p.elite!=null?'精'+['零','一','二'][p.elite]+' '+(p.level??''):'';
    const skill=p.skillType?'技能 '+(p.skill??1)+' '+(p.skillLevel>7?['','','','','','','','','专一','专二','专三'][p.skillLevel]:p.skillLevel+' 级')+(p.skillType==='AUTO'?'自动':seq.some(a=>a.name===p.name&&a.action==='skill')?'手动':'不按'):(p.skill?'技能 '+p.skill:'');
    const detail=[lv,p.cost!=null?p.cost+' 费':'',skill,p.gear&&p.gear!=='none'?(p.gear==='D3'?'Δ3':p.gear)+' '+(p.moduleName??p.gearName??''):'',p.potential?'潜能 '+p.potential:'',p.memo].filter(Boolean).join(' · ');
    return '<li class="step"><span class="index">'+(i+1)+'</span><div><b>'+esc([p.action&&actions[p.action],p.name].filter(Boolean).join(' '))+'</b>'+sub(detail)+'</div>'+
      '<span class="pos">'+esc(p.cell)+' '+(face[p.facing]??'')+'</span>'+(canPlay?btn('play',clock(p.at),'small',{...who(g),at:p.at,title:g.stage+' '+g.name},'play'):'<time>'+clock(p.at)+'</time>')+'</li>';
  }).join('')+'</ol>';
}
async function showGuide(id,revision){
  const step=++modalSeq;
  const g=await api('guide_read',{id,revision,ref:byRev()});
  const history=await api('guide_list',{id,history:true,limit:100});
  if(step!==modalSeq)return;
  guide=g;
  const s=g.summary,sim=g.canReplay;
  const historyHTML=history.total>1?'<div class="group">修订记录 '+history.items.map(v=>btn('guide','v'+v.revision,'small'+(g.revision===v.revision?' main':''),who(v))).join('')+'</div>':'';
  const rows=g.reports.map(t=>'<div class="line"><b>'+esc(trials[t.result])+'</b>　'+esc(date(t.recorded))+'　'+esc(t.rev.slice(0,8))+
      '<p>'+esc(t.note)+'</p>'+sub([t.at!=null?'发生于 '+clock(t.at):'',t.kills!=null?'击杀 '+t.kills:'',t.leaks!=null?'漏 '+t.leaks:'',t.evidence].filter(Boolean).join(' · '))+'</div>').join('');
  display(g.title,'<p>'+esc([g.stage,g.name,difficulty(g),g.topic].filter(Boolean).join('　'))+'</p><p>'+grade(g)+testTag(g)+tag(fresh[g.freshness.state],stale(g)?'warn':'')+'</p>'+
    (!g.hasSource?'<div class="banner warn">本机缺少原版本，可先看记录或用当前版本复算。补回旧版可运行 <code>node ai/cli.mjs fetch '+esc(g.rev)+'</code></div>':'')+
    (stale(g)?'<div class="banner warn">复核项　'+esc(g.freshness.changes.join('、'))+'</div>':'')+
    (s?'<div class="banner '+(robust(g)?'':'warn')+'">'+s.kills+'/'+s.total+' 击杀　'+s.leaks+' 漏怪　'+s.casualties.length+' 倒下　·　专项 '+s.checks.join('/')+'　交叉 '+s.grid?.join('/')+
      (s.sensitivity?'　扰动 '+s.sensitivity.held+'/'+s.sensitivity.total:'')+
      (s.redeployed!=null?'<br>'+s.team+' 人　'+s.deployments+' 次部署　'+s.redeployed+' 次再部署　'+s.movements+' 次换位':'')+
      (s.evacuated!=null?'　平民撤离 '+s.evacuated+'/12　受伤 '+s.civHit:'')+
      (s.failed.length?'<br>专项未过　'+esc(s.failed.join('、')):'')+'</div>':'')+
    '<p>'+esc(g.notes)+'</p><div class="actions">'+(sim?btn('play','动态回放','main',{...who(g),title:g.stage+' '+g.name},'play')+btn('export','导出回放','',who(g),'save'):'')+
    (g.plan?btn('verify','用当前版本复算','',who(g),'reload'):btn('edit','修订攻略'))+
    btn('trial','记实战反馈','',who(g))+'</div>'+
    actionRows(g)+(s?.reserve?.length?'<div class="banner">只编队、不部署　'+s.reserve.map(u=>esc(u.name+' 精二 '+u.level+' · '+u.gear+' '+u.moduleName)).join('，')+'</div>':'')+
    '<div class="flow">数据 '+esc(g.rev.slice(0,10))+'　·　修订 v'+g.revision+'　·　'+esc(date(g.saved))+(g.model?'　·　模型 '+esc(g.model):'')+'</div>'+
    (g.source?'<p class="sub">'+esc(g.source)+'</p>':'')+historyHTML+
    (g.tags.length?'<p>'+g.tags.map(t=>tag(t)).join('')+'</p>':'')+
    (rows?'<h3>实战记录</h3>'+rows:'')+
    raw({stageId:g.stageId,request:g.request,context:g.context,steps:g.steps},'条件、玩法与完整步骤')+
    '<div class="actions">'+btn('stage','关卡详情','link',{id:g.stageId,ref:g.hasSource?g.rev:byRev()})+btn('permalink','复制攻略链接','link',who(g))+'</div>');
}
function drawArrival(value,selected){
  if(!track?.total||!$('wave-time'))return;
  const ix=selected??Math.max(0,track.items.findLastIndex(t=>t.at<=value+.0001));
  const x=track.items[ix];if(!x)return;
  const reached=track.items.filter(t=>t.at<=value+.0001).length;
  $('wave-time').value=value;$('wave-value').textContent=clock(value);
  $('wave-step').textContent=(track.offset+reached)+' / '+track.total+' 个对象';
  $('wave-entry').innerHTML='<div><b>'+esc((!reached?'接下来　':'')+x.name)+'</b> '+(x.conditional?tag('条件组','warn'):'')+
    (x.nonTarget?tag('不计数','sky'):'')+sub(x.at+' 秒　·　'+(x.start??'？')+' → '+(x.end??'？')+'　·　路线 '+x.route)+'</div>'+
    btn('move-arrival','上一个','small',{index:Math.max(0,ix-1)})+btn('move-arrival','下一个','small',{index:Math.min(track.items.length-1,ix+1)});
  const points=track.routes[x.route]?.points??[];
  const path=new Set(points.filter(t=>t.cell).map(t=>t.cell));
  for(const tile of $('body').querySelectorAll('[data-map-cell]')){
    const p=tile.dataset.mapCell;
    tile.classList.toggle('marked',p===x.start||p===x.end);
    tile.classList.toggle('via',path.has(p));
  }
  for(const b of $('body').querySelectorAll('[data-action="move-arrival"]'))if(b.closest('#wave-bars'))b.classList.toggle('chosen',Number(b.dataset.index)===ix);
}
async function loadWave(wave=1,offset=0){
  const serial=++trackStep;
  if(!$('timeline'))return;
  $('timeline').innerHTML='<div class="sub">正在读取本波…</div>';
  try{
    const r=await api('spawn_timeline',{stage:stage.id,ref:stage.rev,wave,limit:200,offset});
    if(serial!==trackStep||!$('timeline'))return;
    track=r;
    const length=Math.max(1,r.duration),begin=r.offset?(r.items[0]?.at??0):0;
    const header='<div class="row"><b>出怪预览　'+tag('表内时间','sky')+'</b><select id="wave-picker" aria-label="选择波次">'+
      Array.from({length:r.waveCount},(_,i)=>item(i+1,'第 '+(i+1)+' 波 / '+r.waveCount,i+1===r.wave)).join('')+'</select></div>';
    if(!r.total){$('timeline').innerHTML=header+'<p class="sub">本波无常规出怪动作。</p>';$('wave-picker').onchange=e=>loadWave(Number(e.target.value));return;}
    const bars=r.items.map((e,i)=>'<button data-action="move-arrival" data-index="'+i+'" style="left:'+(100*e.at/length)+'%" class="tick'+(e.conditional?' conditional':'')+'" aria-label="'+esc(e.name+' '+e.at+' 秒')+'" title="'+esc(e.name+' '+e.at+' 秒')+'"></button>').join('');
    $('timeline').innerHTML=header+'<div class="row"><time id="wave-value"></time><span class="sub" id="wave-step"></span></div>'+
      '<div id="wave-bars">'+bars+'</div><input type="range" id="wave-time" aria-label="波内时间" min="'+begin+'" max="'+(r.next?r.items.at(-1).at:length)+'" step="any">'+
      '<div id="wave-entry" class="group"></div><div class="sub">亮框为出入口，虚框为路径节点。各波从 0 秒起算，不计清场等待和召唤。'+esc(r.warnings.join('。'))+'</div>'+
      '<div class="actions">'+(r.offset?btn('wave-page','前 200 个','small',{offset:Math.max(0,offset-200)}):'')+
      (r.next?btn('wave-page','后 200 个','small',{offset:r.next}):'')+'</div>';
    $('wave-time').oninput=e=>drawArrival(Number(e.target.value));
    $('wave-picker').onchange=e=>loadWave(Number(e.target.value));
    drawArrival(r.items[0].at,0);
  }catch(e){if($('timeline')&&serial===trackStep)$('timeline').textContent=e.message;}
}
async function showStage(id,ref=byRev()){
  track=null;trackStep++;
  const step=++modalSeq;
  const s=await api('stage_detail',{stage:id,ref,view:'all',limit:24});
  const records=await api('guide_list',{stage:s.id,ref,limit:8});
  if(step!==modalSeq)return;
  stage=s;
  const m=s.summary,ready=s.support==='approximate';
  const enemies=(s.enemies??[]).map(e=>btn('local-enemy',(e.name||e.id)+(e.local?' · 关内':e.overridden?' · 覆盖':''),'small',{id:e.id,stage:s.id,ref:s.rev})).join(' ');
  const steps=records.items.map(g=>'<div class="line row"><span><b>'+esc(g.title)+'</b>'+sub(ops(g.operators)||kindOf(g))+'</span>'+btn('guide','查看','small',who(g))+'</div>').join('');
  display([s.code,s.name].filter(Boolean).join('　')||s.id,'<p>'+support(s)+'　'+esc(s.topic+'　·　'+difficulty(s))+'</p>'+
    '<p>'+esc(s.details.description)+'</p>'+
    (m?'<p class="muted">'+esc([m.shape?m.shape.rows+' 行 × '+m.shape.cols+' 列':'无地形',m.waveCount+' 波',m.routeCount+' 路线','名义目标 '+(m.nominalTargets??m.nominalSpawns)+(m.nonTargets?'（另有 '+m.nonTargets+' 个不计数对象）':''),'初始费用 '+(m.initialCost??'—')].join('　·　'))+'</p>':'')+
    drawMap(s)+
    (m?.waveCount&&s.map?'<div id="timeline"></div>':'')+
    (s.map?'<p class="sub">左上 A1，浅黄为地面，蓝灰为高台，紫色菱形标出特殊地形。入 / 飞为入口，终为蓝门。仅展示源地图，地块还可能受玩法限制。</p>':'')+
    '<div class="banner '+(ready?'':'warn')+'">'+esc(s.verification)+(m?.flags.length?'<br>'+esc(m.flags.map(k=>({flying:'空中路线',terrain:'特殊地形',runes:'关卡词条',position_offsets:'位置偏移',branches:'分支',random:'随机组',numeric_enums:'数字枚举',predefined:'预置单位',multiwave:'多波次',no_grid:'缺地形',no_spawn:'无常规出怪',no_route:'缺路线',nonstandard_grid:'非常规地图',conditional:'条件触发',enemy_overrides:'属性覆盖',missing_ref:'缺少敌人引用',extra_actions:'特殊动作',extra_motion:'特殊移动'}[k]??k)).join(' · ')):'')+'</div>'+
    '<div class="actions">'+(ready?btn('solve','按条件求解','main',{id:s.id,ref:s.rev},'run'):'')+btn('note','记本关攻略','',{id:s.id,ref:s.rev},'plus')+
      btn('related','全部攻略 '+records.total,'link',{id:s.id})+'</div>'+
    (steps?'<h3>相关攻略</h3>'+steps:'')+(enemies?'<h3>出场对象</h3><div class="group">'+enemies+'</div>':'')+
    (s.map?.terrain?.length?'<h3>特殊地形</h3>'+s.map.terrain.map(t=>'<div class="line"><b>'+esc(t.name)+'</b>　'+esc(t.description||'源表未提供地形说明')+'</div>').join(''):'')+
    '<p class="sub">'+esc(s.id)+'　·　'+esc(s.rev.slice(0,10))+'</p>'+
    (s.waves?raw(s.waves,'出怪动作 · '+s.waves.total+' 条，最多预览 24 条')+raw(s.routes,'路线 · '+s.routes.total+' 条，最多预览 24 条')+raw(s.mechanics,'词条、分支与敌人引用'):'')+
    raw({map:s.map,summary:s.summary,details:s.details,contexts:s.constraints},'地图数据与玩法条件'));
  if(s.summary?.waveCount&&s.map)await loadWave();
}
async function showEntity(kind,id,ref=byRev()){
  const step=++modalSeq;
  const e=await api('entity_detail',{kind,id,ref,limit:8});
  if(step!==modalSeq)return;
  let body='<div class="flow">'+esc(e.id)+' · '+esc(e.rev.slice(0,8))+'</div>';
  if(kind==='operator'){
    body+='<p>'+tag(e.modeled?'可参加模拟':'仅资料',e.modeled?'ok':'')+'　'+esc(e.rarity+' 星 · '+e.job+' · '+e.branch)+'</p>';
    body+='<h3>各阶段满级面板</h3>'+e.phases.map(p=>{const a=p.stats.at(-1);return '<div class="line"><b>精'+['零','一','二'][p.elite]+' '+p.max+' 级</b>　'+esc('生命 '+a.maxHp+'　攻击 '+a.atk+'　防御 '+a.def+'　费用 '+a.cost)+'</div>';}).join('');
    body+='<h3>技能</h3><div class="group">'+(e.skills.map(p=>btn('entity',p.name+' · '+skillType(p.type),'small',{kind:'skill',id:p.id,ref:e.rev})).join('')||'无技能')+'</div>'+
      (e.modules.length?'<h3>战斗模组</h3><div class="group">'+e.modules.map(p=>btn('entity',p.name,'small',{kind:'module',id:p.id,ref:e.rev})).join('')+'</div>':'')+
      '<div class="actions">'+btn('with-operator','查相关攻略','link',{name:e.name})+'</div>';
  }else if(kind==='event'){
    body+='<p>表内开放时间　'+esc(date(e.start)+' 至 '+date(e.end))+'</p><div class="actions">'+btn('event','查看全部 '+e.stages.total+' 条关卡','main',{id:e.id,title:e.name})+'</div>'+
    e.stages.items.map(s=>'<div class="line row"><span>'+esc(s.code+' '+s.name+' · '+difficulty(s))+'</span>'+btn('stage','查看','small',{id:s.id,ref:e.rev})+'</div>').join('');
  }else if(kind==='skill'){
    body+='<p>'+tag(skillType(e.category))+'</p>'+e.levels.map(p=>'<details><summary>'+esc('等级 '+p.level+'　·　初始技力 '+p.spData?.initSp+' / 消耗 '+p.spData?.spCost)+'</summary><p>'+esc(p.description)+'</p>'+raw(p.blackboard,'技能参数')+'</details>').join('');
  }else{
    if(e.description)body+='<p>'+esc(e.description)+'</p>';
    if(kind==='enemy')body+=e.levels.map(p=>'<div class="line">等级 '+p.level+'　'+esc('生命 '+p.attributes.maxHp+'　攻击 '+p.attributes.atk+'　防御 '+p.attributes.def+'　法抗 '+p.attributes.magicResistance)+'</div>').join('');
  }
  display(entityNames[kind]+'　'+(e.name||e.id),body+raw(e));
}
const input=(key,text,val='',hint='',required=false,limit=256)=>'<label>'+esc(text)+'<input name="'+key+'" value="'+esc(val)+'" placeholder="'+esc(hint)+'" maxlength="'+limit+'" '+(required?'required':'')+'></label>';
const area=(key,text,val='',hint='',required=false,limit=24000)=>'<label>'+esc(text)+'<textarea name="'+key+'" placeholder="'+esc(hint)+'" maxlength="'+limit+'" '+(required?'required':'')+'>'+esc(val)+'</textarea></label>';
const submit=(id,body,label)=>'<form id="'+id+'">'+body+'<div id="form-error" role="alert" class="banner warn" hidden></div><button type="submit" class="main">'+esc(label)+'</button></form>';
function editNote(id,prior,ref){
  modalSeq++;
  const g=prior?guide:null;
  display(prior?'修订攻略 · 保留旧版':'记一份攻略',submit('note-form',
    input('stage','关卡代号或唯一 ID',g?.stageId??id??'','如 1-7，重名关填唯一 ID',true)+
    input('title','标题',g?.title,'例如 四人守左路',true,180)+area('notes','攻略内容',g?.notes,'路线、操作顺序、易翻车点或实战心得',!g?.steps.length)+
    input('tags','标签',g?.tags.join('、'),'用顿号或逗号分隔')+
    input('source','来源',g?.source,'可留空',false,1024)+
    '<details><summary>玩法条件与结构化步骤</summary>'+area('context','玩法条件 JSON',JSON.stringify(g?.context??{},null,2),'')+
    area('steps','步骤 JSON',JSON.stringify(g?.steps.map(({n,...o})=>o)??[],null,2),'')+
    '<p class="sub">可以保留肉鸽藏品、合约词条、天气等信息。这里只记录，不执行。</p></details>'+
    '<input type="hidden" name="ref" value="'+esc(ref??g?.rev??byRev())+'">'+
    (prior?'<input type="hidden" name="prior" value="yes">':''),prior?'保存新修订':'保存攻略'));
}
function editTrial(){
  modalSeq++;
  display('实战反馈 · '+guide.stage+' v'+guide.revision,submit('trial-form','<p class="muted">仅记录你在游戏里实际看到的情况。不会改动模拟结果。</p>'+
    '<label>结果<select name="result">'+item('inconclusive','还没确认',true)+item('passed','实战通过')+item('failed','实战失败')+'</select></label>'+
    area('note','实际情况','','如第 30 个敌人漏掉，比回放早到 3 秒。',true,8000)+
    input('at','发生时间（开局秒数）','','选填')+input('kills','当时击杀数','','选填')+input('leaks','漏怪数','','选填')+
    input('evidence','补充说明','','可选填录像位置或截图文件名',false,1600),'追加反馈'));
}
function suggest(id='hard_07-04'){
  if(id==='hard_07-04')return '三人，深海猎人，全地面，不凹概率，观赏优先';
  if(id==='hard_06-02')return '开服三速射手，零模组，同排忍宗，不凹概率';
  if(id==='hard_08-04')return '最多5人，平民无伤，至少2次再部署，必须换位，观赏优先';
  if(id==='main_07-16')return '最多3人，精二90级，零漏怪，摆完挂机，尽量少人';
  const q=info.adapted.find(s=>s.id===id)?.sample;
  if(!q||id==='main_01-07')return '最多4人，老干员，精一40级，零漏怪';
  return '最多'+q.maxOperators+'人，精'+['零','一','二'][q.elite]+q.level+'级，零漏怪，摆完挂机';
}
function solveForm(id,ref){
  modalSeq++;
  const entries=info.adapted;
  const options=entries.map(x=>item(x.id,x.code+'　'+x.name+'　·　'+modeKey(x.mode),x.id===(id??'hard_07-04'))).join('');
  display('按条件求解',submit('solve-form',
    '<label>关卡<select id="select-stage" name="stage">'+options+'</select></label>'+
    area('clauses','用逗号分隔限制',suggest(id),'',true,1500)+
    '<p class="sub">例如「只用三星」「禁用医疗」「必带克洛丝」「50秒内摆完」。默认零漏怪、零倒下。7-18 使用深海猎人专项模型，人数含只编队不部署者，技能和模组见结果。H8-4 可用「至少2次再部署，必须换位」或「不撤退」，按两次血条归零开技。</p>'+
    '<p class="sub">也可改为「单人」「能天使单核，最多3人」或「自忍，观赏优先」。自忍允许同人撤退后再部署，可指定「至少1次重部署」。普通 7-18 可用「最多2人，允许地雷」。</p>'+
    '<label>搜索方式<select name="effort"><option value="fast">快速出一解 · 同版本优先</option><option value="deep">深搜 · 比较更多阵容</option></select></label>'+
    '<input type="hidden" name="ref" value="'+esc(ref??byRev())+'">','求解并存入攻略库'));
}
async function submitted(form,values){
  const v=values;
  if(form.id==='note-form'){
    const args={stage:v.stage,ref:v.ref,title:v.title,notes:v.notes,tags:v.tags.split(/[、,，]/).map(x=>x.trim()).filter(Boolean),
      source:v.source,context:JSON.parse(v.context||'{}'),steps:JSON.parse(v.steps||'[]'),...(v.prior?{prior:who(guide)}:{})};
    const g=await api('guide_save',args);await refresh();await showGuide(g.id,g.revision);renderList();
  }
  if(form.id==='trial-form'){
    const args={...who(guide),result:v.result,note:v.note,evidence:v.evidence,ref:byRev()};
    for(const k of ['at','kills','leaks'])if(v[k].trim())args[k]=Number(v[k]);
    await api('record_trial',args);await refresh();await showGuide(guide.id,guide.revision);spotlight();renderList();
  }
  if(form.id==='solve-form'){
    const selected=info.adapted.find(s=>s.id===v.stage);
    const x=await api('solve',{stage:v.stage,ref:v.ref,text:selected.code+'，'+v.clauses,save:true,effort:v.effort,solutions:v.effort==='deep'?2:1});
    if(!x.solutions.length)throw Error(x.warning??x.note);
    await refresh();renderList();
    display(selected.code+'　'+x.solutions.length+' 套在库候选','<div class="banner">'+(x.search.cacheHit?'同版本命中，已重跑基准模拟，沿用 '+x.search.reusedTests+' 组检查':'初筛 '+x.search.screened+' 组，复核 '+x.search.checked+' 组')+' · '+x.search.elapsedMs+' 毫秒</div>'+
      x.solutions.map(g=>'<section class="panel"><h3>'+esc(g.title)+'</h3><p>'+grade(g)+'　'+esc((g.summary.actions?g.summary.actions.length+' 步操作':g.summary.finish+' 秒摆完')+' · '+g.summary.kills+'/'+g.summary.total+' 击杀')+'</p><div class="actions">'+
        btn('play','看回放','main',{...who(g.saved),title:selected.code+' '+selected.name},'play')+btn('guide','查看步骤','',who(g.saved))+'</div></section>').join('')+'<p class="muted">'+esc(x.warning)+'</p>');
  }
}
async function update(check){
  display(check?'检查国服数据':'同步国服数据','<p>'+(check?'正在读取上游提交…':'正在获取版本清单并校验内容。较大更新可能需要几分钟。关闭窗口不会中断本次同步。')+'</p>');
  const step=++modalSeq;
  const result=await api(check?'check':'sync');
  const firstLaunch=!page;
  await refresh();
  if(firstLaunch)route();else{pageHead();spotlight();renderList();}
  const msg={unchanged:'上次检查时已是源仓库最新版本',installed:'新版本已启用',available:'检测到新提交',already_imported:'源版本已在本地，当前保留了手动切换的快照'}[result.state]??result.state;
  if(!$('sheet').open||step!==modalSeq)return toast(msg);
  display(msg,'<p class="mono">'+esc((result.target??result.active)?.slice(0,12))+'</p>'+
    (result.state==='installed'?'<div class="banner">新增 '+result.diff.added+' 份文件，修改 '+result.diff.changed+' 份，复用 '+result.reused+' 份。历史版本保留。</div>':'')+
    '<p class="muted">国服数据由社区维护，不能保证与 B 服实时同步。</p><div class="actions">'+
    (result.state==='available'?btn('sync','拉取并启用','main',{},'save'):'')+btn('versions','查看版本差异')+'</div>');
}
async function verify(save=false){
  const check=++modalSeq;
  const id=who(guide);
  const r=await api('revalidate',{...id,ref:byRev(),save});
  if(check!==modalSeq)return;
  if(save){await refresh();renderList();return showGuide(r.saved.id,r.saved.revision);}
  const x=r.actual;
  display('复算完成','<div class="banner '+(x.eligible?'':'warn')+'">'+esc(r.changed?'与旧记录存在差异':'与存档一致')+'　·　'+esc(r.target.slice(0,10))+'</div>'+
    '<p>'+x.kills+'/'+x.total+' 击杀，漏 '+x.leaks+'，倒下 '+x.casualties.length+'。专项 '+x.checks.join('/')+'，交叉 '+x.grid.join('/')+'。</p>'+
    raw({previous:r.previous,actual:r.actual},'查看明细')+
    '<div class="actions">'+btn('guide','返回存档','',id)+(r.changed?btn('verify-save','复算并保存新修订','main'):'')+'</div>');
}
async function handle(action,d){
  const f=filters[page],revision=Number(d.revision)||undefined;
  if(action==='close')return dismiss();
  if(action==='clear')return navigate(page,{});
  if(action==='stop')return $('player').close();
  if(action==='rescue')return play('/player/h8-4',d.title);
  if(action==='patriot')return play('/player/7-18',d.title);
  if(action==='challenges')return play('/player/challenges',d.title);
  if(action==='save-frame')return captureFrame();
  if(action==='page'){f.offset=Number(d.offset);renderList();$('filters').scrollIntoView({block:'start'});return;}
  if(action==='quick'){
    for(const k of ['mode','mine','group','adapted','offset','stage','needsReview'])delete f[k];
    if(d.key==='mine'||d.key==='adapted')f[d.key]=true;else if(d.key)f.mode=d.key;
    pageHead();return renderList();
  }
  if(action==='play')return play('/replay/'+encodeURIComponent(d.id)+'/'+revision+(d.at?'#t='+d.at:''),d.title);
  if(action==='guide')return showGuide(d.id,revision);
  if(action==='stage')return showStage(d.id,d.ref);
  if(action==='move-arrival'){const ix=Number(d.index);return drawArrival(track.items[ix].at,ix);}
  if(action==='wave-page')return loadWave(track.wave,Number(d.offset));
  if(action==='local-enemy'){
    const r=await api('stage_enemies',{stage:d.stage,id:d.id,ref:d.ref});
    const e=r.items[0],a=e.data.attributes;
    return display(r.code+'　'+(e.data.name??e.id),'<p>'+tag(e.usesDatabase?e.hasOverrides?'本关覆盖':'等级继承':'关内定义','sky')+'　等级 '+esc(e.level)+'</p>'+
      '<div class="stats">'+[['生命',a.maxHp],['攻击',a.atk],['防御',a.def],['法抗',a.magicResistance]].map(([label,v])=>'<div><b>'+esc(v??'—')+'</b><small>'+label+'</small></div>').join('')+'</div>'+
      '<p>'+esc((e.data.description??'').replace(/<[^>]*>/g,''))+'</p><p class="sub">'+esc(r.note)+'</p>'+raw(e.data,'解析后属性、技能与参数')+
      (e.hasOverrides?raw(e.overrides,'仅本关覆盖字段'):'')+btn('stage','返回关卡','small',{id:r.stageId,ref:r.rev}));
  }
  if(action==='entity')return showEntity(d.kind,d.id,d.ref);
  if(action==='note')return editNote(d.id,false,d.ref);
  if(action==='edit')return editNote(guide.stageId,true,guide.rev);
  if(action==='trial')return editTrial();
  if(action==='solve')return solveForm(d.id,d.ref);
  if(action==='related')return navigate('guides',{stage:d.id,query:''});
  if(action==='with-operator')return navigate('guides',{query:d.name});
  if(action==='event')return navigate('stages',{group:d.id});
  if(action==='versions')return navigate('versions',{kind:'stage'});
  if(action==='compare'){f.from=d.ref;f.offset=0;return renderList();}
  if(action==='fields'){
    const x=await api('compare',d);
    const entries=x.items.map(t=>'<div class="line"><b>'+esc(t.path)+'</b>'+sub(JSON.stringify(t.before)+' → '+JSON.stringify(t.after))+'</div>').join('');
    return display([x.code,x.name,'版本对比'].filter(Boolean).join(' '),'<p>'+esc(x.from.slice(0,8)+' → '+x.to.slice(0,8)+'　·　'+x.total+' 处差异')+'</p>'+
      '<p class="sub">'+esc(x.note)+'</p>'+entries+(x.total>x.items.length?'<p class="sub">仅列出前 30 项，可通过 compare 分页查看。</p>':'')+
      btn(d.kind==='stage'?'stage':'entity','查看新版详情','main',{id:d.id,kind:d.kind,ref:d.to}));
  }
  if(action==='review')return navigate('guides',{needsReview:true});
  if(action==='verify'||action==='verify-save')return verify(action==='verify-save');
  if(action==='sync'||action==='check')return update(action==='check');
  if(action==='permalink'){
    const link=location.origin+'/manage#guide/'+encodeURIComponent(d.id)+'/'+revision;
    try{await navigator.clipboard.writeText(link);display('已复制本机链接','<p>'+esc(link)+'</p>'+btn('guide','返回','',who(guide)));}
    catch{display('本机链接','<p>'+esc(link)+'</p>');}
  }
  if(action==='export'){
    const x=await api('export_replay',{id:d.id,revision});
    display('已导出单文件回放','<p>'+esc(x.file)+'</p><p class="muted">可以直接打开这个文件，或另存一份。</p><div class="actions"><a download class="button main" href="'+esc(x.url)+'">另存到下载目录</a>'+btn('guide','返回','',who(guide))+'</div>');
  }
}
document.addEventListener('click',async e=>{
  const node=e.target.closest('[data-action]');
  if(!node||node.disabled)return;
  const {action,...data}=node.dataset;
  if(node.tagName==='BUTTON')node.disabled=true;
  try{await handle(action,data);}catch(err){if($('player').open)$('player').close();errorView(err);}
  finally{if(node.isConnected)node.disabled=false;}
});
document.addEventListener('input',e=>{
  if(e.target.name==='clauses')e.target.dataset.edited='yes';
  if(e.target.id!=='search')return;
  const f=filters[page];delete f.group;delete f.stage;delete f.needsReview;
  f.query=e.target.value.trim();f.offset=0;clearTimeout(debounce);debounce=setTimeout(renderList,170);
});
document.addEventListener('change',e=>{
  if(e.target.id==='select-stage'){
    const a=$('solve-form').elements.clauses;
    if(!a.dataset.edited)a.value=suggest(e.target.value);
  }
  const k=e.target.dataset.filter;
  if(!k)return;
  const f=filters[page];delete f.group;delete f.stage;delete f.needsReview;
  const val=e.target.type==='checkbox'?e.target.checked:e.target.value;
  if(val)f[k]=k==='rarity'?Number(val):val;else delete f[k];
  if(k==='kind'&&page==='entities'){delete f.modeled;delete f.rarity;pageHead();}
  f.offset=0;renderList();
});
document.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.target,submitter=form.querySelector('[type=submit]'),old=submitter.textContent,error=$('form-error');
  error.hidden=true;submitter.disabled=true;submitter.textContent=form.id==='solve-form'?'正在试阵容并复算…':'正在保存…';
  const values=Object.fromEntries(new FormData(form));
  try{await submitted(form,values);}catch(e){error.hidden=false;error.textContent=e.message;submitter.disabled=false;submitter.textContent=old;}
});
window.addEventListener('hashchange',route);
try{await refresh();route();}
catch(e){$('list').innerHTML=empty('本地数据库未就绪',e.message)+'<div class="actions">'+btn('sync','同步国服数据','main',{},'save')+'</div>';}
