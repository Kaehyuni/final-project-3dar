const masses = Object.freeze({
  H:1.008, C:12.011, N:14.007, O:15.999, Na:22.990, Mg:24.305, Al:26.982,
  P:30.974, S:32.06, Cl:35.45, K:39.098, Ca:40.078, Fe:55.845, Cu:63.546, Zn:65.38, Br:79.904, I:126.904
});
const subs = '₀₁₂₃₄₅₆₇₈₉';
const asciiFormula = value=>String(value).replace(/[₀-₉]/g,x=>subs.indexOf(x));
export function massOf(formula) {
  const text=asciiFormula(formula);
  if(!/^(?:[A-Z][a-z]?(?:[1-9][0-9]{0,2})?){1,24}$/.test(text)) return null;
  const parts=[...text.matchAll(/([A-Z][a-z]?)([0-9]*)/g)].map(([,symbol,n])=>{
    const count=n?Number(n):1;
    return {symbol,count,mass:masses[symbol],subtotal:count*masses[symbol]};
  });
  if(parts.some(x=>!Object.hasOwn(masses,x.symbol))) return null;
  return {formula,parts,total:parts.reduce((sum,x)=>sum+x.subtotal,0)};
}
const digits='(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)';
const reading = (value)=>{
  const normalized=value.replace(/^0+(?=\d)/,'');
  return Math.max(1,(normalized.includes('.')?normalized.replace('.','').replace(/^0+/,''):
    normalized.replace(/0+$/,'')).length);
};
const format = (number, precision)=>{
  const [mantissa,exp]=number.toPrecision(Math.min(precision,10)).split('e');
  return exp?mantissa+' × 10^'+Number(exp):mantissa;
};
export function explainMolar(text) {
  const input=asciiFormula(text).replace(/−/g,'-').trim();
  if(!input || input.length>2000 ||
    /\b(?:yield|reaction|reacts?|products?|produces?|limiting|excess|percentage|percent|purity|solution|molarity|pressure|liters?|density|mixture|converted|combustion|dilution|hydrate)\b|→|->|%|\b(?:mL|kg|mg|mmol)\b/.test(input)) return null;
  let formulaForConversion = null;
  const lookup=/^\s*(?:what is the|calculate the|find the)\s+molar mass\s+of\s+([A-Z][A-Za-z0-9₀-₉]+)[?.]?$/i.exec(input);
  if(lookup) {
    const derived=massOf(lookup[1]);
    if(!derived)return null;
    const fixed=derived.total.toFixed(2);
    return {target:'molar mass',reason:'Molar mass tells you how many grams are in one mole of this substance. For each element, multiply the atomic mass by the number of atoms, then add.',
      steps:derived.parts.map(x=>x.count+' × '+x.mass+' g/mol ('+x.symbol+') = '+Number(x.subtotal.toFixed(3))+' g/mol'),
      answer:fixed+' g/mol. For this substance, 1 mol has a mass of about '+fixed+' g.'};
  }
  const target=/^(?:[Hh]ow many|[Cc]alculate the number of|[Ff]ind the number of)\s+(grams?|moles?)\s+(?:of\s+)?/i.exec(input);
  if(!target)return null;
  const toMass=/^g/i.test(target[1]);
  const mmrx=new RegExp('(?<![\\w.\\-+])('+digits+')\\s*(?:g\\s*(?:/|per)\\s*(?:mol(?:e)?s?)|grams?\\s+per\\s+mole)\\b','gi');
  const matched=[...input.matchAll(mmrx)];
  if(matched.length>1)return null;
  let mmRaw=matched[0]?.[1];
  if(!mmRaw){
    const explicit=/^(?:[Hh]ow many|[Cc]alculate the number of|[Ff]ind the number of)\s+(?:grams?|moles?)\s+of\s+([A-Z][A-Za-z0-9₀-₉]+)\b/.exec(input);
    const derived=explicit&&massOf(explicit[1]);
    if(!derived)return null;
    formulaForConversion=derived;
    mmRaw=derived.total.toFixed(2);
  }
  const givenText=input.slice(target[0].length).replace(mmrx,'');
  const grx=new RegExp('(?<![\\w.\\-+])('+digits+')\\s*(g|grams?|mol|moles?)\\b','gi');
  const amounts=[...givenText.matchAll(grx)];
  if(amounts.length!==1||/\b(?:given|using)\s+[-+]\d/.test(input))return null;
  const [_, amount, unit]=amounts[0];
  const fromMol=/^mol/i.test(unit);
  if(fromMol!==toMass||!(Number(amount)>0)||!(Number(mmRaw)>0))return null;
  const from=fromMol?'mol':'g', to=fromMol?'g':'mol';
  const num=fromMol?mmRaw+' g':'1 mol';
  const den=fromMol?'1 mol':mmRaw+' g';
  const total=fromMol?Number(amount)*Number(mmRaw):Number(amount)/Number(mmRaw);
  if(!Number.isFinite(total)||total===0)return null;
  return {target:toMass?'grams':'moles',
   reason:'For this substance, '+mmRaw+' grams is the mass of 1 mole. Put '+from+' on the bottom of the conversion factor so it cancels.',
   steps:[...(formulaForConversion?['Molar mass from the periodic table: '+formulaForConversion.parts.map(x=>x.count+' × '+x.mass+' ('+x.symbol+')').join(' + ')+' ≈ '+mmRaw+' g/mol']:[])],
   factor:{value:amount,from,to,num,den},answer:format(total,Math.min(reading(amount),reading(mmRaw)))+' '+to};
}

