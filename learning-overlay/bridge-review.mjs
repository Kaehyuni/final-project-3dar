import {parseEquation} from './bridge-atoms.mjs';

// The mixed reviews reorder the same authored subquestions. Match a whole
// subquestion so unrelated problems containing the same units stay untouched.
const key=s=>s.normalize('NFKC').replace(/→|->/g,'→').replace(/\s+/g,' ').trim()
  .replace(/[?.!]$/,'').replace(/\.(?= K\b)/g,'').toLowerCase();
const factor=(label,start,end)=>({label,start,top:end,bottom:start,end});
const calc=(label,end,ops,...terms)=>({
  label,end,operators:[...ops],operands:terms.map(([label,unit])=>({label,unit}))
});
const fraction=(value,top,bottom,result,cancel)=>({lines:[[value,top,bottom,result,cancel]]});
const count=equation=>({model:parseEquation(equation)});
const row=(title,hint,entry,work)=>({title,hint,entry,work});
const tasks=new Map();
function task(stem,problem,answer,...rows){
  tasks.set(key(stem),()=>({problem,answer,rows:structuredClone(rows)}));
}

task('A rigid sealed tank cools from 400. K to 300. K. Initial pressure is 2.00 atm. Find the final pressure.',
  'A sealed rigid tank at 1.60 atm warms from 250. K to 325 K. Find the new pressure.','2.08 atm',
  row('Scale the pressure','The amount and volume stay fixed. Multiply initial pressure by final over initial kelvin temperature.',
    calc('Final pressure','atm','×÷',['Initial pressure','atm'],['Final temperature','K'],['Initial temperature','K']),
    fraction('325 K','1.60 atm','250 K','2.08 atm','K')));

task('Find n for 2.00 L at 1.00 atm and 300. K.',
  'Find the amount of ideal gas in 4.92 L at 1.25 atm and 298 K.','0.252 mol',
  row('Multiply pressure by volume','Use the absolute pressure and the container volume.',
    calc('PV','L·atm','×',['Pressure','atm'],['Volume','L']),'1.25 atm × 4.92 L = 6.15 L·atm'),
  row('Multiply the gas constant by temperature','Choose R in liter-atmospheres per mole per kelvin.',
    calc('RT','L·atm/mol','×',['Gas constant','L·atm/(mol·K)'],['Temperature','K']),
    '0.082057 L·atm/(mol·K) × 298 K = 24.452986 L·atm/mol'),
  row('Isolate the gas amount','Rearrange PV = nRT and divide by the entire RT product.',
    calc('Amount','mol','÷',['PV','L·atm'],['RT','L·atm/mol']),'6.15 L·atm ÷ (24.452986 L·atm/mol) ≈ 0.252 mol'));

task('At fixed P and T, 0.200 mol occupies 4.80 L. What volume will 0.600 mol occupy?',
  'At fixed pressure and temperature, 0.150 mol occupies 3.60 L. What volume will 0.400 mol occupy?','9.60 L',
  row('Scale volume by amount','At constant pressure and temperature, use the original liters per mole for the new amount.',
    factor('Final volume','mol','L'),fraction('0.400 mol','3.60 L','0.150 mol','9.60 L','mol')));

task('If breaking requires 500 kJ and forming releases 420 kJ, find ΔH.',
  'Breaking bonds requires 360 kJ. Forming bonds releases 415 kJ. Find ΔH.','−55 kJ',
  row('Compare energy in and out','Subtract the magnitude of energy released when forming bonds from the energy needed to break bonds.',
    calc('Enthalpy change','kJ','−',['Breaking','kJ'],['Forming','kJ']),'360 kJ − 415 kJ = −55 kJ'));

