// Pure data adapter shared by the offline player and the live library.
// Coordinates in all visible frames start at A1 at the upper left.
export function patriotSeries(d,record,team,z){
  const open=!!record.request.freeSearch,hard=d.stageId==='hard_07-04'||open,H=d.grid.length;
  const low=y=>+(H-1-y).toFixed(3);
  const enemies=Object.fromEntries(Object.values(d.enemies).map(e=>[e.tag,{name:e.name,max:e.maxHp}]));
  const phases=z.phases;
  const phasesText=['行军姿态','重生中','毁灭 · 无敌','毁灭姿态','已击破'];
  const frames=z.frames.map(f=>[f.t,f.dp,f.done,
    f.boss?[f.boss[0],low(f.boss[1]),f.boss[2],enemies.boss.max,phasesText[f.phase]]:null,
    f.mobs.map(([i,k,x,y,h])=>[i,k,x,low(y),h]),
    f.allies.map(u=>u?[u[0],u[1],u[5],u[3]]:null)]);
  let actions=hard?z.actions:[...z.steps.map((s,i)=>({...s,index:i,action:'deploy'})),
    ...(z.devices??[]).map(o=>({action:'device',name:'干扰地雷',cell:o.cell,cost:o.cost,dp:o.dp,at:o.at,trigger:o.trigger,ready:o.ready}))];
  actions=actions.map(a=>({...a,kills:a.kills??z.outcomes.filter(o=>o.at<a.at).length}));
  const contacts=z.log.filter(o=>o.key==='命中首领'&&o.phase===1&&o.detail==='乌尔比安').map(o=>o.t);
  const warnings=[];
  if(z.leaked[0])warnings.push('首次漏怪为'+z.leaked[0].name+'，约 '+z.leaked[0].t+' 秒。');
  if(z.casualties.length)warnings.push(z.casualties.join('、')+'倒下或触发替身。');
  if(!z.performed&&hard)warnings.push('未能按本轴完整开技。');
  const highlights=[
    {at:phases.focus,label:'开始交手'},{at:phases.first,label:'击破一阶段'},{at:phases.rise,label:'复活'},
    {at:phases.vulnerable,label:'无敌结束'},{at:phases.end,label:'首领退场'}
  ].filter(o=>Number.isFinite(o.at));
  const units=z.steps.map((a,i)=>({...a,job:d.pool[a.name]?.job,range:team[i].range.map(([x,y])=>[x,low(y)])}));
  const peaks=hard?z.actions.filter(a=>a.action==='skill'):[];
  const history=record.proof??null;
  const group=Object.fromEntries(units.map(a=>[a.name,a]));
  const layout=hard&&group['歌蕾蒂娅']?.cell==='B5'&&group['乌尔比安']?.cell==='D3'&&group['归溟幽灵鲨']?.cell==='D5';
  const anchor=phases.firstContactCell??'D4';
  const calls=new Map();
  const annotations=actions.map((t,i)=>{
    const fee='部署前 '+t.dp+' 费';
    if(open){
      const a=record.plan[t.index],k=calls.get(t.name)??0;
      const order=t.action==='retreat'?a.retreat:a.casts?.[k];
      if(t.action==='skill')calls.set(t.name,k+1);
      const gate=d.code==='7-18'?'H7':String.fromCharCode(65+Math.floor(order?.x??3))+'4';
      const hint={hit:(d.code==='7-18'?'爱国者靠近防线后，':'爱国者靠近 D4 后，')+'数乌尔比安命中首领第 '+order?.hits+' 下',ready:'技能图标亮起',approach:'爱国者从上方进入 H7',entry:'爱国者从右侧走进 '+gate,
        break:'爱国者第一条血清空',rise:'爱国者重新站起',phase:'二阶段无敌快结束',kills:'击杀数到 '+order?.kills,health:'血量降到 '+Math.round(100*(order?.ratio??0))+'%'};
      const land=t.action==='deploy',target=t.action==='retreat'?'撤退':land?'部署':'开技';
      const where=order?.when==='hit'?[d.code==='7-18'?'H7':'D4',group['乌尔比安']?.cell]:['entry','approach'].includes(order?.when)?[gate]:[];
      const signal=hint[order?.when]??t.kills+' 杀';
      const prompt=land?(t.dp===t.cost?'费用够 '+t.cost+'，亮卡就下':fee+'，约 '+t.kills+' 杀'):
        signal+'时'+(order?.delay>=1.5?'稍等一下再':'')+target+'，约 '+t.kills+' 杀';
      const key=land?t.dp+' 费':({ready:'亮技能',rise:'复活',break:'一阶段结束',phase:'无敌将结束',entry:'进入 '+gate,approach:'进入 H7',hit:'第 '+order?.hits+' 击'})[order?.when]??t.kills+' 杀';
      return {kind:land?'费用':target,key,target,trigger:prompt,detail:prompt,focus:[t.cell,...where].filter(Boolean),
        start:Math.max(0,(t.cueAt??t.at)-3.5),cue:t.cueAt,caution:land?'先看费用，再对照击杀数。':'先看首领动作和技能状态，击杀数仅供参考。'};
    }
    if(hard&&t.action==='deploy'){
      const at={B5:'下方蓝门右边第一格，朝右守下路。',D3:'上路蓝门向右数三格，朝下。赶在第一只上路猎犬通过前落地。',D5:'乌尔比安下方隔一格，朝上。两人之间留出 D4。'};
      const norm=!!history,urgent=t.name==='乌尔比安';
      return {kind:'费用',trigger:t.dp===t.cost?'费用够 '+t.cost+'，亮卡就下':fee,detail:layout&&({B5:'E',D3:'S',D5:'N'})[t.cell]===t.facing?at[t.cell]:('站到 '+t.cell+'，确认朝向。'),
        focus:norm&&urgent?[t.cell,'E3']:[t.cell],key:t.dp+' 费',target:'落地前',caution:urgent?(norm?'猎犬到 E3 附近，23 费就下。拖到 25 费时模拟漏掉第一只。':'费用一够就下，别等击杀数变化。'):'费用为本步操作前，已按当前潜能计算。'};
    }
    if(hard&&t.action==='skill'&&record.signal){
      const n=record.signal.hits;
      if(t.signal==='boss')return {kind:'看首领',trigger:'爱国者进 '+anchor+'，乌尔比安第 '+n+' 次命中就开',detail:(layout?'看夹在两人之间的爱国者。':'')+'认准船锚让首领血条掉下的那一下，别数打盾卫的挥锚。',
        key:'第 '+n+' 击',target:'爱国者',focus:[anchor,group['乌尔比安'].cell],cue:t.cueAt,start:Math.max(0,contacts[0]-2.5),
        caution:'约 '+t.kills+'/96，仅作辅助。'+(t.hp?'此时首领约剩 '+Math.round(t.hp/enemies.boss.max*100)+'% 血。':'')+(history?'错过第三击可尽快补，拖到下一轮四连击风险增大。':'击杀数和血量仅作辅助。')};
      return {kind:'技能就绪',trigger:'归鲨三技能再次亮起就开',detail:'看 '+t.cell+' 的技能就绪标志。'+(t.at>phases.first&&t.at<phases.vulnerable?'爱国者正在重生或即将起身，无须等无敌结束。':'亮起后按此步操作。'),
        key:'再亮即开',target:'归鲨 S3',focus:[t.cell,phases.firstCell??anchor],cue:t.cueAt,start:t.cueAt-3.5,
        caution:'第一轮必须完整开出。若归鲨已切换替身，当前方案失效。'};
    }
    if(hard&&t.action==='skill')return {kind:'定时开技',trigger:'约 '+t.kills+'/96，按指定时间开技',detail:'此操作轴未绑定受击信号，请以回看进度核对技能。',key:t.at+' 秒',target:'指定时间',focus:[t.cell],start:Math.max(0,t.at-3),caution:'技能就绪后确认场上状态。'};
    if(t.action==='device')return {kind:'放地雷',trigger:'费用到 '+t.dp+'，放地雷',detail:'点亮干扰地雷，放在 '+t.cell+'。'+(i===actions.length-1?'这是最后一次操作。':'按顺序逐枚放置。'),key:t.dp+' 费',target:'放置前',focus:[t.cell],caution:'地雷要提前充能。费用显示的是放置前的余额，花费 '+t.cost+'。'};
    return {kind:'费用',trigger:t.dp===t.cost?'攒到 '+t.dp+' 费就下':fee,detail:t.cell==='G7'?'在祭坛下方两格朝右，挡住下路。':t.cell==='B7'?'下方蓝门的右邻，朝上看左侧通道。':'按地图编号放下，确认箭头。',key:t.dp+' 费',target:'落地前',focus:[t.cell],caution:'先核对编队增益和潜能。未部署干员同样要编入队伍。'};
  });
  const blurb=open?'按当前编队和练度推演，开技与撤退以画面信号为准。':hard?'三名深海猎人只站地面。'+(layout?'爱国者进两人之间，':'')+'远程位投枪没有目标。':'爱国者有两条血。请核对后备和装置，避免漏掉编队加成。';
  return {id:record.id,revision:record.revision,code:d.code,title:record.title,name:d.name,rev:d.rev,model:d.model,grid:d.grid,
    hits:(z.hits??[]).map(([t,x,y,a,b,k])=>[t,x,low(y),a,low(b),k]),gridH:H,units,bench:team.filter(t=>t.reserve).map(t=>({name:t.name,level:t.level,gear:t.gear,potential:t.potential,skill:t.number})),frames,actions,
    total:z.total,time:z.time,bossName:enemies.boss.name,enemies,annotations,phases,highlights,contacts,peaks,
    eligible:z.eligible,kills:z.kills,leaks:z.leaks,down:z.casualties,low:z.minHpFraction,firstLeak:z.leaked[0],warnings,proof:history,
    note:blurb,modelRisk:hard?'仇恨、拐角、提拉和攻速有近似。替身触发按失格处理。':'以关卡装置和实际进度为准。',fire:hard&&!open,signal:record.signal,...open?{labels:units.length+' 人 · '+(actions.length===units.length?'摆完挂机':actions.some(a=>a.action==='retreat')?'手动撤退':'手动开技')}:{}};
}
