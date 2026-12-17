import {mountMessageActions} from './bridge-message-actions.mjs';
import {scriptEditor,mountComposerScripts} from './bridge-script-editor.mjs';
import {referenceAnswer} from './bridge-reference.mjs';
import {mountPeriodic} from './bridge-periodic.mjs';
import {mountAttachments} from './bridge-attach.mjs';
import {conversationReply} from './bridge-conversation.mjs';
import {checkWork,photoChoice,splitAttempt,approachRequest,approachHelp} from './bridge-work-check.mjs';
import {facultyRequest,facultyReply} from './bridge-faculty.mjs';
import {precisionHelp,precisionNote} from './bridge-precision.mjs';
import {problemSource} from './bridge-problem-text.mjs';
import {findPrinted,questionKey,suggestPrinted} from './bridge-matching.mjs';
import {formatIndices,renderBreakdown,wordProblem} from './bridge-breakdown.mjs';
import {mountCalculator} from './bridge-calculator.mjs';
import {imageRead,scanImage} from './bridge-image-turn.mjs';
import {mountPhoneControls} from './bridge-mobile.mjs';
import {FILE_LIMIT,TEXT_LIMIT,IMAGE_ACCEPT,cleanText,fileType,checkDocx,transcriptQuestion} from './bridge-reader-guard.mjs';
import {conversionPlan} from './bridge-conversions.mjs';
import {cardPlan} from './bridge-cards.mjs';
import {energyGuide} from './bridge-energy-guides.mjs';
import {physicalGuide} from './bridge-physical-guides.mjs';
import {compositionGuide} from './bridge-composition-guides.mjs';
import {conceptGuide,quantumHelp} from './bridge-concept-guides.mjs';
import {stoichGuide} from './bridge-stoich-guides.mjs';
import {analysisGuide,continuedAnalysis} from './bridge-analysis-guides.mjs';
import {heatPlan} from './bridge-heat.mjs';
import {quantityPlan} from './bridge-quantities.mjs';
import {libraryPlan,sciencePlan} from './bridge-bank.mjs';
import {reviewPlan} from './bridge-review.mjs';
import {archivePlan} from './bridge-archive.mjs';
import {extraPlan} from './bridge-extra.mjs';
import {generatedPlan} from './bridge-course.mjs';
import {explainTitration} from './bridge-titration.mjs';
import {renderWorksheet,renderExample,withBalance} from './bridge-worked.mjs';

const asset='/js/bridge-reader-assets/';
const element=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
const button=(label,fn)=>{const el=element('button',label);el.type='button';el.addEventListener('click',fn);return el;};
const makeLabel=(text,id)=>{const label=element('label',text);label.htmlFor=id;return label;};
const host=globalThis.document?.querySelector('#workspace-assistant');
// Keep measurements in the problem breakdown, never in editable fields.
const cards=new Map();
let cardLoad;
const key=questionKey;

export function setupFor(value){
  const text=cleanText(value).replace(/^(?:please )?(?:solve|explain|help me with)(?: this)?[.:!]?\s+(?=(?:how many|find |calculate |what is ))/i,'');
  if(!text||text.length>TEXT_LIMIT||/^Can we work through these two examples side by side\?/i.test(text))return null;
  // A multi-part question needs one guide for all its targets. Match these
  // before individual skills such as dilution, heat transfer or percent yield.
  const lesson=cardPlan(cards.get(key(text)))||reviewPlan(text)||explainTitration(text)||
    conceptGuide(text)||compositionGuide(text)||physicalGuide(text)||
    analysisGuide(text)||energyGuide(text)||stoichGuide(text)||
    heatPlan(text)||quantityPlan(text)||conversionPlan(text);
  return withBalance(lesson,text);
}

async function resolveRecord(code){
  const id=code%1000000;
  switch(Math.floor(code/1000000)){
    case 0:return generatedPlan('exam-'+id);
    case 1:return generatedPlan('science-practice-'+id);
    case 2:return extraPlan('tutor-extra-'+id);
    case 3:return sciencePlan('BA-'+id);
    case 4:{
      const {studyRecord}=await import('./expanded-practice.mjs');
      const record=await studyRecord(id);
      return record?.record_kind==='practice'?libraryPlan(record):reviewPlan(record?.question);
    }
    case 5:{
      const {archiveBucket}=await import('./tutoring-archive.mjs');
      const archiveCase='CHEM1411-'+String(id).padStart(5,'0');
      const response=await fetch('/data/tutoring-archive/v1/record/'+archiveBucket(archiveCase)+'.bin');
      if(!response.ok)return null;
      const bytes=new Uint8Array(await response.arrayBuffer());
      const data=bytes[0]===31&&bytes[1]===139
        ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
        :JSON.parse(new TextDecoder().decode(bytes));
      const record=data[archiveCase];
      if(!record)return null;
      const plan=await archivePlan({intent:'archived-chat',course:'CHEM 1411',archiveCase,archiveTurn:0,
        title:record.topic,question:record.turns[0][0]},setupFor);
      // An exact printed opener bypasses the archive coach. Keep its follow-up
      // prompts (never the answer text) so asking one continues this worksheet.
      if(plan)plan.followups=record.turns.slice(1).map(([question])=>questionKey(question));
      return plan;
    }
    default:return null;
  }
}

function questionOnly(value){
  // Ignore common help requests on their own line, not parts of the problem.
  return problemSource(cleanText(value)).trim().replace(/^(?:please )?(?:help(?: me)?(?: with this)?|explain(?: this)?(?: step by step)?|solve(?: this)?|show (?:your )?work)[.!: ]*\n+/i,'')
    .replace(/\n+(?:please )?(?:help(?: me)?|explain(?: this)?(?: step by step)?|solve(?: this)?|show (?:your )?work)[.! ]*$/i,'').trim();
}

// Only unedited scans are eligible for a suggested transcription.
// A suggestion is just text until the student checks it against the image.
export async function photoSuggestion(text,lookup=suggestPrinted){
  const match=await lookup(text,resolveRecord,cards.values()).catch(()=>null);
  if(match?.needsConfirmation)return match;
  // A multiplication dot within specific heat units can scan as a dash.
  const units=text.replace(/\b(k?J)\s*\/\s*\((k?g)\s*[-−–]\s*(°C|K)\)/g,'$1/($2·$3)');
  if(units!==text&&heatPlan(units)?.steps)return {question:units,needsConfirmation:true};
  // A common serif-font l/I ambiguity in direct acid titrations.
  if(/\bHCI\b/.test(text)&&/\bNaOH\b/.test(text)){
    const question=text.replace(/\bHCI\b/g,'HCl');
    if(explainTitration(question)?.steps)return {question,needsConfirmation:true};
  }
  return null;
}

