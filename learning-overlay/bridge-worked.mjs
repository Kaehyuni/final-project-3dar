import {precisionNote} from './bridge-precision.mjs';
import {formulaFor} from './bridge-formulas.mjs';
import {renderBreakdown} from './bridge-breakdown.mjs';
import {parseEquation,countAtoms} from './bridge-atoms.mjs';

// Only the separate reference problem carries calculated values. Worksheet
// fields and checks work directly on the student's own entries in this view.
function part(tag,text,cls){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function action(text,cls,onClick){
  const node=part('button',text,cls);
  node.type='button';
  node.addEventListener('click',onClick);
  return node;
}
function field(label,unit,cls='bridge-number'){
  const input=part('input','',cls);
  input.type='text';
  input.autocomplete='off';
  input.spellcheck=false;
  input.maxLength=cls==='bridge-number'?20:200;
  if(cls==='bridge-number')input.inputMode='decimal';
  input.setAttribute('aria-label',label+(unit?' in '+unit:''));
  input.placeholder='…';
  // The attachment review is itself inside the chat form.
  input.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.isComposing)event.preventDefault();
  });
  return input;
}

// Keep the result with its operands. A fraction occupies one column, however
// many values are stacked in it. Leave long rows scrollable within the step.
function mathRow(content,label,columns=0){
  const row=part('div','','bridge-math-row');
  row.setAttribute('role','group');
  row.setAttribute('aria-label',label);
  row.append(content);
  if(typeof ResizeObserver==='undefined'){
    row.tabIndex=0;
    return row;
  }
  // Preserve leading zeros, signs and trailing significant digits in a long
  // entry. Only its own box expands when it needs more room.
  const inputs=Array.from(content.querySelectorAll('input'));
  function sizeEntry(input){
    const chars=input.value.replace(/[.,]/g,'').length;
    const digits=chars+(input.value.length-chars)/2;
    input.style.minWidth=digits?'max(40px, '+digits+'ch + 6px)':'';
  }
  function updateScroll(){
    if(row.scrollWidth>row.clientWidth+1)row.tabIndex=0;
    else row.removeAttribute('tabindex');
  }
  if(columns)row.addEventListener('input',event=>{
    sizeEntry(event.target);
    updateScroll();
  });
  function fit(width){
    if(columns){
      // Measure units and signs using the actual font, including subscripts.
      for(const input of inputs)input.style.minWidth='';
      const fixed=content.getBoundingClientRect().width-columns*inputs[0].getBoundingClientRect().width;
      const size=Math.floor((width-fixed)/columns);
      row.style.setProperty('--field-size',Math.min(104,Math.max(40,size))+'px');
      inputs.forEach(sizeEntry);
    }else{
      // Scale a worked calculation down only as far as the readable minimum.
      const ratio=width/content.getBoundingClientRect().width;
      const font=parseFloat(getComputedStyle(content).fontSize);
      content.style.fontSize=Math.min(18,Math.max(12,Math.floor(font*ratio*10)/10))+'px';
    }
    updateScroll();
  }
  // The content height may change after fitting. Ignore height-only changes
  // and finish the active resize notification before updating the layout.
  let previous,frame;
  const observer=new ResizeObserver(([{contentRect:{width}}])=>{
    if(width===previous)return;
    previous=width;
    cancelAnimationFrame(frame);
    if(width)frame=requestAnimationFrame(()=>fit(width));
  });
  observer.observe(row);
  return row;
}

function exampleFraction(top,bottom){
  const fraction=part('span','','learning-fraction');
  fraction.setAttribute('role','math');
  fraction.setAttribute('aria-label',top+' divided by '+bottom);
  fraction.append(part('span',top,'top'),part('span',bottom,'bottom'));
  return fraction;
}

function exampleMath(text){
  // Authored examples can contain several successive conversion factors.
  // Only split explicit, parenthesized divisions, never units such as g/mol.
  const line=part('div','','learning-unit-chain');
  let cursor=0;
  for(const match of text.matchAll(/\(([^()]+?) (?:÷|\/) ([^()]+?)\)/g)){
    line.append(text.slice(cursor,match.index),exampleFraction(match[1],match[2]));
    cursor=match.index+match[0].length;
  }
  line.append(text.slice(cursor));
  return mathRow(line,'Worked calculation');
}

