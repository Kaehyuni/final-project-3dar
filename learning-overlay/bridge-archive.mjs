// Archive titles identify a family only after the existing archive router
// has matched an opener. Some vocabulary questions share a calculation title.
const show=n=>String(Number(n.toPrecision(6))).replace(/e\+?(-?\d+)$/,' × 10^$1').replace(/^-/, '−');
const display=(n,u)=>show(n)+(u==='unitless'?'':' '+u);
function practice(question,generate){
  const seen=new Set([...question.matchAll(/\d+(?:\.\d+)?/g)].map(m=>Number(m[0])));
  for(let i=0;;i++){
    const values=generate(i);
    if(values.every(n=>!seen.has(Number(n.toPrecision(9)))))return values;
  }
}

// A paired opener needs separate inputs for each trial, but just one fresh
// worked example. Never copy numerical work from the archived tutor reply.
function pairRows(plan){
  const steps=plan.steps.map(({title,hint,rows,...rest})=>({
    title,hint,rows:['A','B'].flatMap(letter=>(rows||[rest]).map(row=>({
      ...row,label:'Example '+letter+(row.label?' · '+row.label:'')
    })))
  }));
  return {...plan,steps,prompt:plan.prompt+' Work through A and B separately.'};
}

function worksheet(question){
  const steps=[],work=[];
  function add(title,hint,row,math){
    steps.push({title,hint,rows:[row]});
    work.push({title,hint,...(Array.isArray(math)?{lines:[math]}:{math})});
  }
  function calculate(title,hint,terms,operators,end){
    const operands=terms.map(([label,unit])=>({label,unit}));
    const result=terms.map(term=>term[2]).reduce((a,b,i)=>{
      const op=operators[i-1];
      return op==='×'?a*b:op==='÷'?a/b:op==='+'?a+b:a-b;
    });
    const math=terms.map(([,unit,n],i)=>{
      const value=display(n,unit);
      return (i?operators[i-1]+' ':'')+(i&&n<0?'('+value+')':value);
    }).join(' ')+' = '+display(result,end);
    add(title,hint,{operands,operators,end},math);
    return result;
  }
  function factor(title,hint,start,end,n,a,b,from=start,to=end){
    const result=n*a/b;
    add(title,hint,{start,top:end,bottom:start,end},[display(n,from),display(a,to),display(b,from),display(result,to),from]);
    return result;
  }
  function finish(prompt,problem,answer){
    const plan={prompt,steps,example:{problem,steps:work,answer}};
    return /\bExample B:/i.test(question)?pairRows(plan):plan;
  }
  return {calculate,factor,finish};
}

// In the comparison questions each group supplies a numerator and its own
// denominator. Leave the interpretation of the two ratios to the learner.
const comparisons=new Map([
  ['mass concentration and units',['Dye mass','mg','Solution volume','mL','mg/mL','dye mass concentration']],
  ['isotope abundance',['Selected isotope','atoms','All isotopes','atoms','unitless','isotope fraction']],
  ['ionic formulas in mixtures',['Selected compound','formula units','Total','formula units','unitless','formula-unit fraction']],
  ['reaction yield',['Product recovered','g','Product predicted','g','unitless','fractional yield']],
  ['solute and solution volume',['Solute amount','mmol','Solution volume','mL','mmol/mL','molarity']],
  ['gas mixtures and partial pressure',['Selected gas','mmol','All gases','mmol','unitless','mole fraction']]
]);
function compare(question,config){
  const [numerator,a,denominator,b,unit,name]=config;
  const [n1,d1,n2,d2]=practice(question,i=>[2*(5+i),5*(5+i),3*(8+i),5*(8+i)]);
  const {calculate,finish}=worksheet(question);
  function ratio(group,n,d){
    return calculate('Find the '+name+' for '+group,
      'Divide '+numerator.toLowerCase()+' by '+denominator.toLowerCase()+' for this group.'+
      (unit==='mmol/mL'?' A millimole per milliliter equals a mole per liter.':''),
      [[numerator,a,n],[denominator,b,d]],['÷'],unit);
  }
  const first=ratio('A',n1,d1),last=ratio('B',n2,d2);
  return finish('Compare the two ratios. Which group has the larger '+name+'?',
    'Compare '+name+'. For A, '+numerator.toLowerCase()+' = '+display(n1,a)+' and '+denominator.toLowerCase()+' = '+display(d1,b)+
    '. For B, the corresponding measurements are '+display(n2,a)+' and '+display(d2,b)+'.',
    display(last,unit)+' > '+display(first,unit)+'. Group B has the larger '+name+'.');
}

