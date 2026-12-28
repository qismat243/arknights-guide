// Small, strict shorthand. Free-form conversation is interpreted by the assistant,
// never guessed here. Unsupported clauses stop the command instead of being ignored.
const digits={'零':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
export function parseCount(s){
  if(Object.hasOwn(digits,s))return digits[s];
  if(/^\d+$/.test(s)&&Number.isSafeInteger(+s))return +s;
  const m=/^([一二两三四五六七八九]?)十([一二三四五六七八九]?)$/.exec(s);
  if(m)return 10*(digits[m[1]]??1)+(digits[m[2]]??0);
  throw Error('数量无法识别 '+s);
}
const n=parseCount;
const jobs={狙击:'SNIPER',近卫:'WARRIOR',重装:'TANK',术师:'CASTER',医疗:'MEDIC',先锋:'PIONEER',特种:'SPECIAL',辅助:'SUPPORT'};
export function parseRequest(text){
  let req={};
  function set(k,v){
    if(Object.hasOwn(req,k)&&req[k]!==v)throw Error('约束重复或相互冲突 '+k);
    req[k]=v;
  }
  for(const clause of text.trim().replace(/[。！]$/,'').split(/[，,；;\n]+/u).map(t=>t.trim().replace(/\s+/g,'')).filter(Boolean)){
    let m;
    if((m=clause.match(/^(?:普通|主线)?([A-Za-z]*\d*[-－]\d+)(?:普通|普通难度)?$/))&&m[1].length>2)set('stage',m[1].replace('－','-').toUpperCase());
    else if(/^(?:救援|全员平民无伤|平民无伤|保护平民|平民零伤亡|平民零受伤|全平民无伤|全平民撤离)$/.test(clause))set('challenge','rescue');
    else if(/^(?:必须|强制|要求|需要)?(?:有|至少一次)?(?:撤退后)?换位$/.test(clause))set('requireMove',true);
    else if(/^(?:开|可用|允许|可以)(?:撤退(?:和|与|后)?)?(?:重|再)部署$/.test(clause))set('minRedeploys',0);
    else if(/^(?:必须|至少一次|要求|需要|要)?(?:有)?(?:撤退(?:和|与|后)?)?(?:重|再)部署$/.test(clause))set('minRedeploys',1);
    else if(/^(?:不撤退|无撤退|禁止撤退|不能撤退|不许撤退|不准撤退|禁用撤退)$/.test(clause))set('noRetreat',true);
    else if(/^(?:禁用|不|禁止|不许|无|零|不能)(?:重|再)部署$/.test(clause))set('maxRedeploys',0);
    else if((m=clause.match(/^(至少|最少|最多|至多|不超过|恰好|固定)?([0-9一二三四五六七八九十两]+)次(?:重|再)部署$/))){
      if(!/^(最多|至多|不超过)$/.test(m[1]))set('minRedeploys',n(m[2]));
      if(!/^(至少|最少)$/.test(m[1]))set('maxRedeploys',n(m[2]));
    }
    else if(/^(?:单人|单人通关|真单人|单人挂机)$/.test(clause))set('challenge','solo');
    else if(/^(?:换位打法|多线换位|自由部署|手动换位|手动操作|手操|允许撤退)$/.test(clause))set('challenge','maneuver');
    else if(/^自忍(?:流|接力)?$/.test(clause))set('challenge','relay');
    else if(clause==='双人'){set('minOperators',2);set('maxOperators',2);}
    else if(/^(?:使用地雷|允许地雷|可用地雷|允许使用地雷|允许装置|地雷打法)$/.test(clause))set('challenge','device');
    else if((m=clause.match(/^(?:最多|至多)([0-9一二三四五六七八九十两]+)(?:枚|个)?地雷$/))){set('challenge','device');set('maxDevices',n(m[1]));}
    else if(/^(?:禁用地雷|不用地雷|无地雷|不点装置)$/.test(clause))set('noDevices',true);
    else if(clause==='单核')set('challenge','single_core');
    else if((m=clause.match(/^([\u4e00-\u9fffA-Za-z0-9-]+?)单核$/))){set('challenge','single_core');set('core',m[1]);}
    else if((m=clause.match(/^([\u4e00-\u9fffA-Za-z0-9-]+?)单人(?:挂机)?$/))){set('challenge','solo');(req.required??=[]).push(m[1]);}
    else if((m=clause.match(/^(?:最多|不超过|至多)([0-9一二三四五六七八九十两]+)人$/)))set('maxOperators',n(m[1]));
    else if((m=clause.match(/^([0-9一二三四五六七八九十两]+)人(?:以内|以下)$/)))set('maxOperators',n(m[1]));
    else if((m=clause.match(/^(?:固定|恰好)?([0-9一二三四五六七八九十两]+)人$/))){set('minOperators',n(m[1]));set('maxOperators',n(m[1]));}
    else if((m=clause.match(/^(?:只用|限定|限)?([1-6一二三四五六])星(?:及以下|以下|以内|封顶|及以下干员)$/)))set('maxRarity',n(m[1]));
    else if((m=clause.match(/^(?:只用|仅限)([1-6一二三四五六])星(?:干员)?$/))){set('maxRarity',n(m[1]));set('minRarity',n(m[1]));}
    else if(clause==='不要六星'||clause==='禁用六星'||clause==='不带六星'||clause==='无六星')set('maxRarity',5);
    else if((m=clause.match(/^(?:最高|全员|最多)?精([0-2零一二])(?:(\d+)级?)?$/))){set('elite',n(m[1]));if(m[2])set('level',+m[2]);}
    else if((m=clause.match(/^技能([1-7一二三四五六七])级?$/)))set('skillLevel',n(m[1]));
    else if((m=clause.match(/^([^，、]+?)精([0-2零一二])(\d+)级?(?:技能([1-7一二三四五六七])级?)?$/))){
      const name=m[1].replace(/^(?:必带|必须带)/,'');
      req.training??={};
      if(Object.hasOwn(req.training,name))throw Error('请合并 '+name+' 的练度条件');
      if(!/^[\u4e00-\u9fffA-Za-z0-9-]+$/.test(name))throw Error('无法识别的练度条件 '+m[1]);
      req.training[name]={elite:n(m[2]),level:+m[3],...(m[4]?{skillLevel:n(m[4])}:{})};
      if(m[1]!==name)(req.required??=[]).push(name);
    }
    else if((m=clause.match(/^(\d+)秒内摆完$/)))set('finishBy',+m[1]);
    else if((m=clause.match(/^总费(?:用)?(?:不超过|最多|上限)?(\d+)$/)))set('maxCost',+m[1]);
    else if(/^(?:零漏怪|不漏怪|零漏|0漏怪|0漏)$/.test(clause))set('maxLeaks',0);
    else if(/^(?:摆完挂机|部署后挂机|摆完后挂机|挂机|严格挂机|零手操)$/.test(clause))set('strict',true);
    else if(/^(?:不手动开技能|不手动开技|不用手动技能|全程不点技能|不点技能)$/.test(clause))(req.styles??=[]).push('no_manual');
    else if(/^(?:只带自动技能|只用自动技能|禁带手动技能|不带手动技能)$/.test(clause))set('allowManualEquipped',false);
    else if(/^(?:老干员|经典干员|只用老干员|限定老干员)$/.test(clause))continue;
    else if(/^(?:无人倒下|零阵亡|不死人)$/.test(clause))set('noDeaths',true);
    else if(/^(?:观赏优先|观赏性优先|优先观赏性|精彩优先)$/.test(clause))set('prefer','show');
    else if(/^(?:尽量少人|少人优先|少人)$/.test(clause))set('prefer','few');
    else if(/^(?:稳定优先|稳妥优先|容错优先)$/.test(clause))set('prefer','safe');
    else if(/^(?:低星优先|低配优先)$/.test(clause))set('prefer','low');
    else if(/^(?:尽早摆完|早摆优先)$/.test(clause))set('prefer','early');
    else if((m=clause.match(/^(禁用|禁带|不用|不带|必须带|必带|只用|仅用|只允许)(.+)$/))){
      const type=/^必/.test(m[1])?'required':/^[只仅]/.test(m[1])?'allow':'exclude';
      for (const name of m[2].split(/[、/＋+]/)){
        if(!name)throw Error('名单中有空白');
        if(type==='exclude'&&Object.hasOwn(jobs,name))(req.banClasses??=[]).push(jobs[name]);
        else (req[type]??=[]).push(name);
      }
    }
    else throw Error('未识别条件「'+clause+'」。请拆成短句，或交给对话助手转成 JSON。');
  }
  if(!req.stage)throw Error('请提供关卡编号');
  if(Math.max(req.minRedeploys??0,req.requireMove?1:0)>(req.noRetreat?0:req.maxRedeploys??35))throw Error('撤退或再部署条件冲突');
  if(req.noDevices&&req.challenge==='device')throw Error('关卡装置条件冲突');
  delete req.noDevices;
  return req;
}
