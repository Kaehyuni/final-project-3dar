// The additional tutor stores 20,000 consecutive variants per topic.
// Match the variable measurements only. Constants such as the two energy
// factors on the label and the stated molar masses stay fixed across variants.
const numbers=question=>question.match(/\d+(?:\.\d+)?/g)??[];
function measurements(item){
  const n=numbers(item.question).map(Number);
  switch(item.topic){
    case 'mass-percent-added-solute':
    case 'two-molarities':
    case 'thermal-mix-equilibrium':return [n[0],n[2]];
    case 'acid-hydronium-ph':return [n[0],n[2],n[3]];
    case 'rigid-gas-heating':return n.slice(1,3);
    case 'isotope-abundance-inverse':return n;
    default:return n.slice(0,2);
  }
}

const factor=(label,start,end)=>({label,start,top:end,bottom:start,end});
const calc=(label,end,op,...terms)=>({
  label,end,operators:[...op],operands:terms.map(([label,unit])=>({label,unit}))
});
const sum=(label,unit,a,b)=>calc(label,unit,'+',[a,unit],[b,unit]);
const difference=(label,unit,a,b)=>calc(label,unit,'−',[a,unit],[b,unit]);
const line=(value,top,bottom,result,cancel)=>({lines:[[value,top,bottom,result,cancel]]});
const show=n=>String(Number(n.toPrecision(10)));