export async function planFor(value,lookup=findPrinted,suggest){
  const text=questionOnly(value);
  if(!text||text.length>TEXT_LIMIT)return null;
  if(cardLoad)await cardLoad;
  if(cards.has(key(text)))return setupFor(text);
  if(text.length>=12&&/[\p{L}]/u.test(text)&&(/[\d₀-₉]/.test(text)||text.length>=45)
    &&!/^(?:science (?:practice|bank)|tutor extra|exam|library|open tutoring example|CHEM \d{4})\s+(?:BA-)?\d+/i.test(text)){
    const matched=await lookup(text,resolveRecord).catch(()=>null);
    if(matched)return withBalance(matched);
    if(suggest){
      const proposed=await suggest(text);
      if(proposed?.needsConfirmation)return proposed;
    }
  }
  // A single-object q = mcΔT setup is not a heat balance for two samples.
  if(/\b(?:mix(?:es|ed|ing)?|combin(?:e[ds]?|ing)|poured)\b/i.test(text)&&
    /\b(?:equilibrium|final|mixture)\s+temperature\b/i.test(text)&&
    (text.match(/(?:°\s*C|degrees? Celsius)/gi)||[]).length>=2){
    return physicalGuide(text)||{prompt:'Which samples exchange heat? Check their amounts, starting temperatures and whether any heat escapes.'};
  }
  return setupFor(text);
}

// A readable question and a supported worksheet are separate outcomes.
// Use the same editor after a second correction, even when a plan is missing.
function confirmPhoto(proposed,{update,instruction='',analysis,lookup,lesson},initial){
  const verify=initial===undefined;
  const prompt=verify?(analysis?.review||'Some symbols were hard to read.')+' Compare the text with your photo, then confirm the question.':
    'Let’s break down the problem.';
  return {prompt,showSteps(reply){
    formatIndices(reply.previousElementSibling?.querySelector('p'));
    const intro=reply.querySelector('p');
    const panel=element('div');
    panel.className='bridge-photo-review';
    // The attachment preview already has an editable field and image.
    const draft=reply.closest('#bridge-attachment-review')?.querySelector('#bridge-reader-text');
    const edit=draft||element('textarea');
    if(!draft){
      const original=reply.previousElementSibling?.querySelector('.bridge-sent-link');
      const src=original?.querySelector('img')?.getAttribute('src');
      if(src){
        const show=button('',()=>original.click());
        show.className='bridge-compare-photo';
        const photo=element('img');
        photo.alt='Original worksheet';
        photo.src=src;
        show.append(photo,'Enlarge photo');
        panel.append(show);
      }
      const label=element('label','Check the numbers, units and formulas');
      edit.value=proposed;
      edit.rows=5;edit.spellcheck=false;
      edit.addEventListener('keydown',e=>e.stopPropagation());
      label.append(edit);
      panel.append(label,scriptEditor(edit));
    }
    const limit=TEXT_LIMIT-(instruction.trim().length?instruction.trim().length+2:0);
    const status=element('p');
    status.setAttribute('role','status');
    const feedback=element('div');
    const correct=button('Correct the scan',()=>{
      panel.hidden=false;correct.hidden=true;feedback.hidden=true;
      edit.focus();
    });
    correct.className='bridge-edit-scan';
    correct.hidden=true;
    function breakdown(question,plan){
      const note=plan?.prompt||'Which unit should your answer have? Start by matching that unit to the quantities given.';
      feedback.replaceChildren(renderBreakdown(question),element('p','I don’t have a verified worksheet for this question. '+note));
      feedback.hidden=false;
      panel.hidden=true;
      correct.hidden=Boolean(draft);
    }
    const use=button('Use this question',async()=>{
      const question=cleanText(edit.value);
      if(!question||question.length>limit){
        status.textContent=question?'Keep your question and message under '+TEXT_LIMIT+' characters.':'Enter the question shown in your photo.';
        edit.focus();return;
      }
      use.disabled=true;edit.readOnly=true;status.textContent='';
      try{
        const reference=await lookup?.(question);
        const plan=reference?null:continuedAnalysis(question,lesson)||await planFor(question);
        if(!panel.isConnected)return;
        update?.(question);
        if(!reference&&!plan?.steps?.length){
          if(intro)intro.textContent='Here’s the breakdown of your confirmed question.';
          breakdown(question,plan);
          const target=draft||correct;
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'nearest'});
          return;
        }
        if(intro)intro.textContent=reference?.prompt||'Worksheet based on the question you confirmed.';
        panel.remove();correct.remove();feedback.remove();
        (reference||makeGuide(plan,question)).showSteps(reply);
        const first=reply.querySelector('.bridge-open-sheet');
        first?.focus({preventScroll:true});
        first?.scrollIntoView({block:'nearest'});
      }catch{
        status.textContent='The worksheet could not load. Please try again.';
      }finally{use.disabled=false;edit.readOnly=false;}
    });
    use.className='bridge-confirm-question';
    panel.append(use,status);
    reply.append(correct,panel,feedback);
    if(!verify)breakdown(proposed,initial);
  }};
}

// Formula-only tasks may have no ordinary digits or intact question mark.
function chemistryScan(value){
  return wordProblem(value)||/[₀-₉⁺⁻→⟶]|->|ΔH|\b(?=\w*[a-z\d])(?:[A-Z][a-z]?\d*){2,}\b/.test(value)||
    /\b(?:stoichiometry|reactants?|equations?|combustion|chemical|empirical formula|molecular formula|oxidation|titration|enthalpy)\b/i.test(value);
}

export async function guideFor(value,existing,recovered,scan={}){
  const question=questionOnly(value);
  // A review may already contain work. Its input listener invalidates it
  // on any edit, so sending an unchanged question can move the same guide.
  if(existing?.bridgePlan)return makeGuide(existing.bridgePlan,question,existing);
  const {fromImage,analysis}=scan;
  const plan=recovered?.correctedQuestion===value?recovered:
    continuedAnalysis(question,scan.lesson)||await planFor(question,findPrinted,fromImage?photoSuggestion:null);
  if(plan?.needsConfirmation)return confirmPhoto(plan.question,scan);
  if(fromImage&&(analysis?.uncertain||analysis?.review))return confirmPhoto(value,scan);
  if((fromImage||scan.update)&&!plan?.steps?.length&&(plan||chemistryScan(value)))return confirmPhoto(value,scan,plan||null);
  if(!plan&&!wordProblem(question))return null;
  return makeGuide(plan||{prompt:'I can’t identify a reliable calculation setup yet. Please confirm the target, units and any missing relationships.'},question);
}

function makeGuide(plan,value,existing){
  if(!plan)return null;
  const source=plan.contextSource||(plan.question&&questionKey(plan.question)!==questionKey(value)?plan.question:value);
  const prompt=plan.contextSource?'I used the measurements from your earlier question.':source!==value?source:'Let’s break down the problem.';
  return {prompt,showSteps:reply=>{
    formatIndices(reply.previousElementSibling?.querySelector('p'));
    if(!plan.steps?.length){
      reply.append(renderBreakdown(source),element('p',plan.prompt));
      return;
    }
    const guide=existing||renderWorksheet(plan,source);
    guide.bridgePlan=plan;
    reply.append(guide);
    reply.bridgeLesson={guide,plan,source:plan.correctedQuestion||source};
    const conversion=plan.steps.at(-1);
    if(conversion.start==='g'&&conversion.end==='mol')reply.bridgeMassQuestion=value;
  }};
}

