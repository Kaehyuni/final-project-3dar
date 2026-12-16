// Practice and exams share most chemistry topics but use different ID bases,
// answer formats and, in a few chapters, different questions.
const topic=item=>item?.topic??item?.chapterId;
const answer=item=>item?.answer??item?.choices?.[item.correctIndex];
const science=item=>item.id.startsWith('science-practice-');
const numbers=item=>item.question.match(/\d+(?:\.\d+)?/g)??[];
const show=n=>String(Number(n.toPrecision(12)));
const text=label=>({label,end:'',text:true});
const factor=(label,start,end)=>({label,start,top:end,bottom:start,end});
const arithmetic=(label,end,operators,...terms)=>({
  label,end,operators,operands:terms.map(([label,unit])=>({label,unit}))
});
const line=(value,top,bottom,result,cancel)=>({lines:[[value,top,bottom,result,cancel]]});

function variant(item){
  if(topic(item)==='measurements'){
    if(science(item))return 'combined';
    return /in liters/i.test(item.question)?'to-liters':'density';
  }
  if(topic(item)==='liquids-solids')return science(item)?'moles-vaporized':'heat-required';
  return topic(item);
}

// Compare only the variable measurements. Fixed data such as the speed of
// light, the water model's initial temperature and molar masses stay fixed.
function measurements(item){
  const n=numbers(item).map(Number);
  switch(variant(item)){
    case 'thermochemistry':return [n[0],n[2]];
    case 'composition':
    case 'molarity':
    case 'reactions':
    case 'moles-vaporized':return n.slice(0,2);
    case 'heat-required':
    case 'electronics':return n.slice(0,1);
    default:return n;
  }
}
function distinct(item,example){
  if(!item?.question||!example?.question||typeof item.id!=='string'||typeof example.id!=='string'||
    item.course!=='CHEM 1411'||example.course!==item.course||
    item.id===example.id||variant(item)!==variant(example)||
    !answer(item)||!answer(example)||answer(item)===answer(example))return false;
  // The same numerical result can have different trailing zeros, or a
  // different limiting species in front of the same product amount.
  const result=row=>Number(answer(row).replaceAll(',','').match(/\d+(?:\.\d+)?/)?.[0]);
  if(result(item)===result(example))return false;
  const original=measurements(item),sample=measurements(example);
  return original.length===sample.length && sample.length>0 &&
    sample.every(value=>Number.isFinite(value)&&!original.includes(value));
}

