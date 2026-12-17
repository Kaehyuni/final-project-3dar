import {choose,guide,calculation,conversion,sci} from './bridge-energy-guides.mjs';
import {guide as numericGuide,gasRT,atmospheres,oxygen} from './bridge-stoich-guides.mjs';

// Only example values enter the arithmetic. Use the student's text to
// select the method and exclude repeated measurements.
const three=x=>x.toPrecision(3);

function gasMass(text,dumas){
  const sample=choose(text,i=>[
    (755-i).toFixed(1),((dumas?88:27)+i/10).toFixed(1),
    ...(dumas?[(320+i).toFixed(1),(.624+i/1000).toFixed(3)]:[(1.45+i/100).toFixed(2)])
  ]);
  if(!sample)return null;
  const [pressure,temp,amount,mass]=sample;
  const g=numericGuide(
    (dumas?'Check that the vapor displaced the air and was at atmospheric pressure when it filled the flask. A fully sealed flask would need its own pressure measurement. ':'')+
    'Combine PV = nRT, n = m/M and ρ = m/V to get M = ρRT/P. Treat the gas as ideal.',
    (dumas?'A vapor fills a vented '+amount+' mL flask. The condensed sample weighs '+mass+' g.':
      'A gas has a density of '+amount+' g/L.')+' The gas temperature is '+temp+' °C and the pressure is '+pressure+
      ' mmHg. Find the '+(dumas?'vapor density and ':'')+'molar mass.');
  let density=amount;
  if(dumas){
    const liters=g.factor('Convert the flask volume to liters','Use the volume occupied by the hot vapor. Cancel mL in the denominator.',
      'V(L) = V(mL) ÷ 1000',amount,'mL','L',1,1000,x=>x.toPrecision(4));
    density=g.calculate('Find the vapor density','Use the mass of the condensed vapor. Divide by the flask volume and keep the unrounded result.',
      'ρ = m ÷ V',[['Vapor mass','g',mass],['Flask volume','L',liters.toPrecision(4)]],'÷','g/L',three);
  }
  const p=atmospheres(g,pressure),rt=gasRT(g,temp);
  const result=g.calculate('Solve for molar mass','Use density in g/L. Liters and atmospheres both cancel, leaving grams per mole.',
    'M = ρ × RT ÷ P',[['Gas density','g/L',density],['RT','L·atm/mol',rt],['Pressure','atm',p]],'×÷','g/mol',three);
  return g.finish((dumas?'Density = '+three(density)+' g/L. ':'')+'Molar mass = '+three(result)+' g/mol.',
    'The '+(dumas?'sample mass':'gas density')+' limits the answer to three significant figures.');
}