// Help with the same setup, even over several short follow-ups. Keep the
// original DOM in place so a hint never overwrites the student's entries.
export function worksheetHelp(text,lesson){
  if(!lesson)return null;
  const match=/^(?:please )?(?:(?:can|could|would) you )?(?:please )?(break (?:it|that|this|the problem) down|walk me through (?:it|this)|(?:give me )?a? ?hint|next step|explain (?:it |this )?step by step|(?:show|give)(?: me)? (?:your |the |a |an )?(?:complete )?(?:worked )?(?:work|steps|solution|answer|example))(?: please)?[.!?]*$/i.exec(text);
  if(!match)return null;
  const {plan,guide,index=0}=lesson;
  const step=plan.steps[index%plan.steps.length];
  const example=/^(?:show|give)/i.test(match[1])&&!/hint/i.test(match[1])&&plan.example;
  const prompt=example?'Here’s the same method with different numbers. Your entries are still on your worksheet.':
    'Step '+(index%plan.steps.length+1)+' · '+step.title+'\n'+step.hint+
    (plan.steps.length>1?'\nAsk for the next step when you’re ready.':'');
  return {prompt,keepContext:true,showSteps(reply){
    const back=()=>{
      const target=guide.querySelector('.bridge-template h4');
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    };
    reply.bridgeLesson={...lesson,index:example?index:index+1};
    const section=element('div');
    section.className='bridge-guide';
    if(example)section.append(renderExample(example,back));
    else{
      const jump=button('Go to my worksheet',back);
      jump.className='bridge-jump';
      section.append(jump);
    }
    reply.append(section);
  }};
}

// Keep a reference to the original worksheet, never a copy of its live inputs.
// Only a consecutive follow-up inherits this reference. A new question or
// clearing the chat breaks the chain.
function coaching({prompt,sections=[],precisionContext},lesson){
  return {prompt,keepContext:true,showSteps(reply){
    if(lesson)reply.bridgeLesson=lesson;
    if(precisionContext)reply.bridgePrecision=precisionContext;
    if(!sections.length)return;
    const container=element('div');
    container.className='bridge-feedback';
    for(const {title,lines} of sections){
      const block=element('section');
      block.append(element('h4',title));
      for(const line of lines)block.append(element('p',line));
      container.append(block);
    }
    const target=lesson?.guide?.querySelector('.bridge-template h4');
    if(target)container.append(button('Back to my worksheet',()=>{
      target.focus({preventScroll:true});target.scrollIntoView({block:'start'});
    }));
    reply.append(container);
  }};
}

async function teachingInfo(request){
  const {prompt,faculty}=await facultyReply(request);
  return {prompt,keepContext:true,showSteps(reply){reply.bridgeFaculty=faculty;}};
}

async function referenceHelp(text,lesson,previous){
  const info=await referenceAnswer(text,previous);
  if(!info)return null;
  return {prompt:info.text,keepContext:true,showSteps(reply){
    reply.bridgeReference=info;
    if(lesson)reply.bridgeLesson=lesson;
    if(!info.element&&!info.table)return;
    const form=host.querySelector('.chat-form');
    const open=button(info.element?'Show in periodic table':'Open periodic table',()=>form.showElement(info.element));
    open.className='bridge-jump';
    reply.append(open);
  }};
}

function followup(text,lesson,previousPrecision){
  const quantum=quantumHelp(text);
  if(quantum)return coaching(quantum,lesson);
  const conversation=conversationReply(text,Boolean(lesson));
  if(conversation)return coaching({prompt:conversation},lesson);
  const precision=precisionHelp(text,lesson?.source,lesson?.plan,previousPrecision);
  if(precision){
    // Students may already have entered a rounded result. Explain the
    // display they chose without calculating a missing answer for them.
    const last=lesson?.guide?.querySelectorAll('.bridge-template .bridge-number');
    const value=last?.[last.length-1]?.value.trim();
    if(value&&precision.sections.some(s=>s.title==='Your problem')){
      const note=precisionNote(lesson.source,lesson.plan,value);
      if(note.startsWith(value+' shows')&&note!==precision.prompt){
        const direction=precisionNote(lesson.source,lesson.plan);
        const detail=precision.prompt.includes(direction)?note.replace(direction,'').trim():note;
        precision.sections.find(s=>s.title==='Your problem').lines.push(detail);
      }
    }
    return coaching(precision,lesson);
  }
  if(lesson&&approachRequest(text))return coaching(approachHelp(lesson),lesson);
  return worksheetHelp(text,lesson);
}

async function inspectWork(text,options){
  const {mathInput}=await import('./math-engine.js');
  const info=checkWork({...options,text,mathInput});
  const {lesson,instruction}=options;
  if(info&&instruction){
    const precision=precisionHelp(instruction,lesson?.source,lesson?.plan);
    if(precision)info.sections.push({title:'How to round',lines:[precision.prompt]},...precision.sections);
  }
  return info;
}

// Use only arithmetic rows the student has actually filled in. Read
// operations from the template itself so a partially filled expression
// can never be mistaken for a completed calculation.
function enteredWork(lesson){
  const fields=lesson.guide.querySelectorAll('.bridge-template .bridge-expression');
  const rows=lesson.plan.steps.flatMap(step=>step.rows||[step]).filter(row=>row.operands?.length);
  if(rows.length!==fields.length)return '';
  const lines=[];
  for(const [i,row] of rows.entries()){
    const values=[...fields[i].querySelectorAll('input')].map(field=>field.value.trim());
    const result=values.pop();
    if(values.length!==row.operands.length||!values.every(Boolean))continue;
    const expression=values.map((value,k)=>(k?' '+row.operators[k-1]+' ':'')+value).join('');
    lines.push(expression+(result?' = '+result:''));
  }
  return lines.join('\n');
}

