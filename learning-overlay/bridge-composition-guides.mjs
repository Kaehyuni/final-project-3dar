import {parseEquation} from './bridge-atoms.mjs';
import {calculation,choose,conversion,guide} from './bridge-energy-guides.mjs';

// Label both branches so a damaged isotope superscript never selects a
// particular isotope for the student. The average is a weighted mean.
function abundance(text){
  const sample=choose(text,i=>[(34.90+2*i).toFixed(2),(36.90+2*i).toFixed(2),(35.54+2.01*i).toFixed(2)]);
  if(!sample)return null;
  const [low,high,mean]=sample;
  const {plan,add}=guide('Check which isotope the question names. Use the measured masses in u (amu). The whole-number superscripts identify the isotopes. For a lighter fraction f, the mean is f × light mass + (1 − f) × heavy mass.',
    'A hypothetical element has just two isotopes with masses '+low+' u and '+high+' u. Their average atomic mass is '+mean+' u. Find each isotope’s percent abundance.');
  const gap=(high-mean).toFixed(2),span=(high-low).toFixed(2);
  const light=(100*gap/span).toFixed(1),heavy=(100-light).toFixed(1);
  add('Measure the gap to the mean','The lighter isotope pulls the mean down from the heavier mass. Check that the mean lies between the two masses.',
    calculation('Gap = heavy mass − mean mass','u','−',['Heavier isotope','u'],['Mean','u']),
    high+' u − '+mean+' u = '+gap+' u');
  add('Find the full mass range','Subtract the lighter isotope’s mass from the heavier one. Keep extra digits for division.',
    calculation('Range = heavy mass − light mass','u','−',['Heavier isotope','u'],['Lighter isotope','u']),
    high+' u − '+low+' u = '+span+' u');
  add('Find the lighter fraction','Divide the gap by the full range. The mass units cancel, leaving a fraction between zero and one.',
    calculation('f = gap ÷ range','unitless','÷',['Gap to mean','u'],['Full range','u']),
    gap+' u ÷ '+span+' u = '+(gap/span).toFixed(3));
  add('Convert to a percentage','Multiply the fraction by 100%. This conversion is exact.',
    calculation('Light isotope % = f × 100%','%','×',['Fraction','unitless'],['Percent scale','%']),
    (gap/span).toFixed(3)+' × 100% = '+light+'%');
  add('Check the isotope label','The two percentages add to 100%. Report the percentage for the isotope requested.',
    calculation('Heavy isotope % = 100% − light isotope %','%','−',['Total','%'],['Lighter isotope','%']),
    {math:'100% − '+light+'% = '+heavy+'%',note:'Each subtraction of masses is precise to hundredths of a u. The gap and range each have three significant figures.'});
  plan.example.answer='Lighter isotope '+light+'%. Heavier isotope '+heavy+'%.';
  return plan;
}

