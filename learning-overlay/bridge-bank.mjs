import {parseEquation} from './bridge-atoms.mjs';

// Question-bank steps contain calculated intermediates, sometimes even in
// their labels. Build a blank worksheet from the task and unit names only.
const step=(title,hint,...rows)=>({title,hint,rows});
const factor=(label,start,end)=>({label,start,top:end,bottom:start,end});
const expression=(label,end,operators,...quantities)=>({
  label,end:end||'unitless',operators:[...operators],operands:quantities.map(([label,unit])=>({label,unit:unit||'unitless'}))
});
const difference=(name,unit,last,first)=>expression(name,unit,'−',[last,unit],[first,unit]);
const sum=(name,unit,a,b)=>expression(name,unit,'+',[a,unit],[b,unit]);
const volume=()=>step('Convert volume to liters','Use the total solution volume. Put milliliters below the line.',factor('Volume','mL','L'));
const moles=()=>step('Convert mass to moles','Orient the supplied molar mass so grams cancel.',factor('Amount','g','mol'));
const molarity=()=>step('Find molarity','Divide moles of solute by liters of solution.',
  expression('Concentration','mol/L','÷',['Solute','mol'],['Solution','L']));
const heat=()=>[
  step('Find the change in temperature','Keep the sign of final minus initial temperature.',difference('Temperature change','°C','Final','Initial')),
  step('Calculate heat transfer','Multiply mass, specific heat and temperature change. The sign shows which way heat flows.',
    expression('Heat','J','××',['Mass','g'],['Specific heat','J/(g·°C)'],['Temperature change','°C']))
];
const ratio=(label,unit,first,second,third)=>expression(label,unit,'×÷',first,second,third);
const percent=(label,unit,a,b)=>ratio(label,'%',[a,unit],['Percent scale',''],[b,unit]);
const thermalRatio=(name,unit)=>ratio(name,unit,['Initial value',unit],['Final temperature','K'],['Initial temperature','K']);
const balance=equation=>({
  title:'Count atoms before converting',
  hint:'Enter each coefficient and check each element on both sides. Keep the subscripts unchanged.',
  model:parseEquation(equation)
});
const reaction=record=>record.question.match(/^For (.+?),/)?.[1];

