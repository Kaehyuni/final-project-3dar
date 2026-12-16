// The question selects a method and units. Only an independent practice
// example has numerical operands. No worksheet measurements are evaluated.
const clean=n=>Number(n.toPrecision(10));
const show=n=>String(clean(n)).replace('-','−');
const signed=n=>(n>0?'+':'')+show(n);
const quantity=(label,unit,value)=>({label,unit,value});
const energyHint='Use a positive q for heat absorbed and a negative q for heat released by the object you are tracking.';
const deltaHint='Subtract the initial temperature from the final temperature. Keep the sign of the change.';
const heatHint='Heat capacity C describes the whole sample. Specific heat c describes each unit of mass.';

function practice(text,build){
  const used=new Set([...text.matchAll(/(?<![\w.])(?:\d+(?:\.\d+)?|\.\d+)/g)].map(m=>Number(m[0])));
  for(let i=0;;i++){
    const sample=build(i);
    if(Object.values(sample).every(n=>!used.has(Math.abs(clean(n)))))return sample;
  }
}

function guide(prompt,problem,display=show){
  const steps=[],example={problem,steps:[]};
  const plan={prompt,steps,example};
  function arithmetic(title,hint,label,inputs,operator,end){
    const operands=inputs.map(({label,unit})=>({label,unit}));
    const operators=operands.slice(1).map(()=>operator);
    steps.push({title,hint,rows:[{label,operands,operators,end}]});
    const result=inputs.map(x=>x.value).reduce((a,b)=>{
      if(operator==='+')return a+b;
      if(operator==='−')return a-b;
      if(operator==='×')return a*b;
      return a/b;
    });
    const math=inputs.map(({unit,value},i)=>{
      const term=display(value,unit)+(unit==='unitless'?'':' '+unit);
      return i&&value<0?'('+term+')':term;
    }).join(' '+operator+' ')+' = '+display(result,end)+' '+end;
    example.steps.push({title,hint,math});
    return result;
  }
  function factor(title,hint,label,value,start,end,top,bottom,denominator=show(bottom)){
    const result=value*top/bottom;
    steps.push({title,hint,rows:[{label,start,top:end,bottom:start,end}]});
    example.steps.push({title,hint,lines:[[display(value,start)+' '+start,show(top)+' '+end,denominator+' '+start,display(result,end)+' '+end,start]]});
    return result;
  }
  function convert(value,from,to){
    if(from===to)return value;
    const smaller=from==='J'||from==='g';
    return factor('Convert '+from+' to '+to,'Place the starting unit below the fraction bar so it cancels. Keep the original sign.',
      from+' to '+to,value,from,to,smaller?1:1000,smaller?1000:1);
  }
  const delta=(initial,final,unit)=>arithmetic('Find the temperature change',deltaHint,'ΔT = final − initial',
    [quantity('Final temperature',unit,final),quantity('Initial temperature',unit,initial)],'−',unit);
  return {plan,example,arithmetic,factor,convert,delta};
}