function aluminum(text){
  // The reference always runs out of oxygen first. Compare both product
  // amounts in the worksheet without assuming which reactant limits it.
  const sample=choose(text,i=>[(16.2+i/5).toFixed(1),(9.60-i/10).toFixed(2)]);
  if(!sample)return null;
  const [al,oxygen]=sample;
  const {plan,add}=guide('Compare the amounts of the same product that each reactant could form. Use the periodic table for molar masses.',
    'Combine '+al+' g of aluminum with '+oxygen+' g of oxygen gas. Identify the limiting reactant and find the theoretical yield of aluminum oxide. Use Al = 26.98 g/mol and O = 16.00 g/mol.');
  plan.steps.push({title:'Check the equation',model:parseEquation('Al + O₂ → Al₂O₃'),
    hint:'Count Al and O on both sides. Adjust the coefficients until the atom counts agree.'});
  plan.example.equation='4 Al + 3 O₂ → 2 Al₂O₃';
  plan.example.steps.push({title:'Check the equation',hint:'Each O₂ supplies two oxygen atoms. Each Al₂O₃ contains three.'});
  const molAl=al/26.98,molOxygen=oxygen/32,fromAl=molAl*2/4,fromOxygen=molOxygen*2/3;
  const shown=n=>n.toPrecision(6);
  add('Convert each mass to moles','Put grams of each reactant in the denominator. Oxygen gas contains two O atoms per molecule.',
    ['Al','O₂'].map(s=>conversion('n('+s+') = m('+s+') ÷ M('+s+')','g '+s,'mol '+s)),
    {hint:'Carry extra digits through the comparison and round only the final yield.',lines:[
      [al+' g Al','1 mol Al','26.98 g Al',shown(molAl)+' mol Al','g Al'],
      [oxygen+' g O₂','1 mol O₂','32.00 g O₂',shown(molOxygen)+' mol O₂','g O₂']
    ]});
  add('Calculate possible yields','Use the product coefficient on top and the corresponding reactant coefficient below. Compare moles of Al₂O₃ before rounding.',
    ['Al','O₂'].map(s=>conversion('n(Al₂O₃) = n('+s+') × coefficient ratio','mol '+s,'mol Al₂O₃')),
    {lines:[
      [shown(molAl)+' mol Al','2 mol Al₂O₃','4 mol Al',shown(fromAl)+' mol Al₂O₃','mol Al'],
      [shown(molOxygen)+' mol O₂','2 mol Al₂O₃','3 mol O₂',shown(fromOxygen)+' mol Al₂O₃','mol O₂']
    ]});
  add('Identify the limiting reactant','The reactant that gives less product runs out first. If the yields are exactly equal, both are consumed together.',
    {text:true,label:'Name the limiting reactant',formula:'Maximum product = smaller possible yield'},
    {math:shown(fromOxygen)+' mol < '+shown(fromAl)+' mol',note:'Oxygen would give less Al₂O₃, so it runs out first.'});
  const mass=fromOxygen*101.96;
  add('Convert the smaller yield to grams','Add the molar masses of two Al and three O atoms. Multiply by the attainable moles of product.',
    conversion('m(Al₂O₃) = n(Al₂O₃) × M(Al₂O₃)','mol Al₂O₃','g Al₂O₃'),
    {math:'M(Al₂O₃) = (2 × 26.98 + 3 × 16.00) g/mol = 101.96 g/mol',
      lines:[[shown(fromOxygen)+' mol Al₂O₃','101.96 g Al₂O₃','1 mol Al₂O₃',shown(mass)+' g Al₂O₃','mol Al₂O₃']],
      note:'The oxygen mass has three significant figures. The mole ratio is exact.'});
  plan.example.answer='O₂ is limiting. The theoretical yield is '+mass.toPrecision(3)+' g Al₂O₃.';
  return plan;
}

// Choose a consistent C/H/O practice compound with different percentages
// and molar mass. Each candidate has one O in the empirical formula.
function formulas(used){
  const elements=['C','H','O'],atomic=['12.01','1.008','16.00'];
  for(const counts of [[2,4,1],[2,3,1],[3,5,1],[4,5,1],[4,3,1]]){
    const contributions=counts.map((count,i)=>count*atomic[i]);
    const mass=contributions.reduce((a,b)=>a+b,0);
    const percentages=contributions.map(x=>(100*x/mass).toFixed(2));
    const molecularMass=(mass*2).toFixed(2);
    if([...percentages,molecularMass].some(x=>used.includes(Number(x))))continue;
    const formula=k=>elements.map((e,i)=>e+(counts[i]*k===1?'':String(counts[i]*k).replace(/\d/g,d=>'₀₁₂₃₄₅₆₇₈₉'[d]))).join('');
    const {plan,add}=guide('Use a 100 g sample. Each mass percent then has the same numerical value as grams of that element. Work in moles to compare atom counts.',
      'A compound is '+percentages.map((p,i)=>p+'% '+elements[i]).join(', ')+' by mass. Its molar mass is '+molecularMass+' g/mol. Find its empirical and molecular formulas. Use C = 12.01, H = 1.008 and O = 16.00 g/mol.');
    const moles=percentages.map((p,i)=>p/atomic[i]);
    const least=Math.min(...moles);
    add('Find moles in 100 g','For each element, divide its mass in the sample by its atomic molar mass.',
      elements.map(e=>conversion('n('+e+') = m('+e+') ÷ M('+e+')','g '+e,'mol '+e)),
      {lines:elements.map((e,i)=>[percentages[i]+' g '+e,'1 mol '+e,atomic[i]+' g '+e,moles[i].toFixed(5)+' mol '+e,'g '+e])});
    add('Divide by the smallest amount','Use the same denominator for all three elements. Keep fractional ratios until you see the pattern.',
      elements.map(e=>calculation('Ratio for '+e+' = n('+e+') ÷ smallest amount','ratio','÷',[e,'mol '+e],['Smallest amount','mol'])),
      {hint:'The smallest amount is '+least.toFixed(5)+' mol of oxygen. Divide every mole amount by it.',
        math:'C ∶ H ∶ O ≈ '+moles.map(n=>(n/least).toFixed(4)).join(' ∶ ')+' ≈ '+counts.join(' ∶ ')});
    add('Write the empirical formula','Use the smallest whole-number ratio as subscripts. For a ratio like 1.5, multiply every ratio by two before rounding.',
      {text:true,label:'Empirical formula',formula:'Empirical subscripts = mole ratios × common multiplier'},
      {hint:'The ratios are already close to whole numbers. Omit the subscript one.',math:'Empirical formula = '+formula(1)});
    add('Find the empirical molar mass','Multiply each subscript by its atomic molar mass, then add all three terms.',
      calculation('M(empirical) = C term + H term + O term','g/mol','+',...elements.map(e=>[e+' contribution','g/mol'])),
      {math:'('+counts.map((n,i)=>n+' × '+atomic[i]).join(' + ')+') g/mol = '+mass.toFixed(3)+' g/mol',note:'Keep extra digits for the next division.'});
    add('Find the whole-number multiplier','Divide the stated molar mass by the empirical molar mass. Recheck the ratios if this is far from a whole number.',
      calculation('k = M(molecular) ÷ M(empirical)','factor','÷',['Molecular','g/mol'],['Empirical','g/mol']),
      molecularMass+' g/mol ÷ '+mass.toFixed(3)+' g/mol ≈ 2');
    add('Write the molecular formula','Multiply every empirical subscript by the same whole number, including any implied ones.',
      {text:true,label:'Molecular formula',formula:'Molecular subscripts = empirical subscripts × k'},
      '2 × ('+counts.join(' ∶ ')+') = '+counts.map(n=>2*n).join(' ∶ ')+' → '+formula(2));
    plan.example.answer='Empirical formula '+formula(1)+'. Molecular formula '+formula(2)+'.';
    return plan;
  }
  return null;
}