function worksheet(record){
  const kind=record.family_id||record.topic;
  const [first,second]=record.steps||[];
  const target=first?.unit;
  const source=s=>s?.factors?.[0]?.[1];
  switch(kind){
    case 'mass-moles':return [moles()];
    case 'Moles and particles':
    case 'mass-to-particles':{
      const particles=target||record.unit_chain?.at(-1)?.top.units[0].text||'particles';
      return [moles(),step('Count particles','Use the Avogadro constant for the kind of particle requested.',factor('Count','mol',particles))];
    }
    case 'Atoms within a compound':return [
      step('Count molecules','Use the Avogadro constant to cancel moles.',factor('Molecules','mol','molecules')),
      step('Count the requested atoms','Read the element’s subscript to find the number of atoms in each molecule.',factor('Atoms','molecules',target))
    ];
    case 'Balancing and mole ratios':return [
      balance(reaction(record)),step('Find the product amount','Use the product and reactant coefficients as a mole ratio.',factor('Product',source(first),target))
    ];
    case 'Limiting reactants':
    case 'reaction-yield':{
      const library=kind==='reaction-yield';
      const product=library?'mol H₂O':target;
      return [
        balance(library?'H₂ + O₂ → H₂O':reaction(record)),
        step('Compare possible yields','Use each reactant separately. The smaller possible yield determines the limiting reactant.',
          factor('From the first reactant',library?'mol H₂':source(first),product),
          factor('From the second reactant',library?'mol O₂':source(second),product),
          {label:'Theoretical yield',end:product}),
        library?step('Calculate percent yield','Multiply the observed amount by 100 and divide by the theoretical yield.',
          percent('Yield',product,'Observed','Theoretical')):
          step('Find the amount left over','Convert the attainable product to moles of excess reactant consumed. Subtract that from its starting amount.',
            factor('Excess reactant consumed',product,'mol excess'),difference('Remaining','mol','Initial excess reactant','Consumed'))
      ];
    }
    case 'Gravimetric stoichiometry':return [
      balance('CaCO₃ → CaO + CO₂'),
      step('Convert mass to amount','Start with the molar mass of calcium carbonate.',factor('Calcium carbonate','g CaCO₃','mol CaCO₃')),
      step('Apply the mole ratio','Use the coefficients of the two substances.',factor('Carbon dioxide','mol CaCO₃','mol CO₂')),
      step('Convert to product mass','Use the molar mass of carbon dioxide.',factor('Mass','mol CO₂','g CO₂'))
    ];
    case 'Titration stoichiometry':return [
      balance('HCl + NaOH → NaCl + H₂O'),
      step('Convert both volumes to liters','Keep the two solutions separate.',factor('Base','mL','L'),factor('Acid','mL','L')),
      step('Find moles of acid','Use the base molarity, then the balanced mole ratio.',factor('Base','L','mol NaOH'),factor('Acid','mol NaOH','mol HCl')),
      step('Calculate the initial molarity','Use the volume of the acid before mixing.',expression('Acid molarity','mol/L','÷',['Acid','mol HCl'],['Acid volume','L']))
    ];
    case 'Empirical formulas':
    case 'empirical-formula':{
      const elements=kind==='empirical-formula'?['C','H','O']:[source(first).slice(2),source(second).slice(2)];
      return [
        step('Convert each element to moles','Use each element’s own molar mass.',...elements.map(e=>factor(e,'g '+e,'mol '+e))),
        step('Normalize the mole amounts','Divide every amount by the smallest one.',...elements.map(e=>
          expression(e+' ratio','','÷',[e,'mol'],['Smallest amount','mol']))),
        step('Find whole-number subscripts','Scale every ratio by the same factor until all are whole numbers. Use the simplest ratio in the formula.',
          ...elements.map(e=>({label:e+' subscript',end:'unitless'})))
      ];
    }
    case 'Hydrate composition':return [
      step('Find the mass lost','Subtract the dry salt mass from the hydrate mass.',difference('Water','g','Hydrate','Dry salt')),
      step('Convert each mass to moles','Use the matching molar mass for each substance.',factor('Water','g H₂O','mol H₂O'),factor('Dry salt','g salt','mol salt')),
      step('Find the hydration number','How many moles of water accompany one mole of salt?',
        expression('Water per salt unit','','÷',['Water','mol H₂O'],['Salt','mol salt']))
    ];
    case 'isotope-mixture':
    case 'Isotopic abundance':return [
      ...(kind==='isotope-mixture'?[step('Find the missing abundance','Both percentages must total 100%.',
        difference('Heavier isotope','%','Total','Lighter isotope'))]:[]),
      step('Weight each isotope','Multiply each isotope mass by its abundance as a decimal fraction.',
        ...['Lighter','Heavier'].map(label=>expression(label+' contribution','u','×',['Isotope mass','u'],['Fraction','']))),
      step('Find the mean mass','Add the two contributions. Check that the result lies between the two isotope masses.',
        sum('Weighted mean','u','Lighter contribution','Heavier contribution'))
    ];
    case 'Mass percent':return [
      step('Find the total mass','Include both the solute and the water.',sum('Solution mass','g','Solute','Water')),
      step('Calculate mass percent','Multiply solute mass by 100 and divide by total solution mass.',percent('Mass percent','g','Solute','Solution'))
    ];
    case 'Percent yield':return target==='g'?
      [step('Find the expected recovery','Multiply theoretical mass by the percent yield expressed as a decimal.',
        expression('Recovered mass','g','×',['Theoretical mass','g'],['Yield fraction','']))]:
      [step('Find the percent yield','Multiply recovered mass by 100 and divide by predicted mass.',percent('Yield','g','Recovered','Predicted'))];
    case 'Concentration in ppm':return target==='ppm'?
      [step('Calculate parts per million','A milligram of solute per kilogram of sample is one part per million by mass.',
        expression('Mass concentration','ppm','÷',['Chloride','mg'],['Total sample','kg']))]:
      [step('Calculate chloride mass','Write the ppm value as milligrams of chloride per kilogram of sample.',factor('Chloride','kg sample','mg chloride'))];
    case 'density':
    case 'Density and displacement':
    case 'displacement-density':{
      if(target==='mL')return [
        step('Find the volume of the solid','Divide the mass by the density. Each cubic centimeter displaces one milliliter.',
          expression('Volume','cm³','÷',['Mass','g'],['Density','g/cm³']),factor('Displaced water','cm³','mL')),
        step('Predict the final reading','Add the displaced volume to the initial reading.',sum('Final volume','mL','Initial','Displaced'))
      ];
      const unit=kind==='Density and displacement'?'cm³':'mL';
      return [
        ...(kind==='density'?[]:[step('Find the displaced volume','Subtract the initial reading from the final reading.',
          difference('Displacement','mL','Final','Initial'),...(unit==='cm³'?[factor('Volume','mL','cm³')]:[]))]),
        step('Find the density','Divide the mass by the volume of the sample.',expression('Density','g/'+unit,'÷',['Mass','g'],['Volume',unit]))
      ];
    }
    case 'molarity':
    case 'Molarity from mass':return [
      ...(target==='g'?[step('Identify the starting units','Write the given mass divided by the stated volume.',
        expression('Mass concentration','g/mL','÷',['Mass','g'],['Volume','mL']))]:[]),
      ...(kind==='molarity'?[]:[moles()]),volume(),molarity()
    ];
    case 'Preparing solutions':
    case 'solution-mass':return target==='mL'?[moles(),
      step('Find solution volume','Use the reciprocal of the molarity, then convert to milliliters.',factor('Solution','mol','L'),factor('Final volume','L','mL'))
    ]:[volume(),step('Find the solute mass','Use molarity to find the amount, then use molar mass.',factor('Solute amount','L','mol'),factor('Mass','mol','g'))];
    case 'dilution':return [step('Find the diluted concentration','Solute amount is conserved. Multiply stock molarity by the transferred volume divided by the total final volume.',
      ratio('Final concentration','mol/L',['Stock concentration','mol/L'],['Transferred','mL'],['Final volume','mL']))];
    case 'Dilution':
    case 'dilution-aliquot':return [
      step('Find the stock volume','Conserve moles of solute. Scale the final volume by the ratio of desired to stock concentration.',
        ratio('Stock aliquot','mL',['Final volume','mL'],['Desired concentration','mol/L'],['Stock concentration','mol/L'])),
      ...(kind==='dilution-aliquot'?[step('Find moles in the aliquot','Convert only the stock aliquot to liters and apply the stock molarity.',
        factor('Aliquot','mL','L'),factor('Amount','L','mol'))]:[])
    ];
    case 'Solution mixing':return [
      ...['First','Second'].map(label=>step(label+' solution','Convert its volume to liters, then multiply by its own molarity.',
        factor('Volume','mL','L'),factor('Amount','L','mol'))),
      step('Combine the portions','Add solute amounts and solution volumes separately.',sum('Total amount','mol','First','Second'),sum('Total volume','L','First','Second')),
      molarity()
    ];
    case 'boyle':
    case 'Boyle’s law':return [step('Keep pressure times volume constant','Pressure and volume change in opposite directions. Use the initial product divided by the other final quantity.',
      target==='mL'?ratio('Final volume','mL',['Initial volume','mL'],['Initial pressure','kPa'],['Final pressure','kPa']):
        ratio('Final pressure','atm',['Initial pressure','atm'],['Initial volume','L'],['Final volume','L']))];
    case 'charles':
    case 'Charles’s law':
    case 'gas-compare':return [
      ...(kind==='Charles’s law'?[step('Use absolute temperatures','Add 273.15 to each Celsius temperature.',
        ...['Initial','Final'].map(label=>expression(label+' temperature','K','+',['Temperature','°C'],['Offset',''])))]:[]),
      ...(kind==='gas-compare'?[step('Sample A at constant volume','Scale pressure by final over initial kelvin temperature.',thermalRatio('Final pressure','atm'))]:[]),
      step(kind==='gas-compare'?'Sample B at constant pressure':'Find the final volume','Scale volume by final over initial kelvin temperature.',thermalRatio('Final volume','L'))
    ];
    case 'Combined gas law':return [
      step('Account for the pressure change','At the original temperature, scale volume by initial over final pressure.',
        ratio('Intermediate volume','L',['Initial volume','L'],['Initial pressure','kPa'],['Final pressure','kPa'])),
      step('Account for the temperature change','Scale the intermediate volume by final over initial kelvin temperature.',
        ratio('Final volume','L',['Intermediate volume','L'],['Final temperature','K'],['Initial temperature','K']))
    ];
    case 'Gas collected over water':return [
      step('Remove the water contribution','Subtract the partial pressure of water.',difference('Dry gas pressure','torr','Total pressure','Water vapor')),
      step('Convert the dry gas pressure','Use the stated pressure equivalence.',factor('Pressure','torr','atm'))
    ];
    case 'Molar gas volume':return [
      step('Find the amount of gas','Use the molar volume at the stated conditions.',factor('Gas amount','L','mol')),
      step('Find gas mass','Use its molar mass.',factor('Mass','mol','g'))
    ];
    case 'calorimetry':return heat();
    case 'Heat capacity':
    case 'heat-and-state':return target==='°C'?[
      step('Convert heat to joules','Match the energy unit of specific heat.',factor('Heat','kJ','J')),
      step('Find the temperature change','Divide the heat by the sample’s heat capacity.',
        expression('Heat capacity','J/°C','×',['Mass','g'],['Specific heat','J/(g·°C)']),
        expression('Temperature change','°C','÷',['Heat','J'],['Heat capacity','J/°C'])),
      step('Find the final temperature','Add the change to the starting temperature.',sum('Final temperature','°C','Initial','Change'))
    ]:[...heat(),step('Convert the energy','Keep the sign of the calculated heat.',factor('Energy','J','kJ'))];
    case 'Thermochemical equations':return [
      step('Scale the enthalpy change','Use the system’s sign for heat released or absorbed. Multiply by the amount reacting.',
        expression('Enthalpy change','kJ','×',['Amount','mol'],['Signed molar enthalpy','kJ/mol']))
    ];
    case 'hess-path':return [
      step('Reverse the middle path','Change the sign of the enthalpy when you reverse C → B.',{label:'B → C',end:'kJ'}),
      step('Sum the directed changes','Use your reversed value for the middle step. The intermediate states should cancel.',
        expression('A → D','kJ','++',['A → B','kJ'],['B → C','kJ'],['C → D','kJ']))
    ];
    case 'Photon energy':return [
      step('Convert wavelength to meters','Align the length unit with the speed of light.',factor('Wavelength','nm','m')),
      step('Find the frequency','Divide light speed by wavelength.',expression('Frequency','s⁻¹','÷',['Speed of light','m/s'],['Wavelength','m'])),
      step('Find the photon energy','Multiply frequency by Planck’s constant.',expression('Energy','J','×',['Frequency','s⁻¹'],['Planck constant','J·s']))
    ];
    default:return null;
  }
}

