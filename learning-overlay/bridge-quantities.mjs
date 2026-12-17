// Select a setup from explicit targets and unit labels. Calculations below
// use only the separate example's quantities, never the learner's data.
const units={
  mass:{kg:1000,g:1,mg:.001,μg:1e-6,ng:1e-9},
  volume:{L:1,mL:.001,μL:1e-6,'m³':1000,'dm³':1,'cm³':.001,'mm³':1e-6},
  length:{km:1000,m:1,dm:.1,cm:.01,mm:.001,μm:1e-6,nm:1e-9},
  area:{'m²':1,'cm²':1e-4,'mm²':1e-6,'km²':1e6},
  concentration:{M:1,mM:.001},amount:{mol:1,mmol:.001},
  pressure:{kPa:1,Pa:.001,atm:101.325,mmHg:101.325/760,torr:101.325/760},
  energy:{kJ:1000,J:1},temperature:{K:1,'°C':1}
};
const scale=Object.assign({},...Object.values(units));
const names={grams:'g',kilograms:'kg',milligrams:'mg',liters:'L',litres:'L',milliliters:'mL',millilitres:'mL',
  meters:'m',centimeters:'cm',millimeters:'mm',moles:'mol',joules:'J',kilojoules:'kJ',kelvins:'K',atmospheres:'atm'};