export function unitHint(row,reverse){
  if(reverse){
    return row.top
      ? 'Look for '+row.start+' above and below the line. Try flipping the factor.'
      : 'Where should liters go to leave moles per liter? Try flipping the factor.';
  }
  if(row.start===row.bottom)return row.start+' cancels. '+row.end+' remains.';
  return 'The units give '+row.end+'. Keep the denominator in your result.';
}
function conversion(row,title,index,formula){
  const box=part('div','','bridge-conversion');
  if(row.label&&row.label!==formula&&!row.label.includes('='))box.append(part('div',row.label,'bridge-row-label'));
  const name=title+(row.label?' · '+row.label:'');
  function cell(role,unit){
    const cell=part('span','','bridge-quantity');
    cell.append(field(name+' · '+role,unit),part('span',unit||'unitless','bridge-unit'));
    return cell;
  }
  if(row.operands?.length){
    const expression=part('div','','bridge-expression');
    let term,columns=1;
    for(const [i,{label,unit}] of row.operands.entries()){
      const field=cell(label,unit);
      const operator=row.operators[i-1];
      if(!i)term=field;
      else if(operator==='÷'||operator==='/'){
        const fraction=part('span','','learning-fraction');
        term.classList.add('top');
        field.classList.add('bottom');
        fraction.append(term,field);
        term=fraction;
      }else{
        columns++;
        const group=part('span','','bridge-operation');
        const next=part('span','','bridge-operand');
        next.append(part('span',operator),field);
        group.append(term,next);
        term=group;
      }
    }
    const result=part('span','','bridge-operation');
    result.append(part('span','='),cell('Your result',row.end));
    expression.append(term,result);
    // Signed temperatures, heat and enthalpy need the minus key on iOS.
    for(const input of expression.querySelectorAll('input'))input.inputMode='text';
    box.append(mathRow(expression,name,columns+1));
    return box;
  }
  if(!row.start){
    if(row.text)box.append(field(name,'','bridge-text-entry'));
    else{
      const result=cell('Your result',row.end);
      result.firstChild.inputMode='text';
      box.append(result);
    }
    return box;
  }
  const start=cell('Starting amount',row.start),result=cell('Your result',row.end);
  const signed=/^(?:k?J|°C|Δ)/.test(row.start);
  if(signed)for(const slot of [start,result])slot.firstChild.inputMode='text';
  const num=cell('Factor',row.top),den=cell('Factor',row.bottom);
  if(row.scientific||(row.start==='nm'&&row.end==='m')){
    for(const slot of [start,num,den,result])slot.firstChild.inputMode='text';
  }
  const factor=part('span','','learning-fraction');
  const chain=part('div','','bridge-chain');
  chain.append(start,part('span','×'),factor,part('span','='),result);
  const feedback=part('p','','bridge-unit-note');
  feedback.setAttribute('role','status');
  let reverse=row.reverse??(index%2===0);
  function reset(){
    feedback.textContent='';
    box.removeAttribute('data-check');
  }
  function orient(){
    reset();
    const [top,bottom]=reverse?[den,num]:[num,den];
    for(const [slot,position] of [[top,'top'],[bottom,'bottom']]){
      slot.className='bridge-quantity '+position;
      const unit=slot.lastChild.textContent;
      slot.firstChild.setAttribute('aria-label',name+' · '+position+' of factor in '+unit);
    }
    // Move each value with its unit when the learner takes the reciprocal.
    factor.replaceChildren(top,bottom);
  }
  const flip=action('Flip factor','bridge-flip',()=>{
    reverse=!reverse;
    orient();
    feedback.textContent='Now '+factor.firstChild.lastChild.textContent+' over '+factor.lastChild.lastChild.textContent+'.';
  });
  const check=action('Check units','bridge-check',()=>{
    reset();
    if(reverse){
      box.dataset.check='retry';
      feedback.textContent=unitHint(row,true);
      return;
    }
    const numbers=[start,num,den].map(slot=>slot.firstChild.value.trim());
    const valid=(raw,i)=>{
      const n=raw.replace(/−/g,'-');
      return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(n)&&Number.isFinite(Number(n))&&(signed&&i===0||Number(n)>0);
    };
    if(!numbers.every(valid)){
      feedback.textContent=signed?'Enter the signed starting amount and a positive numerator and denominator.':'Enter positive numbers for the starting amount and both parts of the factor.';
      return;
    }
    box.dataset.check=row.start===row.bottom?'cancel':'ratio';
    feedback.textContent=unitHint(row,false)+' Check your numbers and finish the calculation yourself.';
  });
  orient();
  box.addEventListener('input',event=>{if(!result.contains(event.target))reset();});
  const controls=part('div','','bridge-checks');
  controls.append(flip,check);
  box.append(mathRow(chain,name,3),controls,feedback);
  return box;
}