// Allow a student to fix OCR in the same turn. Never treat an uncertain
// operator as a fact or run an unconfirmed calculation through the solver.
function workReview(text,info,options,update,confirm){
  const {lesson,lookup}=options;
  const prompt=confirm?'I’m not sure I read every symbol correctly. Compare this line with your photo.':info.prompt;
  return {prompt,keepContext:true,showSteps(reply){
    if(lesson)reply.bridgeLesson=lesson;
    const feedback=element('div');
    function show(result){
      if(lookup){
        result.showSteps(feedback);
        reply.bridgeReference=feedback.bridgeReference;
      }else coaching(result,lesson).showSteps(feedback);
    }
    if(!confirm)show(info);
    reply.append(feedback);
    if(!update)return;
    const review=element('div');
    review.className='bridge-photo-review';
    const label=element('label',lookup?'Check the symbol, spelling and charge':'Check the numbers, units and signs');
    const field=element('textarea');
    field.rows=3;field.maxLength=TEXT_LIMIT;field.spellcheck=false;field.value=text;
    label.append(field);
    const status=element('p');
    status.setAttribute('role','status');
    const edit=button('Correct the scan',()=>{
      review.hidden=false;edit.hidden=true;field.focus();
    });
    const use=button(lookup?'Use this question':'Check this work',async()=>{
      const value=cleanText(field.value);
      if(!value||value.length+options.instruction.length+2>TEXT_LIMIT){
        status.textContent=lookup?'Enter one element or ion question.':'Enter one step with its operation and units.';return;
      }
      use.disabled=true;
      try{
        const result=lookup?await lookup(value):await inspectWork(value,options);
        if(!reply.isConnected)return;
        if(!result){
          status.textContent=lookup?'Try the element name or the ion formula with its charge.':'Include an operation such as 8.5 ÷ 2.0. Check the decimal points and try again.';return;
        }
        update(value);
        feedback.replaceChildren();
        show(result);
        reply.querySelector('p').textContent=result.prompt;
        review.hidden=true;edit.hidden=false;
        edit.focus({preventScroll:true});
        reply.scrollIntoView({block:'start'});
      }finally{use.disabled=false;}
    });
    field.addEventListener('keydown',e=>e.stopPropagation());
    review.hidden=!confirm;edit.hidden=confirm;
    review.append(label,scriptEditor(field),use,status);
    edit.className='bridge-edit-scan';
    reply.append(edit,review);
  }};
}

async function readAttachment({text,instruction,existing,interpretation,analysis,fromImage,update,lesson}){
  const previous=previousLesson()?.bridgeFaculty;
  const request=facultyRequest(instruction,previous)||facultyRequest(text,previous);
  if(request)return teachingInfo(request);
  const choice=photoChoice(text);
  if(choice)return {choice};
  // A photographed problem still gets the full guided worksheet, even
  // when the caption asks “Can you check this?” or contains a formula.
  const calculator=Boolean(analysis?.calculator);
  const scan={fromImage,update,analysis,instruction,lesson};
  const parts=calculator?null:splitAttempt(text);
  const caption=parts?.question||instruction;
  const work=parts?.work||text;
  const problemText=wordProblem(text)||Boolean(conceptGuide(text));
  if(!calculator&&!parts&&!existing&&!interpretation&&!problemText&&!wordProblem(instruction)&&text.length<=250){
    const prior=previousLesson()?.bridgeReference;
    const lookup=value=>referenceHelp(value,lesson,prior);
    const reference=await lookup(text);
    if(reference&&fromImage&&update&&(analysis?.uncertain||analysis?.review))return confirmPhoto(text,{...scan,lookup});
    if(reference)return update?workReview(text,reference,{lookup,lesson,instruction},update,analysis?.uncertain):reference;
  }
  if(!calculator&&!parts&&(existing||interpretation||problemText||fromImage&&analysis?.review||continuedAnalysis(text,lesson))){
    const guide=await guideFor(text,existing,interpretation,scan);
    if(guide){
      if(!instruction)return guide;
      return {...guide,showSteps(reply){
        guide.showSteps?.(reply);
        if(reply.bridgeLesson){
          const precision=precisionHelp(instruction,text,reply.bridgeLesson.plan);
          if(!precision)return;
          reply.append(element('p',precision.prompt));
          coaching(precision,reply.bridgeLesson).showSteps(reply);
        }
      }};
    }
  }
  // A photo can also be a student's attempt at a question in the caption.
  const problem=wordProblem(caption)?await planFor(caption):null;
  const context=problem?.steps?{source:caption,plan:problem}:wordProblem(caption)?null:lesson;
  const options={instruction,lesson:context,attachment:true,calculator};
  const check=await inspectWork(work,options);
  if(check){
    const verify=fromImage&&analysis?.uncertain;
    const revise=parts&&update?value=>update(parts.question+'\n'+value):update;
    const response=workReview(work,check,options,analysis?.snapshot?null:revise,verify);
    if(!problem?.steps)return response;
    const worksheet=makeGuide(problem,caption);
    return {prompt:response.prompt,showSteps(reply){
      response.showSteps(reply);
      worksheet.showSteps(reply);
    }};
  }
  return followup(text,lesson)||guideFor(text,existing,interpretation,scan);
}

function previousLesson(){
  const target=host.querySelector('.chat-form')?.bridgeReplyTarget?.();
  if(target!==undefined)return target;
  const replies=host.querySelectorAll('.chat-log .chat-message.assistant:not(.chat-working)');
  return replies[replies.length-1];
}

async function recordGuide(kind,record,question){
  const course=record?.course||record?.courses?.[0];
  if(!/^CHEM\b/.test(course||''))return null;
  let plan;
  try{
    if(kind==='library'&&record.record_kind==='practice')plan=await libraryPlan(record);
    else if(kind==='library'&&record.record_kind==='question')plan=reviewPlan(record.question);
    else if(kind==='exam'){
      const previous=previousLesson()?.bridgeLesson;
      if(previous&&previous.plan.examId===record.id&&question!=='question'){
        const help=worksheetHelp(question==='worked-example'?'Show your work':'next step',previous);
        if(question==='answer')help.prompt='Use your worksheet to check the setup.';
        return help;
      }
      plan=await generatedPlan(record.id);
      if(plan)plan.examId=record.id;
    }
    else if(kind==='learning'&&record.intent==='archived-chat'){
      if(record.archiveTurn>0){
        const previous=previousLesson()?.bridgeLesson;
        if(previous&&previous.plan.archiveCase===record.archiveCase)return worksheetHelp('next step',previous);
      }
      plan=await archivePlan({...record,exampleQuestion:record.exampleQuestion||question},setupFor);
      if(plan)plan.archiveCase=record.archiveCase;
    }
    else if(kind==='learning'&&/^tutor-extra-\d+$/.test(record.scenarioId))plan=await extraPlan(record.scenarioId);
    else if(kind==='learning'&&/^(practice|worked|hint)$/.test(record.intent)){
      const id=record.scenarioId||'';
      if(/^BA-\d+$/.test(id))plan=await sciencePlan(id);
      else if(/^science-practice-\d+$/.test(id))plan=await generatedPlan(id);
      else return null;
    }else return null;
  }catch{
    return {prompt:'The practice example couldn’t load. Please try this question again.'};
  }
  if(!plan)return null;
  return makeGuide(withBalance(plan),kind==='exam'?record.question:question);
}

// Keep short follow-ups scoped to the immediately preceding worksheet.
// Resetting the log or changing topics removes the context automatically.
export function massFollowup(question,previous){
  if(!previous)return null;
  if(/^why (?:is|are|do we put) .{1,35} (?:on the bottom|in the denominator)\??$/i.test(question)){
    return {prompt:'You started with grams. Put grams below the fraction bar so they cancel the grams you started with. The molar mass tells you how many grams go with one mole. Which unit is left on top?',
      showSteps:reply=>{reply.bridgeMassQuestion=previous;}};
  }
  if(!/^(?:please )?(?:give me |show me |can i have )?an? easier (?:one|problem|example)[.!?]?$/i.test(question))return null;
  const used=new Set([...previous.matchAll(/\d+(?:\.\d+)?/g)].map(m=>Number(m[0])));
  let mass=10;
  while(used.has(mass)||used.has(3*mass))mass+=10;
  const example={problem:'How many moles are in '+3*mass+' g of a compound with a molar mass of '+mass+' g/mol?',
    steps:[{title:'Cancel grams',hint:'Match the grams in the starting amount with grams below the bar. Divide to find the moles.',
      lines:[[3*mass+' g','1 mol',mass+' g','3 mol','g']]}],answer:'3 mol'};
  return {prompt:'Here’s a simpler example. Use the same unit placement on your worksheet.',
    showSteps:reply=>reply.append(renderExample(example))};
}

