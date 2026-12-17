import {parseEquation} from './bridge-atoms.mjs';

// Student measurements select the guide and rule out repetitions. Only numbers
// from a separate scenario enter the example arithmetic.
function practice(text,make){
  const used=new Set([...text.matchAll(/(?<![\w.])(?:\d+(?:\.\d*)?|\.\d+)/g)].map(m=>Number(m[0])));
  for(let i=0;i<30;i++){
    const sample=make(i);
    if(sample.every(x=>!used.has(Number(x))))return sample;
  }
  return null;
}
const show=x=>typeof x==='number'?String(Number(x.toPrecision(7))):x;
const value=(x,unit)=>show(x)+' '+unit;
const report=(x,digits=3)=>x.toPrecision(digits);

export function guide(prompt,problem){
  const steps=[],example={problem,steps:[]};
  function add(title,hint,formula,row,worked){
    steps.push({title,hint,formula,rows:[row]});
    example.steps.push({title,...worked});
  }
  function balance(equation,reference=equation){
    const title='Check the balanced equation';
    steps.push({title,model:parseEquation(equation),
      hint:'Copy the coefficients and count atoms on each side. Use the coefficients as exact mole ratios.'});
    example.equation=reference;
    example.steps.push({title,hint:'Multiply each subscript by its coefficient and compare the counts.'});
  }
  function factor(title,hint,formula,amount,start,end,top,bottom,display=show){
    const result=amount*top/bottom;
    const line=[value(amount,start),value(top,end),value(bottom,start),value(display(result),end),start];
    add(title,hint,formula,{start,top:end,bottom:start,end,reverse:false},{lines:[line]});
    return result;
  }
  function calculate(title,hint,formula,inputs,operations,end,display=show){
    const operands=inputs.map(([label,unit])=>({label,unit}));
    const operators=[...operations];
    let result=Number(inputs[0][2]),term=value(inputs[0][2],inputs[0][1]);
    // Match the worksheet renderer: division puts the entire preceding
    // term above the fraction bar. Keep unrounded values between steps.
    for(const [i,op] of operators.entries()){
      const [,unit,raw]=inputs[i+1],n=Number(raw);
      result=op==='×'?result*n:op==='÷'?result/n:op==='−'?result-n:result+n;
      term+=' '+op+' '+value(raw,unit);
      if(op==='÷'&&operators.length>1)term='('+term+')';
    }
    add(title,hint,formula,{operands,operators,end},{math:term+' = '+value(display(result),end)});
    return result;
  }
  function finish(answer,rounding){
    example.answer=answer;
    example.steps.at(-1).note=rounding;
    return {prompt,steps,example};
  }
  return {balance,factor,calculate,finish};
}

const gasPrompt='Use the ideal gas law with pressure in atm, volume in L and temperature in K. Keep extra digits until the final answers.';
export function atmospheres(g,pressure){
  return g.factor('Convert pressure to atmospheres','Use 760 mmHg per atmosphere. Cancel mmHg.',
    'P(atm) = P(mmHg) ÷ 760',pressure,'mmHg','atm',1,760);
}
export function gasRT(g,celsius){
  const kelvin=g.calculate('Convert temperature to kelvin','Add the exact scale offset. Only use absolute temperature in the gas law.',
    'T(K) = T(°C) + 273.15',[['Celsius temperature','°C',celsius],['Offset','°C',273.15]],'+','K');
  return g.calculate('Multiply the gas constant by temperature','Use R = 0.082057 L·atm/(mol·K). The kelvin units cancel.',
    'RT = R × T',[['Gas constant','L·atm/(mol·K)',0.082057],['Temperature','K',kelvin]],'×','L·atm/mol');
}
function nitrogen(text){
  const sample=practice(text,i=>[(26+i).toFixed(1),(22+i).toFixed(1),742+i]);
  if(!sample)return null;
  const [mass,temp,pressure]=sample;
  const g=guide(gasPrompt,'For 2 NaN₃ → 2 Na + 3 N₂, find the volume of nitrogen in liters from complete decomposition of '+
    mass+' g of NaN₃ at '+temp+' °C and '+pressure+' mmHg. Use a molar mass of 65.01 g/mol for NaN₃.');
  g.balance('2 NaN₃ → 2 Na + 3 N₂');
  const salt=g.factor('Convert the salt mass to moles','Add the masses of one Na and three N atoms using your periodic table. Put grams below the line.',
    'n(salt) = mass ÷ molar mass',mass,'g NaN₃','mol NaN₃',1,65.01);
  const gas=g.factor('Find moles of nitrogen','Place the coefficient of N₂ on top and the coefficient of NaN₃ on the bottom.',
    'n(N₂) = n(salt) × coefficient ratio',salt,'mol NaN₃','mol N₂',3,2);
  const p=atmospheres(g,pressure),rt=gasRT(g,temp);
  const volume=g.calculate('Find the nitrogen volume','Rearrange PV = nRT. Multiply moles of N₂ by the RT value, then divide by pressure.',
    'V = nRT ÷ P',[['Moles of nitrogen','mol',gas],['RT','L·atm/mol',rt],['Pressure','atm',p]],'×÷','L');
  return g.finish(report(volume)+' L N₂','The sample mass and pressure each have three significant figures. The coefficient ratio is exact.');
}