// A topic can ask for different unknowns (e.g. volume versus pressure).
// Use the requested unit to keep the example on the same task.
const variants=new Set(['Molarity from mass','Preparing solutions','Boyle’s law','Density and displacement',
  'Percent yield','Heat capacity','Concentration in ppm']);
const intro=new Set(['mass-moles','density','molarity','dilution','boyle','charles','calorimetry']);
const expanded=new Set(['mass-to-particles','displacement-density','solution-mass','dilution-aliquot',
  'isotope-mixture','empirical-formula','gas-compare','heat-and-state','hess-path','reaction-yield']);
const chemistry=course=>/^CHEM (?:1405|1406|1411)$/.test(course);
const practice=r=>r?.record_kind==='practice'&&chemistry(r.courses?.[0])&&(intro.has(r.family_id)||expanded.has(r.family_id));
const science=r=>r?.course==='CHEM 1411'&&!r.family_id&&r.steps?.length;
const answer=r=>r.reference_answer||r.answer;
// Each authored family has fixed positions for its measurements. Keep
// coefficients, conversion factors and reference constants out of the
// comparison, even if switching substances changes their molar masses.
function measurements(record){
  const n=[...record.question.matchAll(/(?<![\p{L}\p{N}])[+−-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/gu)]
    .map(match=>Number(match[0].replace('−','-')));
  switch(record.family_id||record.topic){
    case 'Balancing and mole ratios':
    case 'Thermochemical equations':return n.slice(-1);
    case 'Limiting reactants':return n.slice(-2);
    case 'reaction-yield':return n.slice(-3);
    case 'mass-moles':
    case 'mass-to-particles':
    case 'Moles and particles':
    case 'Atoms within a compound':
    case 'Gravimetric stoichiometry':
    case 'Photon energy':
    case 'Molar gas volume':return n.slice(0,1);
    case 'Preparing solutions':return record.steps[0].unit==='mL'?[n[0],n[2]]:n.slice(0,2);
    case 'solution-mass':
    case 'Molarity from mass':
    case 'Empirical formulas':
    case 'Hydrate composition':return n.slice(0,2);
    case 'empirical-formula':
    case 'heat-and-state':
    case 'Heat capacity':
    case 'Gas collected over water':return n.slice(0,3);
    default:return n;
  }
}

export function bankExample(record,candidates){
  if(!record?.question||!Array.isArray(candidates)||(!science(record)&&!practice(record)))return null;
  const original=measurements(record);
  if(!original.length||!original.every(Number.isFinite))return null;
  for(const other of candidates){
    if(!other?.question||record.id&&record.id===other.id||!answer(other)||answer(other)===answer(record))continue;
    if(practice(record)){
      if(!practice(other)||other.family_id!==record.family_id||!other.worked_solution?.length)continue;
    }else{
      if(!science(other)||other.topic!==record.topic)continue;
      if(variants.has(record.topic)&&other.steps[0].unit!==record.steps[0].unit)continue;
      if(reaction(record)&&reaction(other)===reaction(record))continue;
    }
    const numbers=measurements(other);
    if(numbers.length===original.length&&numbers.every(n=>Number.isFinite(n)&&!original.includes(n)))return other;
  }
  return null;
}

const quantity=(value,unit)=>[value,unit].filter(Boolean).join(' ');
function scienceStep(s,i){
  const step={title:'Step '+(i+1),hint:s.label};
  const result=quantity(s.result,s.unit)+(s.per?' / '+s.per:'');
  const [start,factor]=s.factors;
  if(s.factors.length===2&&start[2]==='1'&&!start[3]&&factor[3]){
    step.lines=[[quantity(start[0],start[1]),quantity(factor[0],factor[1]),quantity(factor[2],factor[3]),
      result,start[1]===factor[3]?start[1]:'']];
  }else{
    step.math=s.factors.map(([n,u,d,v])=>!v&&d==='1'?quantity(n,u):'('+quantity(n,u)+' ÷ '+quantity(d,v)+')')
      .join(' × ')+(s.approximate?' ≈ ':' = ')+result;
  }
  return step;
}

// Some introductory solutions put the setup and two sentences of guidance
// in one paragraph. Keep the prose outside the single-line calculation.
function practiceStep({title,explanation}){
  const setup=/^([^:]+): (.+? × \(.+? \/ .+?\))\. (.+)$/.exec(explanation);
  if(setup)return {title,hint:setup[1]+'.',math:setup[2],note:setup[3]};
  return {title,math:explanation};
}

function worked(other){
  const steps=practice(other)?
    other.worked_solution.map(practiceStep):
    other.steps.map(scienceStep);
  if(science(other)&&other.explanation)steps.push({title:'Check the result',hint:other.explanation});
  const example={problem:other.question,steps,answer:answer(other)};
  // The introductory bank says “warms” for a decrease from 30 to 20 °C.
  // Keep the given quantities and signed arithmetic in the separate example.
  if(other.id==='CHEM1411-P010'){
    example.problem=example.problem.replace('warms from','cools from');
    const explain=text=>text.replace('A warming sample has positive ΔT and absorbs heat in this model.',
      'A cooling sample has negative ΔT and releases heat.');
    example.answer=explain(example.answer);
    for(const s of steps)s.math=explain(s.math);
  }
  const equation=reaction(other)||({
    'reaction-yield':'2H₂ + O₂ → 2H₂O',
    'Gravimetric stoichiometry':'CaCO₃ → CaO + CO₂',
    'Titration stoichiometry':'HCl + NaOH → NaCl + H₂O'
  })[other.family_id||other.topic];
  if(equation&&parseEquation(equation)){
    example.equation=equation;
    steps.unshift({title:'Check the atom counts',hint:'Compare each element before using the balanced coefficients.'});
  }
  return example;
}

export function bankPlan(record,example){
  if(!bankExample(record,[example]))return null;
  const steps=worksheet(record);
  if(!steps||steps.some(s=>!s.model&&!s.rows?.length))return null;
  return {question:record.question,prompt:'Use the blank worksheet for your problem. The worked example uses different numbers.',
    steps,example:worked(example)};
}

// Some introductory topics have only one or two variants in a course.
// These independent references go through the same overlap checks.
const references={
  density:['A solid has a mass of 42.0 g and a volume of 14.0 mL. Find its density.',
    '3.00 g/mL',['Divide mass by volume','42.0 g ÷ 14.0 mL = 3.00 g/mL']],
  molarity:['A solution contains 0.128 mol of solute in 320.0 mL of solution. Find its molarity.',
    '0.400 mol/L',['Convert the volume','320.0 mL × (1 L ÷ 1000 mL) = 0.3200 L'],
    ['Divide moles by liters','0.128 mol ÷ 0.3200 L = 0.400 mol/L']],
  charles:['A gas occupies 1.50 L at 280. K. Find its volume at 336 K if pressure and gas amount stay constant.',
    '1.80 L',['Scale the volume by the temperature ratio','1.50 L × (336 K ÷ 280. K) = 1.80 L']],
  calorimetry:['A 40.0 g sample with specific heat 2.50 J/(g·°C) cools from 34.0 °C to 22.0 °C. Find the heat transferred to the sample.',
    '−1.20 × 10³ J. The sample releases heat.',['Subtract initial from final temperature','22.0 °C − 34.0 °C = −12.0 °C'],
    ['Calculate the signed heat','40.0 g × 2.50 J/(g·°C) × (−12.0 °C) = −1.20 × 10³ J']]
};

// Retrieve candidate records through the same cached catalog and shard readers
// as the study library. The introductory exercises exist only in the original
// catalog, with some families represented just once per course.
export async function libraryPlan(record,providers){
  if(!practice(record))return null;
  const {expandedPracticePage,studyRecord}=providers||await import('./expanded-practice.mjs');
  const family=record.family_id;
  const course=record.courses[0];
  const isIntro=intro.has(family);
  let page;
  if(isIntro){
    const {libraryPage}=providers||await import('./full-library.mjs?v=library-4');
    const other=course!=='CHEM 1411'||family==='calorimetry'?'CHEM 1411':family==='charles'?'CHEM 1406':'CHEM 1405';
    page=await libraryPage({kind:'practice',course:other});
  }else page=await expandedPracticePage({query:family,course});
  for(const row of page.results){
    if(row.family!==family||row.id===record.id)continue;
    const plan=bankPlan(record,await studyRecord(row.position));
    if(plan)return plan;
  }
  if(isIntro&&references[family]){
    const [question,reference_answer,...steps]=references[family];
    return bankPlan(record,{record_kind:'practice',courses:[course],family_id:family,question,reference_answer,
      worked_solution:steps.map(([title,explanation])=>({title,explanation}))});
  }
  return null;
}

const caches=new WeakMap();
async function scienceData(file,fetcher){
  if(!caches.has(fetcher))caches.set(fetcher,new Map());
  const cache=caches.get(fetcher);
  if(!cache.has(file)){
    cache.set(file,fetcher('/data/science-bank/'+file+'?v=science-bank-1').then(response=>{
      if(!response.ok)throw Error('Science practice unavailable');
      return response.json();
    }).catch(error=>{cache.delete(file);throw error;}));
  }
  return cache.get(file);
}

export async function sciencePlan(recordOrId,fetcher=globalThis.fetch){
  const byId=typeof recordOrId==='string';
  if(byId?!/^BA-\d{1,5}$/i.test(recordOrId):!science(recordOrId))return null;
  const {topics}=await scienceData('index.json',fetcher);
  let topic,id;
  if(byId){
    const number=Number(recordOrId.slice(3));
    id='BA-'+String(number).padStart(5,'0');
    topic=topics.find(t=>t.firstId===number);
    if(!topic){
      const questions=await scienceData('questions.json',fetcher);
      const row=questions[number-1]?.[0]===number?questions[number-1]:questions.find(item=>item[0]===number);
      if(row)topic=topics[row[1]];
    }
  }else topic=topics.find(t=>t.course===recordOrId.course&&t.topic===recordOrId.topic);
  if(topic?.course!=='CHEM 1411'||!/^topic-\d+\.json$/.test(topic.file))return null;
  const rows=await scienceData(topic.file,fetcher);
  const record=byId?rows.find(row=>row.id===id):recordOrId;
  return bankPlan(record,bankExample(record,rows));
}