// Re-encode pixels locally to omit the original file, filename and metadata.
function previewJPEG(source){
  const copy=element('canvas');
  try{
    for(const edge of [1800,1200,800]){
      const scale=Math.min(1,edge/Math.max(source.width,source.height));
      copy.width=Math.max(1,Math.round(source.width*scale));
      copy.height=Math.max(1,Math.round(source.height*scale));
      copy.getContext('2d').drawImage(source,0,0,copy.width,copy.height);
      const src=copy.toDataURL('image/jpeg',.88);
      if(src.startsWith('data:image/jpeg;')&&src.length<=1.5*1024*1024)return src;
    }
  }finally{copy.width=copy.height=0;}
}

function attachImage(question,src){
  const link=button('',()=>{
    const dialog=element('dialog');
    dialog.className='bridge-photo-dialog';
    dialog.setAttribute('aria-label','Worksheet image');
    const full=element('img');
    full.src=src;
    full.alt='Worksheet image';
    dialog.append(button('Close',()=>dialog.close()),full);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
    document.body.append(dialog);
    dialog.showModal();
  });
  link.className='bridge-sent-link';
  link.setAttribute('aria-label','Enlarge worksheet image');
  const img=element('img');
  img.className='bridge-sent-image';
  img.src=src;img.alt='Worksheet image';
  link.append(img);
  question.querySelector('p').before(link);
  return link;
}