// A fraction such as 7/2 is a valid intermediate trial in the handout.
// Scale the entire trial by a common denominator to check atom counts exactly.
const gcd=(a,b)=>b?gcd(b,a%b):a;
function amount(text){
  const match=/^(\d{1,6})(?:\/(\d{1,3})|\.(\d{1,3}))?$/.exec(text.trim());
  if(!match||Number(match[2])===0)return null;
  const den=match[2]?Number(match[2]):10**(match[3]?.length||0);
  return [Number(match[1]+(match[3]||'')),den];
}
export function checkCounts(model,values,totals){
  const coeff=values.map(value=>amount(value.trim()||'1'));
  if(coeff.some(n=>!n?.[0]))return 'Use positive coefficients. You can try fractions such as 3/2.';
  const scale=coeff.reduce((n,[,d])=>n*d/gcd(n,d),1);
  const numbers=coeff.map(([n,d])=>n*(scale/d));
  const counts=countAtoms(model,numbers.slice(0,model.left.length),numbers.slice(model.left.length));
  if(!Number.isSafeInteger(scale)||!counts)return 'Try smaller coefficients or simplify the fractions.';
  const uneven=[];
  for(const symbol of model.elements){
    for(const i of [0,1]){
      const raw=totals[symbol][i].trim();
      const charge=symbol==='Charge';
      const quantity=amount(charge?raw.replace(/^[+−-]/,''):raw);
      if(charge&&quantity&&/^[−-]/.test(raw))quantity[0]*=-1;
      const side=i===0?'reactants':'products';
      if(!quantity&&charge)return 'Enter the total signed charge for the '+side+'.';
      if(!quantity)return 'Enter the '+symbol+' count for the '+side+'.';
      if(quantity[0]*scale!==counts[symbol][i]*quantity[1]){
        if(charge)return 'Recheck the total charge on the '+side+' side. Multiply each ion’s signed charge by its coefficient and add.';
        return 'Recount '+symbol+' on the '+side+' side. Multiply the coefficient by the subscript in each formula, then add.';
      }
    }
    if(counts[symbol][0]!==counts[symbol][1])uneven.push(symbol);
  }
  if(uneven.length)return 'Your counts match the formulas. The two sides still differ for '+uneven.join(', ')+'. Adjust a coefficient and recount.';
  if(numbers.some(n=>n%scale))return 'Both sides match. Multiply every coefficient by the same number to clear the fractions.';
  if(numbers.reduce(gcd)>scale)return 'Both sides match. Reduce all coefficients to the smallest whole-number ratio.';
  return model.ionic?'Balanced. The atoms and total charge agree on both sides.':'Balanced. Each element has the same count on both sides.';
}
function atomTable(model,cell){
  const table=part('table','','bridge-balance');
  const headings=part('tr'),header=part('thead'),body=part('tbody');
  for(const side of ['Reactants','Products']){
    const title=part('th',side);
    title.scope='col';
    headings.append(title);
  }
  header.append(headings);
  for(const symbol of model.elements){
    const row=part('tr');
    for(const i of [0,1]){
      const td=part('td'),pair=part('div','','bridge-atom-pair');
      pair.append(part('strong',symbol),cell(symbol,i));
      td.append(pair);
      row.append(td);
    }
    body.append(row);
  }
  table.append(header,body);
  return table;
}