// The dissolution examples use hundredths for temperature and specific heat,
// and milligrams for both masses. Preserve guard digits until each answer.
function dissolutionValue(n,unit,final=false){
  const x=clean(n);
  if(unit==='g')return x.toFixed(3);
  if(unit==='mol')return x.toPrecision(4);
  if(unit==='°C'||unit==='J/(g·°C)')return x.toFixed(2).replace('-','−');
  if(unit==='unitless')return show(x);
  const digits=x.toPrecision(3);
  if(!final&&Number(digits)!==x)return show(x);
  // Scientific notation makes the significant zeros in 400 J unambiguous.
  return digits.replace(/^-?\d+0$/,()=>x.toExponential(2)).replace('-','−')
    .replace(/e\+(\d+)/,(_,exp)=>' × 10'+[...exp].map(d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join(''));
}

function dissolution(text,molar,process,inKJ){
  // Use illustrative measurements and a different salt for the reference.
  const [salt,M]=!/\b(?:NaCl|sodium chloride|58\.44)\b/i.test(text)?['NaCl',58.44]:
    !/\b(?:KCl|potassium chloride|74\.55)\b/i.test(text)?['KCl',74.55]:['a sample salt',60];
  const {solute,water,c,initial,final}=practice(text,i=>({
    solute:M*(i+1)/10,water:(100-M/10)*(i+1),c:4+i/100,
    initial:23.5+i,final:(salt==='KCl'?19.25:22.5)+i
  }));
  const energy=inKJ||molar?'kJ':'J';
  const question='Find the heat of the solution in '+energy+(molar?' and the molar enthalpy of dissolution in kJ/mol.':process?' and the heat of dissolution.':'.');
  const problem='In a practice problem, '+solute.toFixed(3)+' g of '+salt+' dissolves in '+water.toFixed(3)+' g of water. The temperature changes from '+initial.toFixed(2)+' °C to '+final.toFixed(2)+' °C. The solution has c = '+c.toFixed(2)+' J/(g·°C). Assume constant pressure and no heat loss.'+
    (molar?' The solute’s molar mass is '+M.toFixed(2)+' g/mol.':'')+' '+question;
  const {plan,example,arithmetic,convert,delta,factor}=guide(
    'Use the combined mass for the solution’s heat.'+(molar?' Use just the solute mass to find moles.':''),problem,dissolutionValue);
  const mass=arithmetic('Find the solution mass','Add the solvent and dissolved solute masses. If a total solution mass is given, use it directly.',
    'Mass of solution',[quantity('Solvent','g',water),quantity('Solute','g',solute)],'+','g');
  const change=delta(initial,final,'°C');
  const heat=arithmetic('Find the heat of the solution','Use the specific heat of the entire solution. '+energyHint,
    'q(solution) = mcΔT',[quantity('Solution mass','g',mass),quantity('Specific heat','J/(g·°C)',c),quantity('Temperature change','°C',change)],'×','J');
  const q=convert(heat,'J',energy);
  const answer=n=>(n>0?'+':'')+dissolutionValue(n,energy,true);
  example.answer='Solution heat = '+answer(q)+' '+energy;
  if(molar||process){
    const released=arithmetic('Switch from solution to process','If the calorimeter and surroundings take no heat, the process and the solution exchange equal amounts with opposite signs.',
      'q(process) = −q(solution)',[quantity('Negative one','unitless',-1),quantity('Solution heat',energy,q)],'×',energy);
    if(!molar)example.answer+='. Process heat = '+answer(released)+' '+energy;
    else{
      const n=factor('Find moles of solute','Use only the solute mass. Check the printed formula and molar mass if any subscripts are unclear.',
        'Convert solute mass to moles',solute,'g','mol',1,M,M.toFixed(2));
      const enthalpy=arithmetic('Find the molar enthalpy of dissolution','At constant pressure, divide the signed process heat by the amount dissolved. Positive ΔH means heat is absorbed. Negative ΔH means heat is released.',
        'ΔH = q(process) ÷ n',[quantity('Process heat','kJ',released),quantity('Solute amount','mol',n)],'÷','kJ/mol');
      example.answer+='. Molar enthalpy of dissolution = '+answer(enthalpy)+' kJ/mol';
    }
  }
  example.steps.at(-1).note='Subtract the temperatures to the hundredths place. The temperature change and specific heat each have three significant figures. Keep extra digits until the final answers.';
  return plan;
}

function thermal(text,target,whole,knownChange){
  const degree=/\d\s*K\b/.test(text)&&!/°\s*C/i.test(text)?'K':'°C';
  const givenMass=/\d\s*(?:kg|kilograms?)\b/i.test(text)?'kg':'g';
  const perMass=/\b(?:k?J)\s*\/\s*\(?\s*kg\b/i.test(text)?'kg':'g';
  const energy=/\bkJ\s*\/\s*\(?\s*(?:k?g|°|K)/i.test(text)?'kJ':'J';
  const specific=energy+'/('+perMass+'·'+degree+')',capacity=energy+'/'+degree;
  const askKJ=/\b(?:in|to|how many)\s+(?:kJ|kilojoules?)\b/i.test(text);
  const givenKJ=/\d\s*(?:kJ|kilojoules?)\b(?!\s*\/)/i.test(text);
  const qUnit=target==='heat'?(askKJ?'kJ':energy):givenKJ?'kJ':'J';
  const {g,c,initial,change,final}=practice(text,i=>{
    const initial=17+i,change=12+i;
    return {g:32+i,c:2.5+i/10,initial,change,final:initial+change};
  });
  const mass=perMass==='kg'?g/1000:g,provided=givenMass==='kg'?g/1000:g;
  const C=mass*c,q=C*change,heat=q*(energy==='kJ'?1000:1)/(qUnit==='kJ'?1000:1);
  const givens=[];
  if(!whole&&target!=='mass')givens.push('mass = '+show(provided)+' '+givenMass);
  if(!whole&&target!=='specific')givens.push('c = '+show(c)+' '+specific);
  if(whole&&target!=='capacity')givens.push('C = '+show(C)+' '+capacity);
  if(target!=='heat'&&target!=='fromMass')givens.push('q = '+signed(heat)+' '+qUnit);
  if(!['change','fromMass'].includes(target)){
    if(knownChange)givens.push('ΔT = '+show(change)+' '+degree);
    else{
      if(target!=='initial')givens.push('initial temperature = '+show(initial)+' '+degree);
      if(target!=='final')givens.push('final temperature = '+show(final)+' '+degree);
    }
  }
  const names={heat:'heat transferred in '+qUnit,specific:'specific heat',capacity:'heat capacity',fromMass:'heat capacity',
    mass:'sample mass in '+givenMass,change:'temperature change',initial:'initial temperature',final:'final temperature'};
  const prompt=whole?'Use q = CΔT for the whole sample.':target==='fromMass'?'Use C = mc for the whole sample.':'Use q = mcΔT for a sample that stays in one phase.';
  const {plan,example,arithmetic,convert,delta}=guide(prompt,'For a practice sample, '+givens.join(', ')+'. Find the '+names[target]+'.');
  if(!whole&&target!=='mass')convert(provided,givenMass,perMass);
  const m=quantity('Mass',perMass,mass),sp=quantity('Specific heat',specific,c),cap=quantity('Heat capacity',capacity,C);
  const temp=quantity('Temperature change',degree,change),energyQ=quantity('Heat',energy,q);
  function capacityFromMass(){
    arithmetic('Find the sample’s heat capacity',heatHint,'C = mc',[m,sp],'×',capacity);
  }
  if(!knownChange&&!['initial','final','change','fromMass'].includes(target))delta(initial,final,degree);
  if(target!=='heat'&&target!=='fromMass')convert(heat,qUnit,energy);
  if(target==='fromMass')capacityFromMass();
  else if(target==='heat'){
    arithmetic('Find the heat transferred',energyHint,whole?'q = CΔT':'q = mcΔT',whole?[cap,temp]:[m,sp,temp],'×',energy);
    convert(q,energy,qUnit);
  }else if(['mass','capacity','specific'].includes(target)){
    arithmetic('Find the sample’s heat capacity',energyHint,'C = q ÷ ΔT',[energyQ,temp],'÷',capacity);
    if(target==='specific')arithmetic('Find specific heat',heatHint,'c = C ÷ m',[cap,m],'÷',specific);
    if(target==='mass'){
      arithmetic('Find sample mass','Divide the whole sample’s heat capacity by the specific heat.','m = C ÷ c',[cap,sp],'÷',perMass);
      convert(mass,perMass,givenMass);
    }
  }else{
    if(!whole)capacityFromMass();
    arithmetic('Find the temperature change',energyHint,'ΔT = q ÷ C',[energyQ,cap],'÷',degree);
    if(target==='final')arithmetic('Find the final temperature','Add the signed change to the initial temperature.','Final = initial + ΔT',
      [quantity('Initial temperature',degree,initial),temp],'+',degree);
    if(target==='initial')arithmetic('Find the initial temperature','Subtract the signed change from the final temperature.','Initial = final − ΔT',
      [quantity('Final temperature',degree,final),temp],'−',degree);
  }
  const [value,unit]={heat:[heat,qUnit],specific:[c,specific],capacity:[C,capacity],fromMass:[C,capacity],mass:[provided,givenMass],
    change:[change,degree],initial:[initial,degree],final:[final,degree]}[target];
  example.answer=show(value)+' '+unit;
  return plan;
}

function processHeat(text,target){
  const {n,h}=practice(text,i=>({n:0.25+i/10,h:36+2*i}));
  const q=n*h;
  const problem=target==='enthalpy'?'A process absorbs '+show(q)+' kJ for '+show(n)+' mol. Find its molar enthalpy.':
    'A process absorbs '+show(h)+' kJ/mol. '+(target==='amount'?'How many moles absorb '+show(q)+' kJ?':'How much heat is absorbed for '+show(n)+' mol?');
  const {plan,example,arithmetic}=guide('At constant pressure, use the enthalpy per mole and the amount of substance.',problem);
  const heat=quantity('Process heat','kJ',q),amount=quantity('Amount','mol',n),molar=quantity('Molar enthalpy','kJ/mol',h);
  const [title,label,inputs,op,end]=target==='enthalpy'?['Find molar enthalpy','ΔH = q ÷ n',[heat,amount],'÷','kJ/mol']:
    target==='amount'?['Find the amount','n = q ÷ ΔH',[heat,molar],'÷','mol']:['Find the heat transferred','q = nΔH',[amount,molar],'×','kJ'];
  const result=arithmetic(title,energyHint,label,inputs,op,end);
  example.answer=(target==='amount'?show(result):signed(result))+' '+end;
  return plan;
}

export function heatPlan(value){
  const text=String(value).normalize('NFKC').replace(/\s+/g,' ').replace(/∆/g,'Δ').trim();
  if(text.length>6000||!/\d/.test(text)||!/(?:\b(?:calorimet\w*|heat\w*|enthalp\w*|thermochem\w*|warms?|cools?|absorbs?|releases?)\b|Δ\s*[TH]|q\s*=|\bJ\s*\/)/i.test(text))return null;
  if(/\b(?:Hess|formation|combustion|latent heat|vaporization|melting|freezing|boiling|phase transition|heat of fusion|molar heat capacity)\b|°\s*F\b/i.test(text))return null;
  const ask=what=>new RegExp("\\b(?:find|determine|calculate|compute|solve for|what(?:['’]s| is| was| will be| would be)?|how (?:many|much))\\s+(?:(?:the|its|sample['’]s|object['’]s|metal['’]s|unknown|a)\\s+){0,3}(?:"+what+")\\b",'i').test(text);
  const dissolves=/\b(?:dissolv\w*|dissolution|solute|enthalpy of solution|heat of solution)\b/i.test(text);
  const calorimetry=/\b(?:calorimet\w*|specific heat|temperature|warms?|cools?)\b|°\s*C|Δ\s*T/i.test(text);
  const molar=/\b(?:molar enthalpy|enthalpy of (?:solution|dissolution)|molar heat of solution|kJ\s*\/\s*mol)\b|Δ\s*H/i.test(text);
  if(dissolves&&calorimetry&&/\b(?:solution|solvent|water|calorimet\w*)\b/i.test(text)){
    if(/\b(?:calorimeter constant|heat capacity of (?:the )?calorimeter)\b/i.test(text))return null;
    return dissolution(text,molar,/\bheat of (?:solution|dissolution)\b/i.test(text),/\b(?:kJ|kilojoules?)\b/i.test(text));
  }
  if(!calorimetry&&molar){
    if(!/\d\s*(?:mol(?:es?)?|kJ)\b/i.test(text))return null;
    return processHeat(text,ask('moles?|amount')?'amount':ask('(?:molar )?enthalpy|ΔH')?'enthalpy':'heat');
  }
  if(!calorimetry&&!/\bheat capacity\b|q\s*=\s*m?c/i.test(text))return null;
  const hasCapacity=/\bheat capacity\b/i.test(text)&&!/\bspecific heat\b/i.test(text)||/\b(?:k?J)\s*\/\s*(?:°\s*C|K)\b/i.test(text);
  const hasSpecific=/\bspecific heat\b|\b(?:k?J)\s*\/\s*\(?\s*k?g/i.test(text);
  const hasHeat=/\d\s*(?:k?J|(?:kilo)?joules?)\b(?!\s*\/)/i.test(text);
  const target=ask('specific heat')||ask('c')&&!hasCapacity?'specific':
    ask('c')&&hasCapacity?'capacity':
    ask('heat capacity')?(hasSpecific&&!hasHeat?'fromMass':'capacity'):
    ask('mass|grams?|kilograms?|m|water')?'mass':
    ask('(?:final|ending) (?:temp|temperature)|Tfinal')?'final':
    ask('(?:initial|starting|original) (?:temp|temperature)|Tinitial')?'initial':
    ask('(?:change in temperature|temperature change|Δ\\s*T|degrees?)')?'change':'heat';
  if(!hasSpecific&&!hasCapacity&&!hasHeat&&!/q\s*=\s*m?c/i.test(text))return null;
  const whole=target==='capacity'||(hasCapacity&&!hasSpecific&&!['mass','specific'].includes(target));
  const knownChange=!['change','initial','final'].includes(target)&&/(?:Δ\s*T\s*(?:=|is)|\b(?:change|rises?|drops?|increases?|decreases?|warms?|cools?|heated)\s+(?:by|of|is)\b)/i.test(text);
  return thermal(text,target,whole,knownChange);
}