function normalize(text){
  return text.normalize('NFKC').replace(/\s+/g,' ').replace(/°\s*C/g,'°C')
    .replace(/\bTorr\b/g,'torr').replace(/\bml\b/g,'mL')
    .replace(/(?<![a-zA-Z])(km|dm|cm|mm|m)\s*\^?([23])\b/g,(_,u,n)=>u+(n==='2'?'²':'³'))
    .replace(/\b(?:kilo|milli|centi)?(?:grams?|meters?|liters?|litres?|moles?|joules?|kelvins?|atmospheres?)\b/gi,
      word=>names[word.toLowerCase().replace(/s?$/,'s')]||word).trim();
}
const numeric='(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+−-]?\\d+|\\s*[×x]\\s*10\\s*\\^?\\s*[+−-]?\\d+)?';
const quantities=new RegExp('(?<![\\w.])'+numeric+'\\s*('+Object.keys(scale).sort((a,b)=>b.length-a.length).join('|')+')(?![\\w²³]|\\s*\\/)','g');
const kind=u=>Object.keys(units).find(k=>Object.hasOwn(units[k],u));
function show(n){
  const value=Number(n.toPrecision(7));
  const digits=Math.abs(value)>=1e9?value.toExponential():String(value);
  return digits.replace(/e\+?(-?\d+)$/,(_,exponent)=>
    ' × 10'+[...exponent].map(c=>c==='-'?'⁻':'⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''));
}
// Reuse the worksheet's actual scales for the reference equality, including
// area and volume. The offset for absolute temperature is handled separately.
export function unitRatio(start,end){
  const dimension=kind(start);
  if(!dimension||dimension!==kind(end)||dimension==='temperature')return;
  return scale[start]/scale[end];
}
export function unitEquality(start,end){
  const ratio=unitRatio(start,end);
  if(!ratio)return '';
  return ratio>=1?'1 '+start+' = '+show(ratio)+' '+end:show(1/ratio)+' '+start+' = 1 '+end;
}
const val=(value,unit)=>show(value)+' '+unit;
const item=(label,unit,value)=>({label,unit,value});
const ask=(text,target)=>new RegExp("\\b(?:what(?: is| was| will be|['’]s)?|find|calculate|determine|compute|how (?:much|many)|solve for)\\s+(?:(?:its|the|a|an|gas|sample['’]s|object['’]s|number of|total|absolute|resulting|solution)\\s+)*(?:"+target+")(?![a-z])",'i').exec(text);
function exampleNumbers(text,build){
  const used=new Set([...text.matchAll(/(?<![\w.])\d*\.?\d+/g)].map(x=>Number(x[0])));
  for(let i=0;;i++){
    const values=build(i);
    if(values.every(x=>!used.has(Number(x.toPrecision(10)))))return values;
  }
}

function worksheet(prompt){
  const steps=[],example={steps:[]};
  function add(title,hint,row,work){
    steps.push({title,hint,rows:[row]});
    example.steps.push({title,hint,...work});
  }
  function calc(title,hint,label,inputs,operators,end){
    const operands=inputs.map(({label,unit})=>({label,unit}));
    const result=inputs.map(q=>q.value).reduce((a,b,i)=>{
      const op=operators[i-1];
      return op==='×'?a*b:op==='÷'?a/b:op==='−'?a-b:a+b;
    });
    const terms=inputs.map(({value,unit},i)=>(i?operators[i-1]+' ':'')+val(value,unit));
    add(title,hint,{label,operands,operators,end},{math:terms.join(' ')+' = '+val(result,end)});
    return result;
  }
  function factor(title,hint,value,start,end,top,bottom){
    const result=value*top/bottom;
    add(title,hint,{label:start+' to '+end,start,top:end,bottom:start,end},
      {lines:[[val(value,start),val(top,end),val(bottom,start),val(result,end),start]]});
    return result;
  }
  function convert(value,start,end){
    if(start===end)return value;
    const title='Convert '+start+' to '+end;
    if(kind(start)==='temperature'){
      const toK=end==='K';
      return calc(title,'Use the offset between the Celsius and kelvin scales.',title,
        [item('Temperature',start,value),item('Scale offset',start,273.15)],[toK?'+':'−'],end);
    }
    const ratio=scale[start]/scale[end];
    const hint=kind(start)==='area'?'Square both sides of the length conversion. Keep the original area as given.':
      start.endsWith('³')&&end.endsWith('³')?'Cube the length conversion factor to convert volume.':
      'Use equivalent quantities. Put the starting unit on the bottom so it cancels.';
    return factor(title,hint,value,start,end,ratio>=1?ratio:1,ratio>=1?1:1/ratio);
  }
  function finish(problem,result,unit){
    example.problem=problem;
    example.answer=val(result,unit);
    return {prompt,steps,example};
  }
  return {calc,convert,factor,finish};
}

function measurement(text){
  const suffix='([A-Za-zμ°²³]+)';
  const direct=new RegExp('^(?:(?:convert|express|change|what is)\\s+)?'+numeric+'\\s*'+suffix+'\\s*(?:in(?:to)?|to|as|→|->|=)\\s*'+suffix+'[?.]?$','i').exec(text);
  const reverse=new RegExp('^how many '+suffix+' (?:are (?:there )?)?in '+numeric+'\\s*'+suffix+'[?.]?$','i').exec(text);
  if(!direct&&!reverse)return null;
  const [start,end]=direct?direct.slice(1):[reverse[2],reverse[1]];
  if(!kind(start)||kind(start)!==kind(end)||start===end)return null;
  const [value]=exampleNumbers(text,i=>[3.75+i]);
  const plan=worksheet('Start with the measurement and track the requested unit.');
  return plan.finish('Convert '+val(value,start)+' to '+end+'.',plan.convert(value,start,end),end);
}

function density(text,masses,volumes){
  const displacement=/\b(?:displac\w*|submerg\w*|immers\w*|water level|graduated cylinder|level rises?)\b/i.test(text);
  const ratio=/(?<![A-Za-z])(kg|mg|g)\s*\/\s*(mL|L|cm³|m³)/.exec(text);
  const target=ask(text,'density')||/\bhow dense\b/i.test(text)?'density':
    ask(text,'(?:displaced )?volume|mL|L|μL|[cdm]?m³')?'volume':ask(text,'mass|g|kg|mg|μg|ng')?'mass':null;
  if(!target||(!displacement&&!ratio&&!/\bdensity\b/i.test(text)))return null;
  if(volumes.length===1&&target==='density'&&
    /\b(?:in|into|with|contains?|holds?)\s+\d+(?:\.\d+)?\s*(?:mL|L|cm³)\s+(?:of )?(?:water|liquid|solvent)\b/i.test(text)&&
    !/\b(?:displaces?|displaced|rise of|rises by)\b/i.test(text)){
    return {prompt:'Is this the object’s volume or the amount of liquid? Give the displaced volume or both liquid levels.'};
  }
  const readings=displacement&&volumes.length===2;
  if(target==='volume'&&readings){
    if(volumes[0]!==volumes[1])return {prompt:'Can you put both liquid levels in the same volume unit?'};
  }else if(target==='density'?masses.length!==1||volumes.length!==(readings?2:1):
    target==='mass'?!ratio||volumes.length!==1:!ratio||masses.length!==1)return null;
  const massUnit=ratio?.[1]||masses[0],volumeUnit=ratio?.[2]||volumes[0];
  const densityUnit=massUnit+'/'+volumeUnit;
  const [mass,volume,start,rho]=exampleNumbers(text,i=>[35.7+i*2.7,10.5+i,21.4+i,2.65+i*.1,31.9+2*i]);
  const p=worksheet(readings?'Start with the change in liquid level.':'Match the mass and volume of the same object.');
  // A measured density sets the intermediate unit. The question can
  // request the result in a different mass or volume unit.
  function finish(problem,result,unit){
    const goal=target!=='density'&&Object.keys(units[target]).find(u=>
      new RegExp('(?:^| )(?:[Ii]nto|[Ii]n|[Aa]s|[Hh]ow many) '+u+'(?=[ .,?!;)]|$)').test(text));
    if(!goal||goal===unit)return p.finish(problem+'.',result,unit);
    return p.finish(problem+' in '+goal+'.',p.convert(result,unit,goal),goal);
  }
  let givenVolume=val(volume,volumes[0]||volumeUnit);
  if(readings){
    if(volumes[0]!==volumes[1])return {prompt:'Which readings give the initial and final levels in the same unit?'};
    const u=volumes[0];
    givenVolume='a rise from '+val(start,u)+' to '+val(start+volume,u);
    p.calc('Find the displaced volume','Subtract the initial reading from the final reading. Use the liquid levels, not the cylinder capacity.',
      'Object volume',[item('Final level',u,start+volume),item('Initial level',u,start)],['−'],u);
    if(target==='volume')return finish('A submerged stone causes '+givenVolume+'. Find its volume',volume,u);
  }
  const m=item('Object mass',massUnit,p.convert(mass,masses[0]||massUnit,massUnit));
  const v=item('Object volume',volumeUnit,p.convert(volume,volumes[0]||volumeUnit,volumeUnit));
  const d=item('Density',densityUnit,rho);
  const [title,label,inputs,op,end]=target==='density'?['Find density','ρ = m ÷ V',[m,v],'÷',densityUnit]:
    target==='volume'?['Find volume','V = m ÷ ρ',[m,d],'÷',volumeUnit]:['Find mass','m = ρ × V',[d,v],'×',massUnit];
  const result=p.calc(title,'Choose the operation that leaves the requested unit.',label,inputs,[op],end);
  const mText='a mass of '+val(mass,masses[0]||massUnit),dText='a density of '+val(d.value,d.unit);
  return finish('An object has '+(target==='density'?mText:dText)+' and '+(target==='volume'?mText:readings?'causes '+givenVolume:'a volume of '+givenVolume)+'. '+title,result,end);
}

function dilution(text,concentrations,volumes){
  if(!/\b(?:dilut\w*|stock)\b/i.test(text)||/\b(?:mixed with|reacts?|evaporat\w*)\b/i.test(text))return null;
  const conc=ask(text,'(?:(?:final|initial|new|stock) )?(?:molarity|concentration)|M[12]');
  const vol=ask(text,'(?:(?:final|initial|new|stock) )?(?:volume|mL|liters?)|V[12]');
  if(!conc&&!vol)return null;
  if(/\d\s*(?:mL|L) (?:of )?(?:water|solvent)\b/i.test(text))return {prompt:'What is the final total solution volume after adding the solvent?'};
  if(concentrations.length!==(conc?1:2)||volumes.length!==(conc?2:1))return null;
  const initial=/\b(?:initial|stock|[VM]1)\b/i.test((conc||vol)[0])||
    (vol&&!/\b(?:final|total|new|V2)\b/i.test(vol[0])&&/\bstock\b/i.test(text));
  const finalName=initial?'stock':'final',otherName=initial?'final':'stock';
  const [start,stock]=exampleNumbers(text,i=>[13.6+i,2.68+i*.2,54.4+4*i,.67+.05*i]);
  const vu=volumes[0],cu=concentrations[0],target=conc?cu:vu;
  const initialVolume=initial&&!conc?start/4:start,initialConcentration=initial&&conc?stock*4:stock;
  const all=[
    ['Stock concentration',cu,initialConcentration],['Stock volume',vu,initialVolume],
    ['Final concentration',cu,initialConcentration/4],['Final volume',vu,initialVolume*4]
  ];
  const k=(initial?0:2)+(conc?0:1);
  const p=worksheet('Adding only solvent preserves the amount of solute. Use M₁V₁ = M₂V₂.');
  const givens=[];
  for(const [i,[label,u,n]] of all.entries()){
    if(i===k)continue;
    const original=i===2&&concentrations.length===2?concentrations[1]:i===3&&volumes.length===2?volumes[1]:u;
    const value=n*scale[u]/scale[original];
    givens.push(label+' = '+val(value,original));
    p.convert(value,original,u);
  }
  const result=p.calc('Find the '+finalName+' '+(conc?'concentration':'volume'),
    'Multiply the '+otherName+' concentration and volume. Divide by the known '+finalName+' quantity.',
    ['M₁ = M₂V₂ ÷ V₁','V₁ = M₂V₂ ÷ M₁','M₂ = M₁V₁ ÷ V₂','V₂ = M₁V₁ ÷ M₂'][k],
    (initial?[2,3,1-k]:[0,1,5-k]).map(i=>item(...all[i])),['×','÷'],target);
  return p.finish('A stock solution is diluted. '+givens.join(', ')+'. Find the '+all[k][0].toLowerCase()+'.',result,target);
}

function percent(text,masses){
  const yieldQuestion=/\bpercent(?:age)? yield|% yield/i.test(text);
  if(!yieldQuestion&&!/\b(?:mass percent(?:age)?|percent(?:age)? by mass|percent(?:age)? composition by mass)\b|% by mass/i.test(text))return null;
  if(!/\b(?:find|determine|calculate|compute|what|how (?:many|much))\b/i.test(text))return null;
  const inverse=/\d\s*%/.test(text);
  if(masses.length!==(inverse?1:2))return null;
  if(yieldQuestion&&!/\b(?:theoretical|theoretically|predicted|expected|actual|recovered|collected)\b/i.test(text))return null;
  const first=yieldQuestion?'Actual yield':'Solute mass',second=yieldQuestion?'Theoretical yield':'Solution mass';
  const u=masses[0],next=masses[1]||u;
  const [part,total,pct]=exampleNumbers(text,i=>[8.4+i,14+2*i,65+i*.1]);
  const p=worksheet('Express the '+first.toLowerCase()+' as a share of the '+second.toLowerCase()+'.');
  const subject=yieldQuestion?'percent yield':'mass percent';
  if(inverse){
    const reverse=ask(text,yieldQuestion?'theoretical yield':'(?:solution mass|mass of (?:the )?solution)');
    if(!reverse&&!ask(text,'actual yield|mass|g|kg|mg|solute mass'))return null;
    const target=reverse?second:first,given=reverse?first:second;
    const inputs=[item(given,u,total),item('Percentage','%',pct),item('Percent scale','%',100)];
    if(reverse)inputs.push(...inputs.splice(1,1));
    const result=p.calc('Find the '+target.toLowerCase(),'Write the percentage as a fraction of a hundred. '+(reverse?'Divide by that fraction.':'Multiply by that fraction.'),
      target,inputs,['×','÷'],u);
    return p.finish(given+' = '+val(total,u)+'. The '+subject+' is '+show(pct)+'%. Find the '+target.toLowerCase()+'.',result,u);
  }
  const add=!yieldQuestion&&/\d\s*(?:mg|kg|g) (?:of )?(?:water|solvent)\b/i.test(text)&&!/\b(?:total mass|mass of (?:the )?solution)\b/i.test(text);
  const given=val(total*scale[u]/scale[next],next);
  let denominator=p.convert(total*scale[u]/scale[next],next,u);
  if(add)denominator=p.calc('Find the total mass','Add the solvent and solute masses before taking their ratio.',second,
    [item(first,u,part),item('Solvent mass',u,denominator)],['+'],u);
  const result=p.calc('Find the '+subject,'Divide the '+first.toLowerCase()+' by the '+second.toLowerCase()+', then multiply by a hundred.',
    subject,[item(first,u,part),item(second,u,denominator),item('Percent scale','%',100)],['÷','×'],'%');
  return p.finish(first+' = '+val(part,u)+'. '+(add?'Solvent mass':second)+' = '+given+'. Find the '+subject+'.',result,'%');
}

function particles(text,amounts){
  const label=/\b(molecules?|atoms?|formula units?|particles?)\b/i.exec(text)?.[1].toLowerCase();
  if(!label||/\b(?:reacts?|yield|mixture|excess)\b/i.test(text))return null;
  const toCount=ask(text,'molecules?|atoms?|formula units?|particles?');
  if(!toCount&&!ask(text,'mol|amount'))return null;
  const countUnit=label.replace(/s?$/,'s');
  if(toCount?amounts.length!==1:!new RegExp(numeric+'\\s*(?:molecules?|atoms?|formula units?|particles?)\\b','i').test(text))return null;
  if(countUnit==='atoms'&&(/\b(?:[A-Z][a-z]?\d*){2,}\b|\b[A-Z][a-z]?\d+\b/.test(text)||/\b(?:molecule|compound|water|oxygen gas)\b/i.test(text))){
    return {prompt:'Are you counting all atoms or one element? Check how many of those atoms occur in each formula unit.'};
  }
  const p=worksheet('Use Avogadro’s constant to connect moles with the number of '+countUnit+'.');
  const [value]=exampleNumbers(text,i=>[toCount?0.35+i/10:(2.408856+i)*1e23]);
  const start=toCount?amounts[0]:countUnit,end=toCount?countUnit:'mol';
  const n=toCount?p.convert(value,start,'mol'):value;
  const answer=p.factor('Convert '+(toCount?'moles to '+countUnit:countUnit+' to moles'),
    'Avogadro’s constant counts the specified entities per mole. Orient the ratio to cancel your starting units.',
    n,toCount?'mol':countUnit,end,toCount?6.02214e23:1,toCount?1:6.02214e23);
  return p.finish('Convert '+val(value,start)+' to '+end+'.',answer,end);
}

function gas(text,groups){
  if(!/\b(?:gas|gases|Boyle|Charles|Gay[- ]Lussac|PV\s*=\s*nRT)\b/i.test(text)||/\b(?:leaks?|escapes?|reaction|mixture|STP|partial pressure)\b/i.test(text))return null;
  const targets=['pressure','volume|L|mL','temperature','mol|amount'];
  const matches=targets.map(name=>ask(text,'(?:(?:final|new|initial|starting|original) )?(?:'+name+')'));
  const k=matches.findIndex(Boolean);
  if(k<0||matches.filter(Boolean).length!==1||groups.some(g=>g.length>2))return null;
  const names=['Pressure','Volume','Temperature','Amount'];
  const [pressure,volume,temp,amount]=groups;
  const two=groups.some(g=>g.length>1);
  const standard=[pressure[0]||'atm','L','K','mol'];
  const requested=kindName=>Object.keys(units[kindName]).find(unit=>text.includes('in '+unit+' ')||text.endsWith('in '+unit+'?')||text.endsWith('in '+unit+'.'));
  const goal=requested(['pressure','volume','temperature','amount'][k])||groups[k][0]||standard[k];
  if(pressure.length>1&&pressure[0]!==pressure[1])standard[0]='kPa';
  if(two&&volume.every(u=>u===volume[0]))standard[1]=volume[0]||'L';
  if(two&&temp.length===2&&temp[0]!==temp[1])return {prompt:'Can you label both gas temperatures in kelvin?'};
  const plan=worksheet(two?'Compare the two states of a fixed amount of gas. Use kelvin in temperature ratios.':
    'For an ideal gas, use PV = nRT. Match the units of the gas constant to the pressure and volume.');
  const givens=[];
  const [P,V,T,n]=exampleNumbers(text,i=>[1.2+i*.1,4.8+i,315+i,.45+i*.01]);
  const sample=[P,V,T,n];
  function measure(i,state,label,value){
    const u=groups[i][state],unit=standard[i];
    const a=u==='°C'?value-273.15:value*scale[unit]/scale[u];
    givens.push(label+' = '+val(a,u));
    return item(label,unit,plan.convert(a,u,unit));
  }
  let result,question;
  if(!two){
    if(groups.some((g,i)=>g.length!==(i===k?0:1)))return null;
    const [p,v,t,m]=sample.map((x,i)=>i===k?null:measure(i,0,names[i],x));
    const pu=standard[0],r=item('Gas constant',pu+'·L/(mol·K)',8.314462618/scale[pu]);
    const numerator=k<2?[m,r,t]:[p,v];
    const product=plan.calc('Find the pressure–volume product','Use a gas constant with units that match your pressure, liters and kelvin.',
      k<2?'nRT':'PV',numerator,numerator.slice(1).map(()=>'×'),pu+'·L');
    let divisor=k===0?v:p;
    if(k>=2){
      const d=k===2?m:t,u=pu+'·L/'+standard[k];
      const name=k===2?'nR':'RT';
      divisor=item(name,u,plan.calc('Find '+name,'Keep the units with the gas constant.',name,[d,r],['×'],u));
    }
    question='Find the '+names[k].toLowerCase();
    result=plan.calc(question,'Divide by the factor multiplying the unknown.', ['P = nRT ÷ V','V = nRT ÷ P','T = PV ÷ nR','n = PV ÷ RT'][k],
      [item('Pressure × volume',pu+'·L',product),divisor],['÷'],standard[k]);
  }else{
    if(k===3||groups[k].length!==1||amount.length>1)return null;
    const fixed=[/\b(?:constant pressure|pressure (?:stays |remains |is |is held )?constant|Charles)/i,
      /\b(?:constant volume|volume (?:stays |remains |is |is held )?constant|rigid (?:container|tank)|Gay[- ]Lussac)/i,
      /\b(?:constant temperature|temperature (?:stays |remains |is |is held )?constant|isothermal|Boyle)/i];
    if(fixed[k].test(text)||fixed.some((regex,i)=>regex.test(text)&&groups[i].length===2))return null;
    const ratios=[0,1,2].filter(i=>i!==k&&!fixed[i].test(text));
    if(!ratios.length||ratios.some(i=>groups[i].length!==2))return null;
    const backwards=/\b(?:initial|original|starting)\b/i.test(matches[k][0]);
    const source=backwards?'Final':'Initial',target=backwards?'Initial':'Final';
    question='Find the '+target.toLowerCase()+' '+names[k].toLowerCase();
    let start=measure(k,0,source+' '+names[k].toLowerCase(),sample[k]);
    for(const i of ratios){
      const name=names[i].toLowerCase(),direct=k===2||i===2;
      const first=measure(i,0,source+' '+name,sample[i]);
      const last=measure(i,1,target+' '+name,sample[i]*[1.5,.8,1.1][i]);
      const inputs=[start,...(direct?[last,first]:[first,last])];
      result=plan.calc('Apply the '+name+' ratio','These quantities vary '+(direct?'directly. Use the target state above the starting state.':'inversely. Use the starting state above the target state.'),
        'Adjust '+names[k].toLowerCase(),inputs,['×','÷'],standard[k]);
      start=item('Adjusted '+names[k].toLowerCase(),standard[k],result);
    }
  }
  const constant=two?names.slice(0,3).filter((_,i)=>i!==k&&groups[i].length<2).map(x=>x.toLowerCase()+' held constant'): [];
  const problem=(two?'For a sealed gas sample':'For an ideal gas')+(constant.length?' with '+constant.join(' and '):'')+', '+givens.join(', ')+'. '+question+' in '+goal+'.';
  return plan.finish(problem,plan.convert(result,standard[k],goal),goal);
}

export function quantityPlan(value){
  const raw=String(value);
  if(raw.length>2000||!/\d/.test(raw))return null;
  const text=normalize(raw);
  if(/^(?:why\b|explain\b|define\b|how do(?:es)?\b|what (?:does|happens|is meant)\b)/i.test(text))return null;
  const metric=measurement(text);
  if(metric)return metric;
  if(/\b(?:titration|neutralization|calorimetry|specific heat)\b/i.test(text))return null;
  const measured=[...text.matchAll(quantities)];
  if(!measured.length&&!/\b(?:particles?|molecules?|atoms?|formula units?)\b/i.test(text))return null;
  const group=key=>measured.filter(m=>kind(m[1])===key).map(m=>m[1]);
  const mass=group('mass'),volume=group('volume'),amount=group('amount');
  return particles(text,amount)||dilution(text,group('concentration'),volume)||percent(text,mass)||
    gas(text,[group('pressure'),volume,group('temperature'),amount])||density(text,mass,volume);
}
