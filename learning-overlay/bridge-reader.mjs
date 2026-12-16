import {problemSource} from './bridge-problem-text.mjs';
import {findPrinted,questionKey,suggestPrinted} from './bridge-matching.mjs';
import {renderBreakdown,wordProblem} from './bridge-breakdown.mjs';
import {mountCalculator} from './bridge-calculator.mjs';
import {imageRead,scanImage} from './bridge-image-turn.mjs';
import {mountPhoneControls} from './bridge-mobile.mjs';
import {FILE_LIMIT,TEXT_LIMIT,IMAGE_ACCEPT,cleanText,fileType,checkDocx,transcriptQuestion} from './bridge-reader-guard.mjs';
import {conversionPlan} from './bridge-conversions.mjs';
import {cardPlan} from './bridge-cards.mjs';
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
  const lesson=cardPlan(cards.get(key(text)))||reviewPlan(text)||explainTitration(text)||heatPlan(text)||quantityPlan(text)||conversionPlan(text);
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
    return {prompt:'Which samples exchange heat? Check their amounts, starting temperatures and whether any heat escapes.'};
  }
  return setupFor(text);
}

function confirmPhoto(proposed,onConfirm){
  const prompt='Some symbols were hard to read. Check this question against the image before using it.';
  return {prompt,showSteps(reply){
    const panel=element('div');
    panel.className='bridge-photo-review';
    const label=element('label','Check the numbers, units and formulas');
    const edit=element('textarea');
    edit.value=proposed;
    edit.rows=5;edit.maxLength=TEXT_LIMIT;edit.spellcheck=false;
    label.append(edit);
    const status=element('p');
    status.setAttribute('role','status');
    const use=button('Use this question',async()=>{
      const question=cleanText(edit.value);
      if(!question){edit.focus();return;}
      use.disabled=true;edit.readOnly=true;
      try{
        const plan=await planFor(question);
        if(!panel.isConnected)return;
        if(!plan?.steps?.length){
          status.textContent=plan?.prompt||'Check the question and include each measurement with its unit.';
          return;
        }
        const guide=makeGuide(plan,question);
        onConfirm?.(question);
        const intro=panel.previousElementSibling;
        if(intro?.textContent===prompt)intro.textContent='Worksheet based on the question you confirmed.';
        panel.remove();
        guide.showSteps(reply);
        const first=reply.querySelector('.bridge-open-sheet');
        first?.focus({preventScroll:true});
        first?.scrollIntoView({block:'nearest'});
      }catch{
        status.textContent='The worksheet could not load. Please try again.';
      }finally{use.disabled=false;edit.readOnly=false;}
    });
    use.className='bridge-confirm-question';
    edit.addEventListener('keydown',e=>e.stopPropagation());
    panel.append(label,use,status);
    reply.append(panel);
  }};
}

async function guideFor(value,existing,recovered,fromImage=false,onConfirm){
  const question=questionOnly(value);
  // A review may already contain work. Its input listener invalidates it
  // on any edit, so sending an unchanged question can move the same guide.
  if(existing?.bridgePlan)return makeGuide(existing.bridgePlan,question,existing);
  const plan=recovered?.correctedQuestion===value?recovered:await planFor(question,findPrinted,fromImage?photoSuggestion:null);
  if(plan?.needsConfirmation)return confirmPhoto(plan.question,onConfirm);
  if(!plan&&!wordProblem(question))return null;
  return makeGuide(plan||{prompt:'I can’t identify a reliable calculation setup yet. Please confirm the target, units and any missing relationships.'},question);
}