export function explainSolution(text) {
  const input=asciiFormula(text).trim();
  if(input.length>2000||/\b(?:dilut(?:e|ion)|reaction|reacts?|yield|stock|before|after|mixed|mixture|purity)\b/i.test(input))return null;
  const start=/^(?:[Hh]ow many|[Ff]ind the)\s+(grams?|moles?)\s+of\s+([A-Z][A-Za-z0-9₀-₉]+)\b/.exec(input);
  const find=/^(?:find|calculate|what is)\s+(?:the\s+)?molarity\b/i.test(input);
  if(!start&&!find)return null;
  // Let the existing tutor answer definitions and other conceptual prompts.
  if(find&&/^what is\b/i.test(input)&&!/[0-9]/.test(input))return null;
  const rx=(end,flags='g')=>new RegExp('(?<![\\w.+-])('+digits+')\\s*'+end,flags);
  const volumes=[...input.matchAll(rx('(mL|L)\\b'))];
  if(!volumes.length&&!find&&!/\b(?:solution|molarity)\b/i.test(input)&&!rx('(?:mM|M)\\b').test(input))return null;
  if(!volumes.length)return {target:'solution volume',reason:'Molarity uses the final total volume of the solution, not just the amount of solvent you started with.',steps:[]};
  const targeted=volumes.filter(x=>/^(?:\s+of (?:[Aa]n? |the )?(?:[\d.]+\s*[mµ]?M\s+(?:[A-Za-z0-9₀-₉]+\s+)?|[A-Za-z0-9₀-₉]+\s+)?solution\b|\s+(?:mark|final volume)\b)/i.test(input.slice(x.index+x[0].length)));
  const chosen=targeted.length===1?targeted[0]:volumes.length===1?volumes[0]:null;
  if(!chosen)return null;
  const [_,written,volumeUnit]=chosen;
  if(Number(written)<=0)return null;
  const liters=Number(written)/(volumeUnit==='mL'?1000:1);
  const vSig=reading(written);
  const lText=format(liters,vSig);
  const steps=[];
  if(volumeUnit==='mL')steps.push(written+' mL × (1 L / 1000 mL) = '+lText+' L.');
  if(volumes.length>1)steps.push('Use the labeled solution volume, not the capacity of the other container.');
  if(find){
    const n=[...input.matchAll(rx('mol(?:es?)?\\s+(?:of\\s+)?([A-Z][A-Za-z0-9₀-₉]+)\\b'))];
    if(n.length!==1||!massOf(n[0][2]))return null;
    if(!targeted.length&&/\b(?:water|solvent)\b/i.test(input))return {target:'molarity',reason:'You have the amount of solute and the starting water volume. To calculate molarity, what is the final total solution volume?',steps:[]};
    if(!targeted.length)return null;
    steps.push('Molarity = ('+n[0][1]+' mol '+n[0][2]+' / '+lText+' L).');
    return {target:'molarity',reason:'Divide moles of solute by liters of final solution.',steps,answer:format(Number(n[0][1])/liters,Math.min(vSig,reading(n[0][1])))+' mol/L '+n[0][2]};
  }
  const m=[...input.matchAll(rx('(mM|M)\\b'))];
  if(m.length!==1||!targeted.length||!massOf(start[2]))return null;
  const [,strength,concentrationUnit]=m[0];
  const dissolved=Number(strength)/(concentrationUnit==='mM'?1000:1);
  const sig=Math.min(vSig,reading(strength));
  const strengthText=format(dissolved,reading(strength));
  if(concentrationUnit==='mM')steps.push(strength+' mM = '+strengthText+' mol/L. The milli- prefix means divide by 1,000.');
  const compound=start[2];
  const moles=liters*dissolved;
  steps.push(lText+' L × ('+strengthText+' mol '+compound+' / 1 L) = '+format(moles,sig)+' mol '+compound+'.');
  const toMass=/^g/.test(start[1]);
  if(toMass){
    const grams=Number(massOf(compound).total.toFixed(2));
    steps.push('From the periodic table, 1 mol '+compound+' has a mass of '+grams+' g.');
    steps.push(format(moles,sig)+' mol '+compound+' × ('+grams+' g '+compound+' / 1 mol '+compound+').');
    return {target:'grams of '+compound,reason:'Use the stated molarity to change liters of solution into moles of solute. Then use molar mass to change moles into grams.',steps,answer:format(moles*grams,sig)+' g '+compound};
  }
  return {target:'moles of '+compound,reason:'The stated concentration tells you how many moles are in each liter of this solution.',steps,answer:format(moles,sig)+' mol '+compound};
}
