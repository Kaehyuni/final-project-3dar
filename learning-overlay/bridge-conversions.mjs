import {explainMolar, explainSolution, massOf} from './bridge-molar.mjs';
import {explainReaction} from './bridge-reaction.mjs';

// The worksheet contains units and hints only. Numerical work belongs to a
// separate problem, with a fresh set of measurements even after an edit.
const factor=(title,hint,start,end,top=end,bottom=start)=>({title,hint,start,top,bottom,end});
const field=(title,hint,end)=>({title,hint,end});
const worked=({title,hint},math)=>({title,hint,math});
const show=n=>Number(n.toPrecision(10)).toString();
function fresh(text,build){
  const used=new Set([...text.matchAll(/(?<![\w.])(?:\d+(?:\.\d+)?|\.\d+)/g)].map(m=>Number(m[0])));
  for(let i=0;;i++){
    const values=build(i);
    if(values.every(n=>!used.has(Number(n))))return values;
  }
}

function formulaSteps(formula){
  const steps=massOf(formula).parts.map(({symbol})=>field('Find the contribution from '+symbol,
    'Multiply the atom count in the formula by the periodic-table mass of '+symbol+'.','g/mol'));
  steps.push(field('Find the molar mass','Add the contributions from all elements.','g/mol'));
  return steps;
}
function molarPlan(text,lesson){
  const lookup=lesson.target==='molar mass';
  const toMass=lesson.target==='grams';
  const steps=[];
  const example={problem:'',steps:[],answer:''};
  const formula=lookup||lesson.steps.length?text.match(/\b(?:molar mass|moles?|grams?)\s+of\s+([A-Z][A-Za-z0-9₀-₉]*)\b/i)?.[1]:null;
  const sampleFormula=/H[2₂]O/.test(text)?'CO₂':'H₂O';
  if(formula&&massOf(formula)){
    steps.push(...formulaSteps(formula));
    example.problem='Find the molar mass of '+sampleFormula+'.';
    const sample=explainMolar(example.problem);
    const fields=formulaSteps(sampleFormula);
    example.answer=sample.answer.split(' g/mol')[0]+' g/mol';
    const math=[...sample.steps,massOf(sampleFormula).parts.map(p=>show(p.subtotal)).join(' + ')+' ≈ '+example.answer];
    example.steps=math.map((line,i)=>worked(fields[i],line));
  }
  if(lookup)return {prompt:'Use the formula and a periodic table.',steps,example};
  const step=factor(toMass?'Convert moles to grams':'Convert grams to moles',
    'Use the molar mass. Put the starting unit on the bottom so it cancels.',lesson.factor.from,lesson.factor.to);
  steps.push(step);
  const [amount,mass]=fresh(text,i=>[(toMass?(30+i)/100:18+i).toFixed(toMass?3:1),(36+i).toFixed(1)]);
  const question=toMass?'How many grams':'How many moles';
  const given=amount+' '+step.start;
  example.problem=formula?question+' of '+sampleFormula+' are in '+given+' of '+sampleFormula+'?':
    question+' are in '+given+' of a compound with a molar mass of '+mass+' g/mol?';
  const sample=explainMolar(example.problem);
  example.steps.push(worked(step,given+' × ('+sample.factor.num+' / '+sample.factor.den+') = '+sample.answer));
  example.answer=sample.answer;
  return {prompt:'Arrange the molar mass so only the requested unit remains.',steps,example};
}

