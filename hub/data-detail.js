import {icon,esc as e,clock}from'./atlas.js';
import {layoutMap,cellDetail,attackRange}from'./maps.js';
const txt=v=>v==null||v===''?'—':String(v);
const num=n=>typeof n==='number'?Number(n.toFixed(4)).toLocaleString('zh-CN',{maximumFractionDigits:4}):txt(n);
const title=(s,t='')=>'<div class="ref-cap"><h3>'+e(s)+'</h3>'+t+'</div>';
const memo=t=>t?'<p class="ref-prose">'+e(gameText(t))+'</p>':'';
const part=(t,v,open=false)=>v?'<details class="ref-fold" '+(open?'open':'')+'><summary>'+e(t)+'</summary><div>'+v+'</div></details>':'';
const link=(href,label,cl='jump-link')=>'<a class="'+cl+'" href="'+e(href)+'">'+e(txt(label))+'</a>';
const action=(key,label,p='',attr='')=>'<button type="button" '+attr+' data-detail="'+key+'" data-key="'+e(p)+'">'+e(label)+'</button>';
const select=(name,title,list,value)=>'<select data-adjust="'+name+'" aria-label="'+e(title)+'">'+list.map(([k,label])=>'<option value="'+e(k)+'" '+(String(k)===String(value)?'selected':'')+'>'+e(label)+'</option>').join('')+'</select>';
const segment=(key,choices,id)=>'<div class="tab-row">'+choices.map(([k,label])=>action(key,label,k,'aria-pressed="'+(String(k)===String(id))+'"')).join('')+'</div>';
const stats=items=>'<dl class="ref-stats">'+items.filter(t=>t[1]!=null).map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+e(num(v))+'</dd></div>').join('')+'</dl>';
const def=(label,value)=>'<div class="ref-pair"><span>'+e(label)+'</span><span>'+e(txt(value))+'</span></div>';
const vals=(p=[])=>p.map(a=>def(a[0],a[1])).join('');
const more=(name,body)=>body?part(name,body):'';
const list=v=>(v??[]).filter(Boolean);
const elite=n=>['未精英化','精一','精二'][n]??'精'+n;
const unlock=u=>u?elite(+String(u.phase).slice(-1))+' '+u.level+' 级':'';
const types={AUTO:'自动触发',MANUAL:'手动触发',PASSIVE:'被动',INCREASE_WITH_TIME:'自动回复',INCREASE_WHEN_ATTACK:'攻击回复',INCREASE_WHEN_TAKEN_DAMAGE:'受击回复',8:'被动',CONTROL:'控制中枢',POWER:'发电站',MANUFACTURE:'制造站',TRADING:'贸易站',WORKSHOP:'加工站',TRAINING:'训练室',DORMITORY:'宿舍',HIRE:'办公室',MEETING:'会客室',RECYCLE:'回收站',MELEE:'近战',RANGED:'远程',ALL:'不限',WALK:'地面',FLY:'飞行',ALWAYS:'固定',ALMOST:'大概率',USUAL:'概率',OFTEN:'小概率',SOMETIMES:'罕见',ONCE:'首次',COMPLETE:'首次三星',NORMAL:'常规',SPECIAL:'特殊',ADDITIONAL:'额外'};
const desc=v=>v==='NONE'?'':types[v]??v;
const gameText=v=>String(v??'').replace(/<(?:[@$][^>]*|\/|[a-zA-Z]+=[^>]*)>/g,'').replace(/\\n/g,'\n');
const statKeys={maxHp:'生命',max_hp:'生命',atk:'攻击',def:'防御',magicResistance:'法术抗性',magic_resistance:'法术抗性',attackSpeed:'攻速',attack_speed:'攻速',blockCnt:'阻挡数',block_cnt:'阻挡数',cost:'费用',respawnTime:'再部署（秒）',baseAttackTime:'攻击间隔（秒）',moveSpeed:'移速',massLevel:'重量'};
const flatStats=o=>Object.entries(o??{}).filter(([k])=>statKeys[k]).map(([k,v])=>[statKeys[k],v]);
const materials=a=>a?.length?'<div class="ref-cost">'+a.map(x=>'<span>'+e(x.name)+(x.count!=null?' × '+num(x.count):'')+'</span>').join('')+'</div>':'';
const resource=(label,a)=>a?.length?'<div class="cost-line"><b>'+e(label)+'</b>'+materials(a)+'</div>':'';
const levelName=n=>n>7?'专'+(['一','二','三'][n-8]??(n-7)):n+' 级';
const layout=(left,aside='')=>'<div class="ref-heading"><div>'+left+'</div>'+aside+'</div>';
const fullTitle=(k,v)=>'<span class="ref-over">'+e(k)+'</span><h2>'+e(v)+'</h2>';
function skillBody(s,i){
  const a=s.levels[i];if(!a)return memo('该技能没有等级记录');
  const st=stats([['初始技力',a.initial],['消耗技力',a.cost],['持续时间',a.duration<0?'无限':a.duration>0?a.duration+' 秒':null],['充能',a.charge>1?a.charge:null]]);
  return '<div class="skill-panel">'+title(s.name,select('skillLevel','技能等级',s.levels.map((v,j)=>[j,levelName(j+1)]),i))+
    '<p class="ref-hint">'+e([...new Set([unlock(s.unlock),desc(a.spType),desc(a.type)].filter(Boolean))].join('　'))+'</p>'+
    '<div class="skill-desc">'+memo(a.description)+attackRange(a.range)+'</div>'+st+
    (i>=7&&s.mastery?.[i-7]?resource('专精材料',s.mastery[i-7].cost):'')+more('技能参数',vals(a.params))+'</div>';
}
function modBody(m,stage){
  if(!m)return '';
  const t=m.phases[stage]??m.phases.at(-1);
  return '<div class="skill-panel">'+title(m.name,select('modLevel','模组等级',m.phases.map((s,i)=>[i,s.level+' 级']),stage))+
    '<p class="ref-hint">'+e(m.label+'　'+elite(m.elite)+' '+m.level+' 级解锁')+'</p>'+
    (t?stats(t.stats.map(([k,v])=>[statKeys[k]??k,v]))+t.effects.map(x=>x.text?def((x.rank>1?x.rank+' 潜　':'')+(x.title||'特性'),x.text):'').join('')+resource('材料',t.mats)+
    more('数值明细',t.effects.map(a=>vals(a.params)).join('')):'')+
    more('解锁任务',m.tasks.map(memo).join(''))+'</div>';
}
const mainStats=['maxHp','atk','def','magicResistance','cost','blockCnt','baseAttackTime','attackSpeed','respawnTime'];
function panel(o,phase,lv){
  const p=o.phases[phase],a=p.stats[0],b=p.stats.at(-1),r=(lv-a.level)/Math.max(1,b.level-a.level);
  const pairs=mainStats.map(k=>{
    if(a[k]==null||b[k]==null)return [statKeys[k],null];
    const exact=a[k]+(b[k]-a[k])*r;return [statKeys[k],k==='baseAttackTime'?exact:Math.round(exact)];
  });
  return title('基础面板',select('phase','精英阶段',o.phases.map((v,i)=>[i,elite(i)]),phase)+
    '<label class="ref-lv"><input type="number" aria-label="干员等级" data-adjust="level" min="1" max="'+p.max+'" value="'+lv+'"> / '+p.max+'</label>')+
    stats(pairs)+'<div class="range-row"><span>攻击范围</span>'+attackRange(p.tiles)+'</div>';
}
function infoBlock(o){
  const tals=o.talents.map(a=>'<div class="trait"><b>'+e(a.name)+'</b><span>'+e([unlock(a.unlock),a.rank>1?a.rank+' 潜':''].filter(Boolean).join('　'))+'</span>'+memo(a.text)+'</div>').join('');
  return more('天赋',tals)+more('潜能与信赖',o.potentials.map(q=>def(q.tier+' 潜',q.text)).join('')+
    flatStats(o.trust).map(([k,v])=>def('满信赖',k+(v>=0?' +':' ')+v)).join(''))+
    more('精英化与技能材料',o.phases.map((p,i)=>resource(elite(i),p.cost)).join('')+
      o.commonCosts.map(h=>resource('技能 '+h.level+' 级',h.cost)).join('')+
      o.skills.map(z=>z.mastery.map((h,j)=>resource('S'+z.slot+' '+levelName(j+8),h.cost)).join('')).join(''))+
    more('基建技能',o.baseSkills.map(b=>'<div class="trait"><b>'+e(b.name)+'</b><span>'+e([desc(b.room),unlock(b.unlock)].join('　'))+'</span>'+memo(b.text)+'</div>').join(''))+
    more('招募与阵营',def('阵营',o.factions.join(' / '))+def('获取方式',o.source)+def('编号',o.code??o.id));
}

