import {conversionPlan} from './bridge-conversions.mjs';

// Each worksheet carries labels and units only. The reference problem has
// its own measurements and is the only place where we show numerical work.
const factor=(label,start,end)=>({label,start,top:end,bottom:start,end});
const calculation=(label,end,operator,...inputs)=>({
  label,end,operands:inputs.map(([label,unit])=>({label,unit})),
  operators:inputs.slice(1).map(()=>operator)
});
const step=(title,hint,row)=>({title,hint,rows:[row]});
const worked=(title,hint,work)=>({title,hint,...(Array.isArray(work)?{lines:[work]}:{math:work})});
function parallel(prompt,steps,problem,work,answer){
  return {prompt,steps,example:{problem,answer,
    steps:steps.map(({title,hint},i)=>worked(title,hint,work[i]))}};
}

function displacement(density){
  const steps=[step('Measure the change in water level',
    'Use the readings before and after the object is submerged.',
    calculation('Displaced volume','mL','−',['Final reading','mL'],['Initial reading','mL']))];
  if(!density)return parallel('Which measurements describe the water level?',steps,
    'A 75.0 mL cylinder reads 22.0 mL before a stone is added and 31.6 mL afterward. Find the volume of the submerged stone.',
    ['31.6 mL − 22.0 mL = 9.6 mL'],'9.6 mL');
  steps.push(step('Find the density','Divide the mass of the object by its displaced volume.',
    calculation('Density','g/mL','÷',['Object mass','g'],['Displaced volume','mL'])));
  return parallel('Which mass belongs to the object?',steps,
    'An empty cylinder weighs 15.0 g. A 28.8 g bolt raises its water level from 32.0 mL to 35.6 mL. Find the density of the bolt.',
    ['35.6 mL − 32.0 mL = 3.6 mL','28.8 g ÷ 3.6 mL = 8.0 g/mL'],'8.0 g/mL');
}

const liters=()=>step('Convert the solution volume','Start with the amount of solution in milliliters.',
  factor('Solution volume','mL','L'));
function molarity(unmeasured){
  const steps=[liters(),step('Find moles per liter','Divide the solute amount by the total solution volume in liters.',
    calculation('Molarity','mol/L','÷',['Solute','mol'],['Solution','L']))];
  if(unmeasured)return parallel('Which volume must you know to find molarity? Decide when you have that measurement.',steps,
    'A student adds 0.0840 mol NaCl to 160 mL of water. Can you find molarity from this alone? The student then measures 175.0 mL of solution. Find its molarity.',
    [['175.0 mL','1 L','1000 mL','0.1750 L','mL'],
      '0.0840 mol ÷ 0.1750 L = 0.480 mol/L'],'The initial measurement is insufficient. The measured solution is 0.480 M.');
  return parallel('What does the mark on the flask measure?',steps,
    'A student dissolves 0.08750 mol NaCl and fills a 250.0 mL flask to the mark. Find the molarity.',
    [['250.0 mL','1 L','1000 mL','0.2500 L','mL'],'0.08750 mol ÷ 0.2500 L = 0.3500 mol/L'],'0.3500 M');
}