function heatExchange(text,findFinal){
  const sample=choose(text,i=>[
    (65+i).toFixed(1),(92+i).toFixed(1),(98.50+i/10).toFixed(2),(19.50+i/10).toFixed(2),
    findFinal?(.900+i/1000).toFixed(3):(24.30+i/10).toFixed(2)
  ]);
  if(!sample)return null;
  const [metal,water,hot,cold,unknown]=sample;
  const g=numericGuide('Use q = mcΔT and q(metal) + q(water) = 0 when the cup and surroundings absorb negligible heat. Both samples reach the same final temperature.',
    'A '+metal+' g metal sample at '+hot+' °C is placed in '+water+' g of water at '+cold+
    ' °C in an insulated cup of negligible heat capacity. Use c(water) = 4.184 J/(g·°C). '+
    (findFinal?'The metal has c = '+unknown+' J/(g·°C). Find the equilibrium temperature.':
      'The final temperature is '+unknown+' °C. Find the water’s heat gain and the metal’s specific heat.'));
  if(findFinal){
    const capacity=(name,mass,specific)=>g.calculate('Find the heat capacity of the '+name,
      'Multiply the mass by the specific heat. The result tells you the energy required for a one-degree rise.',
      'C('+name+') = m × c',[['Mass','g',mass],['Specific heat','J/(g·°C)',specific]],'×','J/°C');
    const cm=capacity('metal',metal,unknown),cw=capacity('water',water,4.184);
    const sum=g.calculate('Combine the heat capacities','The same temperature change for both samples would require the sum of their heat capacities.',
      'C(total) = C(metal) + C(water)',[['Metal heat capacity','J/°C',cm],['Water heat capacity','J/°C',cw]],'+','J/°C');
    const gap=g.calculate('Find the initial temperature difference','Subtract the initial water temperature from the initial metal temperature.',
      'ΔT(gap) = Tᵢ(metal) − Tᵢ(water)',[['Metal temperature','°C',hot],['Water temperature','°C',cold]],'−','°C',x=>x.toFixed(2));
    const rise=g.calculate('Find the water’s temperature change','The metal cools by the gap minus the water’s rise. Set heat lost equal to heat gained and solve for the rise.',
      'ΔT(water) = C(metal) × ΔT(gap) ÷ C(total)',[['Metal heat capacity','J/°C',cm],['Initial gap','°C',gap.toFixed(2)],['Total heat capacity','J/°C',sum]],'×÷','°C');
    const final=g.calculate('Find the common temperature','Add the signed temperature change to the initial water temperature. Check that the result is between the two initial temperatures.',
      'T(final) = Tᵢ(water) + ΔT(water)',[['Initial water temperature','°C',cold],['Water temperature change','°C',rise]],'+','°C',x=>x.toFixed(1));
    return g.finish('Final temperature = '+final.toFixed(1)+' °C.',
      'The water’s rise has three significant figures, through tenths of a degree. Round the final sum to tenths.');
  }
  const change=(name,start)=>g.calculate('Find the temperature change of the '+name,
    'Subtract the starting temperature of the '+name+' from the common final temperature. Keep the sign.',
    'ΔT('+name+') = T(final) − Tᵢ('+name+')',[['Final temperature','°C',unknown],['Initial temperature','°C',start]],'−','°C',x=>x.toFixed(2));
  const dw=change('water',cold);
  const qw=g.calculate('Find the heat absorbed by the water','The grams and degrees cancel, leaving joules. A positive result means the water gained energy.',
    'q(water) = mcΔT',[['Water mass','g',water],['Water specific heat','J/(g·°C)',4.184],['Water temperature change','°C',dw.toFixed(2)]],'××','J');
  const qm=g.calculate('Account for heat lost by the metal','The metal exchanges the same amount of heat with the opposite sign.',
    'q(metal) = −q(water)',[['Negative one','unitless',-1],['Water heat','J',qw]],'×','J');
  const dm=change('metal',hot);
  const capacity=g.calculate('Find the heat capacity of the metal sample','For a cooling sample both q and ΔT are negative. Their quotient is positive.',
    'C(metal) = q(metal) ÷ ΔT(metal)',[['Metal heat','J',qm],['Metal temperature change','°C',dm.toFixed(2)]],'÷','J/°C');
  const specific=g.calculate('Find the specific heat per gram','Divide the heat capacity of the whole sample by its mass.',
    'c(metal) = C(metal) ÷ m(metal)',[['Metal heat capacity','J/°C',capacity],['Metal mass','g',metal]],'÷','J/(g·°C)',three);
  return g.finish('Water heat gain = '+sci(qw,3)+' J. Metal specific heat = '+three(specific)+' J/(g·°C).',
    'The water temperature change is precise through hundredths. It and the metal mass support three significant figures.');
}

