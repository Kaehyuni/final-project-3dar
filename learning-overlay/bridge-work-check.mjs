import {parseEquation,countAtoms} from './bridge-atoms.mjs';
import {formulaFor} from './bridge-formulas.mjs';
import {precisionNote} from './bridge-precision.mjs';

// Keep the transcription separate from the instruction and the worked example.
// Parse only explicit arithmetic. A list of readings, keypad or broken fraction
// is never evidence that the student intended a particular operation.
const number=String.raw`[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?`;
const unit=String.raw`(?:[mµμk]?g|[mµμ]?L|[mµμ]?mol|[mµμ]?M|k?J|[kM]?Pa|torr|atm|mmHg|[cmµμn]?m[²³]?|°[CF]|K|Hz|s|%)`;
const quantity=new RegExp('^('+number+')\\s*('+unit+'(?:\\/'+unit+')?)?$');
const measurement=new RegExp('(?<![\\p{L}\\p{N}_.])('+number+')\\s*('+unit+'(?:\\/'+unit+')?)(?![\\p{L}\\p{N}]|/[a-zA-Z])','gu');
const operator={'+':'+','-':'−','*':'×','/':'÷','^':'^'};
const normal=text=>text.trim().replace(/[−–]/g,'-').replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/(?<=\d)\s*[xX]\s*(?=[\d(])/g,'*');
const checkRequest=/\b(?:check|correct|right|wrong|my (?:answer|work|calculation)|calculator|set ?up|did I|I got|does (?:this|it) look)\b/i;
const directChoice=/^(?:(?:option|answer|choice|i (?:choose|pick))\s*[:.]?\s*)?\(?([a-d])\)?[.!]?$/i;

export function photoChoice(value){
  const choice=directChoice.exec(value.trim());
  return choice?'Option '+choice[1].toUpperCase():'';
}

export function approachRequest(text){
  return /^(?:please )?(?:(?:can|could|would) you (?:tell|show|explain to) me )?(?:(?:how (?:do|would|should|can) (?:i|we|you)|how to|help me) (?:approach|start|tackle|set|set ?up|work (?:on|through)|solve|do|begin)|where (?:do|should|can) (?:i|we) (?:begin|start)|what(?:'s| is) (?:my |the )?first step|what formula (?:do|should|can) (?:i|we) use)(?: (?:on |with |for )?(?:this|it|that|the|my)(?: (?:one|question|problem|calculation))?(?: up)?)?[ .!?]*$/i.test(text.trim());
}

function parseLine(line){
  const raw=normal(line).replace(/^(?:I got |I used |my answer is |is |can you check )/i,'')
    .replace(/\s*(?:right|correct)\??$/i,'').replace(/\?$/,'').replace(/^(?:step\s+\d+[:.)]|(?:my )?(?:answer|work|calculation|result|calculator)(?: is)?[:=]|[ρqVmndPM]\s*=)\s*/i,'');
  const parts=raw.split(/[=≈]/).map(x=>x.trim());
  if(parts.length>2||!parts[0]||parts[0].length>240)return null;
  const result=parts.length===2?quantity.exec(parts[1]):null;
  if(parts.length===2&&!result)return null;
  // Only remove measured units when they are clearly attached to numbers.
  // The two-operand matcher below is anchored at the start. Keep each
  // unit on its own side even when one is omitted or the numbers coincide.
  const units=[];
  const expression=parts[0].replace(measurement,(_,value,u,offset)=>{units[offset===0?0:1]=u;return value;});
  if(!/^[\d.()+\-*/eE^\s]+$/.test(expression)||/\d\s+\d/.test(expression))return null;
  const tokens=expression.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[^\s]/g)??[];
  if(tokens.length<3||tokens.length>90||!tokens.some(t=>operator[t])||
     tokens.some((t,i)=>i&&/^[\d.)]/.test(tokens[i-1])&&/^[\d.(]/.test(t)))return null;
  const simple=new RegExp('^('+number+')\\s*([-+*/])\\s*('+number+')$').exec(expression);
  return {expression,units,result,pair:simple&&[Number(simple[1]),operator[simple[2]],Number(simple[3])]};
}