function template(title,q,setupFor){
  const {calculate,factor,finish}=worksheet(q);
  if(comparisons.has(title)&&/\bA recorded\b.*\bB recorded\b/is.test(q))return compare(q,comparisons.get(title));
  const fresh=build=>practice(q,build);
  switch(title){
    case 'precision and percent error':{
      if(!/check mass.*balance readings/is.test(q))return null;
      const [a,b,c,reference]=fresh(i=>[9.7+i,9.8+i,9.9+i,10+i]);
      const total=calculate('Add the readings','Separate the check mass from the repeated measurements.',
        [['First reading','g',a],['Second reading','g',b],['Third reading','g',c]],['+','+'],'g');
      const mean=calculate('Find the mean','Divide the sum by the number of readings.',
        [['Sum','g',total],['Number of readings','unitless',3]],['÷'],'g');
      const difference=calculate('Find the absolute error','Compare the mean and the check mass. Subtract the smaller from the larger.',
        [['Larger mass','g',reference],['Smaller mass','g',mean]],['−'],'g');
      const percent=calculate('Find percent error','Use the check mass as the reference. Multiply the fraction by a hundred.',
        [['Absolute error','g',difference],['Reference mass','g',reference],['Percent scale','%',100]],['÷','×'],'%');
      return finish('Precision describes agreement among readings. Accuracy describes agreement with the reference.',
        'A check mass of '+reference+' g gives readings of '+[a,b,c].map(show).join(', ')+' g. Find the percent error.',
        show(percent)+'% error. Decide whether this meets the required tolerance.');
    }
    case 'density and tare mass':{
      const [empty,filled,volume]=fresh(i=>[23.6+i,38.6+2*i,12.5+i]);
      const mass=calculate('Remove the container mass','Subtract the empty container from the filled container.',
        [['Filled container','g',filled],['Empty container','g',empty]],['−'],'g');
      const density=calculate('Find the liquid density','Use the mass and volume of just the liquid.',
        [['Liquid mass','g',mass],['Liquid volume','mL',volume]],['÷'],'g/mL');
      return finish('Which part of the measured mass belongs to the liquid?',
        'A vial weighs '+empty+' g empty and '+filled+' g with '+volume+' mL of liquid. Find the liquid density.',display(density,'g/mL'));
    }
    case 'photon frequency and energy':{
      if(!/wavelength.*nm/is.test(q))return null;
      const [nm]=fresh(i=>[835+i]);
      const wavelength=factor('Convert the wavelength','Match the length unit used in the speed of light.','nm','m',nm,1,1e9);
      const frequency=calculate('Find the frequency','From c = λν, divide the speed of light by the wavelength in meters.',
        [['Speed of light','m/s',2.998e8],['Wavelength','m',wavelength]],['÷'],'Hz');
      return finish('Frequency and wavelength vary inversely for light in a vacuum.',
        'Find the frequency of light with a vacuum wavelength of '+nm+' nm.',display(frequency,'Hz'));
    }
    case 'protons, neutrons, and electrons':{
      const electrons=calculate('Find electrons in one ion','Subtract the signed ionic charge from the atomic number. The number of copies in the model does not affect an individual ion.',
        [['Atomic number','unitless',16],['Signed charge','unitless',-2]],['−'],'electrons');
      return finish('Use the atomic number to count protons, then account for the charge.',
        'A sulfide ion has atomic number 16 and charge −2. How many electrons does it have?',display(electrons,'electrons'));
    }
    case 'formula units and compound names':{
      const [positive,negative]=fresh(i=>[13+i,26+2*i]);
      for(const [ion,count] of [['cation',positive],['anion',negative]]){
        calculate('Reduce the '+ion+' count','Divide both ion counts by their greatest common factor. The reduced count gives the subscript.',
          [['Number of '+ion+'s','ions',count],['Common factor','ions',positive]],['÷'],'unitless');
      }
      return finish('Check that the reduced ratio gives zero net charge. Write the cation first and keep each polyatomic ion together. Then name the compound.',
        'A model has '+positive+' barium ions with charge +2 and '+negative+' fluoride ions with charge −1. Find the simplest formula and name.',
        'BaF₂, barium fluoride. Two fluoride ions balance one barium ion.');
    }
    case 'direct molecular formula from percentages':{
      if(!/%.*g\s*\/\s*mol/is.test(q))return null;
      for(const [element,fraction,weight] of [['C',.5453,12.011],['H',.0915,1.008],['O',.3632,15.999]]){
        calculate('Find the '+element+' subscript','Write the percentage as a decimal. Multiply by the compound’s molar mass and divide by the element’s atomic molar mass.',
          [['Mass fraction','unitless',fraction],['Compound','g/mol',88.11],[element,'g/mol',weight]],['×','÷'],'unitless');
      }
      return finish('Work with one mole of compound. Values close to whole numbers give the atom counts.',
        'A compound is 54.53% C, 9.15% H and 36.32% O by mass. Its molar mass is 88.11 g/mol. Find its molecular formula.',
        'C₄H₈O₂ from the rounded atom counts.');
    }
    case 'reaction stoichiometry and percent yield':{
      const [amount]=fresh(i=>[1.75+i]);
      const result=factor('Use the balanced mole ratio','Put the starting reactant below the fraction bar and the desired product above. Use the coefficients as mole amounts.',
        'mol NaHCO₃','mol Na₂CO₃',amount,2,1,'mol O₂','mol H₂O');
      return finish('Start from the amount available and find moles of the named product at complete conversion.',
        'Given 2 H₂ + O₂ → 2 H₂O, how many moles of water correspond to '+show(amount)+' mol O₂?',display(result,'mol H₂O'));
    }
    case 'molarity and dilution':{
      const [ml,M]=fresh(i=>[127+i,.284+i*.01]);
      const liters=factor('Convert the solution volume','Molarity uses liters of the full solution.','mL','L',ml,1,1000);
      const mol=factor('Find moles dissolved','Use the concentration as moles per liter.','L','mol',liters,M,1);
      return finish('Start with the solution volume and cancel the volume unit.',
        'How many moles of KCl are present in '+ml+' mL of '+show(M)+' M KCl?',display(mol,'mol KCl'));
    }
    case 'Solution stoichiometry and neutralization':{
      if(!/HCl.*NaOH.*equivalence/is.test(q))return null;
      const problem=q.split('?')[0].replace(/sample of/i,'of').split('. Can')[0];
      return setupFor('Titration. '+problem+'. Find the molarity of HCl.');
    }
    case 'calorimetry signs and energy balance':{
      const plan=setupFor(q.replace(/^.*?\bExample A:\s*/is,''));
      return plan?.steps&&/Example B:/i.test(q)?pairRows(plan):plan;
    }
    case 'Boyle’s law and combined gas reasoning':
    case 'Charles’s law and temperature ratios':{
      const boyle=title.startsWith('Boyle');
      if(!/\d\s*L\b/i.test(q))return null;
      const [start,a,b]=fresh(i=>boyle?[1.35+.1*i,8.4+i,5.6+i]:[5.2+i,358+i,287+i]);
      const unit=boyle?'L':'K',end=boyle?'atm':'L';
      const target=boyle?'pressure':'volume',adjust=boyle?'volume':'temperature';
      const result=calculate('Find the final '+target,boyle?'At constant temperature, pressure varies inversely with volume.':'At constant pressure, volume varies directly with absolute temperature.',
        [['Initial '+target,end,start],[boyle?'Initial volume':'Final temperature',unit,boyle?a:b],[boyle?'Final volume':'Initial temperature',unit,boyle?b:a]],['×','÷'],end);
      return finish('Compare the two states while keeping the amount of gas fixed.',
        'The initial '+target+' is '+show(start)+' '+end+'. The '+adjust+' changes from '+display(a,unit)+' to '+display(b,unit)+
        ' at constant '+(boyle?'temperature':'pressure')+'. Find the final '+target+'.',display(result,end));
    }
    case 'Graham’s law and effusion time':{
      const [ref,unknown]=fresh(i=>[14.5+i,29+2*i]);
      const ratio=calculate('Compare times','For equal amounts, the slower gas takes longer. Use the unknown time on top to find unknown molar mass.',
        [['Unknown time','s',unknown],['Reference time','s',ref]],['÷'],'unitless');
      const mass=calculate('Find the unknown molar mass','Multiply the reference gas’s molecular molar mass by the square of the time ratio.',
        [['Reference molar mass','g/mol',4],['Time ratio','unitless',ratio],['Time ratio','unitless',ratio]],['×','×'],'g/mol');
      return finish('Graham’s law compares rates. For equal amounts, rates are inversely proportional to elapsed time.',
        'Under identical conditions equal amounts of helium and an unknown gas take '+ref+' s and '+unknown+' s to effuse. Use 4.00 g/mol for helium.',display(mass,'g/mol'));
    }
    default:return null;
  }
}

export async function archivePlan(learning,setupFor){
  if(learning?.intent!=='archived-chat'||learning.course!=='CHEM 1411'||learning.archiveTurn!==0||
    !/^CHEM1411-\d+$/.test(learning.archiveCase))return null;
  const question=learning.exampleQuestion||learning.question;
  if(typeof question!=='string'||!/\d/.test(question)||question.length>2000)return null;
  const plan=template(learning.title,question,setupFor);
  return plan?.example&&plan.steps?.length?{...plan,question}:null;
}