function solutionPlan(text,lesson){
  if(!lesson.answer)return {prompt:'After the solute dissolves, what is the final total solution volume?'};
  const findM=lesson.target==='molarity',grams=lesson.target.startsWith('grams');
  // The existing classifier selects the labeled final volume over flask capacity.
  const ml=lesson.steps.some(line=>line.includes(' mL × '));
  const mm=!findM&&/\d\s*mM\b/.test(text);
  const solute=/NaCl/.test(text)?'KCl':'NaCl';
  const [volume,amount]=fresh(text,i=>[
    ml?String(125+i):((125+i)/1000).toFixed(3),
    findM?((45+i)/1000).toFixed(4):((360+i)/1000).toFixed(3)
  ]);
  const v=volume+(ml?' mL':' L');
  const problem=findM?'Find the molarity of '+amount+' mol '+solute+' in '+v+' of solution.':
    'How many '+(grams?'grams':'moles')+' of '+solute+' are needed for '+v+' of a '+amount+(mm?' mM':' M')+' solution?';
  const sample=explainSolution(problem);
  const steps=[],example={problem,steps:[],answer:sample.answer};
  function add(step,math){steps.push(step);example.steps.push(worked(step,math));}
  const liters=Number(volume)/(ml?1000:1),concentration=Number(amount)/(mm?1000:1);
  if(ml)add(factor('Convert the final volume','Use the solution volume. Put milliliters on the bottom.','mL','L'),
    v+' × (1 L / 1000 mL) = '+show(liters)+' L');
  if(mm)add(factor('Convert millimolar to molar','The milli- prefix means one thousandth. Cancel mM before using liters.','mM','M'),
    amount+' mM × (1 M / 1000 mM) = '+show(concentration)+' M');
  if(findM){
    add(factor('Find the molarity','Divide the solute amount by the solution volume in liters. Use one in the numerator.','mol','mol/L','','L'),
      amount+' mol × (1 / '+show(liters)+' L) = '+sample.answer);
  }else{
    const moles=show(liters*concentration)+' mol';
    add(factor('Find moles of solute','Molarity tells you how many moles of solute are in each liter.','L','mol'),
      show(liters)+' L × ('+show(concentration)+' mol / 1 L) = '+(grams?moles:sample.answer));
    if(grams)add(factor('Find the solute mass','Use the solute’s molar mass to cancel moles.','mol','g'),
      moles+' × ('+massOf(solute).total.toFixed(2)+' g / 1 mol) = '+sample.answer);
  }
  return {prompt:'Use the final solution volume and track the units.',steps,example};
}

const pairs=[['Mg','O₂','MgO'],['Fe','Cl₂','FeCl₃']];
function reactionPlan(text,lesson){
  // Classify units and species only. Never copy a worked equation, quantity,
  // limiting reagent, or result from the student's calculation into the plan.
  const percent=lesson.target==='percent yield',left=lesson.target==='amount left';
  const product=lesson.steps[0].split(' → ').at(-1).split(' ').at(-1);
  const pair=pairs.find(p=>p[2]===product);
  const [,unit,target]=percent?['','g',product]:lesson.answer.match(/ (g|mol) (\S+)$/);
  const index=pair.indexOf(target);
  const steps=[];
  const starts=pair.slice(0,2).map(label=>{
    const mol='mol '+label;
    if(!lesson.steps.some(s=>s.includes(mol+' × (')&&s.includes('mol '+product+' / ')))return null;
    const fromMass=lesson.steps.some(s=>s.includes(' g '+label+' × '));
    if(fromMass)steps.push(factor('Find moles of '+label,'Use the molar mass of this reactant.','g '+label,mol));
    steps.push(factor('Predict product from '+label,'Use the coefficients from your balanced equation.',mol,'mol '+product));
    return fromMass?'g':'mol';
  });
  if(starts.every(Boolean))steps.push(field('Compare possible yields','Use the smaller product amount. Keep extra digits until the end.','mol '+product));
  if(index!==2){
    steps.push(factor('Find '+target+' consumed','Work back from the possible product using the balanced equation.','mol '+product,'mol '+target));
    if(left)steps.push(field('Find '+target+' remaining','Subtract the moles consumed from the moles you started with.','mol '+target));
  }
  if(unit==='g')steps.push(factor('Convert to mass','Multiply by the molar mass of '+target+'.','mol '+target,'g '+target));
  if(percent)steps.push(factor('Find percent yield','Divide the mass collected by the theoretical mass and express the ratio as a percentage.','g','%','%','g'));
  return {prompt:'Balance the equation, then use its coefficients as mole ratios.',steps,
    equation:pair[0]+' + '+pair[1]+' → '+pair[2],
    example:reactionExample(text,pairs.find(p=>p!==pair),starts,index,unit,left,percent)};
}