// Read trial coefficients independently of the worksheet skeleton. Count
// atoms in the student's own equation without giving a balanced solution.
export function balanceFeedback(text,plan){
  const model=parseEquation(text);
  if(!model)return null;
  const expected=plan?.steps?.find(step=>step.model)?.model;
  const sides=text.split(/--?>|=>|→|⟶|⇒|=/);
  // parseEquation already validated the whole trial, including optional
  // instructions such as “1. Balance:”. Read the coefficient immediately
  // before its formula, never the question number or an internal subscript.
  const trial=sides.map(side=>side.split('+').map(term=>
    Number(term.match(/(?:^|[\s:])([1-9]\d{0,3})\s*(?=[A-Z(])/)?.[1]||1)));
  const amounts=countAtoms(model,...trial);
  if(!amounts)return null;
  const mismatch=expected&&['left','right'].some(k=>[...expected[k]].sort().join(' ')!==[...model[k]].sort().join(' '));
  const lines=Object.entries(amounts).map(([element,[left,right]])=>element+'   '+left+' → '+right+(left===right?'   ✓':'   Check this element'));
  const balanced=Object.values(amounts).every(([left,right])=>left===right);
  if(mismatch)lines.unshift('The compounds differ from the worksheet. Check the subscripts in the image.');
  return {prompt:balanced?'Your trial has the same atom counts on both sides.':'Some atom counts differ. Change coefficients only, then count again.',
    sections:[{title:'Reactants → Products',lines}]};
}

function workLines(text){
  const rows=text.trim().split(/\n+/).map(row=>row.trim()).filter(Boolean);
  if(rows.length===2&&parseLine(rows[0])&&!/[=≈]/.test(rows[0])&&quantity.test(normal(rows[1]))){
    return [parseLine(rows.join(' = '))];
  }
  return rows.map(parseLine).filter(Boolean);
}

// Some students include both the printed question and their trial in a
// single photo. Preserve the question verbatim for the printed-bank lookup.
export function splitAttempt(text){
  const rows=text.trim().split(/\n+/);
  let end=rows.length;
  while(end>1&&parseLine(rows[end-1]))end--;
  if(end===rows.length)return null;
  const question=rows.slice(0,end).join('\n').replace(/\n(?:my )?(?:work|answer|solution)\s*:?\s*$/i,'').trim();
  if(!/[?]|\b(?:find|calculate|determine|compute|solve|convert)\b/i.test(question))return null;
  return {question,work:rows.slice(end).join('\n')};
}

function formulaRows(plan){
  return (plan?.steps||[]).flatMap(step=>(step.rows||[step]).map(row=>({step,row,formula:formulaFor(step,row)})));
}

function compareSetup(line,rows,source){
  if(!line.pair)return;
  const [a,op,b]=line.pair;
  const measured=Array.from(source.replaceAll('−','-').matchAll(measurement),m=>({n:Number(m[1]),unit:m[2]}));
  // Don't claim to know roles just from two numbers with the same unit.
  // Each operand must map to exactly one quantity of that unit in the question.
  const matches=[];
  for(const {step,row,formula} of rows){
    if(row.start&&row.end){
      // Only recognize explicit prefix conversions. Multiple candidate
      // steps (e.g. acid and base volumes) must not be conflated.
      const scale=metricFactor(row.start,row.end);
      if(scale&&measured.some(m=>m.unit===row.start&&m.n===a)&&[scale,1/scale].includes(b)){
        const ratio=op==='÷'?row.start+'/'+row.end:row.end+'/'+row.start;
        const validUnits=(!line.result?.[2]||line.result[2]===row.end)&&
          (!line.units[0]||line.units[0]===row.start)&&(!line.units[1]||line.units[1]===ratio);
        const ok=validUnits&&(op==='÷'&&b===1/scale||op==='×'&&b===scale);
        const reasons=[formula,step.hint];
        if(op!=='÷'&&op!=='×')reasons.push('Use multiplication or division for this conversion.');
        else if(!validUnits)reasons.push('Check the starting and ending units. The conversion factor needs '+ratio+' for this operation.');
        else if(!ok)reasons.push('Check which way the scale factor moves the decimal point.');
        matches.push({ok,reasons,step});
      }
    }
    if(row.operands?.length!==2||row.operators?.length!==1)continue;
    const [left,right]=row.operands;
    if(!left.unit||!right.unit||left.unit===right.unit)continue;
    const values=[left,right].map(part=>measured.filter(m=>m.unit===part.unit));
    if(values.some(group=>group.length!==1))continue;
    const first=values[0][0].n,last=values[1][0].n;
    if(first===last||!((a===first&&b===last)||(a===last&&b===first)))continue;
    const required=row.operators[0];
    if(!['×','÷','+','−'].includes(required))continue;
    const reversed=a===last;
    const units=reversed?[right.unit,left.unit]:[left.unit,right.unit];
    const badUnits=line.units.some((unit,i)=>unit!==units[i]);
    const badResultUnit=line.result?.[2]&&row.end&&line.result[2]!==row.end;
    const target=left.label+' ('+left.unit+') '+required+' '+right.label.toLowerCase()+' ('+right.unit+')';
    const reasons=[formula,target+' gives '+row.end+'.'];
    const ok=op===required&&(!reversed||required==='×'||required==='+')&&!badUnits&&!badResultUnit;
    if(badUnits)reasons.push('Check the unit beside each number against the original measurements.');
    else if(op!==required)reasons.push('Your line uses '+op+'. This step needs '+required+'.');
    else if(reversed&&!['×','+'].includes(required))reasons.push('The two values are reversed. Start with the '+left.label.toLowerCase()+'.');
    if(badResultUnit)reasons.push('Check your final unit against '+row.end+'.');
    matches.push({ok,reasons,step});
  }
  return matches.length===1?matches[0]:null;
}

function metricFactor(start,end){
  if(!/^(?:[mµμk]?g|[mµμ]?L|[mµμ]?mol|m?M|k?J|[kM]?Pa|[cmµμn]?m)$/.test(start))return;
  const factor={'':0,c:-2,m:-3,'µ':-6,'μ':-6,n:-9,k:3,M:6};
  const [a,b]=[start,end].map(s=>/^([cmµμnkM]?)(g|L|mol|M|J|Pa|m)$/.exec(s));
  if(a&&b&&a[2]===b[2]&&a[1]!==b[1])return 10**(factor[a[1]]-factor[b[1]]);
}

function arithmeticFeedback(line,value){
  if(!line.result)return '';
  const shown=Number(line.result[1]);
  if(!Number.isFinite(value)||!Number.isFinite(shown))return '';
  if(shown===value)return 'The digits you reported agree with the calculator.';
  const [mantissa,e]=line.result[1].toLowerCase().split('e');
  const place=(Number(e)||0)-(mantissa.split('.')[1]?.length||0);
  const half=0.5*10**place;
  if(half>0&&Number.isFinite(half)&&Math.abs(shown-value)<=half)
    return 'Your value is consistent with rounding to the last place shown. Check which place the question asks for.';
  return 'The written result doesn’t match that arithmetic. Check the decimal point, operation and parentheses.';
}

export function approachHelp(lesson){
  const {plan,source}=lesson;
  const rows=formulaRows(plan);
  const sections=plan.steps.map((step,i)=>{
    const formulas=[...new Set(rows.filter(r=>r.step===step&&r.formula).map(r=>r.formula))];
    return {title:(i+1)+'. '+step.title,lines:[...formulas,step.hint].filter(Boolean)};
  });
  const note=precisionNote(source,plan);
  if(note)sections.push({title:'How to report it',lines:[note]});
  return {prompt:'Start with the quantity you need. Use its units to decide what goes on top and what must cancel.',sections};
}

// Return guidance, never a computed answer. A matching calculation does not
// by itself establish that the student chose the right scientific model.
export function checkWork({text,instruction='',lesson,calculator=false,attachment=false,mathInput}){
  const explicit=checkRequest.test(instruction);
  if(explicit||lesson?.plan?.steps.some(step=>step.model)){
    const balance=balanceFeedback(text,lesson?.plan);
    if(balance)return balance;
  }
  const lines=workLines(text);
  const single=quantity.exec(normal(text).replace(/^(?:I got |my answer is )/i,''));
  if(single&&lesson&&!photoChoice(text)){
    const final=lesson.plan.steps.at(-1);
    const row=final.rows?.at(-1)||final;
    const reporting=precisionNote(lesson.source,lesson.plan,single[1]);
    return {prompt:'I can read your result. Show the calculation too so I can check the setup.',
      sections:[{title:'Check your last step',lines:[formulaFor(final,row),row.end?'The worksheet asks for '+row.end+'.':'',reporting].filter(Boolean)}]};
  }
  if(!calculator&&!explicit&&!lines.length)return null;
  if(!calculator&&!explicit&&!attachment&&!lesson)return null;
  const rows=formulaRows(lesson?.plan);
  const sections=[];
  let matched=false;
  for(const line of lines.slice(0,6)){
    let feedback;
    try{
      const value=Number(mathInput(line.expression).answer);
      if(!Number.isFinite(value))continue;
      feedback=arithmeticFeedback(line,value);
    }catch{continue;}
    const setup=compareSetup(line,rows,lesson?.source||'');
    if(setup)matched=true;
    const title=setup?(setup.ok?'Setup matches':'Check the setup'):'Arithmetic';
    const notes=setup?[...setup.reasons]:[];
    if(feedback)notes.push(feedback);
    if(!setup&&!feedback)notes.push('I can read this expression. Include your result if you want an arithmetic check.');
    sections.push({title:lines.length>1?title+' · '+line.expression:title,lines:notes});
  }
  const clear=sections.length>0;
  if(!clear&&!explicit&&!calculator&&!lines.length)return null;
  if(lines.length>6)sections.push({title:'More work',lines:['I checked the first six calculations. Send the remaining lines separately.']});
  if(!matched&&rows.length){
    const index=(lesson.index||0)%lesson.plan.steps.length;
    const focus=rows.find(row=>row.step===lesson.plan.steps[index]&&row.formula)||rows.find(row=>row.formula)||rows[0];
    sections.push({title:'Compare with your worksheet',lines:[focus.formula,focus.step.hint,
      'Which step is this? Include the numbers and units on each side so I can check the setup.'].filter(Boolean)});
  }else if(!lesson){
    sections.push({title:'Check the setup',lines:['Add the original question and units so I can check what each number represents.']});
  }
  const reporting=lesson&&clear&&precisionNote(lesson.source,lesson.plan,lines.at(-1)?.result?.[1]);
  if(reporting)sections.push({title:'Rounding',lines:[reporting]});
  const prompt=clear?(matched?'Let’s check your work against the question.':'I can check the arithmetic separately from the setup.'):
    'I can’t verify the setup from this reading. Check the symbols or send a close-up of one line with its units.';
  return {prompt,sections};
}