// Student steps receive static labels, units and hints. Only the example
// supplies values to the arithmetic below.
function worksheet(question,sample){
  const steps=[],example={problem:sample.question,answer:sample.answer,steps:[]};
  const [a,b,c,d]=numbers(sample.question);
  function add(title,hint,row,work){
    steps.push({title,hint,rows:[row]});
    example.steps.push({title,hint,...(typeof work==='string'?{math:work}:work)});
  }
  switch(sample.topic){
    case 'fahrenheit-interval':{
      const change=show(b-a)+' °F';
      add('Find the Fahrenheit change','Subtract the initial reading from the final reading.',
        difference('Temperature change','°F','Final','Initial'),b+' °F − '+a+' °F = '+change);
      add('Scale the temperature change','For a difference, the zero-point offset cancels. Use the ratio of Celsius to Fahrenheit degrees.',
        factor('Change','°F','°C'),line(change,'5 °C','9 °F',sample.answer,'°F'));
      break;
    }
    case 'trace-mass-ppm':{
      const mass=show(b/1000)+' mg';
      add('Convert the trace mass','Arrange the metric factor to cancel micrograms.',
        factor('Trace mass','µg','mg'),line(b+' µg','1 mg','1000 µg',mass,'µg'));
      add('Find the concentration','Divide milligrams of compound by kilograms of total sample. The result in mg/kg is the ppm by mass.',
        calc('Concentration','ppm','÷',['Compound','mg'],['Total sample','kg']),mass+' ÷ '+a+' kg ≈ '+sample.answer);
      break;
    }
    case 'magnesium-hydroxide-count':{
      const total=(Number(a)+Number(b))+' formula units';
      add('Count oxygen in one formula unit','Apply the outside subscript to each element inside the parentheses.',
        {label:'Oxygen atoms per formula unit',end:'O atoms'},'Mg(OH)₂ has 1 O atom per OH group × 2 groups = 2 O atoms.');
      add('Combine the diagrams','Add the two formula-unit counts.',
        sum('Total count','formula units','First diagram','Second diagram'),a+' + '+b+' = '+total);
      add('Count the oxygen atoms','Multiply by the oxygen count from one formula unit.',
        factor('Oxygen count','formula units','O atoms'),line(total,'2 O atoms','1 formula unit',sample.answer,''));
      break;
    }
    case 'percent-yield-backsolve':{
      const fraction=show(b/100);
      add('Express yield as a fraction','Divide the reported percentage by the percentage for a full yield.',
        calc('Yield fraction','unitless','÷',['Reported yield','%'],['Full yield','%']),b+'% ÷ 100% = '+fraction);
      add('Recover the theoretical mass','The isolated mass is a fraction of the predicted mass. Divide by that fraction.',
        calc('Theoretical mass','g','÷',['Isolated mass','g'],['Yield fraction','unitless']),a+' g ÷ '+fraction+' ≈ '+sample.answer);
      break;
    }
    case 'mass-percent-added-solute':{
      const initial=a*b/100,solute=show(initial+Number(c)),total=show(Number(a)+Number(c));
      add('Find the initial solute mass','Multiply the original solution mass by the initial percent expressed as a decimal.',
        calc('Initial solute','g','×',['Solution mass','g'],['Mass fraction','unitless']),
        a+' g × '+show(b/100)+' = '+show(initial)+' g');
      add('Update the solute mass','Include the newly dissolved material.',
        sum('Final solute','g','Initial solute','Added solute'),show(initial)+' g + '+c+' g = '+solute+' g');
      add('Update the solution mass','The added mass also increases the total solution mass.',
        sum('Final solution','g','Initial solution','Added solute'),a+' g + '+c+' g = '+total+' g');
      add('Calculate the new percentage','Divide the final solute mass by the final solution mass and scale to percent.',
        calc('Mass percent','%','÷×',['Solute','g'],['Solution','g'],['Percent scale','unitless']),
        '('+solute+' g ÷ '+total+' g) × 100 ≈ '+sample.answer);
      break;
    }
    case 'two-molarities':{
      const total=show((Number(a)+Number(c))/1000),moles=show((a*b+c*d)/1000);
      for(const [name,volume,concentration] of [['First',a,b],['Second',c,d]]){
        const liters=show(volume/1000)+' L';
        add(name+' volume','Convert milliliters to liters before using this solution’s molarity.',
          factor('Volume','mL','L'),line(volume+' mL','1 L','1000 mL',liters,'mL'));
        add(name+' amount','Use the concentration of this portion to find the amount of NaCl.',
          factor('Solute','L','mol'),line(liters,concentration+' mol','1 L',show(volume*concentration/1000)+' mol','L'));
      }
      add('Add the solute amounts','Keep both amounts in moles.',
        sum('Total NaCl','mol','First','Second'),show(a*b/1000)+' mol + '+show(c*d/1000)+' mol = '+moles+' mol');
      add('Add the solution volumes','Use the two volumes in liters.',
        sum('Total volume','L','First','Second'),show(a/1000)+' L + '+show(c/1000)+' L = '+total+' L');
      add('Find the final molarity','Divide the total amount of NaCl by the combined volume.',
        calc('Molarity','mol/L','÷',['Total amount','mol'],['Total volume','L']),moles+' mol ÷ '+total+' L ≈ '+sample.answer);
      break;
    }
    case 'acid-hydronium-ph':{
      const concentration=show(a*d*10**(-c));
      add('Correct the hydronium concentration','Apply the correction multiplier to the entire concentration, including the power of ten.',
        calc('Corrected concentration','mol/L','×',['Initial concentration','mol/L'],['Multiplier','unitless']),
        '('+a+' × 10^−'+c+' mol/L) × '+d+' = '+concentration+' mol/L');
      add('Take the negative common logarithm','Use the corrected concentration in mol/L relative to one mol/L. Change the sign of its base-ten logarithm.',
        {label:'Corrected pH',end:'unitless'},'−log₁₀('+concentration+') ≈ '+sample.answer.replace(/^pH /,''));
      break;
    }
    case 'label-energy':{
      for(const [name,mass,rate] of [['Carbohydrate',a,c],['Fat',b,d]]){
        add(name+' energy','Use the energy factor for this nutrient to cancel grams.',
          factor(name,'g','kcal'),line(mass+' g',rate+' kcal','1 g',show(mass*rate)+' kcal','g'));
      }
      add('Total the energy per serving','Both contributions refer to the same serving.',
        sum('Serving energy','kcal','Carbohydrate','Fat'),show(a*c)+' kcal + '+show(b*d)+' kcal = '+sample.answer);
      break;
    }
    case 'ideal-particle-concentration':{
      add('Count particles from NaCl','Use the number of independently dissolved ions per formula unit after complete dissociation.',
        factor('Salt contribution','mmol/L','mOsm/L'),line(a+' mmol/L','2 mOsm/L','1 mmol/L',show(2*a)+' mOsm/L','mmol/L'));
      add('Count particles from glucose','Glucose stays molecular in this model.',
        factor('Glucose contribution','mmol/L','mOsm/L'),line(b+' mmol/L','1 mOsm/L','1 mmol/L',b+' mOsm/L','mmol/L'));
      add('Find the total osmolarity','Add the two particle concentrations.',
        sum('Osmolarity','mOsm/L','Salt contribution','Glucose contribution'),show(2*a)+' mOsm/L + '+b+' mOsm/L = '+sample.answer);
      break;
    }
    case 'elemental-mass-from-salt':{
      const salt=show(Number(a)+Number(b))+' g KCl';
      add('Combine the salt samples','Add the masses of the same compound.',
        sum('Total salt','g KCl','First sample','Second sample'),a+' g KCl + '+b+' g KCl = '+salt);
      add('Find the mass of potassium','Use the molar masses of K and KCl to form the potassium mass fraction.',
        factor('Potassium mass','g KCl','g K'),line(salt,c+' g K',d+' g KCl',sample.answer,'g KCl'));
      break;
    }
    case 'rigid-gas-heating':{
      const kelvin=t=>show(Number(t)+273.15)+' K';
      for(const [name,t] of [['Initial',b],['Final',c]]){
        add(name+' temperature','Add the Celsius-to-kelvin offset to get an absolute temperature.',
          calc(name+' temperature','K','+',['Celsius temperature','°C'],['Scale offset','unitless']),
          t+' + 273.15 = '+kelvin(t));
      }
      add('Find the new pressure','With volume and amount fixed, scale pressure by final over initial kelvin temperature.',
        calc('Final pressure','atm','×÷',['Initial pressure','atm'],['Final temperature','K'],['Initial temperature','K']),
        a+' atm × '+kelvin(c)+' ÷ '+kelvin(b)+' ≈ '+sample.answer);
      break;
    }
    case 'thermal-mix-equilibrium':{
      const total=Number(a)+Number(c),weighted=a*b+c*d;
      for(const [name,mass,temperature] of [['Cool',a,b],['Warm',c,d]]){
        add(name+' portion','Both portions have the same specific heat. Weight this temperature by the corresponding mass.',
          calc(name+' contribution','g·°C','×',['Mass','g'],['Temperature','°C']),
          mass+' g × '+temperature+' °C = '+show(mass*temperature)+' g·°C');
      }
      add('Combine the contributions','Add the two mass-weighted temperatures.',
        sum('Weighted sum','g·°C','Cool portion','Warm portion'),show(a*b)+' g·°C + '+show(c*d)+' g·°C = '+weighted+' g·°C');
      add('Find total mass','Include both portions of water.',
        sum('Total water','g','Cool water','Warm water'),a+' g + '+c+' g = '+total+' g');
      add('Find the equilibrium temperature','Divide the weighted sum by total mass. Check that the result lies between the initial temperatures.',
        calc('Final temperature','°C','÷',['Weighted sum','g·°C'],['Total water','g']),weighted+' g·°C ÷ '+total+' g ≈ '+sample.answer);
      break;
    }
    case 'photoelectric-electron-energy':{
      const photon=show(c/a)+' eV';
      add('Find the photon energy','Divide the supplied product of Planck’s constant and light speed by wavelength.',
        calc('Photon energy','eV','÷',['Product hc','eV·nm'],['Wavelength','nm']),c+' eV·nm ÷ '+a+' nm ≈ '+photon);
      add('Allow for the work function','Subtract the energy required to release the electron.',
        difference('Maximum kinetic energy','eV','Photon energy','Work function'),photon+' − '+b+' eV ≈ '+sample.answer);
      break;
    }
    case 'gas-mixture-components':{
      const total=Number(a)+Number(b),fraction=show(a/total);
      add('Sum the gas amounts','Count the moles of both gases.',
        sum('Total amount','mol','Helium','Nitrogen'),a+' mol + '+b+' mol = '+show(total)+' mol');
      add('Find the helium mole fraction','Divide helium moles by total moles.',
        calc('Helium fraction','unitless','÷',['Helium','mol'],['Total','mol']),a+' mol ÷ '+show(total)+' mol ≈ '+fraction);
      add('Find helium’s partial pressure','Multiply the total pressure by the helium mole fraction.',
        calc('Partial pressure','atm','×',['Total pressure','atm'],['Mole fraction','unitless']),c+' atm × '+fraction+' ≈ '+sample.answer);
      break;
    }
    case 'isotope-abundance-inverse':{
      const gap=show(b-c),span=show(b-a);
      add('Measure the gap from the heavier isotope','Subtract the sample mean from the heavier mass.',
        difference('Gap to mean','u','Heavier isotope','Mean'),b+' u − '+c+' u = '+gap+' u');
      add('Find the isotope mass range','Subtract the lighter mass from the heavier mass.',
        difference('Full range','u','Heavier isotope','Lighter isotope'),b+' u − '+a+' u = '+span+' u');
      add('Find the lighter isotope percentage','Divide the gap to the mean by the full range and scale to percent.',
        calc('Lighter isotope','%','÷×',['Gap to mean','u'],['Full range','u'],['Percent scale','unitless']),
        '('+gap+' u ÷ '+span+' u) × 100 = '+sample.answer);
      break;
    }
    default:return null;
  }
  return {question,prompt:'Fill in the worksheet for your question. Use the separate example to check your method.',steps,example};
}

export async function extraPlan(id,provider){
  if(typeof id!=='string'||!/^tutor-extra-\d{6}$/.test(id))return null;
  const index=Number(id.slice(12))-1;
  if(index<200000||index>=500000)return null;
  const {additionalTutorScenario}=provider||await import('./additional-tutor-bank.mjs');
  const item=additionalTutorScenario(index);
  if(!item||item.id!==id||!/^CHEM (?:1405|1406|1411)$/.test(item.course))return null;
  const givens=measurements(item);
  const start=index-index%20000;
  for(let trial=0;trial<16;trial++){
    // Leave the tutor's "another" variant (+1117) available for practice.
    const neighbor=start+(index-start+1537+821*trial)%20000;
    const sample=additionalTutorScenario(neighbor);
    if(!sample||sample.topic!==item.topic||sample.course!==item.course||sample.id===item.id||
      !sample.answer||sample.answer===item.answer||!Number.isFinite(sample.value))continue;
    const values=measurements(sample);
    if(values.length!==givens.length||!values.length||values.some(x=>givens.includes(x)))continue;
    return worksheet(item.question,sample);
  }
  return null;
}