function worksheetBalance(model){
  const board=part('div','','bridge-balance-board');
  const equation=part('div','','bridge-skeleton');
  const coefficients=[],counts={};
  for(const [index,side] of [model.left,model.right].entries()){
    const group=part('div','','bridge-side');
    for(const [i,formula] of side.entries()){
      const input=field((index?'Product':'Reactant')+' coefficient for '+formula,'','bridge-coefficient');
      input.placeholder='1';
      const term=part('span','','bridge-term');
      if(i)term.append('+ ');
      term.append(input,formula);
      group.append(term);
      coefficients.push(input);
    }
    if(index)equation.append(part('span','→'));
    equation.append(group);
  }
  const table=atomTable(model,(symbol,i)=>{
    const input=field((i?'Products':'Reactants')+' · '+(symbol==='Charge'?'total signed charge':symbol+' atom count'),'','bridge-count');
    input.placeholder='…';
    (counts[symbol]??=[]).push(input);
    return input;
  });
  const status=part('p','','bridge-count-note');
  status.setAttribute('role','status');
  const check=action(model.ionic?'Check atoms and charge':'Check counts','bridge-check-atoms',()=>{
    const totals=Object.fromEntries(model.elements.map(el=>[el,counts[el].map(input=>input.value)]));
    status.textContent=checkCounts(model,coefficients.map(input=>input.value),totals);
  });
  const help=part('a','Balancing handout ↗');
  help.href='/handouts/topics/balancing.pdf';
  help.target='_blank';
  help.rel='noopener';
  const controls=part('div','','bridge-checks');
  controls.append(check,help);
  if(model.ionic){
    equation.tabIndex=0;
    equation.setAttribute('aria-label','Net ionic equation. Scroll across to see both sides.');
    board.classList.add('bridge-ionic');
  }
  board.append(equation,part('p',model.ionic?
    'A blank coefficient means 1. Count the atoms, then add the signed charges on each side. Neutral molecules contribute zero.':
    'A blank coefficient means 1. Count the starting atoms first.'),table,controls,status);
  board.addEventListener('input',()=>{status.textContent='';});
  return board;
}

// Show the arithmetic behind each tally only for the parallel example.
function exampleBalance(equation){
  const model=parseEquation(equation);
  if(!model)return exampleMath(equation);
  const board=part('div','','bridge-balance-board');
  const sides=equation.split('→').map(side=>side.split('+').map(term=>Number(term.trim().match(/^\d+/)?.[0]||1)));
  const skeleton=model.left.join(' + ')+' → '+model.right.join(' + ');
  for(const balanced of [false,true]){
    const trial=balanced?sides:sides.map(side=>side.map(()=>1));
    const counts=countAtoms(model,...trial);
    board.append(part('strong',balanced?'After adjusting coefficients':'Starting atom counts'),
      exampleMath(balanced?equation:skeleton),atomTable(model,(symbol,i)=>{
        const terms=[];
        for(const [j,formula] of (i?model.right:model.left).entries()){
          const atoms=countAtoms({left:[formula],right:[formula]},[1],[1])[symbol]?.[0];
          if(atoms)terms.push(trial[i][j]+' × '+atoms);
        }
        return part('span',terms.join(' + ')+' = '+counts[symbol][i]);
      }));
  }
  return board;
}

function exampleLine([value,top,bottom,result,cancel]){
  const row=part('div','','learning-unit-chain');
  function quantity(text,cls){
    const node=part('span','',cls);
    if(cancel&&text.endsWith(cancel))node.append(text.slice(0,-cancel.length),part('s',cancel));
    else node.textContent=text;
    return node;
  }
  const fraction=exampleFraction(top,bottom);
  if(cancel)fraction.lastChild.replaceWith(quantity(bottom,'bottom'));
  row.append(quantity(value),' × ',fraction,part('span','= '+result));
  return mathRow(row,'Worked conversion');
}

export function withBalance(lesson,text=''){
  if(lesson&&(!lesson.equation||lesson.steps?.some(step=>step.model)))return lesson;
  const model=parseEquation(lesson?.equation||text);
  if(!model)return lesson;
  const example=model.left.includes('N₂')
    ?{equation:'2 H₂ + O₂ → 2 H₂O',problem:'Balance H₂ + O₂ → H₂O.'}
    :{equation:'N₂ + 3 H₂ → 2 NH₃',problem:'Balance N₂ + H₂ → NH₃.'};
  const balance={title:'Balance the molecular equation',model,
    hint:'Count each element on both sides. Multiply each subscript by its coefficient, then add the counts for that element. Change coefficients only.'};
  return {...lesson,prompt:lesson?.prompt||'Start with the same elements on each side of the arrow.',
    steps:[balance,...(lesson?.steps||[])],
    example:lesson?.example||{...example,steps:[{title:'Balance the molecular equation',
      hint:'Count each side, change the coefficients, then count again.',math:example.equation}],answer:example.equation}};
}