function poweredUnit(start,end,quantity,top,bottom,answer){
  const area=start.endsWith('²');
  const kind=area?'area':'volume',power=area?'Square':'Cube';
  return parallel('What power is already attached to the starting unit?',[
    step('Convert the '+kind,power+' the length conversion factor, keeping the measured '+kind+' as given.',
      factor('Converted '+kind,start,end))
  ],'Express '+quantity+' in '+end+'.',
  [[quantity,top,bottom,answer,start]],answer);
}
function sideLength(cube){
  if(cube)return parallel('Start with a side length. Which unit will you have after cubing it?',[
    step('Find the volume of the cube','Multiply length by width by height. All edges have the same length.',
      calculation('Volume','cm³','×',['Length','cm'],['Width','cm'],['Height','cm'])),
    step('Convert to liquid volume','Use the equivalence between cubic centimeters and milliliters. Round at the end.',
      factor('Liquid volume','cm³','mL'))
  ],'A cube has a side length of 1.60 cm. Find its volume in mL.',
  ['1.60 cm × 1.60 cm × 1.60 cm = 4.096 cm³',['4.096 cm³','1 mL','1 cm³','4.096 mL','cm³']],'4.10 mL');
  return parallel('Start with the length of one side.',[
    step('Convert the side length','Use the linear conversion between centimeters and millimeters.',
      factor('Side length','cm','mm')),
    step('Find the area of the square','Multiply the converted length by itself.',
      calculation('Area','mm²','×',['Length','mm'],['Width','mm']))
  ],'A square tile is 2.40 cm on each side. Find the area in mm².',
  [['2.40 cm','10 mm','1 cm','24.0 mm','cm'],'24.0 mm × 24.0 mm = 576 mm²'],'576 mm²');
}

// The standard solution and reaction guides already supply separate examples.
// Put their single conversions into the same row format as the other cards.
function standard(problem){
  const plan=conversionPlan(problem);
  if(!plan?.example)return null;
  const steps=plan.steps.map(({title,hint,...row})=>step(title,hint,{
    label:row.start?row.start+' to '+row.end:'Maximum yield',...row
  }));
  return {...plan,steps};
}

function predict(reactant,product){
  return step('Predict '+product+' from '+reactant,'Use the coefficients in your balanced equation as a mole ratio.',
    factor('Possible yield','mol '+reactant,'mol '+product));
}
function compare(product){
  return step('Compare the possible yields',
    'The smaller yield sets the maximum. What would equal yields tell you about the reactants?',
    {label:'Maximum yield',end:'mol '+product});
}
function consumed(reactant,product){
  return step('Find the amount of '+reactant+' used','Convert the maximum product yield back to moles of this reactant.',
    factor('Amount used','mol '+product,'mol '+reactant));
}
function remaining(reactant){
  const unit='mol '+reactant;
  return step('Find the amount of '+reactant+' remaining','Subtract the amount consumed from the starting amount.',
    calculation('Amount remaining',unit,'−',['Starting amount',unit],['Amount used',unit]));
}

function ammoniaExample(target){
  const equation='N₂ + 3 H₂ → 2 NH₃';
  const gas=target==='gas';
  const problem=(gas
    ? 'Mix 0.400 mol N₂ with 12.471 L of ideal H₂ at 90.0 kPa and 270.0 K. Use R = 8.314 L·kPa/(mol·K). '
    : 'Mix 0.320 mol N₂ and 1.350 mol H₂. ')+
    'Balance N₂ + H₂ → NH₃. '+({
      product:'How much NH₃ can form?',gas:'How much NH₃ can form?',used:'How much H₂ reacts?',
      left:'How much H₂ remains?',both:'Which reactant is left over?'
    })[target];
  const steps=[worked('Balance the reaction','Check the number of atoms of each element on both sides.',equation)];
  if(gas)steps.push(
    worked('Multiply pressure by volume','Use the pressure of the gas being measured.','90.0 kPa × 12.471 L = 1122.39 L·kPa'),
    worked('Multiply the gas constant by temperature','Use kelvin.','8.314 L·kPa/(mol·K) × 270.0 K = 2244.78 L·kPa/mol'),
    worked('Find moles of gas','Divide PV by RT.','1122.39 L·kPa ÷ 2244.78 L·kPa/mol = 0.500 mol H₂')
  );
  steps.push(
    worked('Predict NH₃ from N₂','Use the ratio of NH₃ to N₂.',
      [gas?'0.400 mol N₂':'0.320 mol N₂','2 mol NH₃','1 mol N₂',gas?'0.800 mol NH₃':'0.640 mol NH₃','mol N₂']),
    worked('Predict NH₃ from H₂','Use the ratio of NH₃ to H₂.',
      [gas?'0.500 mol H₂':'1.350 mol H₂','2 mol NH₃','3 mol H₂',gas?'0.333 mol NH₃':'0.9000 mol NH₃','mol H₂']),
    worked('Compare the yields','Choose the smaller amount of product.',
      gas?'0.333 mol < 0.800 mol, so H₂ limits the yield.':'0.640 mol < 0.9000 mol, so N₂ limits the yield.')
  );
  if(target==='both')steps.push(
    worked('Find N₂ used','Convert the product yield back to moles of nitrogen.',
      ['0.640 mol NH₃','1 mol N₂','2 mol NH₃','0.320 mol N₂','mol NH₃']),
    worked('Find N₂ remaining','Subtract the amount used.','0.320 mol − 0.320 mol = 0.000 mol N₂')
  );
  if(['used','left','both'].includes(target))steps.push(
    worked('Find H₂ used','Convert the product yield back to moles of hydrogen.',
      ['0.640 mol NH₃','3 mol H₂','2 mol NH₃','0.960 mol H₂','mol NH₃'])
  );
  if(target==='left'||target==='both')steps.push(
    worked('Find H₂ remaining','Subtract the amount used.','1.350 mol − 0.960 mol = 0.390 mol H₂')
  );
  const answer={product:'0.640 mol NH₃',gas:'0.333 mol NH₃',used:'0.960 mol H₂ used',
    left:'0.390 mol H₂ left',both:'H₂ is in excess, with 0.390 mol left.'}[target];
  return {problem,equation,steps,answer};
}

