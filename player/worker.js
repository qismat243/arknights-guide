self.onmessage=function({data:{db,query}}){
  try{
    const request=parseRequest(query),a=solve(db,request,{budget:request.challenge==='relay'?180:220,finalists:5,solutions:2});
    for(const candidate of a.solutions)candidate.grid=stress(db,a.request,candidate.plan);
    a.solutions.sort((x,y)=>Number(y.allPassed)-Number(x.allPassed)||y.grid.held-x.grid.held);
    const cards=a.solutions.map((c,i)=>({
      title:'方案 '+(i+1)+' · '+new Set(c.plan.map(o=>o.name)).size+' 人',
      request:a.request, plan:c.plan, held:c.held,checkCount:c.checks.length,
      gridHeld:c.grid.held,gridTotal:c.grid.total,
      failed:c.checks.filter(x=>!x.ok).map(x=>x.name),
      description:c.allPassed&&c.grid.held===c.grid.total?'这套方案在当前模型中满足全部测试条件。':'只有部分测试满足条件，建议先演习。'
    }));
    const summary='初筛 '+a.search.screened+' 组，复核 '+a.search.checked+' 组。'+
      (a.skipped.length&&request.allow?.length?'名单中尚未建模的干员有 '+a.skipped.join('、')+'。':'');
    self.postMessage({cards,summary});
  }catch(error){self.postMessage({error:error.message});}
};