export function renderWorksheet(plan,question=plan.question){
  const guide=part('div','','bridge-guide');
  const template=part('section','','bridge-worked bridge-template');
  const heading=part('h4','Your worksheet');
  heading.tabIndex=-1;
  const list=part('ol');
  if(plan.formulaNote)guide.append(part('p',plan.formulaNote,'bridge-formula-note'));
  if(question)guide.append(renderBreakdown(plan.correctedQuestion||question,plan.statedGoal));
  template.append(heading);
  if(plan.prompt)template.append(part('p',plan.prompt));
  const direction=precisionNote(question,plan);
  if(direction)template.append(part('p',direction,'bridge-rounding-note'));
  if(plan.steps.some(step=>step.start||step.rows?.some(row=>row.start))){
    template.append(part('p','Fill in your own numbers. Flip a factor to swap its top and bottom. The unit check looks at placement only.'));
  }else if(plan.steps.some(step=>!step.model)){
    template.append(part('p','Fill in your own values. Use the worked example to check your method.'));
  }
  let index=0;
  for(const step of plan.steps){
    const item=part('li');
    item.append(part('strong',step.title),part('p',step.hint));
    if(step.model)item.append(worksheetBalance(step.model));
    else{
      let previous='';
      for(const row of step.rows||[step]){
        const formula=formulaFor(step,row);
        if(formula&&formula!==previous){
          item.append(mathRow(part('strong',formula,'bridge-step-formula'),step.title+' formula'));
        }
        item.append(conversion(row,step.title,index++,formula));
        previous=formula;
      }
    }
    list.append(item);
  }
  template.append(list);
  guide.append(template);
  if(!plan.example)return guide;
  const jump=node=>{
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'start'});
  };
  const example=renderExample(plan.example,()=>jump(heading));
  template.insertBefore(action('View worked example ↓','bridge-jump',()=>jump(example.querySelector('h4'))),list);
  guide.append(example);
  if(question){
    const links=part('div','','bridge-guide-links');
    links.append(action('Worksheet ↓','bridge-open-sheet',()=>jump(heading)),
      action('Worked example ↓','bridge-open-example',()=>jump(example.querySelector('h4'))));
    guide.prepend(links);
  }
  return guide;
}

export function renderExample(sample,back){
  const example=part('section','','bridge-worked bridge-example');
  const subtitle=part('h4','Worked example');
  subtitle.tabIndex=-1;
  const worked=part('ol');
  for(const step of sample.steps){
    const item=part('li');
    item.append(part('strong',step.title));
    if(step.hint)item.append(part('p',step.hint));
    if(sample.equation&&step===sample.steps[0])item.append(exampleBalance(sample.equation));
    else if(step.math){
      const division=/^([^=÷()]+) (?:÷|\/) ([^=÷×()]+) = (.+)$/.exec(step.math);
      if(division){
        const line=part('div','','learning-unit-chain');
        line.append(exampleFraction(division[1],division[2]),part('span','= '+division[3]));
        item.append(mathRow(line,step.title));
      }else if(/[=×÷≈→]/.test(step.math))item.append(exampleMath(step.math));
      else item.append(part('p',step.math,'bridge-work-note'));
    }
    for(const line of step.lines||[])item.append(exampleLine(line));
    if(step.note)item.append(part('p',step.note,'bridge-work-note'));
    worked.append(item);
  }
  const answer=part('div','','bridge-answer');
  answer.append(part('strong','Example answer'),part('div',sample.answer));
  const backLink=()=>action('↑ Back to your setup','bridge-jump',back);
  example.append(subtitle,part('p',sample.problem));
  if(back)example.append(backLink());
  example.append(worked,answer);
  if(back)example.append(backLink());
  return example;
}