function emission(text){
  const sample=choose(text,i=>[3+Math.floor(i/3)+i%3,1+i%3]);
  if(!sample)return null;
  const [initial,final]=sample;
  const {plan,add}=guide(
    'Check the principal levels (n) and all powers of ten against your source. Emission lowers the atom’s energy. Use the constants supplied in your problem, or the rounded values shown here.',
    'A hydrogen atom emits light as its electron drops from n = '+initial+' to n = '+final+
    '. Find the atom’s energy change and the wavelength in nm. Use R(H) = 2.179 × 10⁻¹⁸ J, h = 6.626 × 10⁻³⁴ J·s and c = 2.998 × 10⁸ m/s.');
  function energy(n,label){
    const square=n*n,e=-2.179e-18/square;
    add('Square the '+label+' level','Use the '+label+' principal quantum number. Enter it in both boxes.',
      calculation('n² = n × n','unitless','×',['Level','unitless'],['Same level','unitless']),
      n+' × '+n+' = '+square);
    add('Find the '+label+' energy','Hydrogen has negative bound-state energies. Enter the negative Rydberg energy above the line. You can type −2.179 × 10⁻¹⁸ as -2.179e-18.',
      calculation('E = −R(H) ÷ n²','J','÷',['Negative Rydberg energy','J'],['Squared level','unitless']),
      '(−2.179 × 10⁻¹⁸ J ÷ '+square+') ≈ '+sci(e,6)+' J');
    return e;
  }
  const ei=energy(initial,'initial'),ef=energy(final,'final'),change=ef-ei;
  add('Find the atom’s energy change','Subtract the initial energy from the final energy. Keep the minus sign on each level.',
    calculation('ΔE(atom) = E(final) − E(initial)','J','−',['Final energy','J'],['Initial energy','J']),
    sci(ef,6)+' J − ('+sci(ei,6)+' J) ≈ '+sci(change,6)+' J');
  add('Switch to photon energy','The photon carries away the energy lost by the atom. Its energy is positive.',
    calculation('E(photon) = −ΔE(atom)','J','×',['Negative one','unitless'],['Energy change','J']),
    '−1 × ('+sci(change,6)+' J) ≈ '+sci(-change,6)+' J');
  const hc=6.626e-34*2.998e8,meters=hc/(-change);
  add('Multiply Planck’s constant by the speed of light','Seconds cancel, leaving joule-meters.',
    calculation('hc = h × c','J·m','×',['Planck constant','J·s'],['Speed of light','m/s']),
    '6.626 × 10⁻³⁴ J·s × 2.998 × 10⁸ m/s ≈ '+sci(hc,6)+' J·m');
  add('Solve for wavelength','Rearrange E(photon) = hc/λ. Cancel joules using the positive photon energy.',
    calculation('λ = hc ÷ E(photon)','m','÷',['Product hc','J·m'],['Photon energy','J']),
    '('+sci(hc,6)+' J·m ÷ '+sci(-change,6)+' J) ≈ '+sci(meters,6)+' m');
  add('Express the wavelength in nanometers','One meter contains exactly 10⁹ nm. Put meters under the line to cancel.',
    {...conversion('λ(nm) = λ(m) × 10⁹','m','nm'),scientific:true},
    {lines:[[sci(meters,6)+' m','10⁹ nm','1 m',(meters*1e9).toPrecision(4)+' nm','m']],
      note:'The levels are exact. The constants in this example limit both results to four significant figures.'});
  plan.example.answer='ΔE(atom) = '+sci(change,4)+' J. Wavelength = '+(meters*1e9).toPrecision(4)+' nm.';
  return plan;
}

function effusion(text){
  // Choose a reference gas and a matching measured ratio at equal T and P.
  const choices=[['20.180','1.407','neon','argon','39.95'],['28.014','2.165','nitrogen','xenon','131.29']];
  const sample=choose(text,i=>choices[i%choices.length].slice(0,2));
  if(!sample)return null;
  const [mass,ratio,known,gas,table]=choices.find(row=>row[0]===sample[0]);
  const {plan,add}=guide('Graham’s law gives r(known)/r(unknown) = √[M(unknown)/M(known)] at the same temperature and pressure. Rates and molar masses go in opposite orders.',
    'At identical temperature and pressure, '+known+' ('+mass+' g/mol) effuses '+ratio+
    ' times as fast as an unknown noble gas. Find the molar mass and identify the gas.');
  const square=ratio*ratio,answer=(square*mass).toPrecision(4);
  add('Square the rate ratio','Use the rate of the known gas divided by the rate of the unknown gas. Enter that ratio twice. Invert it first if the question gives the reverse order.',
    calculation('R² = R × R,  R = r(known) ÷ r(unknown)','unitless','×',['Rate ratio','unitless'],['Same rate ratio','unitless']),
    ratio+' × '+ratio+' = '+square.toFixed(6));
  add('Find the unknown molar mass','Multiply the known molar mass by the squared ratio. The slower gas should have the larger molar mass.',
    calculation('M(unknown) = M(known) × R²','g/mol','×',['Known molar mass','g/mol'],['Squared rate ratio','unitless']),
    mass+' g/mol × '+square.toFixed(6)+' ≈ '+answer+' g/mol');
  add('Compare with the periodic table','Look down group 18. Which noble gas has a molar mass close to your result?',
    {text:true,label:'Noble gas',formula:'Closest match = group 18 element with the smallest mass difference'},
    {hint:'The table gives '+table+' g/mol for '+gas+'.',note:'The rate ratio limits the measured molar mass to four significant figures.'});
  plan.example.answer='Molar mass ≈ '+answer+' g/mol, consistent with '+gas+'.';
  return plan;
}