// Matched temperature and water vapor pressure pairs for the reference.
const water=[[20,17.5],[30,31.8],[15,12.8],[18,15.5]];
export function oxygen(text){
  const sample=practice(text,i=>{
    const [t,vapor]=water[i%water.length];
    return [t.toFixed(1),vapor,(741+i).toFixed(1),315+2*i];
  });
  if(!sample)return null;
  const [temp,vapor,total,ml]=sample;
  const g=guide(gasPrompt,'For 2 KClO₃ → 2 KCl + 3 O₂, '+ml+' mL of gas is collected over water at '+temp+
    ' °C. The total pressure is '+total+' mmHg and the water vapor pressure is '+vapor+
    ' mmHg. Find the dry oxygen pressure in atm and the mass of KClO₃ decomposed. Use 122.55 g/mol for KClO₃.');
  g.balance('2 KClO₃ → 2 KCl + 3 O₂');
  const dry=g.calculate('Remove the water vapor contribution','The collected gas contains oxygen and water vapor. Subtract the water vapor pressure from the total pressure in the same unit.',
    'P(O₂) = P(total) − P(H₂O)',[['Total pressure','mmHg',total],['Water vapor','mmHg',vapor]],'−','mmHg');
  const p=atmospheres(g,dry);
  const volume=g.factor('Convert volume to liters','Use the full collected volume. Cancel mL against the denominator.',
    'V(L) = V(mL) ÷ 1000',ml,'mL','L',1,1000);
  const pv=g.calculate('Multiply dry pressure by volume','Use only the pressure of oxygen for this calculation.',
    'PV = P(O₂) × V',[['Dry pressure','atm',p],['Volume','L',volume]],'×','L·atm');
  const rt=gasRT(g,temp);
  const gas=g.calculate('Find moles of oxygen','Divide PV by the entire RT product. The liter-atmospheres cancel, leaving moles.',
    'n(O₂) = PV ÷ (RT)',[['PV','L·atm',pv],['RT','L·atm/mol',rt]],'÷','mol O₂');
  const salt=g.factor('Work back to moles of potassium chlorate','The target is now the reactant. Put its coefficient on top and the oxygen coefficient below.',
    'n(KClO₃) = n(O₂) × coefficient ratio',gas,'mol O₂','mol KClO₃',2,3);
  const mass=g.factor('Find the mass of potassium chlorate','Use the molar mass of KClO₃. Put grams on top and moles below.',
    'm(KClO₃) = n × molar mass',salt,'mol KClO₃','g KClO₃',122.55,1);
  return g.finish('Dry O₂ pressure = '+report(p,4)+' atm. Mass of KClO₃ = '+report(mass)+' g.',
    'Subtract pressures to the tenths place. This leaves four significant figures for dry pressure. The measured volume limits the mass to three.');
}

function chloride(text){
  const sample=practice(text,i=>[(20+i).toFixed(1),(.32+.008*i).toFixed(3),(160+8*i).toFixed(1)]);
  if(!sample)return null;
  const [aliquot,stock,final]=sample;
  const g=guide('Dilution conserves the amount of salt. Then use the ion ratio in the final solution.',
    'A '+aliquot+' mL sample of '+stock+' M CaCl₂ is diluted to '+final+
    ' mL. Assuming complete dissociation, find the diluted CaCl₂ molarity and the chloride ion molarity.');
  const salt=g.calculate('Find the diluted CaCl₂ molarity','Use M₁V₁ = M₂V₂. Enter the stock molarity, transferred volume and final total volume. The two volumes must use the same unit.',
    'M₂ = M₁V₁ ÷ V₂',[['Stock concentration','M',stock],['Transferred volume','mL',aliquot],['Final volume','mL',final]],'×÷','M CaCl₂',report);
  const ion=g.factor('Find the chloride ion molarity','CaCl₂ → Ca²⁺ + 2 Cl⁻. Each mole of salt gives two moles of chloride in the same volume. Use the diluted salt concentration.',
    '[Cl⁻] = 2 × M₂',report(salt),'M CaCl₂','M Cl⁻',2,1,report);
  return g.finish('Diluted CaCl₂ = '+report(salt)+' M. Chloride ions = '+report(ion)+' M.',
    'The stock molarity and transferred volume each have three significant figures. Two chloride ions per formula unit is an exact count.');
}