task('What is ΔH for 2 CO(g) → 2 C(graphite) + O₂(g)?',
  'For 4 NH₃(g) → 2 N₂(g) + 6 H₂(g), find ΔH. The formation enthalpy of NH₃(g) is −46.1 kJ/mol.','+184.4 kJ',
  row('Check the atom counts','Balance the equation and note how much compound decomposes.',count('CO → C + O₂'),
    '4 NH₃ → 2 N₂ + 6 H₂. Nitrogen totals 4 on each side. Hydrogen totals 4 × 3 = 6 × 2 = 12.'),
  row('Reverse the formation process','Look up the standard formation enthalpy for the gaseous compound. Reverse its sign for decomposition into the elements.',
    {label:'Molar enthalpy of decomposition',end:'kJ/mol'},'−(−46.1 kJ/mol) = +46.1 kJ/mol'),
  row('Scale to the written equation','Multiply the signed molar enthalpy by the moles of compound in the balanced reaction.',
    calc('Reaction enthalpy','kJ','×',['Compound','mol'],['Decomposition','kJ/mol']),'4 mol × (+46.1 kJ/mol) = +184.4 kJ'));

task('At Pₑₓₜ = 1.00 atm, a gas expands by 2.00 L. Find w.',
  'A gas expands by 3.20 L against 1.20 atm of external pressure. Find the work on the gas.','−389 J',
  row('Calculate the magnitude of the work','For constant external pressure, multiply it by the magnitude of the volume change.',
    calc('Work magnitude','L·atm','×',['External pressure','atm'],['Volume change','L']),'1.20 atm × 3.20 L = 3.84 L·atm'),
  row('Convert work to joules','Use the energy equivalent of a liter-atmosphere.',
    factor('Magnitude in joules','L·atm','J'),fraction('3.84 L·atm','101.325 J','1 L·atm','389.088 J','L·atm')),
  row('Assign the sign','Apply w = −Pₑₓₜ ΔV. Decide whether the surroundings do work on the gas or the gas does work on the surroundings.',
    {label:'Signed work',end:'J'},'Expansion gives a positive ΔV, so w ≈ −389 J.'));

task('A gauge reads 2.00 atm above a 1.00 atm atmosphere. What pressure enters the gas law?',
  'A gauge reads 0.85 atm above a local atmosphere of 0.98 atm. Find absolute pressure.','1.83 atm',
  row('Find the absolute pressure','Use the local atmosphere as the baseline for the gauge reading.',
    calc('Absolute pressure','atm','+',['Gauge reading','atm'],['Atmospheric pressure','atm']),'0.85 atm + 0.98 atm = 1.83 atm'));

task('A component has mole fraction 0.350 in a mixture at 2.00 atm. Find its partial pressure.',
  'A gas has mole fraction 0.240 at a total pressure of 3.50 atm. Find its partial pressure.','0.840 atm',
  row('Find the component pressure','Multiply the total pressure by the fraction of particles belonging to this gas.',
    calc('Partial pressure','atm','×',['Total pressure','atm'],['Mole fraction','unitless']),'3.50 atm × 0.240 = 0.840 atm'));

task('N₂(g) + 3 H₂(g) → 2 NH₃(g). At the same P and T, what H₂ volume reacts with 2.00 L N₂?',
  'For 2 H₂(g) + O₂(g) → 2 H₂O(g), what volume of O₂ reacts with 5.00 L H₂ at the same pressure and temperature?','2.50 L O₂',
  row('Check the atom counts','Balance the equation before reading the reactant ratio.',count('N₂ + H₂ → NH₃'),
    '2 H₂ + O₂ → 2 H₂O. Hydrogen totals 2 × 2 = 4 on each side. Oxygen totals 2 on each side.'),
  row('Use the gas volume ratio','At the same pressure and temperature, gas volumes follow the balanced mole ratio.',
    factor('Required volume','L N₂','L H₂'),fraction('5.00 L H₂','1 L O₂','2 L H₂','2.50 L O₂','L H₂')));