export function compositionGuide(value){
  if(typeof value!=='string'||!value||value.length>2000)return null;
  const text=value.replace(/[₀-₉]/g,d=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(d)).replace(/\s+/g,' ');
  if(/\b(?:two|2) (?:naturally occurring )?isotopes\b/i.test(text)&&
     /(?:average|mean|relative) (?:atomic )?mass/i.test(text)&&/(?:percent|%|percentage) (?:natural )?abundance/i.test(text)){
    const masses=[...text.matchAll(/(?<![\w.−-])(\d+(?:\.\d+)?|\.\d+) *(?:amu|u)\b/gi)].map(m=>Number(m[1]));
    const average=text.match(/(?:average|mean|relative) (?:atomic )?mass (?:is |of |[:=] *)?(\d+(?:\.\d+)?|\.\d+) *(?:amu|u)\b/i);
    if(masses.length===3&&masses.every(x=>x>0)&&new Set(masses).size===3&&
      (!average||Number(average[1])===masses.sort((a,b)=>a-b)[1]))return abundance(text);
  }
  if(/limiting (?:reactant|reagent)/i.test(text)&&/theoretical yield/i.test(text)&&
     /(?:Al2O3\b|alumini?um oxide)/i.test(text)&&!/(?:%|\b(?:actual|percent|excess|impure|purity|remaining|incomplete)\b)/i.test(text)){
    const grams=[...text.matchAll(/(?<![\w.−-])(\d+(?:\.\d+)?|\.\d+) *(?:g|grams?) *(?:of )?(Al|alumini?um|O2?|oxygen)\b/gi)];
    // A scanned subscript may drop out of the mass label. Only accept
    // bare O when both the prose and the equation specify oxygen gas.
    const oxygen=grams.find(m=>/^o/i.test(m[2]))?.[2];
    if(grams.length===2&&grams.every(m=>Number(m[1])>0)&&grams.some(m=>/^al/i.test(m[2]))&&oxygen&&
       (oxygen.length>1||/oxygen gas/i.test(text)&&/\+ *(?:\d+ *)?O2\b/.test(text)))return aluminum(text);
  }
  if(/empirical/i.test(text)&&/molecular formula/i.test(text)){
    const parts=[...text.matchAll(/(?<![\w.−-])(\d+(?:\.\d+)?|\.\d+) *(?:%|percent) *(C|H|O|carbon|hydrogen|oxygen)\b/gi)];
    const mass=text.match(/(?<![\w.−-])(\d+(?:\.\d+)?) *g *\/ *mol\b/i);
    const amounts=parts.map(m=>Number(m[1]));
    if(mass&&Number(mass[1])>0&&parts.length===3&&new Set(parts.map(m=>m[2][0].toUpperCase())).size===3&&
       amounts.every(x=>x>0)&&Math.abs(amounts.reduce((a,b)=>a+b,0)-100)<0.2)return formulas([...amounts,Number(mass[1])]);
  }
  return null;
}
