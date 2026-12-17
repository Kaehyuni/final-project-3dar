import {parseEquation} from './bridge-atoms.mjs';

// Use the question to choose a method and avoid reusing measurements. Only
// the independent example gets values. The student's rows contain labels.
export function choose(text,build){
  const used=new Set([...text.matchAll(/(?<![\w.])(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/gi)].map(m=>Number(m[0])));
  for(let i=0;i<30;i++){
    const sample=build(i);
    if(sample.every(x=>!used.has(Number(x))))return sample;
  }
}

export function calculation(formula,end,operator,...terms){
  const operands=terms.map(([label,unit])=>({label,unit}));
  return {label:formula,formula,end,operands,operators:terms.slice(1).map(()=>operator)};
}
export function conversion(formula,start,end){
  return {label:formula,formula,start,top:end,bottom:start,end,reverse:false};
}
export function guide(prompt,problem){
  const steps=[],example={problem,steps:[]};
  function add(title,hint,rows,work){
    steps.push({title,hint,rows:Array.isArray(rows)?rows:[rows]});
    example.steps.push({title,...(typeof work==='string'?{math:work}:work)});
  }
  return {plan:{prompt,steps,example},add};
}

function calorimetry(text){
  const sample=choose(text,i=>[
    (62+i).toPrecision(3),(4+i/100).toFixed(2),(21+i/10).toFixed(2),
    (24.5+i/10).toFixed(2),(.031+i/1000).toPrecision(3)
  ]);
  if(!sample)return null;
  const [mass,c,initial,final,moles]=sample;
  const {plan,add}=guide('Track the solution and the reaction separately. The solution’s temperature tells you the direction of heat flow.',
    'At constant pressure, '+mass+' g of solution warms from '+initial+' °C to '+final+' °C as '+moles+' mol of reaction occurs. Use c = '+c+' J/(g·°C) and neglect heat exchange with the cup and room. Find the reaction enthalpy in kJ/mol.');
  const change=(final-initial).toFixed(2);
  const heat=Number((mass*c*change).toPrecision(10)),kj=Number((heat/1000).toPrecision(10));
  const result='−'+(kj/moles).toPrecision(3)+' kJ/mol';
  add('Find the temperature change','Subtract initial from final. Keep the sign and mark the least precise decimal place.',
    calculation('ΔT = T(final) − T(initial)','°C','−',['Final temperature','°C'],['Initial temperature','°C']),
    final+' °C − '+initial+' °C = '+change+' °C');
  add('Find heat gained or lost by the solution','Use the mass of the whole solution. The grams and degrees Celsius cancel, leaving joules.',
    calculation('q(solution) = mcΔT','J','×',['Solution mass','g'],['Specific heat','J/(g·°C)'],['Temperature change','°C']),
    mass+' g × '+c+' J/(g·°C) × '+change+' °C = '+heat+' J');
  add('Switch to the reaction','With no heat going to the cup or room, the reaction exchanges the same amount with the opposite sign. Multiply by negative one.',
    calculation('q(reaction) = −q(solution)','J','×',['Negative one','unitless'],['Solution heat','J']),
    {math:'−1 × '+heat+' J = −'+heat+' J',note:'The solution warmed, so the reaction released heat.'});
  add('Convert joules to kilojoules','Keep the reaction sign. Place joules below the fraction bar so they cancel.',
    conversion('q(kJ) = q(J) ÷ 1000','J','kJ'),
    {lines:[['−'+heat+' J','1 kJ','1000 J','−'+kj+' kJ','J']]});
  add('Find the reaction enthalpy per mole','Divide by the amount of reaction that occurred. Round only after dividing.',
    calculation('ΔH = q(reaction) ÷ n(reaction)','kJ/mol','÷',['Reaction heat','kJ'],['Amount of reaction','mol']),
    {math:'−'+kj+' kJ ÷ '+moles+' mol = '+result,
      note:'The temperature difference, mass, specific heat and amount each support three significant figures.'});
  plan.example.answer='Reaction enthalpy = '+result+' (exothermic).';
  return plan;
}

const power=n=>n.toString().replace(/[-0-9]/g,d=>'⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(d)]);
export function sci(value,digits){
  const [m,e]=value.toExponential(digits-1).split('e');
  return m+' × 10'+power(Number(e));
}

function photons(text){
  const sample=choose(text,i=>[486+i,(2.40+i/100).toFixed(2)]);
  if(!sample)return null;
  const [nm,total]=sample;
  const {plan,add}=guide('First find the energy of one photon. The total energy then tells you how many such photons the beam contains.',
    'A laser at '+nm+' nm emits '+total+' J. What is the energy of one photon, and how many photons are in the pulse?');
  const meters=nm*1e-9,frequency=299792458/meters,energy=6.62607015e-34*frequency;
  const count=total/energy;
  add('Convert the wavelength to meters','Put nanometers on the bottom to cancel nm. One meter is exactly 10⁹ nm. You can type 1e9 for 10⁹.',
    conversion('λ(m) = λ(nm) × 10⁻⁹','nm','m'),
    {lines:[[nm+' nm','1 m','10⁹ nm',sci(meters,3)+' m','nm']]});
  add('Find the frequency','Divide the speed of light by the wavelength in meters. Use the given value of c or 299792458 m/s. The meters cancel.',
    calculation('ν = c ÷ λ','s⁻¹','÷',['Speed of light','m/s'],['Wavelength','m']),
    '(299792458 m/s ÷ '+sci(meters,3)+' m) ≈ '+sci(frequency,6)+' s⁻¹');
  add('Find the energy of one photon','Multiply by Planck’s constant. Use the given h or 6.62607015 × 10⁻³⁴ J·s. Seconds cancel. Keep the unrounded value for the next step.',
    calculation('E(photon) = hν = hc ÷ λ','J/photon','×',['Planck constant','J·s'],['Frequency','s⁻¹']),
    '6.62607015 × 10⁻³⁴ J·s × '+sci(frequency,6)+' s⁻¹ ≈ '+sci(energy,6)+' J');
  add('Count the photons','Divide the total energy by the energy per photon. Joules cancel and photons remain.',
    calculation('N = E(total) ÷ E(photon)','photons','÷',['Total energy','J'],['Energy per photon','J/photon']),
    {math:'('+total+' J ÷ '+sci(energy,6)+' J/photon) ≈ '+sci(count,3)+' photons',
      note:'The wavelength and total energy each have three significant figures. The meter conversion and SI constants are exact.'});
  plan.example.answer=sci(energy,3)+' J per photon and '+sci(count,3)+' photons.';
  return plan;
}

// Methane combustion to liquid water, −890.3 kJ/mol (science-bank.jsonl).
// Scaled reactions keep both the numbers and the coefficients independent
// of the student’s thermochemical equations.
function hess(text){
  const sample=choose(text,i=>[
    (1780.6*(i+1)).toFixed(1),(1574*(i+1)).toFixed(1),(571.6*(i+1)).toFixed(1)
  ]);
  if(!sample)return null;
  const [combustion,carbon,water]=sample;
  const scale=Math.round(carbon/1574);
  const target=2*scale+' C(s) + '+4*scale+' H₂(g) → '+2*scale+' CH₄(g)';
  const {plan,add}=guide('Use Hess’s law. Choose a signed multiplier for each equation. Reversing a reaction changes the sign of its enthalpy. Scaling it multiplies every coefficient and the enthalpy by the same factor.',
    'Find ΔH for '+target+'.\n'+
    '1. '+2*scale+' CH₄(g) + '+4*scale+' O₂(g) → '+2*scale+' CO₂(g) + '+4*scale+' H₂O(l)   ΔH₁ = −'+combustion+' kJ\n'+
    '2. '+4*scale+' C(s) + '+4*scale+' O₂(g) → '+4*scale+' CO₂(g)   ΔH₂ = −'+carbon+' kJ\n'+
    '3. '+2*scale+' H₂(g) + '+scale+' O₂(g) → '+2*scale+' H₂O(l)   ΔH₃ = −'+water+' kJ');
  const term=(i)=>calculation('ΔH′'+i+' = f'+i+' × ΔH'+i,'kJ','×',['Signed multiplier','unitless'],['Given enthalpy','kJ']);
  const c=(carbon/2).toFixed(1),w=(water*2).toFixed(1);
  add('Adjust the first equation','Find a substance in the target that appears in just one given reaction. Use a negative factor if it needs to switch sides.',
    term('₁'),{hint:'Methane must appear on the right. Reverse equation 1.',
      math:'−1 × (−'+combustion+' kJ) = +'+combustion+' kJ',
      note:2*scale+' CO₂(g) + '+4*scale+' H₂O(l) → '+2*scale+' CH₄(g) + '+4*scale+' O₂(g)'});
  add('Adjust the second equation','Match the coefficient required in the target or the amount that needs to cancel. Enter a fraction as a decimal if necessary.',
    term('₂'),{hint:'The target uses half as much carbon. Halve equation 2.',
      math:'0.5 × (−'+carbon+' kJ) = −'+c+' kJ',
      note:2*scale+' C(s) + '+2*scale+' O₂(g) → '+2*scale+' CO₂(g)'});
  add('Adjust the third equation','Use the same sign and scaling rules for the remaining reaction. An unchanged reaction has a factor of +1.',
    term('₃'),{hint:'The target uses twice as much H₂. Double equation 3.',
      math:'2 × (−'+water+' kJ) = −'+w+' kJ',
      note:4*scale+' H₂(g) + '+2*scale+' O₂(g) → '+4*scale+' H₂O(l)'});
  add('Check the net equation','Add the adjusted equations. Cancel only identical species in the same phase on opposite sides. Enter what remains and compare it with the target.',
    {text:true,label:'Net equation',formula:'Target = sum of the adjusted equations'},
    {hint:'Cancel '+2*scale+' CO₂(g), '+4*scale+' H₂O(l) and '+4*scale+' O₂(g) on each side.',math:target});
  const answer='−'+(Number(c)+Number(w)-combustion).toFixed(1)+' kJ';
  add('Add the adjusted enthalpies','Keep each adjusted sign. Report the sum for the target reaction as written, to the least precise decimal place.',
    calculation('ΔH°(rxn) = ΔH′₁ + ΔH′₂ + ΔH′₃','kJ','+',['Adjusted first','kJ'],['Adjusted second','kJ'],['Adjusted third','kJ']),
    {math:combustion+' kJ + (−'+c+' kJ) + (−'+w+' kJ) = '+answer,
      note:'The multipliers are exact. The original data support reporting to tenths of a kilojoule.'});
  plan.example.answer='ΔH = '+answer+' for the formation of '+2*scale+' mol of CH₄.';
  return plan;
}

// Use one mole of fuel as the basis. Carbon and hydrogen masses follow the
// course periodic table. The practice data are rounded to whole kJ/mol and
// refer to gaseous water rather than the liquid water in many data tables.
function combustion(text,fuel,withMass){
  const sample=withMass?choose(text,i=>[(8.02+i/100).toFixed(2)]):[];
  if(!sample)return null;
  const [mass]=sample;
  const {plan,add}=guide('Use formation enthalpies to find the energy change per mole of fuel. '+
    (withMass?'Then scale it to the amount burned.':'For an equation using one mole of fuel, this is also the number of kJ for the reaction as written.'),
    'Burn '+(withMass?mass+' g of ':'')+'methane according to CH₄(g) + 2 O₂(g) → CO₂(g) + 2 H₂O(g). Use rounded ΔH°f values in kJ/mol of −75 for CH₄(g), −394 for CO₂(g) and −242 for H₂O(g). Find the reaction enthalpy per mole'+
    (withMass?' and heat released by this sample.':'.'));
  plan.steps.push({title:'Check the balanced equation',model:parseEquation(fuel+' + O₂ → CO₂ + H₂O'),
    hint:'Check each atom count for one mole of fuel. The coefficients tell you how many moles of each substance to use.'});
  plan.example.equation='CH₄(g) + 2 O₂(g) → CO₂(g) + 2 H₂O(g)';
  plan.example.steps.push({title:'Check the balanced equation',hint:'One CH₄ supplies one carbon and four hydrogen atoms. The products need four oxygen atoms.'});
  const term=s=>calculation('Contribution = ν('+s+') × ΔH°f('+s+')','kJ/mol','×',['Coefficient','unitless'],['Formation enthalpy','kJ/mol']);
  add('Count the carbon dioxide contribution','Multiply the CO₂ coefficient by its signed formation enthalpy. The coefficient ν is exact.',
    term('CO₂'),'1 × (−394 kJ/mol) = −394 kJ/mol');
  add('Count the water contribution','Choose the formation value for the phase shown. Liquid and gaseous water have different formation enthalpies.',
    term('H₂O'),{hint:'This example forms water vapor.',math:'2 × (−242 kJ/mol) = −484 kJ/mol'});
  add('Add the product contributions','Add both signed contributions for each mole of fuel burned.',
    calculation('Products = CO₂ term + H₂O term','kJ/mol','+',['CO₂ contribution','kJ/mol'],['Water contribution','kJ/mol']),
    '−394 kJ/mol + (−484 kJ/mol) = −878 kJ/mol');
  add('Find the reactant total','O₂(g) is an element in its standard state, so its formation enthalpy is zero. Only the fuel contributes to this total.',
    term('fuel'),{math:'1 × (−75 kJ/mol) = −75 kJ/mol',note:'The oxygen term is 2 × 0 kJ/mol.'});
  add('Find the standard reaction enthalpy','Subtract the signed reactant total from the product total. Subtracting a negative adds its magnitude.',
    calculation('ΔH°(rxn) = ΣνΔH°f(products) − ΣνΔH°f(reactants)','kJ/mol','−',['Products total','kJ/mol'],['Reactants total','kJ/mol']),
    '−878 kJ/mol − (−75 kJ/mol) = −803 kJ/mol');
  plan.example.answer='ΔH°(rxn) = −803 kJ/mol of CH₄.';
  if(!withMass)return plan;
  const moles=mass/16.043;
  const released=(moles*803).toPrecision(3);
  const contribution=s=>calculation(s+' contribution = atom count × M('+s+')','g/mol','×',
    [s+' count','unitless'],[s+' molar mass','g/mol']);
  add('Find the fuel’s molar mass','Use the subscripts of one fuel molecule with the periodic table masses of carbon and hydrogen. A missing subscript means one.',
    [contribution('C'),contribution('H'),calculation('M(fuel) = C term + H term','g/mol','+',['Carbon term','g/mol'],['Hydrogen term','g/mol'])],
    {math:'1 × 12.011 g/mol + 4 × 1.0080 g/mol = 16.043 g/mol'});
  add('Convert fuel mass to moles','Put the molar mass in grams below one mole to cancel grams. Retain the unrounded amount.',
    conversion('n(fuel) = m ÷ M','g','mol'),
    {lines:[[mass+' g','1 mol','16.043 g',moles.toPrecision(6)+' mol','g']]});
  add('Find the heat released','Multiply moles of fuel by the signed enthalpy per mole. A negative reaction heat means heat leaves the system. Report the amount released as a positive magnitude.',
    calculation('q(reaction) = n(fuel) × ΔH°(rxn)','kJ','×',['Fuel amount','mol'],['Molar reaction enthalpy','kJ/mol']),
    {math:moles.toPrecision(6)+' mol × (−803 kJ/mol) ≈ −'+released+' kJ',
      note:'The product and reactant totals are given to the nearest kJ/mol. The molar enthalpy and mass each support three significant figures in the heat.'});
  plan.example.answer+=' The sample releases '+released+' kJ.';
  return plan;
}

// Only route the one-fuel, complete combustion form. Missing phases can
// still use a table supplied with the question, but a different product,
// a wrong ratio or multiple fuels needs a different method.
function hydrocarbon(text){
  const plain=text.replace(/\([gls]\)/g,'').replace(/\s/g,'');
  const match=/(C(\d{0,3})H(\d{0,3}))\+(\d{0,3})O2→(\d{0,3})CO2\+(\d{0,3})H2O(?![\d+])/.exec(plain);
  if(!match||/[\d+]/.test(plain[match.index-1]||''))return null;
  const [,fuel,c,h,o,co2,water]=match;
  const carbon=Number(c||1),hydrogen=Number(h||1);
  if(!carbon||!hydrogen||carbon!==Number(co2||1)||hydrogen!==Number(water||1)*2||
     carbon+hydrogen/4!==Number(o||1))return null;
  return fuel;
}

export function energyGuide(value){
  if(typeof value!=='string'||!value||value.length>2000)return null;
  const text=value.replace(/[₀-₉]/g,d=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(d))
    .replace(/--?>|=>|⟶|⇒/g,'→').replace(/\s+/g,' ').trim();
  if(/\b(?:number of (?:[a-z]+ )?photons|how many photons|photon count)\b/i.test(text)&&
     /\d\s*(?:nm|nanometers?)\b/i.test(text)&&/\d\s*(?:J|joules?)\b(?!\s*[·⋅/])/i.test(text)&&
     /\benergy\b/i.test(text))return photons(text);
  if(!/enthalp|ΔH|Hess/i.test(text))return null;
  if(/constant[- ]pressure|constant P\b|coffee[- ]cup/i.test(text)&&
     /reaction/i.test(text)&&/per (?:mol|mole)\b|molar enthalpy|kJ\s*\/\s*mol\b/i.test(text)&&
     /\d\s*g(?:rams?)? (?:of )?(?:the )?solution\b/i.test(text)&&/\d\s*mol(?:es?)?\b/i.test(text)&&
     /\d\s*°\s*C\b/i.test(text)&&/\d\s*J\s*\/\s*\(?g\s*[·⋅*.-]?\s*°\s*C/i.test(text)&&
     !/\b(?:dissol\w*|vaporization|fusion|heat capacity of the cup|calorimeter constant|J\s*\/\s*mol\b)/i.test(text)){
    return calorimetry(text);
  }
  if(/thermochemical|Hess|formation/i.test(text)&&(text.match(/→/g)||[]).length>=3&&
     (text.match(/\d\s*kJ\b(?!\s*(?:\/|per))/gi)||[]).length===3)return hess(text);
  if(/combustion|burn\w*/i.test(text)&&/formation|ΔH°?_?f/i.test(text)&&
     (text.match(/kJ\s*\/\s*mol\b/gi)||[]).length>=3){
    const fuel=hydrocarbon(text);
    if(!fuel)return null;
    if(/heat|released/i.test(text)&&/\d\s*g(?:rams?)?\b/i.test(text))return combustion(text,fuel,true);
    // A question asking only for ΔH° of the equation needs no sample mass.
    // The reference burns methane, so it must not solve the same reaction.
    if(fuel!=='CH4'&&/enthalpy of (?:the )?(?:reaction|combustion)|ΔH°?_?rxn/i.test(text)&&
       !/\b(?:released|sample|incomplete)\b|\d\s*(?:g|grams?|mol|moles?)\b/i.test(text)&&
       (text.match(/\d\s*kJ\s*\/\s*mol\b/gi)||[]).length>=3)return combustion(text,fuel,false);
  }
  return null;
}
