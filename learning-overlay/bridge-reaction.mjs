const precision = x => Math.max(1,x.replace('.','').replace(/^0+/,'').length);
const round = (x,n) => x===0?'0':x.toPrecision(Math.min(10,n));
const species={
 MgO:{product:'MgO',equation:'2 Mg + O₂ → 2 MgO',reactants:['Mg','O2'],names:['Mg|magnesium','O2|oxygen(?: gas)?'],coeff:[2,1],pc:2,grams:[24.305,31.998,40.304]},
 FeCl3:{product:'FeCl₃',equation:'2 Fe + 3 Cl₂ → 2 FeCl₃',reactants:['Fe','Cl2'],names:['Fe|iron','Cl2|chlorine(?: gas)?'],coeff:[2,3],pc:2,grams:[55.845,70.9,162.195]}
};
const numeric='(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)';
export function explainReaction(value){
  const input=String(value).trim().replace(/[₂₃]/g,x=>x==='₂'?'2':'3');
  if(input.length>2000)return null;
  const candidates=Object.keys(species).filter(key=>new RegExp('\\b'+(key==='MgO'?'(?:MgO|magne(?:sium|sum) oxide)':'(?:FeCl3|iron\\(III\\) chloride)')+'\\b','i').test(input));
  if(candidates.length!==1)return null;
  const model=species[candidates[0]];
  const productRx=candidates[0]==='MgO'?'MgO|magne(?:sium|sum) oxide':'FeCl3|iron\\(III\\) chloride';
  const question=input.match(/\b(?:at most how much|how much|how many|what (?:is|are)|find|calculate)\b[^?]*(?:\?|$)/gi)?.at(-1)||'';
  if(!question)return null;
  const stop=(message)=>({target:'the requested quantity',reason:message,steps:['Balanced equation: '+model.equation]});
  if(/\b(?:after|within|in)\s+(?:[0-9.]+|one|two|three|four|five|ten)\s*(?:sec(?:ond)?s?|min(?:ute)?s?|hours?)\b/i.test(question))return stop('The starting amounts can determine a maximum possible yield. They do not tell us how much forms by a particular time. We need reaction-rate data or a measured amount.');
  if(/%\s+complete|already made|\b(?:purity|hydrate|mixture of gases)\b/i.test(input))return stop('The completion or composition information needs a different calculation. A full theoretical yield would not answer this wording.');
  const used=/\b(?:used|consumed|reacted)\b/i.test(question);
  const left=/\b(?:left|remain(?:s|ing)?|still there|unreacted)\b/i.test(question);
  if(used&&left)return null;
  const percent=/\bpercent yield\b/i.test(question);
  if(!used&&!left&&!percent&&!new RegExp('\\b(?:'+productRx+')\\b','i').test(question))return null;
  // A later starting mass must not override the requested product unit.
  const requested=question.match(/\b(?:grams?|g|moles?|mol)\b/i)?.[0];
  const unit=requested ? (/^g/i.test(requested)?'g':'mol') : null;
  if(!unit&&!percent)return null;
  let target=null;
  if(used||left){
    const present=model.names.map((name,i)=>new RegExp('\\b(?:'+name+')\\b','i').test(question)?i:null).filter(x=>x!==null);
    // Source amounts may appear after the target. Prefer a noun next to the requested unit.
    const adjacent=model.names.map((name,i)=>new RegExp('\\b(?:grams?|g|moles?|mol)\\s+of\\s+(?:'+name+')\\b','i').test(question)?i:null).filter(x=>x!==null);
    const chosen=adjacent.length===1?adjacent:present;
    if(chosen.length!==1)return null;
    target=chosen[0];
  }
  const quantities=model.names.map((name,i)=>{
    const matches=[...input.matchAll(new RegExp('(?<![\\w.\\-+])('+numeric+')\\s*(mol(?:es?)?|g(?:rams?)?)\\s*(?:of\\s+)?(?:'+name+')\\b','gi'))];
    if(matches.length!==1)return {count:matches.length};
    const [_,amount,u]=matches[0];
    const grams=/^g/i.test(u);
    return {count:1,amount,grams,moles:Number(amount)/(grams?model.grams[i]:1),sig:precision(amount)};
  });
  if(quantities.some(n=>n.count>1))return stop('More than one amount is labeled with the same reactant. Which is the starting amount?');
  const excess=model.names.map(name=>new RegExp('\\b(?:'+name+')\\s+(?:(?:is|was|were|are|being)\\s+)?(?:(?:in\\s+)?excess|plentiful|unlimited)\\b|\\bexcess\\s+(?:'+name+')\\b','i').test(input)
    && !new RegExp('\\b(?:'+name+')\\s+(?:(?:is|was|were|are)\\s+)?not\\s+(?:in\\s+)?excess\\b','i').test(input));
  if(excess.every(Boolean))return null;
  const finite=quantities.map((q,i)=>excess[i]?Infinity:q.moles);
  if(finite.some(x=>x===undefined||x<0)) return stop('To determine the theoretical yield, give a starting mass or mole amount for each reactant, or say which other reactant is in excess.');
  if(target!==null&&left&&(!quantities[target].count||excess[target]))return stop('An excess label tells us which material is left over, but not how much. Give the starting amount of that reactant to calculate the remainder.');
  const cap=finite.map((n,i)=>n*model.pc/model.coeff[i]);
  const at=Math.min(...cap);
  const equal=Math.abs(cap[0]-cap[1])<=1e-12*Math.max(1,at);
  const limiting=cap[0]<cap[1]?0:1;
  const sig=excess.some(Boolean)?quantities[limiting].sig:Math.min(...quantities.map(q=>q.sig));
  const badge=x=>x.replaceAll('2','₂').replaceAll('3','₃');
  const steps=['Balanced equation: '+model.equation];
  for(let i=0;i<2;i++){
    const label=badge(model.reactants[i]), q=quantities[i];
    if(excess[i]){steps.push(label+' is explicitly in excess for this calculation; do not use its listed amount as a cap.');continue;}
    if(q.grams)steps.push(q.amount+' g '+label+' × (1 mol '+label+' / '+model.grams[i]+' g '+label+') = '+round(q.moles,sig)+' mol '+label+'.');
    steps.push(round(q.moles,sig)+' mol '+label+' × ('+model.pc+' mol '+model.product+' / '+model.coeff[i]+' mol '+label+') = '+round(cap[i],sig)+' mol '+model.product+' possible.');
  }
  steps.push(equal?'The two reactants can make the same amount. Neither is in excess.':badge(model.reactants[limiting])+' limits how much product can form.');
  if(percent){
    const actual=[...input.matchAll(new RegExp('('+numeric+')\\s*g(?:rams?)?\\s*(?:of\\s+)?(?:'+productRx+')\\b','gi'))];
    if(actual.length!==1||at===0)return stop('Percent yield needs the actual mass collected and a nonzero theoretical yield.');
    const theoretical=at*model.grams[2];
    steps.push('Theoretical yield: '+round(at,sig)+' mol '+model.product+' × ('+model.grams[2]+' g / 1 mol) = '+round(theoretical,sig)+' g.');
    steps.push('Percent yield = ('+actual[0][1]+' g actual / '+round(theoretical,sig)+' g theoretical) × 100%.');
    return {target:'percent yield',reason:'Compare what was collected to the maximum that could form, not to the starting reactant mass.',steps,answer:round(Number(actual[0][1])/theoretical*100,Math.min(sig,precision(actual[0][1])))+'%'};
  }
  let amount=at, label=model.product, mass=model.grams[2];
  if(target!==null){
    label=badge(model.reactants[target]);mass=model.grams[target];
    const consumed=at*model.coeff[target]/model.pc;
    amount=consumed;
    steps.push(round(at,sig)+' mol '+model.product+' × ('+model.coeff[target]+' mol '+label+' / '+model.pc+' mol '+model.product+') = '+round(consumed,sig)+' mol '+label+' used.');
    if(left){amount=Math.max(0,quantities[target].moles-consumed);steps.push('Left over = amount you started with − amount used.');}
  }
  if(unit==='g')steps.push(round(amount,sig)+' mol '+label+' × ('+mass+' g '+label+' / 1 mol '+label+').');
  return {target:(used?'amount used':left?'amount left':'theoretical product'),reason:
    used?'Used means consumed in the reaction.':left?'Left means unused material, not how much reacted.':'Compare how much of the same product each starting reactant could make.',steps,
    answer:round(unit==='g'?amount*mass:amount,sig)+' '+unit+' '+label};
}