function aspirin(text){
  const sample=practice(text,i=>[(6+i*.1).toFixed(2),(7.25+i*.1).toFixed(2)]);
  if(!sample)return null;
  const [mass,actual]=sample;
  const g=guide('With excess acetic anhydride, salicylic acid limits the aspirin yield. Use the collected mass only after finding the theoretical mass.',
    'A different ester reaction uses '+mass+' g of acetic acid and excess ethanol. The recovered ethyl acetate weighs '+actual+
    ' g. Acetic acid and ethyl acetate have molar masses of 60.05 and 88.11 g/mol, respectively. Find the theoretical and percent yields.');
  g.balance('C₇H₆O₃ + C₄H₆O₃ → C₉H₈O₄ + HC₂H₃O₂','C₂H₄O₂ + C₂H₆O → C₄H₈O₂ + H₂O');
  const acid=g.factor('Convert acid mass to moles','Use the molar mass listed for salicylic acid. Put its grams below the line.',
    'n(acid) = m(acid) ÷ molar mass',mass,'g acid','mol acid',1,60.05);
  const product=g.factor('Use the balanced mole ratio','Use the coefficient for aspirin over the coefficient for salicylic acid. Equal mole amounts can have different masses.',
    'n(product) = n(acid) × coefficient ratio',acid,'mol acid','mol product',1,1);
  const predicted=g.factor('Find the theoretical yield','Multiply by the molar mass of aspirin to get the maximum mass of product.',
    'Theoretical mass = n(product) × molar mass',product,'mol product','g product',88.11,1);
  const percent=g.calculate('Calculate percent yield','Place the collected aspirin mass above the unrounded theoretical mass, then multiply by 100%.',
    '% yield = actual ÷ theoretical × 100',[['Collected mass','g',actual],['Theoretical mass','g',predicted],['Percent scale','%',100]],'÷×','%');
  return g.finish('Theoretical yield = '+report(predicted)+' g ethyl acetate. Percent yield = '+report(percent)+'%.',
    'Both measured masses have three significant figures. Round at the end of each requested result, keeping extra digits for the percentage.');
}

export function stoichGuide(text){
  if(typeof text!=='string'||text.length>2000)return null;
  const s=text.normalize('NFKC').replace(/\s+/g,' ').replace(/mm Hg/gi,'mmHg').trim();
  const count=re=>(s.match(re)||[]).length;
  const grams=count(/\d *(?:g|grams?)\b(?! *\/)/gi);
  const ml=count(/\d *(?:mL|millilit(?:er|re)s?)\b/gi);
  const pressure=count(/\d *mmHg\b/gi);
  const celsius=/\d *(?:° *C|degrees? Celsius|C)\b/i.test(s);
  if(/\b(?:impure|purity|incomplete|partial(?:ly)? dissociat\w*|percent decomposition)\b/i.test(s))return null;
  if(/(?<![\w.])(?:[−-]\d+(?:\.\d+)?|0+(?:\.0+)?) *(?:g|grams?|mL|mmHg|M)\b/.test(s))return null;
  if(grams===1&&pressure===1&&celsius&&/\b(?:sodium azide|NaN3)\b/i.test(s)&&
      /\b(?:nitrogen|N2)\b/i.test(s)&&/\b(?:volume|liters?|litres?)\b/i.test(s)&&
      !/\b(?:over water|mL|milliliters?|percent yield)\b|\d *(?:m?L|liters?)\b/i.test(s))return nitrogen(s);
  if(pressure===2&&ml===1&&celsius&&/\b(?:potassium chlorate|KClO3)\b/i.test(s)&&
      /\b(?:oxygen|O2)\b/i.test(s)&&/\bwater\b/i.test(s)&&/\b(?:mass|grams?)\b/i.test(s)&&
      /\b(?:atm|atmospheres?)\b/i.test(s))return oxygen(s);
  if(ml===2&&count(/\d *M\b/g)===1&&/\b(?:CaCl2|calcium chloride)\b/i.test(s)&&
      /(?:chloride ions?|Cl[−-]|\[Cl\])/i.test(s)&&/\b(?:molarity|concentration)\b/i.test(s)&&
      /\b(?:dilut\w*|stock)\b/i.test(s)&&!/\d *(?:mL|milliliters?) (?:of )?(?:water|solvent)\b/i.test(s))return chloride(s);
  if(grams===2&&/\b(?:aspirin|C9H8O4)\b/i.test(s)&&/\b(?:salicylic acid|C7H6O3)\b/i.test(s)&&
      /\b(?:excess (?:of )?(?:acetic anhydride|C4H6O3)|(?:acetic anhydride|C4H6O3) (?:is )?in excess)\b/i.test(s)&&
      /\btheoretical\b/i.test(s)&&/(?:percent|%)/i.test(s))return aspirin(s);
  return null;
}
