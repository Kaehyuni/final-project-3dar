import {problemSource} from './bridge-problem-text.mjs';
import {unitRatio} from './bridge-quantities.mjs';
import {numericEntry,resultMatch} from './bridge-factor-check.mjs';

// Keep the printed digits. Converting a measurement to Number would turn
// 0.0300 into 0.03, losing the very information the learner is asking about.
const sf=/\b(?:sig\.?[ -]*figs?|significant (?:figures?|digits?)|s\.?f)\b/i;
const dp=/\b(?:decimal (?:place|point|digit)s?|decimals|d\.?p|digits? after the (?:decimal )?point)\b/i;
const rounding=/\b(?:round(?:ing|ed)|round (?:it|this|that|the|my|to|up|down|at|[\d.])|nearest (?:tenth|hundredth|thousandth)|(?:leading|trailing|captive) zeroe?s?|zeroe?s? (?:count|significant))\b|\bround[?!.]*$/i;
const countWords=['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
const directive=/\b(?:to|use|with|at|in|keep|show|report|give)\s+(?:exactly\s+)?(\d{1,2}|zero|one|two|three|four|five|six|seven|eight|nine|ten)\s+(decimal places?|decimals|dp|sig\.?[ -]*figs?|significant (?:figures?|digits?)|sf)\b/gi;
const sfCount=n=>n+' significant figure'+(n===1?'':'s');
const dpCount=n=>n+' decimal place'+(n===1?'':'s');
const places=['ones','tenths','hundredths','thousandths','ten-thousandths'];

function targetFor(source){
  if(/\b(?:don['’]t|do not|never|avoid) (?:round|use|keep|report|give|show)\b/i.test(source))return null;
  const targets=[...source.matchAll(directive)].map(([,howMany,unit])=>{
    const count=Number.isNaN(+howMany)?countWords.indexOf(howMany.toLowerCase()):+howMany;
    return {count,decimal:dp.test(unit)};
  });
  for(const [,place] of source.matchAll(/\bnearest (whole number|tenth|hundredth|thousandth)\b/gi)){
    targets.push({count:['whole number','tenth','hundredth','thousandth'].indexOf(place.toLowerCase()),decimal:true});
  }
  const [first]=targets;
  if(!first||(!first.decimal&&!first.count)||targets.some(t=>t.count!==first.count||t.decimal!==first.decimal))return null;
  return first;
}

function direction({count,decimal}){
  if(!decimal)return 'Report '+sfCount(count)+'. Start at the first nonzero digit and check the next digit before rounding.';
  if(!count)return 'Report a whole number. Check the tenths digit before rounding.';
  return 'Report '+dpCount(count)+'. Count '+count+' digit'+(count===1?'':'s')+' after the decimal point'+
    (places[count]?' through the '+places[count]+' place':'')+', then check the next digit.';
}

function question(source,plan){
  return problemSource((source||plan?.question||'').trim()).split(/\s+(?:A\.|A\)|\(A\))\s+/i,1)[0];
}

// Only describe the number of digits entered. There is no inference about
// whether the calculation is right or whether the work is the final step.
export function precisionNote(source,plan,studentResult){
  const target=targetFor(question(source,plan));
  if(!target)return '';
  const guide=direction(target);
  const value=typeof studentResult==='string'?studentResult.trim():'';
  const [entry]=measurements(value,false);
  if(!entry||entry.start!==0||entry.end!==value.length||entry.exponent)return guide;
  if(!target.decimal&&!entry.figures)return describe(entry)+' '+guide;
  const n=target.decimal?entry.places:entry.figures;
  const display=target.decimal?dpCount(n):sfCount(n);
  return value+' shows '+display+'. '+(n===target.count?'That matches the requested format.':
    guide+' Round from the unrounded calculator value.');
}

// An exponent shifts the decimal point but never adds measured digits.
const number=/(?<![\p{L}\p{N}_.])([+−-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+))([eE][+−-]?\d+|\s*[×x*]\s*10(?:\s*\^\s*[+−-]?\d+|[⁺⁻]?[⁰¹²³⁴-⁹]+))?/gu;
const units=/^\s*(%|°\s*[CF]|J[·⋅]s|(?:[µμnmk]?(?:mol|g|L|M|J|Pa|Hz)|[cknmµμ]?m[²³]?|K|atm|mmHg|torr|u|eV|k?cal|s|moles?|grams?|(?:milli)?lit(?:er|re)s?)(?:\/(?:mol|[mµμ]?L|cm³|K|s|\(g[·⋅]°C\)))?)(?![\p{L}\p{N}_])/iu;

function measurements(text,requireUnit){
  const inputs=[];
  for(const match of text.matchAll(number)){
    const [raw,mantissa,exponent]=match;
    const suffix=text.slice(match.index+raw.length);
    const unitMatch=suffix.match(units);
    const unit=unitMatch?.[1]||'';
    if(!unit&&(requireUnit||/^\s*(?:sig\.?[ -]*fig|significant|decimal|dp\b|sf\b|digits?\b|places?\b)/i.test(suffix)))continue;
    const clean=mantissa.replace(/[+,−-]/g,'');
    const digits=clean.replace('.','').replace(/^0+/,'');
    const ambiguous=!clean.includes('.')&&digits.endsWith('0');
    const places=clean.split('.')[1]?.length||0;
    const label=raw+(unit?' '+unit:'');
    const end=match.index+raw.length+(unitMatch?.[0].length||0);
    inputs.push({raw,label,unit,places,exponent,ambiguous,figures:ambiguous?null:digits.length,start:match.index,end});
  }
  return inputs;
}

function describe(input){
  const {label,figures,places,ambiguous,exponent}=input;
  if(ambiguous)return label+' ends in a zero without a decimal point. The intended precision is ambiguous. Check the measurement or write it in scientific notation.';
  if(!figures)return label+' shows '+dpCount(places)+'. For a zero reading, use the instrument’s resolution to describe precision.';
  if(exponent)return label+' has '+sfCount(figures)+'. Its coefficient has '+dpCount(places)+'. The exponent only sets the scale.';
  return label+' has '+sfCount(figures)+' and '+dpCount(places)+'.';
}

// Restrict numerical limits to setups with identifiable measured inputs.
// For mixed operations the precision of an intermediate result matters.
function operation(source,plan,values){
  const rows=plan?.steps?.flatMap(step=>step.rows||[])||[];
  const ops=rows.flatMap(row=>row.operators||[]).join('');
  if(/\b(?:exact|defined|counted|exactly\s+\d+\.?\d*\s+(?!decimal|sig))\b/i.test(source))return '';
  const density=/\bdensity\b/i.test(source)&&values.length===2&&
    values.some(x=>/^(?:[km]?g|grams?)$/i.test(x.unit))&&values.some(x=>/^(?:m?L|cm³|(?:milli)?liters?)$/i.test(x.unit));
  if(density&&(!ops||ops==='÷'))return 'density';
  if(!values.length&&rows.some(row=>/^(?:Bond order|Electron groups|Molecular geometry)$/.test(row.label)))return 'count';
  if(rows.length===1&&values.length===1&&['mL>L','L>mL','g>kg','kg>g','g>mg','mg>g','J>kJ','kJ>J','nm>m','m>nm'].includes(rows[0].start+'>'+rows[0].end))return 'metric';
  // A prefix conversion (mL to L) doesn't add a measured input.
  if(rows.some(row=>row.label==='Molarity')&&values.length===2&&
     values.some(v=>v.unit==='mol')&&values.some(v=>/^m?L$/.test(v.unit)))return 'product';
  if(values.length===3&&rows.some(row=>row.label==='Solute amount')&&
    values.some(v=>v.unit==='g/mol')&&values.some(v=>v.unit==='mol/L')&&values.some(v=>/^m?L$/.test(v.unit)))return 'product';
  if(rows.length===1&&rows[0].start==='mol'&&rows[0].end==='kJ'&&values.length===2&&
     values.some(v=>v.unit==='kJ/mol')&&values.some(v=>v.unit==='mol'))return 'product';
  if(rows.some(row=>row.label==='Second volume')&&ops==='+')return 'combine';
  if(rows.length===1&&rows[0].operands?.length===values.length){
    if(/^[×÷]+$/.test(ops))return 'product';
    if(/^[+−-]+$/.test(ops))return 'sum';
  }
  if(rows.some(row=>row.label==='Use the NaOH concentration')&&values.length===3&&
    values.filter(v=>/^(?:mL|L)$/.test(v.unit)).length===2&&values.some(v=>/^m?M$/.test(v.unit)))return 'product';
  if(/[+−-]/.test(ops)&&(/[×÷]/.test(ops)||rows.some(row=>row.top)))return 'mixed';
  return '';
}

// A short expression can itself be the follow-up. Read only the operators
// between adjacent values, never execute the student's input.
function expressionType(text,inputs){
  if(inputs.length<2||/\b(?:exact|exactly|defined|counted)\b/i.test(text))return '';
  const between=inputs.slice(1).map((input,index)=>text.slice(inputs[index].end,input.start).trim());
  if(inputs.length===2&&between[0]==='by'&&/\b(?:multiply|divide)\b/i.test(text))return 'product';
  if(between.every(symbol=>/^(?:[×÷*/x]|times|divided by|multiplied by)$/i.test(symbol)))return 'product';
  if(between.every(symbol=>/^(?:[+−-]|plus|minus)$/i.test(symbol)))return 'sum';
  return '';
}

function ruleFor(values,op){
  if(op==='count')return 'This step uses exact counts. Count the groups or electrons in the model as whole numbers. Measurement rounding does not apply to those counts.';
  if(op==='combine')return 'Put both volumes in milliliters first. The conversion is exact. Compare the last measured place in the common unit, then round the sum to the less precise place.';
  if(op==='mixed')return 'Track precision one step at a time. Mark the last reliable place after adding or subtracting, then count through that place when multiplying or dividing. Keep extra digits in the calculator until the end.';
  if(!values.length||values.some(v=>!v.figures))return '';
  if(op==='metric')return 'A metric prefix changes the unit by an exact power of ten. Preserve all '+sfCount(values[0].figures)+' from the original measurement.';
  if(op==='density'||op==='product'){
    const lead=op==='density'?'Density is mass divided by volume. ':'';
    const fewest=Math.min(...values.map(v=>v.figures));
    const limiting=values.filter(v=>v.figures===fewest);
    return lead+'For multiplication or division, the fewest significant figures in the measurements set the limit. '+
      (limiting.length===1?limiting[0].label+' sets':'The measurements set')+' the usual limit of '+sfCount(fewest)+'.';
  }
  if(op==='sum'&&values.every(v=>v.unit===values[0].unit&&!v.exponent)){
    const least=Math.min(...values.map(v=>v.places));
    return 'For addition or subtraction in the same unit, the least precise place controls. Here that means '+dpCount(least)+'.';
  }
  if(op==='sum')return 'Before adding or subtracting, express the measurements in the same unit and align their powers of ten. Then compare the place of each last measured digit.';
  return '';
}

function isPrecisionQuestion(text,hasProblem){
  if(!text||text.length>500)return false;
  if(hasProblem&&/^(?:why (?:would it be |is it |do (?:we|i) (?:use|keep) )?(?:\d+|two|three|four)(?: (?:instead of|vs\.?|and not) (?:\d+|two|three|four))?|how many (?:digits|places) (?:do i|should i) (?:use|keep)|what about (?:the )?zeroe?s?|what precision (?:do|should) i use)[?!.]*$/i.test(text))return true;
  if(!sf.test(text)&&!dp.test(text)&&!rounding.test(text))return false;
  // Leave requests to compute, convert or practice with a rounding constraint
  // to the worksheet generator, including prompts pasted from the course.
  if(/\b(?:practice (?:question|problem)|quiz me|give me (?:an? )?exam|convert|express this value|balance|solve for)\b/i.test(text)&&!/^how many (?:sig|significant|decimal)/i.test(text))return false;
  if(/\b(?:find|calculate|determine|compute|estimate|express|report|how many|how much|what(?: is| was|’s|'s)?)\s+(?:(?:the|its|a|an|new|final|sample’s|total|average|theoretical)\s+)*(?:density|pressure|temperature|volume|mass|value|amount|concentration|molarity|heat|energy|yield|moles?|grams?|mL|kJ|mol|g|mmol)\b/i.test(text))return false;
  if(measurements(text,true).length&&!/\b(?:how many (?:sig\w*|decimals?|sf|dp)|why|what (?:does|are)|how (?:do|should)|can you explain|^round\b|should i|sig\.?[ -]*figs? (?:in|for))\b/i.test(text))return false;
  return true;
}

const comparison=[
  '0.00450 has 5 decimal places and 3 significant figures. Count 4, 5 and the final 0. The first zeros only locate the decimal point.',
  '20.40 has 2 decimal places and 4 significant figures. The zero between 2 and 4 and the final measured zero both count.'
];
const rules=[
  'Skip leading zeros. Count all nonzero digits, zeros between them and trailing zeros after a decimal point in a nonzero measurement.',
  'Whole-number endings can be ambiguous. Write 1500 as 1.5 × 10³ for 2 significant figures or 1.500 × 10³ for 4.',
  'Counts and defined conversions are exact. For example, 1 L = 1000 mL never limits the number of significant figures.'
];
const examples=[
  'Multiply or divide using the fewest significant figures. In 3.24 × 2.1 = 6.804, the 2.1 has only 2 significant figures. Report 6.8.',
  'Add or subtract using the least precise place. In 12.11 g + 0.3 g = 12.41 g, the 0.3 g ends at tenths. Report 12.4 g.'
];

function differentDensity(problem){
  // These are separate worked examples. Never round the student's quotient.
  if(!/\b(?:24\.60*|7\.20*)\b/.test(problem))return [
    '24.6 g ÷ 7.2 mL = 3.41666… g/mL.',
    'For 3 decimal places, the fourth decimal digit is 6. Round the thousandths up to get 3.417 g/mL.',
    'For measurement precision, 7.2 mL has 2 significant figures. Keep 3 and 4, then check the 1. Report 3.4 g/mL.'
  ];
  return [
    '15.8 g ÷ 6.0 mL = 2.63333… g/mL.',
    'For 3 decimal places, the fourth decimal digit is 3. Leave the thousandths unchanged to get 2.633 g/mL.',
    'For measurement precision, 6.0 mL has 2 significant figures. Keep 2 and 6, then check the 3. Report 2.6 g/mL.'
  ];
}

// A number alone is not a request about rounding. Only a reply to a turn
// with an established precision can confirm a proposed number of digits.
function confirmPrecision(text,context){
  if(!context)return null;
  const match=/^(?:so[ ,]+)?(?:(?:i|we) (?:would|should) (?:use|keep|report) |(?:would|should|do) (?:i|we) (?:use|keep|report) |(?:it['’]s|use|is it|that means) )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)(?: (sig[ -]?figs?|significant (?:figures?|digits?)|sf|decimal places?|dp))?(?:,? (?:right|correct))?[?!.]*$/i.exec(text);
  if(!match)return null;
  const n=/^\d+$/.test(match[1])?Number(match[1]):countWords.indexOf(match[1].toLowerCase());
  const same=n===context.count&&(!match[2]||dp.test(match[2])===context.decimal);
  const units=context.decimal?dpCount(context.count):sfCount(context.count);
  return {prompt:(same?'Yes, use ':'Use ')+units+context.forWhat+'. '+context.why,sections:[],precisionContext:context};
}

// Identify the requested intermediate step from its physical units. Never
// use a worked example or include pressure and temperature in a mass/volume
// check. Displacement or multiple samples require more than this one pair.
function densityHelp(text,plan,inputs,direct,target,precision){
  const rows=plan?.steps?.flatMap(step=>step.rows||[step])||[];
  const row=rows.find(r=>r.operators?.join('')==='÷'&&/^(?:kg|mg|g)\/(?:mL|L|cm³|m³)$/.test(r.end));
  if(!row||direct.length>1)return null;
  const [massUnit,volumeUnit]=row.end.split('/');
  const masses=inputs.filter(x=>unitRatio(x.unit,massUnit));
  const volumes=inputs.filter(x=>unitRatio(x.unit,volumeUnit));
  if(masses.length!==1||volumes.length!==1)return null;
  const [mass]=masses,[volume]=volumes;
  const [submitted]=direct;
  const gaveAnswer=submitted&&(/\b(?:i (?:got|get|found|calculated|wrote)|my (?:answer|result|density)|correct|right|check this)\b/i.test(text)||
    /^(?:so )?is (?:it |this )?[-+.\d]/i.test(text)||
    text.replace(/[?!]$/,'')===submitted.label);
  const gas=rows.some(r=>r.end==='g/mol'&&r.operands?.[0]?.label==='Gas density');
  if(!gaveAnswer&&!(gas&&precision&&!submitted&&/\b(?:how many|how (?:do|should)|round|which)\b/i.test(text)))return null;
  if(/\b(?:convert|determine|calculate|solve for|practice|pressure|temperature)\b/i.test(text))return null;
  const molar=gas&&(submitted?.unit==='g/mol'||/\bmolar mass\b/i.test(text));
  const unit=molar?'g/mol':row.end;
  if(submitted?.unit&&submitted.unit!==unit){
    if(!/^(?:kg|mg|g)\/(?:mL|L|cm³|m³)$/.test(submitted.unit))return null;
    return {prompt:'Check the unit first. This step asks for '+unit+'. Express the mass and volume in the matching units, then try again.',sections:[]};
  }
  if(submitted&&!submitted.unit&&gas&&!/\b(?:density|molar mass)\b/i.test(text)){
    return {prompt:'Is that the density in '+row.end+' or the molar mass in g/mol? Include the unit so I can check the right step.',sections:[]};
  }
  const value=x=>numericEntry(x.raw)?.value;
  const m=value(mass)*unitRatio(mass.unit,massUnit);
  const v=value(volume)*unitRatio(volume.unit,volumeUnit);
  if(!(m>0&&v>0)||!mass.figures||!volume.figures)return null;
  const subject=molar?'molar mass':'density';
  const measured=[mass,volume];
  let expected=m/v;
  const lines=[mass.label+' has '+sfCount(mass.figures)+'. '+volume.label+' has '+sfCount(volume.figures)+'.'];
  if(volume.unit!==volumeUnit)lines.push('The conversion from '+volume.unit+' to '+volumeUnit+' is exact. Keep all '+sfCount(volume.figures)+' from the volume.');
  if(molar){
    const temperatures=inputs.filter(x=>x.unit==='°C');
    const pressures=inputs.filter(x=>x.unit==='mmHg');
    if(temperatures.length!==1||pressures.length!==1||!pressures[0].figures)return null;
    const temp=temperatures[0],pressure=pressures[0];
    const kelvin=value(temp)+273.15;
    if(!(kelvin>0&&value(pressure)>0)||temp.exponent)return null;
    const places=Math.min(temp.places,2);
    const figures=kelvin.toFixed(places).replace('.','').replace(/^0+/,'').length;
    if(!figures)return null;
    measured.push(pressure,{label:'The temperature in kelvin',figures});
    expected=expected*.082057*kelvin/(value(pressure)/760);
    lines.push('Use M = ρRT/P with the unrounded density. '+pressure.label+' has '+sfCount(pressure.figures)+'. The temperature in kelvin has '+sfCount(figures)+' after applying the decimal-place rule.');
  }else if(gas){
    lines.push('Only mass and volume enter ρ = m/V. Temperature and pressure come in later for molar mass.');
  }
  const limiting=measured.reduce((a,b)=>a.figures<=b.figures?a:b);
  if(!Number.isFinite(expected)||expected<=0)return null;
  const why=target?'Follow the reporting instruction in the question.':
    'For '+(molar?'multiplication and division':'division')+', the measurement with the fewest significant figures sets the limit. Here, '+limiting.label+' sets that limit.';
  const context={...(target||{count:limiting.figures,decimal:false}),forWhat:' for '+subject,why};
  const report=context.decimal?dpCount(context.count):sfCount(context.count);
  let prompt='Use '+report+' for '+subject+'.';
  if(submitted){
    const match=resultMatch(numericEntry(submitted.raw),expected);
    const shown=submitted.label;
    const digits=context.decimal?submitted.places:submitted.figures;
    if(!match){
      prompt='Recheck the '+subject+'. '+shown+' doesn’t match the measurements. '+
        (molar?'Use kelvin and atmospheres in M = ρRT/P.':'Divide the mass in '+massUnit+' by the volume in '+volumeUnit+'.');
    }else if(digits===context.count){
      prompt='Yes, '+shown+' is correct for '+subject+'.';
    }else{
      prompt=match==='exact'?'The numerical value is correct.':'That agrees with the calculation rounded to the place you showed.';
    }
    const description=describe(submitted);
    prompt+=' '+(match&&digits===context.count?description.replace(shown+' has ','It has '):description);
    if(!match&&digits===context.count)prompt+=' The digit count is right. Recheck the calculation.';
    else if(digits!==context.count)prompt+=' Use '+report+' for '+subject+'.';
  }
  return {prompt,sections:[{title:'Why '+report+'?',lines:[...lines,why]}],precisionContext:context};
}

export function precisionHelp(text,source='',plan=null,previous=null){
  if(typeof text!=='string')return null;
  text=text.trim().replace(/\s+/g,' ').replace(/([mk]?g) *\/ *(mL|L|cm³|m³|mol)\b/g,'$1/$2');
  const confirmation=confirmPrecision(text,previous);
  if(confirmation)return confirmation;
  const problem=question(source,plan);
  const precision=isPrecisionQuestion(text,Boolean(problem));
  if(!precision&&(!plan||text.length>250||!/\d/.test(text)))return null;
  const direct=measurements(text,false);
  const problemInputs=measurements(problem,true);
  const checked=densityHelp(text,plan,problemInputs,direct,targetFor(problem),precision);
  if(checked)return checked;
  if(!precision)return null;
  const compare=dp.test(text)&&sf.test(text)||/\b(?:difference|distinguish|compare|versus|vs\.?)\b/i.test(text);
  const general=/\b(?:rules?|(?:what (?:is|are)|how (?:do|does)|explain) (?:a |the )?(?:sig\w*|decimal\w*)|zeroe?s?)\b/i.test(text);
  const exact=/\b(?:exact|counted|defined|exactly\s+\d+(?:\.\d+)?\s+(?!sig|decimal|dp\b|sf\b))\b/i.test(text);
  const explicit=expressionType(text,direct);
  const target=explicit?targetFor(text):targetFor(problem);
  const studentResult=target&&direct.length===1&&/\b(?:i (?:got|wrote|entered)|my (?:answer|result)|round(?:ed)? (?:to|it)|calculator (?:says|shows))\b/i.test(text)?direct[0].label:'';
  const count=!explicit&&!studentResult&&direct.length>0&&(
    /\b(?:how many|count|does|has|have|(?:figures?|digits?|(?:sig)?figs?|places?) (?:in|for))\b/i.test(text)
      &&!/(?:should|do i|do we|use|keep|report|round|why)\b/i.test(text)||
    /\bwhy\b/i.test(text)&&direct.some(n=>n.places||n.unit));
  const inputs=explicit?direct:problemInputs;
  const op=explicit||operation(problem,plan,inputs);
  const rule=ruleFor(inputs,op);
  const sections=[];
  const add=(title,...lines)=>sections.push({title,lines});
  let prompt;
  if(exact){
    prompt='An exact count or defined conversion has no significant-figure limit. Use the measured quantities to decide how to round.';
    add('A count and a measurement','If 4 identical pieces each have a measured mass of 2.50 g, the 4 is exact. Their total mass is reported as 10.0 g with 3 significant figures.');
  }else if(count){
    prompt=describe(direct[0]);
    if(direct.length>1)add('Other values',...direct.slice(1,5).map(describe));
  }else if(compare){
    prompt='Decimal places count every digit after the point. Significant figures start at the first nonzero digit and describe how precisely a measurement is written.';
  }else if(studentResult){
    prompt=precisionNote(problem,null,studentResult);
  }else if(general){
    prompt=dp.test(text)?'Decimal places count all digits to the right of the point. The first is tenths, the second hundredths and the third thousandths.':
      'Significant figures are the digits that express a measurement’s precision, including its last estimated digit. Start at the first nonzero digit.';
  }else if(target){
    prompt=direction(target);
  }else if(rule){
    prompt=rule;
  }else if(targetFor(text)){
    prompt=direction(targetFor(text));
  }else if(dp.test(text)){
    prompt='Start immediately after the decimal point. Count every digit there, including zeros.';
  }else{
    prompt='Start with the original measurements. The extra digits on a calculator help you round accurately, but they do not add precision.';
  }
  if(!count&&!exact&&(problem||explicit)){
    const context=inputs.slice(0,4).map(describe);
    if(rule&&prompt!==rule)context.push(rule);
    if(target&&!studentResult&&prompt!==direction(target))context.push(direction(target));
    if(target?.decimal)context.push('Use the requested display format for this question. Writing extra decimal places does not make a measurement more precise.');
    if(context.length)add(explicit?'Your expression':'Your problem',...context);
  }
  if(compare||dp.test(text))add('Count the digits',...comparison);
  if(op==='density'&&!count&&!exact)add('A different density example',...differentDensity(problem));
  if(!count&&!exact&&(general||!['density','count'].includes(op))){
    add('Choose the rule by operation',...examples);
  }
  if(!compare||/\brules?\b/i.test(text))add('Zeros and exact numbers',...rules);
  if(!count&&!compare&&!exact&&!['density','count'].includes(op))add('Round once at the end',
    'Keep extra digits through intermediate steps. A next digit below 5 leaves the last kept digit unchanged. Above 5, or 5 followed by any nonzero digit, increases it by one. For an exact tie, follow your course’s rounding rule.',
    'At 3 significant figures, 0.03786 rounds to 0.0379. At 3 decimal places it rounds to 0.038.');
  const limit=target||(['density','product','metric'].includes(op)&&inputs.length&&inputs.every(x=>x.figures)
    ?{count:Math.min(...inputs.map(x=>x.figures)),decimal:false}:null);
  const response={prompt,sections};
  if(limit&&!count&&!exact&&!general&&!compare){
    response.precisionContext={...limit,forWhat:'',why:target?'Follow the reporting instruction in the question.':rule};
  }
  return response;
}