function mountReader(form){
  const composer=form.querySelector('textarea');
  if(!composer||!form.querySelector('.chat-actions'))return false;
  form.bridgeRecord=recordGuide;
  cardLoad=fetch('/data/bridge-practice.json',{credentials:'omit',signal:AbortSignal.timeout(4500)}).then(r=>r.json()).then(bank=>{
    for(const {id,problem} of bank)cards.set(key(problem),{id,problem});
  }).catch(()=>{}); // Other worksheets still work if the card catalog is offline.
  form.bridgeStudy=value=>{
    const previous=previousLesson();
    const request=facultyRequest(value,previous?.bridgeFaculty);
    if(request)return {faculty:true,resolveProblem:()=>teachingInfo(request)};
    const massHint=massFollowup(value,previous?.bridgeMassQuestion);
    if(massHint){
      return {...massHint,keepContext:true,showSteps(reply){
        reply.bridgeLesson=previous.bridgeLesson;
        massHint.showSteps(reply);
      }};
    }
    const lesson=previous?.bridgeLesson;
    if(lesson?.plan.followups?.includes(questionKey(value)))return worksheetHelp('next step',lesson);
    return followup(value,lesson,previous?.bridgePrecision)||{resolveProblem:async()=>{
      if(!wordProblem(value)||/\b(?:atomic number|protons|electrons)\b/i.test(value)&&value.length<85){
        const reference=await referenceHelp(value,lesson,previous?.bridgeReference);
        if(reference)return reference;
      }
      if(lesson&&!wordProblem(value)){
        const check=/^(?:(?:please|can you|could you) )?(?:check (?:this|my (?:answer|work|setup|calculation))|is (?:this|that|it|my (?:answer|setup|work)) (?:right|correct)|did i (?:do|set) (?:it|this)(?: up)? right)[.!? ]*$/i.test(value);
        if(check||/\d/.test(value)){
          const info=await inspectWork(check?enteredWork(lesson):value,{lesson,instruction:check?value:''});
          if(info)return coaching(info,lesson);
        }
      }
      return guideFor(value,null,null,{lesson});
    }};
  };
  const shortcuts=host.querySelector('.workspace-study-tools');
  const practice=document.querySelector('#bridge-chemistry-practice');
  if(shortcuts&&practice)shortcuts.append(practice);
  const actions=form.querySelector('.chat-actions');
  const send=form.querySelector('button[type="submit"]');
  const baseRequired=composer.required;
  const panel=element('section');
  panel.className='bridge-reader';
  panel.setAttribute('aria-label','Worksheet attachment');
  const picker=element('button','+');
  picker.type='button';
  picker.className='bridge-attachment-plus';
  picker.setAttribute('aria-label','Add photos and files');
  picker.title='Add photos and files';
  const file=element('input');
  file.type='file';
  file.id='bridge-reader-file';
  file.accept=IMAGE_ACCEPT+',.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  file.hidden=true;
  const card=element('div');
  card.className='bridge-attachment-card';
  card.hidden=true;
  const tile=button('',()=>openReview());
  tile.className='bridge-attachment-tile';
  tile.setAttribute('aria-haspopup','dialog');
  tile.setAttribute('aria-controls','bridge-attachment-review');
  tile.setAttribute('aria-expanded','false');
  const remove=button('×',()=>{clear();picker.focus();});
  remove.setAttribute('aria-label','Remove worksheet attachment');
  card.append(tile,remove);
  // Reviewing a scan is optional. Give it its own scrolling surface so
  // a large image or worksheet never pushes the reply box out of view.
  const review=element('dialog');
  review.id='bridge-attachment-review';
  const heading=element('div');
  heading.className='bridge-review-heading';
  const title=element('strong','Review attachment');
  title.id='bridge-review-heading';
  review.setAttribute('aria-labelledby',title.id);
  const done=button('Done',()=>closeReview());
  heading.append(title,done);
  const body=element('div');
  body.className='bridge-review-body';
  review.hidden=true;
  const notice=element('p');
  const imagePreview=element('img');
  imagePreview.className='bridge-attachment-image';
  imagePreview.alt='Preview of attached worksheet';
  imagePreview.hidden=true;
  const pageConfig=element('div');
  pageConfig.hidden=true;
  const page=element('input');
  page.type='number';page.min='1';page.step='1';page.value='1';page.id='bridge-reader-page';
  const pageMax=element('span');
  const state=element('p');
  state.className='bridge-attachment-status';
  state.setAttribute('role','status');
  const text=element('textarea');
  text.id='bridge-reader-text';
  text.placeholder='Type or correct the text from your attachment';
  const count=element('span');
  count.id='bridge-review-count';
  text.setAttribute('aria-describedby',count.id);
  text.rows=4;text.autocomplete='off';text.spellcheck=false;
  const results=element('div');
  let job,doc,loader,selectedFile,url,photo,reading,ticket=0,searchTicket=0,pending=false;
  let sending=false,edited=false,recovered,analysis;
  // Chat options can save the review with an unsent draft. Keep the source
  // file, its name, and any temporary object URLs out of the transcript.
  form.bridgeDraft=()=>selectedFile&&!sending?{id:ticket,text:text.value,image:photo,pending}:null;
  const resetOutput=()=>{searchTicket++;results.replaceChildren();};
  function updateReview(){
    const length=cleanText(text.value).length;
    const caption=cleanText(composer.value).length;
    const total=length+(caption?caption+2:0);
    count.textContent=total+' / '+TEXT_LIMIT+(caption?' incl. message':'');
    count.classList.toggle('bridge-over-limit',total>TEXT_LIMIT);
    explain.disabled=similar.disabled=!length||total>TEXT_LIMIT;
  }
  function openReview(focusText=false){
    if(!review.open){
      review.hidden=false;
      tile.setAttribute('aria-expanded','true');
      body.insertBefore(state,text);
      updateReview();
      review.showModal();
      body.scrollTop=0;
    }
    if(focusText)text.focus();
  }
  function closeReview(){
    if(review.open)review.close();
    review.hidden=true;
    tile.setAttribute('aria-expanded','false');
    if(state.parentNode===body)card.after(state);
  }
  review.addEventListener('cancel',event=>{event.preventDefault();closeReview();});
  review.addEventListener('keydown',event=>event.stopPropagation());
  review.addEventListener('close',()=>{if(!review.open)closeReview();});
  function clear(){
    closeReview();
    delete form.bridgeWorksheet;
    reading?.release?.();
    reading=null;
    sending=false;edited=false;picker.disabled=false;panel.hidden=false;
    ticket++;job?.abort();job=null;
    if(loader)void loader.destroy().catch(()=>{});
    loader=null;doc=null;selectedFile=null;photo=null;pending=false;
    if(url)URL.revokeObjectURL(url);url=null;
    imagePreview.removeAttribute('src');imagePreview.hidden=true;
    recovered=null;text.value='';file.value='';page.value='1';pageConfig.hidden=true;pageMax.textContent='';
    card.hidden=true;
    tile.replaceChildren();tile.removeAttribute('aria-label');
    composer.required=baseRequired;
    state.textContent='';resetOutput();
  }
  function newJob(){
    ticket++;job?.abort();job=new AbortController();
    pending=true;edited=false;recovered=null;analysis=null;resetOutput();text.value='';updateReview();
    return {id:ticket,signal:job.signal};
  }
  const valid=id=>id===ticket&&Boolean(selectedFile);
  function setText(id,value){
    if(!valid(id))return;
    pending=false;
    if(edited)return;
    const raw=cleanText(value);
    const candidate=raw.includes('O,')?explainTitration(raw):null;
    recovered=candidate?.correctedQuestion?withBalance(candidate):null;
    const extracted=recovered?.correctedQuestion||raw;
    text.value=extracted.slice(0,22000);
    updateReview();
    if(analysis?.review&&extracted){state.textContent=analysis.review;return;}
    if(recovered){state.textContent=recovered.formulaNote;return;}
    if(analysis?.uncertain&&extracted){
      state.textContent='Some symbols are unclear. Open the attachment to check the numbers, signs and units.';
      return;
    }
    state.textContent=extracted.length>TEXT_LIMIT?
      'Select and keep just one question, up to '+TEXT_LIMIT+' characters. Check the preview before you continue.':
      extracted?'Check the exponents and units before sending.':
      'No text found. Open Review to type it or try a clearer image.';
  }
  let readerModule,attempt=0,away=false;
  function loadReader(){
    // A failed module request may be cached by the browser. Retry only
    // on demand, with a fresh URL, and share any in-flight import.
    if(!readerModule){
      const retry=attempt?'?v=retry'+attempt:'';
      attempt++;
      readerModule=import(asset+'reader-deps.mjs'+retry).catch(error=>{
        readerModule=null;
        throw error;
      });
    }
    return readerModule;
  }
  async function prepareReader(){
    if(away||navigator.connection?.saveData)return;
    if(navigator.onLine===false){
      window.addEventListener('online',prepareReader,{once:true});
      return;
    }
    if(document.hidden){
      document.addEventListener('visibilitychange',prepareReader,{once:true});
      return;
    }
    try{
      const reader=await loadReader();
      if(!away&&!reading&&await reader.warmReader())performance.mark('bridge-reader-ready');
    }catch{
      // Startup is optional. File selection can still retry the reader.
    }
  }
  window.addEventListener('pagehide',()=>{
    away=true;
    void readerModule?.then(reader=>reader.discardReader(),()=>{});
  });
  window.addEventListener('pageshow',event=>{
    if(event.persisted){away=false;void prepareReader();}
  });
  async function ocr(data,{id,signal},source){
    const loading=readerModule;
    const {readImage}=await loadReader().catch(error=>{
      signal.throwIfAborted();
      if(!loading)throw error;
      return loadReader();
    });
    signal.throwIfAborted();
    return readImage(data,{signal,source,onAnalysis:details=>{
      if(valid(id)&&!edited)analysis=details;
    },onProgress:p=>{
      if(!valid(id))return;
      reading?.progress(p);
      if(!sending&&!edited)state.textContent='Reading image locally… '+Math.round((p||0)*100)+'%';
    }});
  }
  const fail=(error,id)=>{
    if(!valid(id)||error?.name==='AbortError')return;
    pending=false;
    state.textContent='Could not read this file. Try a clear PNG/JPG, an unlocked PDF, or an editable .docx, or type the question below.';
  };
  async function readPage(){
    if(!doc)return;
    const currentDoc=doc;
    const work=newJob();
    const number=page.valueAsNumber;
    if(!Number.isInteger(number)||number<1||number>currentDoc.numPages){
      pending=false;state.textContent='Enter a page from 1 to '+currentDoc.numPages+'.';
      return;
    }
    state.textContent='Reading PDF page '+number+'…';
    let canvas;
    try{
      const activePage=await currentDoc.getPage(number);
      work.signal.throwIfAborted();
      const extract=async pdfPage=>{
        const {items}=await pdfPage.getTextContent();
        return items.map(item=>('str'in item?item.str+(item.hasEOL?'\n':' '):'')).join('');
      };
      const content=await extract(activePage);
      work.signal.throwIfAborted();
      if(/[\p{L}\p{N}]/u.test(content.replace(/^\s*\d+\s*$/,''))) {
        if(number===1){
          const next=currentDoc.numPages>1?async()=>extract(await currentDoc.getPage(2)):null;
          const question=await transcriptQuestion(content,next).catch(()=>null);
          work.signal.throwIfAborted();
          if(question){
            setText(work.id,question);
            state.textContent='Found the first question in this chat. Review the formulas and units before sending.';
            return;
          }
        }
        setText(work.id,content);return;
      }
      work.signal.throwIfAborted();
      state.textContent='This PDF page looks scanned. Reading the image…';
      const viewport1=activePage.getViewport({scale:1});
      if(!(viewport1.width>0&&viewport1.height>0))throw Error('Invalid PDF size');
      const scale=Math.min(2.3,2000/Math.max(viewport1.width,viewport1.height));
      const viewport=activePage.getViewport({scale});
      canvas=element('canvas');
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      const render=activePage.render({canvas,viewport});
      const cancel=()=>render.cancel();
      work.signal.addEventListener('abort',cancel,{once:true});
      try{await render.promise;}finally{work.signal.removeEventListener('abort',cancel);}
      work.signal.throwIfAborted();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('Image unavailable');
      setText(work.id,await ocr(blob,work,canvas));
    }catch(error){fail(error,work.id);}
    finally{if(canvas){canvas.width=0;canvas.height=0;}}
  }
  async function readFile(input,snapshot){
    if(sending)return;
    const kind=fileType(input);
    if(!kind||!input.size||input.size>FILE_LIMIT){
      state.textContent='Choose a non-empty image, PDF, or DOCX up to 15 MB. For photos, PNG or JPEG work in the most browsers.';
      return;
    }
    clear();selectedFile=input;composer.required=false;
    notice.textContent='Check numbers and units. The file stays in this browser.';
    const name=element('span',input.name||'Pasted image');
    name.className='bridge-attachment-name';
    tile.replaceChildren();
    if(kind==='image'){
      url=URL.createObjectURL(input);
      const thumb=element('img');thumb.alt='';thumb.src=url;
      tile.append(thumb);imagePreview.src=url;imagePreview.hidden=false;
    }else{
      const badge=element('span',kind==='pdf'?'PDF':'Word');
      badge.className='bridge-attachment-badge';tile.append(badge);
    }
    tile.append(name,element('strong','Review'));tile.setAttribute('aria-label','Review '+name.textContent);card.hidden=false;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)card.animate?.([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:170,easing:'ease-out'});
    const work=newJob();
    const imageJob=kind==='image'?imageRead(input,work.signal):null;
    reading=imageJob;
    // The built-in calculator already has exact text. Make it reviewable
    // immediately, even while the local thumbnail is still decoding.
    const display=snapshot?[snapshot.expression,snapshot.result].filter(Boolean).join(' = '):'';
    if(snapshot){text.value=display;updateReview();}
    state.textContent='Opening the file on this device…';
    try{
      if(kind==='image'){
        const imageUrl=url;
        let image;
        try{image=await createImageBitmap(input);}
        catch{
          if(!valid(work.id))return;
          const decoded=new Image();decoded.src=imageUrl;
          try{await decoded.decode();image=decoded;}
          catch{
            if(!valid(work.id))return;
            pending=false;imagePreview.hidden=true;
            tile.querySelector('img')?.remove();
            state.textContent='This browser could not open that image. Convert it to PNG or JPEG, or open the preview to type the question.';
            return;
          }
        }
        const width=image.width,height=image.height;
        const scale=Math.min(1,2200/Math.max(width,height));
        const canvas=element('canvas');
        try{
          canvas.width=Math.max(1,Math.floor(width*scale));canvas.height=Math.max(1,Math.floor(height*scale));
          work.signal.throwIfAborted();
          const context=canvas.getContext('2d');
          context.fillStyle='white';
          context.fillRect(0,0,canvas.width,canvas.height);
          context.drawImage(image,0,0,canvas.width,canvas.height);
          photo=previewJPEG(canvas);
          imageJob.setDecoded();
          if(photo)notice.textContent='Check numbers and units. Saved chats and downloads include a local image copy.';
          if(snapshot){
            analysis={calculator:true,snapshot:true};
            setText(work.id,display);
            state.textContent='Calculator attached. Open to review before sending.';
            return;
          }
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
          if(!blob)throw Error('Image unavailable');
          work.signal.throwIfAborted();
          setText(work.id,await ocr(blob,work,canvas));
        }finally{image.close?.();canvas.width=0;canvas.height=0;}
      }else{
        const bytes=await input.arrayBuffer();
        work.signal.throwIfAborted();
        if(kind==='docx'){
          checkDocx(bytes);
          const {readDocx}=await import(asset+'docx.mjs');
          setText(work.id,await readDocx(bytes));
        }else{
          const pdfjs=await import(asset+'pdf.mjs');
          work.signal.throwIfAborted();
          pdfjs.GlobalWorkerOptions.workerSrc=asset+'pdf.worker.mjs';
          loader=pdfjs.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,useWasm:false,
            cMapUrl:asset+'cmaps/',cMapPacked:true,standardFontDataUrl:asset+'standard_fonts/',
            iccUrl:asset+'iccs/',maxImageSize:12000000,stopAtErrors:true});
          const loaded=await loader.promise;
          if(!valid(work.id))return;
          doc=loaded;pageConfig.hidden=false;page.value='1';page.max=String(loaded.numPages);
          pageMax.textContent=' of '+loaded.numPages;
          await readPage();
        }
      }
    }catch(error){fail(error,work.id);}
    finally{imageJob?.done();}
  }
  file.addEventListener('change',()=>{const selected=file.files?.[0];file.value='';if(selected)void readFile(selected);});
  form.addEventListener('paste',e=>{
    const image=[...(e.clipboardData?.files||[])].find(x=>x.type.startsWith('image/'));
    if(image){e.preventDefault();void readFile(image);}
  });
  // Don't send an earlier page's draft while the page number is being changed.
  page.addEventListener('input',()=>{
    if(!doc)return;
    ticket++;job?.abort();pending=false;text.value='';resetOutput();updateReview();
    state.textContent='Choose Read this page to load the selected PDF page.';
  });
  page.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();void readPage();}
  });
  pageConfig.append(makeLabel('PDF page',page.id),page,pageMax,button('Read this page',readPage));
  text.addEventListener('input',()=>{
    edited=true;recovered=null;resetOutput();updateReview();
    state.textContent=!text.value.trim()?'Type the question here or attach a clearer image.':
      explain.disabled?'Shorten the text or message to fit the character limit.':'Changes saved in your draft.';
  });
  function draft(){
    const value=cleanText(text.value);
    if(!value||value.length>TEXT_LIMIT){
      state.textContent=value?'Shorten the attachment text to '+TEXT_LIMIT+' characters.':'Type the question from your attachment here.';
      text.focus();return '';
    }
    return value;
  }
  const similar=button('Find similar practice',async()=>{
    const value=draft();if(!value)return;
    resetOutput();
    const current=searchTicket;
    state.textContent='Searching the existing indexed library…';
    try{
      const library=await import('./full-library.mjs');
      const [manifest,matches]=await Promise.all([
        library.libraryManifest(),library.libraryPage({query:value,kind:'practice'})
      ]);
      if(current!==searchTicket||!selectedFile)return;
      state.textContent='Searched the published library of '+manifest.total.toLocaleString('en-US')+' records. Practice matches are not answers to your worksheet.';
      if(matches.results.length){
        const list=element('ol');
        for(const item of matches.results.slice(0,5))list.append(element('li',item.course+' · '+item.question));
        results.append(element('h3','Published BioBridge practice'),list);
      }else results.append(element('p','No similar practice found. Try selecting just the question.'));
    }catch{
      if(current===searchTicket&&selectedFile)state.textContent='The study library is unavailable. The editable draft is still here.';
    }
  });
  const explain=button('Explain the chemistry setup',async()=>{
    const value=draft();if(!value)return;
    resetOutput();
    const current=searchTicket;
    const guide=await readAttachment({text:value,instruction:composer.value,lesson:previousLesson()?.bridgeLesson,
      interpretation:recovered,analysis,fromImage:reading&&!edited,update:question=>{
        text.value=question;edited=true;recovered=null;updateReview();
        state.textContent='Reading confirmed. Nothing has been sent.';
      }});
    if(current!==searchTicket||!selectedFile)return;
    if(!guide?.prompt){
      results.append(element('p','Check that your question includes the quantities, units and what you need to find. Try one calculation at a time.'));
      return;
    }
    results.append(element('p',guide.prompt));
    guide.showSteps?.(results);
    results.firstElementChild.scrollIntoView({block:'nearest'});
  });
  const commands=element('div');
  commands.className='bridge-learning-actions';
  commands.append(explain,similar);
  const field=makeLabel('Attachment text',text.id);
  field.append(count);
  body.append(imagePreview,notice,pageConfig,field,text,scriptEditor(text),commands,results);
  review.append(heading,body);
  panel.append(card,state,review);
  composer.closest('label').after(panel);
  actions.prepend(picker,file);
  mountPhoneControls(host,form,shortcuts,practice);
  mountAttachments({form,picker,file,readFile});
  mountCalculator(host,form);
  mountPeriodic(host,form);
  mountMessageActions(host,form);
  mountComposerScripts(composer);
  const reset=form.querySelector('.clear-chat');
  reset?.addEventListener('click',clear);
  // Move the existing control only after all workspace listeners are attached.
  form.installNewChat?.(reset);
  const hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
  host.addEventListener('dragover',e=>{
    if(!hasFiles(e))return;
    e.preventDefault();e.dataTransfer.dropEffect='copy';form.classList.add('bridge-file-drop');
  });
  host.addEventListener('dragleave',e=>{
    if(!host.contains(e.relatedTarget))form.classList.remove('bridge-file-drop');
  });
  host.addEventListener('drop',e=>{
    form.classList.remove('bridge-file-drop');
    if(!hasFiles(e))return;
    e.preventDefault();
    const picked=e.dataTransfer.files?.[0];
    if(picked)void readFile(picked);
    if(e.dataTransfer.files?.length>1)state.textContent='Attached the first file. One worksheet at a time.';
  });
  async function sendImage(question,working,scroll,original,submitted){
    const task=reading;
    closeReview();
    sending=true;picker.disabled=true;panel.hidden=true;
    const src=photo||url;
    const link=attachImage(question,src);
    if(text.value.trim()){
      const visible=[cleanText(original),cleanText(text.value)].filter(Boolean).join('\n\n');
      question.querySelector('p').textContent=visible;
      question.dataset.questionText=visible;
    }
    const preview=link.querySelector('img');
    preview.addEventListener('load',()=>{if(valid(submitted))scroll();},{once:true});
    let problem;
    try{
      const ready=await scanImage(task,src,working,scroll,()=>{
        if(!valid(submitted))return null;
        const reviewed=cleanText(text.value);
        const message=[cleanText(original),reviewed].filter(Boolean).join('\n\n');
        if(!reviewed||message.length>TEXT_LIMIT){
          problem=reviewed?'Keep one question and your instruction under '+TEXT_LIMIT+' characters.':
            'I couldn’t read enough text. Edit the question below or try a clearer picture.';
          return null;
        }
        // Replace the temporary blob before releasing its URL. Only resized
        // local copies are eligible for transcript storage.
        if(photo&&src!==photo){link.remove();attachImage(question,photo);}
        else if(!photo)link.remove();
        question.querySelector('p').textContent=message;
        question.dataset.questionText=message;
        const existing=results.querySelector('.bridge-guide'),interpretation=recovered;
        const request={text:reviewed,instruction:cleanText(original),existing,interpretation,analysis,
          fromImage:!edited,lesson:previousLesson()?.bridgeLesson,update:confirmed=>{
            const visible=[cleanText(original),confirmed].filter(Boolean).join('\n\n');
            question.querySelector('p').textContent=visible;
            question.dataset.questionText=visible;
          }};
        return {message,attachment:true,resolveProblem:()=>readAttachment(request)};
      });
      if(ready&&valid(submitted)){clear();return ready;}
    }catch{
      problem='The image couldn’t be read. Check the text below and try again.';
    }
    if(valid(submitted)){
      sending=false;picker.disabled=false;panel.hidden=false;
      composer.value=[original,composer.value].filter(Boolean).join('\n\n');
      composer.dispatchEvent(new Event('input',{bubbles:true}));
      state.textContent=problem;
      openReview(true);
    }
    return null;
  }
  form.addEventListener('submit',e=>{
    if(!selectedFile||form.bridgeMessageEditing?.())return;
    const submitted=ticket;
    const original=composer.value;
    const reviewed=cleanText(text.value);
    const message=[cleanText(original),reviewed].filter(Boolean).join('\n\n');
    if(reading&&!send?.disabled&&!sending&&message.length<=TEXT_LIMIT&&(pending||reviewed)){
      // The work belongs to this submit event, even if validation declines it.
      e.bridgeImage=(question,working,scroll)=>sendImage(question,working,scroll,original,submitted);
      return;
    }
    if(pending||!reviewed||message.length>TEXT_LIMIT||send?.disabled){
      e.preventDefault();e.stopImmediatePropagation();
      if(pending){state.textContent='Still reading your attachment. Nothing has been sent.';return;}
      if(send?.disabled){state.textContent='Wait for the current reply before sending another question.';return;}
      state.textContent=reviewed?'Keep the message and worksheet under '+TEXT_LIMIT+' characters combined.':'Enter the text from the attachment here, or close this review and remove the file.';
      openReview(true);return;
    }
    // Reuse any work already entered in the attachment review. Editing the
    // extracted question invalidates this guide in the input handler above.
    const existing=results.querySelector('.bridge-guide'),interpretation=recovered;
    const request={text:reviewed,instruction:cleanText(original),existing,interpretation,lesson:previousLesson()?.bridgeLesson};
    form.bridgeWorksheet={message,attachment:true,resolveProblem:()=>readAttachment(request)};
    composer.value=message;
    // The existing handler empties the field only when it accepts the message.
    setTimeout(()=>{
      if(ticket!==submitted)return;
      delete form.bridgeWorksheet;
      if(composer.value==='')clear();
      else if(composer.value===message)composer.value=original;
    });
  },true);
  // Start only once the chat, composer and attachment controls are usable.
  // A student may open the picker long after the idle reader was released.
  picker.addEventListener('click',prepareReader);
  void prepareReader();
  return true;
}
if(host){
  const tryMount=()=>{const form=host.querySelector('form.chat-form');return form&&mountReader(form);};
  if(!tryMount()){
    const observer=new MutationObserver(()=>{if(tryMount())observer.disconnect();});
    observer.observe(host,{childList:true,subtree:true});
  }
}