function makeGuide(plan,value,existing){
  if(!plan)return null;
  const source=plan.question&&questionKey(plan.question)!==questionKey(value)?plan.question:value;
  const prompt=source!==value?source:'Let’s break down the problem.';
  return {prompt,showSteps:reply=>{
    if(!plan.steps?.length){
      reply.append(renderBreakdown(source),element('p',plan.prompt));
      return;
    }
    const guide=existing||renderWorksheet(plan,source);
    guide.bridgePlan=plan;
    reply.append(guide);
    reply.bridgeLesson={guide,plan};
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
    reply.bridgeLesson={plan,guide,index:example?index:index+1};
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

function previousLesson(){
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
    const massHint=massFollowup(value,previous?.bridgeMassQuestion);
    if(massHint){
      return {...massHint,keepContext:true,showSteps(reply){
        reply.bridgeLesson=previous.bridgeLesson;
        massHint.showSteps(reply);
      }};
    }
    const lesson=previous?.bridgeLesson;
    if(lesson?.plan.followups?.includes(questionKey(value)))return worksheetHelp('next step',lesson);
    return worksheetHelp(value,lesson)||{resolveProblem:()=>guideFor(value)};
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
  const picker=button('+',()=>file.click());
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
  const tile=button('',()=>{review.hidden=!review.hidden;tile.setAttribute('aria-expanded',String(!review.hidden));});
  tile.className='bridge-attachment-tile';
  tile.setAttribute('aria-controls','bridge-attachment-review');
  tile.setAttribute('aria-expanded','false');
  const remove=button('×',()=>{clear();picker.focus();});
  remove.setAttribute('aria-label','Remove worksheet attachment');
  card.append(tile,remove);
  const review=element('div');
  review.id='bridge-attachment-review';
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
  text.rows=4;text.autocomplete='off';text.spellcheck=false;
  const results=element('div');
  let job,doc,loader,selectedFile,url,photo,reading,ticket=0,searchTicket=0,pending=false;
  let sending=false,edited=false,recovered;
  // Chat options can save the review with an unsent draft. Keep the source
  // file, its name, and any temporary object URLs out of the transcript.
  form.bridgeDraft=()=>selectedFile&&!sending?{id:ticket,text:text.value,image:photo,pending}:null;
  const resetOutput=()=>{searchTicket++;results.replaceChildren();};
  function clear(){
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
    card.hidden=true;review.hidden=true;tile.setAttribute('aria-expanded','false');
    tile.replaceChildren();tile.removeAttribute('aria-label');
    composer.required=baseRequired;
    state.textContent='';resetOutput();
  }
  function newJob(){
    ticket++;job?.abort();job=new AbortController();
    pending=true;recovered=null;resetOutput();text.value='';
    return {id:ticket,signal:job.signal};
  }
  const valid=id=>id===ticket&&Boolean(selectedFile);
  function setText(id,value){
    if(!valid(id))return;
    pending=false;
    if(reading&&edited)return;
    const raw=cleanText(value);
    const candidate=raw.includes('O,')?explainTitration(raw):null;
    recovered=candidate?.correctedQuestion?withBalance(candidate):null;
    const extracted=recovered?.correctedQuestion||raw;
    text.value=extracted.slice(0,22000);
    if(recovered){state.textContent=recovered.formulaNote;return;}
    state.textContent=extracted.length>TEXT_LIMIT?
      'Select and keep just one question, up to '+TEXT_LIMIT+' characters. Check the preview before you continue.':
      extracted?'Check the text, especially exponents and units. Nothing has been sent.':
      'No text was detected. Try a clearer crop or type the question below.';
  }
  async function ocr(data,{id,signal},source){
    const {readImage}=await import(asset+'reader-deps.mjs');
    signal.throwIfAborted();
    return readImage(data,{signal,source,onProgress:p=>{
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
  async function readFile(input){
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
    tile.append(name);tile.setAttribute('aria-label','Preview '+name.textContent);card.hidden=false;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)card.animate?.([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:170,easing:'ease-out'});
    const work=newJob();
    const imageJob=kind==='image'?imageRead(input,work.signal):null;
    reading=imageJob;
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
          const {readDocx}=await import(asset+'reader-deps.mjs');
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
    ticket++;job?.abort();pending=false;text.value='';resetOutput();
    state.textContent='Choose Read this page to load the selected PDF page.';
  });
  page.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();void readPage();}
  });
  pageConfig.append(makeLabel('PDF page',page.id),page,pageMax,button('Read this page',readPage));
  text.addEventListener('input',()=>{edited=true;recovered=null;resetOutput();state.textContent='Draft edited. Nothing has been sent.';});
  function draft(){
    const value=cleanText(text.value);
    if(!value||value.length>TEXT_LIMIT){
      state.textContent='Keep one question in the preview, between 1 and '+TEXT_LIMIT+' characters.';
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
    const guide=await guideFor(value,null,recovered,reading&&!edited,question=>{
      text.value=question;edited=true;recovered=null;
      state.textContent='Question confirmed. Nothing has been sent.';
    });
    if(current!==searchTicket||!selectedFile)return;
    if(!guide){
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
  review.append(imagePreview,notice,pageConfig,makeLabel('Review and edit one question',text.id),text,commands,results);
  panel.append(card,state,review);
  composer.closest('label').after(panel);
  actions.prepend(picker,file);
  mountPhoneControls(host,form,shortcuts,practice);
  mountCalculator(host,form);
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
    sending=true;picker.disabled=true;panel.hidden=true;review.hidden=true;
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
        const unedited=!edited;
        return {message,resolveProblem:()=>guideFor(reviewed,existing,interpretation,unedited,confirmed=>{
          const visible=[cleanText(original),confirmed].filter(Boolean).join('\n\n');
          question.querySelector('p').textContent=visible;
          question.dataset.questionText=visible;
        })};
      });
      if(ready&&valid(submitted)){clear();return ready;}
    }catch{
      problem='The image couldn’t be read. Check the text below and try again.';
    }
    if(valid(submitted)){
      sending=false;picker.disabled=false;panel.hidden=false;
      composer.value=[original,composer.value].filter(Boolean).join('\n\n');
      composer.dispatchEvent(new Event('input',{bubbles:true}));
      review.hidden=false;tile.setAttribute('aria-expanded','true');
      state.textContent=problem;
      text.focus();
    }
    return null;
  }
  form.addEventListener('submit',e=>{
    if(!selectedFile)return;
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
      review.hidden=false;tile.setAttribute('aria-expanded','true');
      state.textContent=reviewed?'Keep the message and worksheet under '+TEXT_LIMIT+' characters combined.':'Enter the worksheet question or remove the unreadable attachment before sending.';
      text.focus();return;
    }
    // Reuse any work already entered in the attachment review. Editing the
    // extracted question invalidates this guide in the input handler above.
    const existing=results.querySelector('.bridge-guide'),interpretation=recovered;
    form.bridgeWorksheet={message,resolveProblem:()=>guideFor(reviewed,existing,interpretation)};
    composer.value=message;
    // The existing handler empties the field only when it accepts the message.
    setTimeout(()=>{
      if(ticket!==submitted)return;
      delete form.bridgeWorksheet;
      if(composer.value==='')clear();
      else if(composer.value===message)composer.value=original;
    });
  },true);
  return true;
}
if(host){
  const tryMount=()=>{const form=host.querySelector('form.chat-form');return form&&mountReader(form);};
  if(!tryMount()){
    const observer=new MutationObserver(()=>{if(tryMount())observer.disconnect();});
    observer.observe(host,{childList:true,subtree:true});
  }
}