function moreTools(o,source){
  const info=def('资料 ID',o.id)+def('国服快照',source.rev.slice(0,10))+
    (!source.extra?'<button class="bordered" data-extra>补充材料名与基建数据</button>':'');
  return part('数据来源',info);
}
const chapter=(o,path)=>link(path('stage',o.id),[o.code,o.name,o.levelName??o.mode].filter(Boolean).join('　'));
function referenceStage(o,path){
  const d=o.details,z=o.summary,level=o.levelName,code=o.code||o.modeName;
  const origin=[o.topic||o.modeName,level].filter(Boolean).join('　');
  const alts=o.alternatives.filter(t=>t.id!==o.id);
  const alt=alts.length?'<div class="variant-switch">'+[o,...alts].map(t=>t===o?'<strong>'+e(level)+'</strong>':link(path('stage',t.id),t.mode)).join('')+'</div>':'';
  const linkTo=['compile','approximate'].includes(o.support)?link('#plan/'+encodeURIComponent(o.id),'生成攻略','solid'):'<span class="ref-tag">'+e(o.kind==='story'?'剧情':o.kind==='unresolved'?'无独立地图':'仅资料')+'</span>';
  const links=o.unlock.map(x=>x.id?chapter(x,path):e(x.key)).join(' ');
  const hdr=layout(fullTitle(origin,code+'　'+shortTitle(o)),linkTo)+alt;
  const meta=stats([['理智',d.apCost],['建议等级',d.dangerLevel==='-'?null:d.dangerLevel],['初始费用',z?.initialCost],['部署上限',z?.characterLimit],['目标耐久',z?.maxLifePoint],['波次',z?.waveCount],['目标数（表内）',z?.nominalTargets]].filter(a=>typeof a[1]!=='number'||a[1]>=0));
  const drops=more('关卡掉落',o.drops.map(x=>def(x.name,[desc(x.dropType),desc(x.frequency)].filter(Boolean).join('　'))).join(''));
  const rules=more('关卡条件',memo(o.sixStar)+memo(d.description)+(links?'<div class="prev-level">前置关卡　'+links+'</div>':'')+
    (o.mechanics?.runes??[]).map(x=>def([x.difficultyMask,x.key].filter(Boolean).join('　'),list(x.blackboard).map(a=>[a.key,a.valueStr??a.value].join(' ')).join(' / '))).join(''));
  const unavailable=o.kind==='story'?'剧情节点，无战斗地图。':o.normalReference?'剧情体验缺少独立地图。可切换到同组标准关查看地形。':o.kind==='unresolved'?'当前来源没有对应的关卡文件。':'该记录没有单独的地形。';
  if(!o.map?.symbols?.length)return hdr+meta+memo(unavailable)+(o.normalReference?chapter(o.normalReference,path):'')+rules+drops;
  const tools=segment('topic',[['terrain','地图'],['enemies','敌人'],['timing','波次'],['routes','路线']], 'terrain');
  return hdr+tools+'<div data-view></div>'+meta+rules+drops;
}
const shortTitle=o=>o.name||o.code||o.id;
function renderOperator(o,mine,path,photos){
  const name=o.name,meta=[o.rarity+' ★',o.job,o.branch].join('　');
  const mug=photos.image(o.id,'portrait-hero');
  const identity='<div class="op-profile">'+mug+'<div>'+fullTitle(meta,name)+(o.alias&&o.alias!==name?'<span class="ref-alias">'+e(o.alias)+'</span>':'')+'</div></div>';
  const cta=o.category==='special'?'<span class="ref-tag">特殊记录</span>':link('#crew/'+encodeURIComponent(o.id),mine?'修改练度':'录入练度','bordered');
  const actual=mine?'<div class="my-grade">'+['我的练度',elite(mine.elite)+' '+mine.level+' 级',mine.potential+' 潜',
    mine.shownSkill?'携带 S'+mine.shownSkill:'',mine.skillLevel?'技能 '+mine.skillLevel+' 级':'',
    ...(mine.mastery??[]).map((t,i)=>t?'S'+(i+1)+' '+levelName(7+t):''),
    ...Object.entries(mine.modules??{}).map(([b,n])=>b+n),mine.trust!=null?'信赖 '+mine.trust+'%':''].filter(Boolean).map(t=>'<span>'+e(t)+'</span>').join('')+'</div>':'';
  const body=layout(identity,cta)+actual+memo(o.traits)+
    '<div class="op-panel"></div>'+
    (o.skills.length?'<div class="skill-choices"></div><div class="skill-detail"></div>':'')+
    (o.modules.length?'<div class="module-choices"></div><div class="module-detail"></div>':'')+infoBlock(o)+
    (o.memory?'<div class="op-memory">'+chapter(o.memory,path)+'</div>':'');
  return body;
}
function enemyPage(o,path){
  const links=o.stages.map(s=>chapter(s,path)).join('');
  return layout(fullTitle([o.index,desc(o.category),desc(o.owner),({BOSS:'首领',NORMAL:'普通',ELITE:'精英'})[o.levelType]].filter(Boolean).join('　'),o.name))+
    memo(o.description)+'<div data-enemy></div>'+more('机制',o.skillTexts.map(memo).join(''))+part('出现关卡（'+o.stages.length+'）','<div class="ref-links">'+links+'</div>');
}
function routeSummary(t){
  if(!t)return memo('该路线没有记录');
  const points=[t.start,...(t.points??[]).map(m=>typeof m[1]==='string'?m[1]:m[0]==='WAIT_FOR_SECONDS'?'停留 '+m[1]+' 秒':m[0]),t.end].filter(v=>v!=null);
  return '<div class="ref-hint">'+e(desc(t.type)??'路线')+'　'+e(points.join(' → '))+'</div>';
}
function stuff(o,k,path){
  if(k==='skill')return title('技能资料')+'<div class="skill-detail"></div>'+part('使用干员','<div class="ref-links">'+o.users.map(t=>link(path('operator',t.id),t.name+'　'+t.job)).join('')+'</div>',true);
  if(k==='module')return '<div class="ref-over">模组　'+link(path('operator',o.owner),o.ownerName??o.owner)+'</div><div class="module-detail"></div>';
  if(k==='event')return fullTitle('活动',o.name)+stats([['关卡',o.stages.total],['开始',date(o.start)],['结束',date(o.end)]])+'<div data-view></div>';
  return layout(fullTitle(o.topic||o.category,o.name))+memo(o.description)+more('效果',list(o.buffs).map(t=>def(t.key??t.name,t.value??t.desc??t.type)).join(''));
}
const date=v=>v?new Date(1000*v).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}):'';
const blank=t=>'<p class="ref-hint">'+e(t)+'</p>';
const groupPositions=o=>list(o.mechanics?.placements).filter(x=>!x.hidden).map(x=>def(x.cell,[x.name,x.direction].filter(Boolean).join('　'))).join('');