export function physicalGuide(value){
  if(typeof value!=='string'||!value||value.length>2000)return null;
  const text=value.normalize('NFKC').replace(/\s+/g,' ').replace(/mm Hg/gi,'mmHg').trim();
  const count=re=>(text.match(re)||[]).length;
  if(/\bhydrogen (?:atom|electron)\b/i.test(text)&&/\bwavelength\b/i.test(text)&&
     /\b(?:emit\w*|emission|relax\w*|drops?|falls?)\b/i.test(text)&&
     !/\b(?:absorb\w*|absorption|ions?|isotopes?)\b/i.test(text)){
    // Some photos read italic n as m. Require the energy-level context
    // and never use the scanned values to calculate a student's result.
    const levels=[...text.matchAll(/\b([nm])\s*=\s*(\d{1,2})\b(?!\.\d)/gi)];
    if(levels.length===2&&+levels[0][2]>+levels[1][2]&&+levels[1][2]>0&&
       (levels.every(m=>m[1]==='n')||/\benergy level/i.test(text)))return emission(text);
  }
  if(/\beffus\w*/i.test(text)&&/\bnoble gas\b/i.test(text)&&/\bmolar mass\b/i.test(text)&&
     /\d\s*times\b/i.test(text)&&/\d\s*g\s*\/\s*mol\b/i.test(text)&&
     !/\b(?:seconds?|minutes?|time ratio|duration)\b/i.test(text))return effusion(text);

  if(/\b(?:impure|purity|incomplete|percent|yield|partial(?:ly)?|phase change|ice|dissolv\w*)\b|%/i.test(text)||
     /(?<![\w.])(?:[−-]\d+(?:\.\d*)?|0+(?:\.0*)?) *(?:g|grams?|mL|mmHg)\b/i.test(text))return null;
  const grams=count(/\d\.? *(?:g|grams?)\b(?! *\/)/gi);
  const ml=count(/\d\.? *(?:mL|millilit(?:er|re)s?)\b/gi);
  const pressures=count(/\d\.? *mmHg\b/gi);
  const temperatures=count(/\d\.? *(?:° *C|degrees? Celsius)\b/gi);
  if(pressures&&temperatures&&ml===1&&/\b(?:potassium chlorate|KClO3)\b/i.test(text)&&
      /\b(?:oxygen|O2)\b/i.test(text)&&/\bover water\b/i.test(text)&&
      /\b(?:mass|grams?)\b/i.test(text)&&pressures<=2){
    const plan=oxygen(text);
    if(plan){
      plan.prompt='Check that your reaction shows KClO₃ breaking down into KCl and O₂. '+
        (pressures===1?'Look up the water vapor pressure at your collection temperature before subtracting. The worked example uses its own temperature. ':'')+
        plan.prompt;
    }
    return plan;
  }
  if(pressures===1&&temperatures===1&&/\bmolar mass\b/i.test(text)&&
      /\b(?:gas|vapor|vapour)\b/i.test(text)&&!/\b(?:mixture|over water|real gas)\b/i.test(text)){
    if(grams===1&&ml===1&&/\b(?:Dumas|flask)\b/i.test(text)&&/\b(?:vapor\w*|vapour\w*)\b/i.test(text))return gasMass(text,true);
    if(grams===0&&/\bdensity\b/i.test(text)&&/\d\.? *g *\/ *L\b/i.test(text))return gasMass(text,false);
  }
  if(grams===2&&/\bwater\b/i.test(text)&&/\b(?:metal|alloy|copper|iron|zinc|alumini?um|silver|gold|lead)\b/i.test(text)&&
      /\b(?:calorimeter|insulated|equilibrium)\b/i.test(text)&&!/\b(?:calorimeter constant|J *\/ *° *C|reaction)\b/i.test(text)){
    if(temperatures===3&&/\bspecific heat\b/i.test(text))return heatExchange(text,false);
    if(temperatures===2&&/\b(?:final|equilibrium)\s+temperature\b/i.test(text)&&
       count(/\d\s*J\s*\/\s*\(?g\b/gi)>=2)return heatExchange(text,true);
  }
  return null;
}