task('What is the enthalpy for forming 0.500 mol of CH₄ by this reaction?',
  'A formation reaction produces H₂O(g) with ΔH = −241.8 kJ per mole formed. Find ΔH for 0.4000 mol.','−96.72 kJ',
  row('Find the signed enthalpy per mole','The question omits the reaction data. Find the reaction and its ΔH in your notes and divide by the moles of product formed as written.',
    calc('Molar enthalpy','kJ/mol','÷',['Reaction enthalpy','kJ'],['Product formed','mol']),'−241.8 kJ ÷ 1 mol = −241.8 kJ/mol'),
  row('Scale to the requested amount','Use the signed enthalpy for one mole of product.',
    calc('Enthalpy change','kJ','×',['Requested amount','mol'],['Molar enthalpy','kJ/mol']),'0.4000 mol × (−241.8 kJ/mol) = −96.72 kJ'));

task('A sample absorbs 6.20 kJ at constant pressure. What is the sign of ΔH?',
  'A sample releases 8.40 kJ at constant pressure. Give its signed enthalpy change.','−8.40 kJ',
  row('Track heat from the sample’s perspective','At constant pressure, ΔH follows the heat transferred to the sample. Which way does the heat flow?',
    {label:'Signed enthalpy change',end:'kJ'},'Heat leaves the sample, so ΔH = −8.40 kJ.'));

task('At constant P and n, volume is 3.00 L at 300. K. What is it at 450. K?',
  'At constant pressure and amount, a gas occupies 3.20 L at 280. K. Find the volume at 350. K.','4.00 L',
  row('Scale the volume','At constant pressure and amount, multiply the initial volume by final over initial kelvin temperature.',
    calc('Final volume','L','×÷',['Initial volume','L'],['Final temperature','K'],['Initial temperature','K']),
    fraction('350 K','3.20 L','280 K','4.00 L','K')));

task('How many oxygen atoms are in one mole of CO2?',
  'How many oxygen atoms are in 0.400 mol of SO₃?','7.23 × 10²³ O atoms',
  row('Read the formula','How many oxygen atoms belong to one molecule?',
    {label:'Oxygen atoms per molecule',end:'O atoms'},'The subscript in SO₃ gives 3 oxygen atoms per molecule.'),
  row('Count molecules','Convert moles to molecules using the Avogadro constant.',
    factor('Molecule count','mol','molecules'),fraction('0.400 mol','6.022 × 10²³ molecules','1 mol','2.4088 × 10²³ molecules','mol')),
  row('Count oxygen atoms','Apply the oxygen count you found in the formula.',
    factor('Oxygen count','molecules','O atoms'),fraction('2.4088 × 10²³ molecules','3 O atoms','1 molecule','7.23 × 10²³ O atoms','')));

task('Gas A has four times the molar mass of B. What is rate(A)/rate(B)?',
  'Gas A has nine times the molar mass of gas B. What is the ratio of their effusion rates, A over B?','1/3',
  row('Invert the relative masses','For the rate of A divided by the rate of B, put B’s relative molar mass on top.',
    calc('Mass ratio','unitless','÷',['Relative mass of B','unitless'],['Relative mass of A','unitless']),'M(B) ÷ M(A) = 1 ÷ 9 = 1/9'),
  row('Apply Graham’s law','Take the square root of the mass ratio.',
    {label:'Rate ratio',end:'unitless'},'rate(A) ÷ rate(B) = √(1/9) = 1/3'));

