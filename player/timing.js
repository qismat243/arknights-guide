// User-supplied earliest times in seconds are lower bounds, never extra DP.
let originalSteps=[],preview=null,debounce;
function checkTiming(){
  const base=card.basePlan??card.plan;
  const next=base.map((p,i)=>({...p,earliest:$('wish-'+i).valueAsNumber}));
  const ui=$('timing-result');
  $('apply-timing').disabled=true;preview=null;ui.className='';
  if(next.some(x=>!Number.isInteger(x.earliest)||x.earliest<0||x.earliest>300)){
    ui.className='negative';ui.textContent='请填入 0 到 300 的整数秒数。';return;
  }
  const {ops}=roster(db,movie.ctx.s,card.request);
  const schedule=naturalSchedule(movie.ctx.s,planUnits(movie.ctx,ops,next));
  schedule.forEach((at,i)=>{$('actual-'+i).textContent=clockText(at);});
  const result=simulate(movie.ctx,ops,next);
  if(result.steps.length!==next.length){
    ui.className='negative';ui.textContent='战斗已在最后一步前结束，请把部署时间提前。';return;
  }
  const deadline=card.request.finishBy??180;
  const revised=schedule.some((at,i)=>at!==originalSteps[i].at);
  const good=result.perfect&&!result.casualties.length;
  const issues=[];
  if(schedule.at(-1)>deadline)issues.push('晚于要求的 '+deadline+' 秒');
  if(result.leaks)issues.push('首漏 '+clockText(result.firstLeak)+'，'+result.leaked[0].name);
  if(result.casualties.length)issues.push('倒下 '+result.casualties.join('、'));
  if(!result.resolved)issues.push('超出模拟时限');
  ui.className=good&&!issues.length?'positive':'negative';
  ui.textContent='模拟 '+result.kills+'/'+result.total+' 击杀，漏 '+result.leaks+' 个。'+(issues.length?issues.join('。'):'无人倒下，约 '+schedule.at(-1)+' 秒摆完。');
  preview={plan:next,revised,result,schedule};$('apply-timing').disabled=false;
}
function fillTimes(change){
  originalSteps.forEach((p,i)=>{$('wish-'+i).value=p.at+change;});
  checkTiming();
}
$('adjust').onclick=()=>{
  pause();
  const base=card.basePlan??card.plan;
  const {ops}=roster(db,movie.ctx.s,card.request);
  originalSteps=simulate(movie.ctx,ops,base).steps;
  $('timing-inputs').innerHTML=originalSteps.map((p,i)=>
    '<label class="timing-row"><b>'+p.n+' '+xml(p.name)+'</b><span>'+clockText(p.at)+'</span><span><input type="number" inputmode="numeric" id="wish-'+i+'" aria-label="'+xml(p.name)+'部署秒数" step="1" min="0" max="300" required value="'+(card.plan[i].earliest??p.at)+'"> 秒</span><span id="actual-'+i+'"></span></label>').join('');
  checkTiming();openModal('adjust-dialog');
};
$('timing-inputs').addEventListener('input',()=>{
  clearTimeout(debounce);$('apply-timing').disabled=true;
  debounce=setTimeout(checkTiming,80);
});
$('adjust-dialog').addEventListener('close',()=>clearTimeout(debounce));
for(const b of document.querySelectorAll('[data-offset]'))b.onclick=()=>fillTimes(+b.dataset.offset);
$('reset-timing').onclick=()=>fillTimes(0);
$('adjust-form').onsubmit=e=>{
  e.preventDefault();checkTiming();
  if(!preview)return;
  const {plan,revised,result}=preview,base=card.basePlan??card.plan;
  const originalTitle=card.originalTitle??card.title;
  cards=cards.slice();
  cards[cardIndex]={...card,basePlan:base,custom:revised,plan:revised?plan:base,
    originalTitle,title:originalTitle+(revised?' *':'')};
  $('adjust-dialog').close();
  const pos=result.leaks?Math.max(0,result.firstLeak-3):result.steps.at(-1).at;
  load(cardIndex,pos);if(result.leaks)showToast('已定位到首漏前约 3 秒，点播放查看。');
  else showToast(revised?'已按新的部署时间复算':'已恢复此方案原时间');
};