function reactionExample(text,pair,starts,index,unit,left,percent){
  // Use a different reaction. For a remainder example, leave some of the
  // requested reactant unused so that the subtraction is visible.
  const amounts=fresh(text,i=>{
    const n=3*(i+1),values=index===0?[3*n,n]:[n,2*n];
    const givens=values.map((v,k)=>starts[k]==='g'?(v*massOf(pair[k]).total).toFixed(3):v.toFixed(2));
    if(percent)givens.push((n*31.4).toFixed(1));
    return givens;
  });
  const inputs=starts.map((u,k)=>u?amounts[k]+' '+u+' '+pair[k]:'excess '+pair[k]);
  const question=percent?'I collected '+amounts[2]+' g '+pair[2]+'. What is the percent yield?':
    'How many '+(unit==='g'?'grams':'moles')+' of '+pair[index]+(index===2?' form?':left?' remain?':' are consumed?');
  const problem='I mixed '+inputs.join(' and ')+' to form '+pair[2]+'. '+question;
  const sample=explainReaction(problem);
  const steps=sample.steps.map(line=>{
    if(line.startsWith('Balanced equation'))return {title:'Balance the reaction',hint:'Count atoms of each element on both sides.',math:line.split(': ')[1]};
    if(line.startsWith('Left over')){
      const start=amounts[index]/(starts[index]==='g'?massOf(pair[index]).total:1);
      const used=parseFloat(sample.steps.find(s=>s.endsWith(' used.')).split(' = ')[1]);
      return {title:'Find the remainder',hint:'Subtract the amount used from the starting amount.',
        math:show(start)+' mol − '+used+' mol ≈ '+show(start-used)+' mol '+pair[index]};
    }
    if(line.startsWith('Percent yield'))return {title:'Find percent yield',hint:'Compare the collected and theoretical masses.',math:line.slice(0,-1)+' ≈ '+sample.answer};
    if(line.startsWith('Theoretical yield'))return {title:'Find the predicted mass',hint:'Use the molar mass of the product.',math:line.split(': ')[1]};
    if(line.includes('explicitly in excess'))return {title:'Identify the excess reactant',hint:'Use the other reactant to predict yield.',math:line.split(' for this calculation')[0]+'.'};
    if(!line.includes(' × '))return {title:'Check the limiting reactant',hint:'The smaller possible yield sets the maximum.',math:line};
    const mass=line.includes(' g ');
    return {title:mass?'Convert with molar mass':'Use the mole ratio',
      hint:mass?'Cancel the starting unit.':'Use the balanced coefficients.',
      math:line.includes(' = ')?line:line.slice(0,-1)+' = '+sample.answer};
  });
  return {problem,equation:sample.steps[0].split(': ')[1],steps,answer:sample.answer};
}

export function conversionPlan(text){
  const input=String(text).trim();
  if(!input||input.length>2000||/\b(?:titrat\w*|neutrali[sz]\w*)\b/i.test(input))return null;
  const reaction=explainReaction(input);
  if(reaction?.answer)return reactionPlan(input,reaction);
  if(reaction&&/\b(?:mix\w*|react\w*|form\w*|yield|excess|produc\w*|remain\w*)\b/i.test(input))return {prompt:reaction.reason};
  if(/\b(?:MgO|FeCl[3₃])\b/i.test(input)&&/%\s+complete/.test(input))return {prompt:'How much of the reaction has occurred, and what amount are you trying to find?'};
  const solution=explainSolution(input);
  if(solution)return solutionPlan(input,solution);
  const molar=explainMolar(input);
  if(molar)return molarPlan(input,molar);
  if(reaction)return {prompt:reaction.reason};
  if(/^(?:how many|calculate the number of|find the number of)\s+(grams?|moles?)\b/i.test(input)){
    return {prompt:'Which substance, starting amount and conversion factor are given? Include the units.'};
  }
  return null;
}