function concept(question){
  const term=question.match(/^For [“"](.+?)[”"] in .+?, explain (.+?)\.?$/i);
  if(term)return 'Explain “'+term[1]+'” in your own words. Include the requested details ('+term[2]+').';
  const topic=question.match(/^What main idea should I use to approach (.+?)\?$/i);
  if(topic)return 'Name a useful rule for '+topic[1]+'. When would you use it?';
  if(/recognize|family matches/i.test(question))return 'Sketch the relevant group of atoms. Which bond or neighboring atom distinguishes this family?';
  if(/oxid|reduction/i.test(question))return 'Track the electrons. How would each species’ oxidation number change?';
  if(/photon|spectra/i.test(question))return 'How could a change in electron energy relate to one line of a spectrum?';
  if(/half-life/i.test(question))return 'Describe how you would compare the initial and remaining amounts after one interval.';
  if(/electron|atomic number|proton|isotope|atomic radius|periodic.table/i.test(question))return 'Which particle counts or periodic trends support your explanation?';
  if(/polar|shape|bent|Lewis|VSEPR|bond|intermolecular|resonance|formal charge/i.test(question))return 'Sketch the structure. How do the electron groups and bonds support your answer?';
  if(/balance a chemical/i.test(question))return 'How would you check that each element has the same count on both sides?';
  if(/limiting|balanced|reactant|mole.ratio|stoichiometr/i.test(question))return 'What can you infer from the coefficients of a balanced equation?';
  if(/pressure|gas|kelvin|boyle|charles|PV =|P and T|rigid tank/i.test(question))return 'Which quantities stay fixed? Name the relationship that links the others.';
  if(/heat|energy|endothermic|exothermic|ΔH/i.test(question))return 'Identify the system. How does energy move between it and its surroundings?';
  if(/precipitation|net ionic/i.test(question))return 'Which species would stay dissolved, and which ones take part in the reaction?';
  if(/NaCl|ionic|prefix/i.test(question))return 'How would you use ion charges or atom counts to check a name against its formula?';
  if(/empirical|molar mass/i.test(question))return 'What do the subscripts tell you about the amount of each element?';
  if(/molarity|dilution/i.test(question))return 'Identify the solute amount and the total solution volume. How are they related?';
  if(/a mole\?/i.test(question))return 'Name the particles being counted. How would you relate their count to moles?';
  if(/acid|base|\bpH\b/i.test(question))return 'Use an example in water. How do proton transfer and concentration enter your explanation?';
  if(/accuracy|precision/i.test(question))return 'Compare repeated measurements with each other and with a known reference value.';
  if(/scientific notation/i.test(question))return 'How does the exponent tell you which way to move the decimal point?';
  if(/physical change|melting|mixtures/i.test(question))return 'Sketch the particles. Does their chemical identity change?';
  if(/calculat|units|convert|dimensional/i.test(question))return 'Name the starting and target quantities. How do their units guide your choice of relationship?';
  return 'Explain your choice in your own words and give an example that supports it.';
}

export function reviewPlan(text){
  if(typeof text!=='string'||!text.trim()||text.length>5000)return null;
  // A gas named “B.” at the end of a sentence is not a part marker.
  const labels=[...text.matchAll(/(?:^|(?<=[?.!:\n\r]))\s*([ABC])[.)]\s+/g)];
  if(labels.length>3||labels.some((m,i)=>i&&m[1]<=labels[i-1][1]))return null;
  const parts=labels.length?labels.map((m,i)=>({
    prefix:m[1]+'. ',question:text.slice(m.index+m[0].length,labels[i+1]?.index).trim()
  })):[{prefix:'',question:text.trim()}];
  if(parts.some(p=>!p.question))return null;
  const steps=[],examples=[],problems=[],answers=[];
  for(const {prefix,question} of parts){
    const item=tasks.get(key(question))?.();
    if(!item){
      steps.push({title:prefix+'Explain your reasoning',hint:concept(question),rows:[{label:prefix+'Your explanation',end:'',text:true}]});
      continue;
    }
    problems.push(prefix+item.problem);
    answers.push(prefix+item.answer);
    for(const {title,hint,entry,work} of item.rows){
      steps.push({title:prefix+title,hint,...(entry.model?entry:{rows:[entry]})});
      examples.push({title:prefix+title,...(typeof work==='string'?{math:work}:work)});
    }
  }
  if(!examples.length)return null;
  return {question:text,prompt:parts.length>1?'Work through each letter. The example uses different numbers for the calculations.':
    'Enter your own values in the worksheet. The example uses different numbers.',steps,
    example:{problem:problems.join('\n'),answer:answers.join('\n'),steps:examples}};
}