export function detail(el,o,{kind:k,api,photos,owned,path,source,active,toast}){
  const own=owned.get(o.id),ctl=new AbortController(),$=s=>el.querySelector(s),signal=ctl.signal;
  const live=()=>active()&&!signal.aborted;
  const top='<div class="index-return">'+link(path(k),'返回列表','back-ref')+'</div>';
  const end=k==='stage'?referenceStage(o,path):k==='operator'?renderOperator(o,own,path,photos):k==='enemy'?enemyPage(o,path):stuff(o,k,path);
  el.innerHTML=top+end+moreTools(o,source);
  let phase=own?.elite??o.phases?.length-1,lv=own?.level??o.phases?.[phase]?.max;
  let slot=(own?.shownSkill??1)-1,skIndex=null,gear=Math.max(0,o.modules?.findIndex(v=>v.branch===own?.shownModule)??0),modIndex=null;
  const reveal=key=>{
    const box=$(key);
    if(!box)return;
    const a=box.getBoundingClientRect(),parent=el.getBoundingClientRect();
    const edge=Math.min(parent.bottom,innerHeight);
    if(a.top>=parent.top&&a.top+300<=edge)return;
    const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
    box.scrollIntoView({block:'start',behavior});
  };
  const skill=()=>{
    const unit=k==='operator',s=unit?o.skills[slot]:o;
    if(!s)return;
    if(unit)$('.skill-choices').innerHTML=segment('skill',o.skills.map((x,i)=>[i,'技能 '+(i+1)]),slot);
    const my=unit&&own?.skillLevel?own.skillLevel+(own.mastery?.[slot]??0):7;
    skIndex=Math.min(skIndex??my-1,Math.max(0,s.levels.length-1));
    $('.skill-detail').innerHTML=skillBody(s,skIndex);
  };
  const mod=()=>{
    const m=k==='operator'?o.modules[gear]:o;
    if(!m)return;
    if(k==='operator')$('.module-choices').innerHTML=segment('mod',o.modules.map((q,i)=>[i,'模组 '+q.label]),gear);
    modIndex=Math.min(modIndex??(own?.modules?.[m.branch]??1)-1,Math.max(0,m.phases.length-1));
    $('.module-detail').innerHTML=modBody(m,modIndex);
  };
  const base=()=>{$('.op-panel').innerHTML=panel(o,phase,lv)};
  const enemy=(i=0)=>{
    const r=o.levels[i];if(!r)return;
    $('[data-enemy]').innerHTML=title('敌人属性',select('enemyLevel','敌人等级',o.levels.map((a,j)=>[j,'等级 '+a.level]),i))+
      stats(flatStats(r.attributes))+more('技能标识',list(r.skills).map(x=>memo(typeof x==='string'?x:x?.key??'')).join(''));
  };
  const area=$('[data-view]'),stage={stage:o.id,ref:o.rev};
  let route=0,wave=1,topic='terrain',token=0;
  let routes=[...(o.routes?.items??[])];
  function draw(){
    if(!area)return;
    area.innerHTML=layoutMap(o)+'<div id="cell-detail" class="map-hint">点选地块查看部署类型</div>'+
      more('地形和装置',list(o.map?.terrain).map(t=>def(t.name,t.description)).join('')+groupPositions(o));
  }
  function drawRoute(){
    const r=routes[route];
    const cap=title('路线',select('route','选择路线',routes.map((u,i)=>[i,(u.index+1)+'　'+(u.start??'—')+' → '+(u.end??'—')]),route));
    area.innerHTML=cap+layoutMap(o,r)+routeSummary(r)+blank('虚线连接路线节点，实际寻路会受地形与阻挡影响。');
  }
  function paging(p,total,size,what){
    return total>size?'<div class="detail-pages">'+action(what,'上一页',p-size,p<=0?'disabled':'')+'<span>'+num(Math.min(total,p+1))+'–'+num(Math.min(total,p+size))+' / '+num(total)+'</span>'+action(what,'下一页',p+size,p+size>=total?'disabled':'')+'</div>':'';
  }
  async function review(next=topic,page=0){
    if(!area)return;
    topic=next;const n=++token;
    for(const b of el.querySelectorAll('[data-detail="topic"]'))b.setAttribute('aria-pressed',String(b.dataset.key===topic));
    if(topic==='terrain')return draw();
    area.innerHTML=blank('读取中…');
    const ok=()=>live()&&token===n;
    try{
      if(k==='event'){
        const data=page?await api('stages',{group:o.id,ref:o.rev,limit:100,offset:page}):o.stages;
        if(ok())area.innerHTML=(data.total?'<div class="ref-links">'+data.items.map(s=>chapter({...s,levelName:s.difficulty==='FOUR_STAR'?'突袭':s.difficulty==='SIX_STAR'?'险地':''},path)).join('')+'</div>':blank('此活动没有关联战斗关卡。'))+paging(page,data.total,100,'page');
      }else if(topic==='enemies'){
        const data=await api('stage_enemies',{...stage,offset:page,limit:40});
        if(!ok())return;
        const all=data.items.map(x=>{
          const u=x.data,a=u.attributes;
          const name=u.name||o.enemies?.find(j=>j.id===x.id)?.name||x.id;
          const linkTo=x.usesDatabase?link(path('enemy',x.id),'详情'):'';
          return '<details class="contact-item"><summary><b>'+e(name)+'</b><span>'+e('Lv.'+x.level+(x.hasOverrides?'　关内修正':''))+'</span></summary>'+
            memo(u.description)+stats(flatStats(a))+linkTo+'</details>';
        });
        area.innerHTML=(all.join('')||blank('无常规敌人引用'))+paging(page,data.total,40,'page');
      }else if(topic==='timing'){
        const data=await api('spawn_timeline',{...stage,wave,offset:page,limit:40});
        if(!ok())return;
        const time=data.items.map(z=>'<button class="spawn-record" data-detail="toRoute" data-key="'+e(z.route)+'" '+(!Number.isInteger(z.route)?'disabled':'')+'><time>'+e(clock(z.at))+'</time><span>'+e(z.name)+(z.conditional?'（条件）':'')+'</span><b>'+e(z.start??'—')+' → '+e(z.end??'—')+'</b></button>');
        area.innerHTML=title('出怪时间',data.waveCount>1?select('wave','选择波次',Array.from({length:data.waveCount},(_,i)=>[i+1,'第 '+(i+1)+' 波']),wave):'')+
          (time.length?blank('从本波开始计时，点敌人查看路线。')+time.join(''):blank('无常规出怪'))+paging(page,data.total,40,'page');
      }else if(topic==='routes'){
        if(!o.routes.total){area.innerHTML=blank('无常规路线');return}
        while(routes.length<o.routes.total){
          const t=await api('stage_detail',{...stage,view:'routes',offset:routes.length,limit:100});if(!ok())return;
          if(!t.routes.items.length)break;
          routes.push(...t.routes.items);
        }
        if(route>=routes.length||!Number.isInteger(route)||route<0)route=0;
        drawRoute();
      }
    }catch(err){if(ok())area.innerHTML=blank(err.message)}
  }
  if(k==='operator'){base();skill();mod();photos.scan(el)}
  if(k==='skill')skill();if(k==='module')mod();if(k==='enemy')enemy();
  if(k==='stage'&&area)draw();if(k==='event')void review('group');
  el.addEventListener('click',ev=>{
    const cell=ev.target.closest('[data-cell]');
    if(cell&&$('#cell-detail')){
      el.querySelector('.field-cell.hot')?.classList.remove('hot');cell.classList.add('hot');
      $('#cell-detail').innerHTML=cellDetail(o,cell.dataset.cell);return;
    }
    const b=ev.target.closest('[data-detail]');if(!b)return;
    const {detail:cmd,key}=b.dataset;
    if(cmd==='skill'){slot=+key;skIndex=null;skill();reveal('.skill-choices')}
    if(cmd==='mod'){gear=+key;modIndex=null;mod();reveal('.module-choices')}
    if(cmd==='topic')void review(key);
    if(cmd==='page')void review(topic,+key);
    if(cmd==='toRoute'){route=+key;void review('routes')}
  },{signal});
  el.addEventListener('change',ev=>{
    const {value,dataset:{adjust}}=ev.target;const v=+value;
    if(adjust==='phase'){phase=v;lv=o.phases[phase].max;base()}
    if(adjust==='level'){lv=Math.max(1,Math.min(Math.floor(v)||1,o.phases[phase].max));base()}
    if(adjust==='skillLevel'){skIndex=v;skill()}
    if(adjust==='modLevel'){modIndex=v;mod()}
    if(adjust==='enemyLevel')enemy(v);
    if(adjust==='route'){route=v;drawRoute()}
    if(adjust==='wave'){wave=v;void review('timing')}
  },{signal});
  return {close(){ctl.abort();token++}};
}
