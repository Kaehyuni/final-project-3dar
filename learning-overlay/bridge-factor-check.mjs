import {unitRatio} from './bridge-quantities.mjs';

// Accept the notation printed on the worksheets as well as calculator input.
// Preserve the last place shown so a rounded quotient can be checked.
export function numericEntry(raw){
  const text=raw.trim().replaceAll('−','-')
    .replace(/(^|[×x*]\s*)10([⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/,(_,prefix,exp)=>
      prefix+'10^'+exp.normalize('NFKC').replace('−','-'))
    .replace(/^10\^/,'1e').replace(/\s*[×x*]\s*10\s*\^\s*/,'e');
  const match=/^([+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+))(?:e([+-]?\d+))?$/i.exec(text);
  if(!match)return null;
  const value=Number(text.replaceAll(',',''));
  const digits=match[1].replace(/\D/g,'').replace(/^0+/,'').length;
  if(!Number.isFinite(value)||(digits&&value===0))return null;
  return {value,digits,place:Number(match[2]||0)-(match[1].split('.')[1]?.length||0)};
}

const close=(a,b)=>a===b||Math.abs(a-b)<=Math.abs(b)*Number.EPSILON*8;
function rounded({value,digits,place},expected){
  // Never accept a zero or a single coarse digit as evidence for a
  // nonzero result. Exact matches are handled separately.
  if(digits<2||Math.sign(value)!==Math.sign(expected))return false;
  const step=10**place;
  const scaled=Math.abs(expected)/step;
  return Number.isFinite(scaled)&&close(Math.round(scaled+scaled*Number.EPSILON)*step,Math.abs(value));
}

export function resultMatch(result,expected){
  if(!result||!Number.isFinite(expected))return null;
  if(close(result.value,expected))return 'exact';
  return rounded(result,expected)?'rounded':null;
}

// Only use physical equalities here. A worked example may use completely
// different concentrations, substances or stoichiometric coefficients.
function fixedRatio(row){
  const from=row.start.replaceAll('µ','μ'),to=row.end.replaceAll('µ','μ');
  if(from==='°F'&&to==='°C')return 5/9; // temperature change only
  if(from==='L·atm'&&to==='J')return 101.325;
  if(from.startsWith('mmol ')&&from.slice(1)===to)return .001;
  return unitRatio(from,to);
}
const count=/^(?:molecules|atoms|particles|formula units)$/;
export function signedAmount(row){
  return /^(?:k?J|°[CF]|Δ)/.test(row.start);
}
export function scientificFactor(row){
  return row.scientific||[row.start,row.end].some(unit=>count.test(unit)||/^(?:nm|ng|[µμ])/.test(unit));
}

const retry=(message,fields=[])=>({state:'retry',message,fields});
const rangeError='These values are outside the range I can check. Review the exponents.';
const success=match=>match==='exact'?'Correct arithmetic for the numbers entered.':'Your arithmetic matches after rounding to the last place shown.';
const operations={'×':(a,b)=>a*b,'÷':(a,b)=>a/b,'/':(a,b)=>a/b,'+':(a,b)=>a+b,'−':(a,b)=>a-b,'-':(a,b)=>a-b};
export function arithmeticRow(row){
  return row.operands?.length>1&&row.operators.length===row.operands.length-1&&
    row.operators.every(op=>Object.hasOwn(operations,op));
}

// Division in the worksheet takes the entire preceding term as numerator.
function checkExpression(row,numbers){
  let value=numbers[0].value;
  for(const [i,op] of row.operators.entries()){
    const next=numbers[i+1].value;
    if((op==='÷'||op==='/')&&next===0)return retry('The denominator cannot be zero.',[i+1]);
    const result=operations[op](value,next);
    if(!Number.isFinite(result)||(!result&&value&&next&&'×÷/'.includes(op)))return retry(rangeError);
    value=result;
  }
  const match=resultMatch(numbers.at(-1),value);
  return match?{state:'correct',message:success(match),fields:[]}:
    retry('Try again. Check the operation, signs and decimal point against the numbers you entered.',[numbers.length-1]);
}

// The worksheet only checks entries from the current row. Never use a
// reference example as the answer key for student work.
export function checkCalculation(row,raw){
  const labels=arithmeticRow(row)?[...row.operands.map(o=>o.label),'result']:
    ['starting amount','numerator','denominator','result'];
  const numbers=raw.map(numericEntry);
  for(const [i,label] of labels.entries()){
    if(!raw[i]?.trim())return retry('Enter the '+label+' to check this calculation.',[i]);
    if(!numbers[i])return retry('Check the '+label+'. Enter a number without units, such as 2.5 or 2.5e-3.',[i]);
  }
  if(arithmeticRow(row))return checkExpression(row,numbers);
  const [start,top,bottom,result]=numbers.map(n=>n.value);
  if(bottom===0)return retry('The denominator cannot be zero. Check the bottom of the fraction.',[2]);
  if(bottom<0)return retry('Use a positive denominator.',[2]);
  if(top<=0)return retry('Use a positive numerator.',[1]);
  if(start<0&&!signedAmount(row))return retry('Check the sign of the starting amount.',[0]);
  if(row.top===''&&top!==1)return retry('Use 1 above the volume to divide by liters.',[1]);
  const ratio=top/bottom;
  const expected=start*ratio;
  if(!Number.isFinite(expected)||!ratio||(start!==0&&expected===0)){
    return retry(rangeError);
  }
  const fixed=fixedRatio(row);
  // The worksheet prints repeating pressure equivalences to seven figures.
  if(fixed&&!close(ratio,fixed)&&!close(ratio,Number(fixed.toPrecision(7)))&&
     !close(1/ratio,Number((1/fixed).toPrecision(7)))){
    return retry('Recheck the conversion factor. The amounts in '+row.top+' and '+row.bottom+' must be equivalent.',[1,2]);
  }
  const perMole=row.start==='mol'&&count.test(row.end)?ratio:
    row.end==='mol'&&count.test(row.start)?1/ratio:null;
  if(perMole!==null&&Math.abs(perMole/6.02214076e23-1)>.0005){
    return retry('Recheck Avogadro’s constant and its exponent. Use particles per mole or its reciprocal.',[1,2]);
  }
  const match=resultMatch(numbers[3],expected);
  if(!match){
    const hint=ratio<1&&start>0&&result>=start?'The fraction is less than 1, so the result should be smaller. ':
      ratio>1&&start>0&&result<=start?'The fraction is greater than 1, so the result should be larger. ':'';
    return retry('Try again. '+hint+'Multiply by the top number, then divide by the bottom number. Check the decimal point.',[3]);
  }
  const cancel=row.start===row.bottom;
  const units=cancel?row.start+' cancels, leaving '+row.end+'.':'Dividing by liters gives '+row.end+'.';
  const preserve=fixed&&match==='exact'&&start!==0&&numbers[0].digits!==numbers[3].digits&&
    !/^[+-]?[\d,]*0$/.test(raw[0].trim())&&/^(?:mL|L|mM|M|mg|g|kg|J|kJ|nm|m)$/.test(row.start);
  const precision=preserve?' The unit conversion is exact. Keep the '+numbers[0].digits+' significant figure'+(numbers[0].digits===1?'':'s')+' from the starting measurement.':'';
  return {state:cancel?'cancel':'ratio',message:success(match)+' '+units+precision,fields:[]};
}