function reaction(reactant,product,target){
  const steps=[];
  if(target==='gas')steps.push(
    step('Find the pressure–volume product','Use the pressure and volume of the oxygen gas.',
      calculation('PV','L·kPa','×',['Pressure','kPa'],['Gas volume','L'])),
    step('Multiply the gas constant by temperature','Match the units of the gas constant and use absolute temperature.',
      calculation('RT','L·kPa/mol','×',['Gas constant','L·kPa/(mol·K)'],['Temperature','K'])),
    step('Find the amount of oxygen','Use the ideal gas law. Divide PV by RT and carry extra digits into the next step.',
      calculation('Oxygen','mol O₂','÷',['PV','L·kPa'],['RT','L·kPa/mol']))
  );
  steps.push(predict(reactant,product),predict('O₂',product),compare(product));
  if(target==='both')steps.push(consumed(reactant,product),remaining(reactant));
  if(['used','left','both'].includes(target))steps.push(consumed('O₂',product));
  if(target==='left'||target==='both')steps.push(remaining('O₂'));
  return {prompt:'Balance the equation and compare the product amounts supported by each reactant.',
    equation:reactant+' + O₂ → '+product,steps,example:ammoniaExample(target)};
}

export function cardPlan(q){
  switch(q?.id){
    case 'BB-PRACTICE-01':return displacement(false);
    case 'BB-PRACTICE-02':return parallel('Which volume describes the solution actually present?',[
      liters(),step('Find the amount of solute','Molarity gives the moles of solute per liter of solution.',
        factor('Solute amount','L','mol'))
    ],'A 125.0 mL flask contains 32.00 mL of 0.2000 M NaCl. How many moles of NaCl are present?',
    [['32.00 mL','1 L','1000 mL','0.03200 L','mL'],
      ['0.03200 L','0.2000 mol NaCl','1 L','0.006400 mol NaCl','L']],'0.006400 mol NaCl');
    case 'BB-PRACTICE-03':return displacement(true);
    case 'BB-PRACTICE-04':return poweredUnit('cm²','mm²','4.65 cm²','100 mm²','1 cm²','465 mm²');
    case 'BB-PRACTICE-05':return sideLength(false);
    case 'BB-PRACTICE-06':return poweredUnit('m²','cm²','0.0825 m²','10,000 cm²','1 m²','825 cm²');
    case 'BB-PRACTICE-07':return poweredUnit('cm³','mm³','4.85 cm³','1000 mm³','1 cm³','4.85 × 10³ mm³');
    case 'BB-PRACTICE-08':return sideLength(true);
    case 'BB-PRACTICE-09':return parallel('Use milliliters to connect cubic centimeters to liters.',[
      step('Change cubic centimeters to milliliters','Use the equality between these volume units.',factor('Volume','cm³','mL')),
      step('Convert milliliters to liters','Arrange the fraction to cancel milliliters.',factor('Volume','mL','L'))
    ],'A vessel contains 375 cm³ of liquid. Express the volume in liters.',
    [['375 cm³','1 mL','1 cm³','375 mL','cm³'],['375 mL','1 L','1000 mL','0.375 L','mL']],'0.375 L');
    case 'BB-PRACTICE-10':return standard(q.problem);
    case 'BB-PRACTICE-11':return parallel('How can molarity turn an amount of solute into a volume?',[
      step('Find the solution volume','Arrange the molarity so moles cancel.',factor('Solution volume','mol','L')),
      step('Convert to milliliters','Place liters below the fraction bar.',factor('Solution volume','L','mL'))
    ],'What volume of 0.400 M NaCl contains 0.0600 mol NaCl? Give your result in milliliters.',
    [['0.0600 mol','1 L','0.400 mol','0.150 L','mol'],['0.150 L','1000 mL','1 L','1.50 × 10² mL','L']],'1.50 × 10² mL');
    case 'BB-PRACTICE-12':return molarity(false);
    case 'BB-PRACTICE-13':return reaction('H₂','H₂O','product');
    case 'BB-PRACTICE-14':return reaction('H₂','H₂O','used');
    case 'BB-PRACTICE-15':return reaction('H₂','H₂O','left');
    case 'BB-PRACTICE-16':return parallel('Which mass was collected and which was predicted?',[
      step('Find the percent yield','Use the collected mass as the starting amount and the theoretical mass below the bar. A full yield is one hundred percent.',
        factor('Percent yield','g','%'))
    ],'A reaction should produce 5.00 g of solid. It yields 4.30 g. Find the percent yield.',
    [['4.30 g','100%','5.00 g','86.0%','g']],'86.0%');
    case 'BB-PRACTICE-17':return parallel('Which mass represents a full yield?',[
      step('Find the mass collected','Use the percent yield as grams collected per hundred grams predicted.',
        factor('Actual yield','g theoretical','g actual'))
    ],'A reaction can produce 5.60 g of solid. Its yield is 65.0%. What mass is collected?',
    [['5.60 g theoretical','65.0 g actual','100 g theoretical','3.64 g actual','g theoretical']],'3.64 g');
    case 'BB-PRACTICE-18':return parallel('What does the decimal point tell you about the trailing zeros?',[
      step('Convert joules to kilojoules','The conversion factor is exact. Keep the significant figures of the original measurement.',
        factor('Energy','J','kJ'))
    ],'Express 620. J in kJ with the same number of significant figures.',
    [['620. J','1 kJ','1000 J','0.620 kJ','J']],'0.620 kJ');
    case 'BB-RESEARCH-01':
    case 'BB-RESEARCH-02':
    case 'BB-RESEARCH-03':
    case 'BB-RESEARCH-07':return standard(q.problem);
    case 'BB-RESEARCH-04':
    case 'BB-RESEARCH-05':{
      const plan=standard(q.problem);
      if(plan)plan.steps[plan.steps.length-1]=remaining(q.id==='BB-RESEARCH-04'?'Mg':'O₂');
      return plan;
    }
    case 'BB-RESEARCH-06':return reaction('Mg','MgO','both');
    case 'BB-RESEARCH-08':return reaction('Mg','MgO','gas');
    case 'BB-RESEARCH-09':return molarity(true);
    case 'BB-RESEARCH-10':return reaction('Al','Al₂O₃','product');
    default:return null;
  }
}