export function coursePlan(item,example){
  if(!distinct(item,example))return null;
  // Read numerical work only from the separate example. Do not transfer
  // explanations, answer choices or calculated values into the worksheet.
  const problem=example.question;
  const [a,b,c,d]=numbers(example);
  const sample={problem,answer:answer(example),steps:[]};
  // The science bank drops trailing zeros even when a question explicitly
  // requests decimal places. Keep those zeros visible in the worked result.
  if(/three decimal places/i.test(problem)){
    sample.answer=sample.answer.replace(/^[\d.]+/,value=>Number(value).toFixed(3));
  }
  const plan={question:item.question,steps:[],example:sample};
  function add(title,hint,row,work){
    plan.steps.push({title,hint,rows:[row]});
    sample.steps.push({title,hint,...(typeof work==='string'?{math:work}:work)});
  }
  function liters(volume,result){
    add('Convert milliliters to liters','Arrange the conversion factor so milliliters cancel.',
      factor('Volume','mL','L'),line(volume+' mL','1 L','1000 mL',result,'mL'));
  }
  switch(variant(item)){
    case 'combined':{
      plan.prompt='Which portion needs a unit conversion before you can add the volumes?';
      const converted=show(b*1000)+' mL';
      add('Convert the second portion','Use the same unit for both portions.',
        factor('Second volume','L','mL'),line(b+' L','1000 mL','1 L',converted,'L'));
      add('Combine the volumes','Add the two volumes in milliliters.',
        arithmetic('Total volume','mL',['+'],['First portion','mL'],['Second portion','mL']),
        a+' mL + '+converted+' = '+sample.answer);
      break;
    }
    case 'to-liters':
      plan.prompt='Keep the precision of the measured volume.';
      liters(a,sample.answer);
      break;
    case 'density':
      plan.prompt='Which quantity tells you the volume of the sample?';
      add('Find the density','Divide the mass by the volume displaced.',
        arithmetic('Density','g/mL',['÷'],['Mass','g'],['Displaced volume','mL']),
        a+' g ÷ '+b+' mL = '+sample.answer);
      break;
    case 'atoms':{
      plan.prompt='How much does each isotope contribute to the average mass?';
      const rest=(100-c).toFixed(1);
      add('Find the heavier isotope’s abundance','Subtract the lighter isotope’s percentage from the whole.',
        arithmetic('Heavier isotope','%',['−'],['Total','%'],['Lighter isotope','%']),
        '100% − '+c+'% = '+rest+'%');
      const contribution=(name,percent,mass)=>{
        const result=show(percent*mass/100)+' u';
        add('Weight the '+name+' isotope','Start with the percent abundance. Multiply by the isotope mass and divide by the total percentage.',
          factor('Weighted mass','%','u'),line(percent+'%',mass+' u','100%',result,'%'));
        return result;
      };
      const light=contribution('lighter',c,a),heavy=contribution('heavier',rest,b);
      add('Find the average mass','Add the weighted contributions. Check that the result falls between the isotope masses.',
        arithmetic('Average mass','u',['+'],['Lighter contribution','u'],['Heavier contribution','u']),
        light+' + '+heavy+' = '+sample.answer);
      break;
    }
    case 'composition':{
      plan.prompt='Track the units from solution volume to solute mass.';
      const volume=(a/1000).toFixed(3)+' L',amount=show(a*b/1000)+' mol';
      liters(a,volume);
      add('Find moles of solute','Molarity gives moles of solute per liter of solution.',
        factor('Solute amount','L','mol'),line(volume,b+' mol','1 L',amount,'L'));
      add('Find the solute mass','Use the molar mass and round at the end.',
        factor('Mass','mol','g'),line(amount,c+' g','1 mol',sample.answer,'mol'));
      break;
    }
    case 'molarity':{
      plan.prompt='Which volume belongs in the denominator of molarity?';
      const volume=(b/1000).toFixed(4)+' L';
      liters(b,volume);
      add('Find the molarity','Divide the amount of solute by the final solution volume in liters.',
        arithmetic('Molarity','mol/L',['÷'],['Solute','mol'],['Solution','L']),
        a+' mol ÷ '+volume+' = '+sample.answer);
      break;
    }
    case 'reactions':{
      plan.prompt='How much of the same product could each reactant supply?';
      plan.equation='H₂ + O₂ → H₂O';
      // The science generator always picks the same limiting species. Use
      // a different reaction for the reference, with the same mole ratios.
      sample.problem='Mix '+a+' mol Na with '+b+' mol Cl₂ to form NaCl. Which reactant limits the yield and how many moles of NaCl can form?';
      sample.equation='2 Na + Cl₂ → 2 NaCl';
      sample.steps.push({title:'Balance the equation',hint:'Count the atoms of each element on both sides.',math:sample.equation});
      const fromSecond=2*b,limit=Number(a)<fromSecond?'Na':'Cl₂',yieldAmount=Math.min(a,fromSecond)+' mol NaCl';
      const hint='Use coefficients from the balanced equation to convert reactant moles to product moles.';
      add('Predict product from the first reactant',hint,factor('Possible yield','mol H₂','mol H₂O'),
        line(a+' mol Na','2 mol NaCl','2 mol Na',a+' mol NaCl','mol Na'));
      add('Predict product from the second reactant',hint,factor('Possible yield','mol O₂','mol H₂O'),
        line(b+' mol Cl₂','2 mol NaCl','1 mol Cl₂',fromSecond+' mol NaCl','mol Cl₂'));
      add('Identify the limiting reactant','Which reactant supports less product?',text('Limiting reactant'),
        limit+' supports the smaller yield.');
      add('Report the theoretical yield','Use the smaller of the two possible product amounts.',
        {label:'Maximum yield',end:'mol H₂O'},'Minimum of '+a+' and '+fromSecond+' = '+yieldAmount);
      sample.answer=limit+' limits the yield to '+yieldAmount+'.';
      break;
    }
    case 'net-ionic-equations':{
      plan.prompt='Which ions form a solid, and which ions stay dissolved?';
      sample.problem='Mix aqueous CaCl₂ containing '+a+' mmol Ca²⁺ with aqueous Na₂CO₃ containing '+b+' mmol CO₃²⁻. Write the net ionic equation and find the amount of solid.';
      add('Write the net ionic equation','Split dissolved salts into ions. Cancel unchanged ions and check both atoms and total charge.',
        text('Net ionic equation'),'Na⁺ and Cl⁻ stay dissolved. Ca²⁺(aq) + CO₃²⁻(aq) → CaCO₃(s)');
      const hint='Use the coefficients in your net ionic equation to predict the amount of solid.';
      add('Start with the positive ion',hint,factor('Possible precipitate','mmol Ag⁺','mmol solid'),
        line(a+' mmol Ca²⁺','1 mmol CaCO₃','1 mmol Ca²⁺',a+' mmol CaCO₃','mmol Ca²⁺'));
      add('Start with the negative ion',hint,factor('Possible precipitate','mmol Cl⁻','mmol solid'),
        line(b+' mmol CO₃²⁻','1 mmol CaCO₃','1 mmol CO₃²⁻',b+' mmol CaCO₃','mmol CO₃²⁻'));
      sample.answer=Math.min(a,b)+' mmol CaCO₃';
      add('Compare possible yields','Choose the amount that both ions can support.',
        {label:'Precipitate',end:'mmol'},'Minimum of '+a+' and '+b+' = '+sample.answer);
      break;
    }
    case 'thermochemistry':{
      plan.prompt='What sign should the heat have for the sample?';
      const change=(c-b).toFixed(1)+' °C',heat=show(a*d*(c-b))+' J';
      add('Find the temperature change','Subtract the initial reading from the final reading.',
        arithmetic('Temperature change','°C',['−'],['Final','°C'],['Initial','°C']),
        c+' °C − '+b+' °C = '+change);
      add('Calculate the heat transferred','Multiply mass, specific heat and temperature change.',
        arithmetic('Heat','J',['×','×'],['Mass','g'],['Specific heat','J/(g·°C)'],['Temperature change','°C']),
        a+' g × '+d+' J/(g·°C) × '+change+' = '+heat);
      add('Report kilojoules','Cancel joules with the conversion factor.',
        factor('Energy','J','kJ'),line(heat,'1 kJ','1000 J',sample.answer,'J'));
      break;
    }
    case 'electronics':{
      plan.prompt='Use the wavelength in meters to find the energy of a single photon.';
      const meters=show(a/100)+' × 10⁻⁷ m';
      add('Convert the wavelength','Use the nanometer prefix to express the wavelength in meters.',
        factor('Wavelength','nm','m'),line(a+' nm','1 m','10⁹ nm',meters,'nm'));
      add('Find the product hc','Multiply Planck’s constant by the speed of light. Keep the powers of ten.',
        arithmetic('Product','J·m',['×'],['Planck’s constant','J·s'],['Speed of light','m/s']),
        '6.62607015 × 10⁻³⁴ J·s × 2.99792458 × 10⁸ m/s ≈ 1.98644586 × 10⁻²⁵ J·m');
      add('Find the photon energy','Divide hc by the wavelength and use the power of ten requested in the question.',
        arithmetic('Energy','J',['÷'],['Product hc','J·m'],['Wavelength','m']),
        line('1.98644586 × 10⁻²⁵ J·m','1',meters,sample.answer,'m'));
      break;
    }
    case 'bonding':{
      plan.prompt='Which counts describe the central atom?';
      const ammonia=problem.includes('NH₃');
      add('Count electron groups','Count each bonded region once and include each lone pair on the central atom.',
        arithmetic('Electron groups','groups',['+'],['Bonding regions','groups'],['Lone pairs','groups']),
        (ammonia?'3 bonding regions + 1 lone pair':'2 bonding regions + 2 lone pairs')+' = 4 groups');
      add('Name the molecular shape','Use the group count for the electron arrangement. Look at the bonded atoms to name the molecular geometry.',
        text('Molecular geometry'),'The electron groups are tetrahedral. The '+(ammonia?'three':'two')+' bonded atoms give a '+sample.answer.toLowerCase()+' shape.');
      break;
    }
    case 'orbitals':{
      plan.prompt='Which electron counts determine the bond order?';
      add('Find the net bonding electrons','Subtract the antibonding occupancy from the bonding occupancy.',
        arithmetic('Net occupancy','electrons',['−'],['Bonding','electrons'],['Antibonding','electrons']),
        c+' − '+d+' = '+(c-d)+' electrons');
      add('Find the bond order','Divide the net occupancy by the number of electrons in a pair.',
        arithmetic('Bond order','unitless',['÷'],['Net occupancy','electrons'],['One pair','electrons']),
        (c-d)+' ÷ 2 = '+sample.answer);
      break;
    }
    case 'gases':
    case 'dilution':{
      const gas=topic(item)==='gases';
      const unit=gas?'atm':'mol/L',volume=gas?'L':'mL',name=gas?'pressure':'concentration';
      const value=(gas?a:b)+' '+unit,initial=(gas?b:a)+' '+volume,final=c+' '+volume;
      plan.prompt=gas?'Which gas properties stay constant during expansion?':'Which quantity stays constant when solvent is added?';
      add('Find the final '+name,'Multiply the initial '+name+' by the initial volume and divide by the final total volume. Use matching volume units.',
        arithmetic('Final '+name,unit,['×','÷'],['Initial '+name,unit],['Initial volume',volume],['Final volume',volume]),
        line(initial,value,final,sample.answer,volume));
      break;
    }
    case 'moles-vaporized':{
      plan.prompt='Which energy inputs contribute to the phase change?';
      const total=(Number(a)+Number(b)).toFixed(1)+' kJ';
      add('Add the energy inputs','Combine the amounts in the same unit.',
        arithmetic('Total energy','kJ',['+'],['First input','kJ'],['Second input','kJ']),
        a+' kJ + '+b+' kJ = '+total);
      add('Find the amount vaporized','Use the enthalpy of vaporization to cancel kilojoules.',
        factor('Vaporized amount','kJ','mol'),line(total,'1 mol',c+' kJ',sample.answer,'kJ'));
      break;
    }
    case 'heat-required':
      plan.prompt='Which property connects moles of liquid to the heat of vaporization?';
      add('Find the heat required','Use the molar enthalpy of vaporization at the boiling temperature.',
        factor('Energy','mol','kJ'),line(a+' mol',b+' kJ','1 mol',sample.answer,'mol'));
      break;
    default:return null;
  }
  return plan;
}

export async function generatedPlan(id){
  const match=typeof id==='string'&&/^(science-practice|exam)-(\d{6})$/.exec(id);
  if(!match)return null;
  const position=Number(match[2]);
  if(match[1]==='exam'){
    if(position<340000||position>=500000)return null;
    const {examQuestion,parallelExamExample}=await import('./exam-bank.mjs');
    const item=examQuestion(position,{includeFollowups:false});
    for(let turn=0;turn<16;turn++){
      const plan=coursePlan(item,parallelExamExample(item,turn));
      if(plan)return plan;
    }
  }else{
    // Practice IDs count from one. Preserve the family without using the
    // +631 offset reserved by the tutor for “Try different numbers”.
    const index=position-1;
    if(index<300000||index>=500000)return null;
    const {sciencePractice}=await import('./science-course-practice.mjs');
    const item=sciencePractice(index);
    const {start,count}=sciencePractice(index,{raw:true}).family;
    for(let trial=0;trial<16;trial++){
      const neighbor=start+(index-start+1561+379*trial)%count;
      const plan=coursePlan(item,sciencePractice(neighbor,{verify:true}));
      if(plan)return plan;
    }
  }
  return null;
}
