import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// The chat viewer and standalone downloads share the same math layout.
// Only the outer row scrolls. Keep its complete expression, including the
// result, at natural width. Explanations retain normal paragraph wrapping.
const mathStyles=`
.bridgeassist-transcript .bridge-breakdown { padding:.4rem .9rem; border-left:3px solid #739bcf }
.bridgeassist-transcript .bridge-breakdown h5 { color:#16487d; font-size:1em; margin:.7em 0 .25em }
.bridgeassist-transcript .bridge-breakdown p { margin:.35em 0 }
.bridgeassist-transcript .bridge-math-row {
  box-sizing:border-box; max-width:100%; min-width:0; margin:.6rem 0; padding:.2rem 0;
  overflow-x:auto; overscroll-behavior-inline:contain; break-inside:avoid;
}
.bridgeassist-transcript .bridge-math-row:focus-visible { outline:2px solid #1856a2; outline-offset:2px }
.bridgeassist-transcript .bridge-math-row > * {
  display:flex; flex-wrap:nowrap; align-items:center; justify-content:flex-start; gap:.4em;
  width:max-content; max-width:none; overflow:visible; margin:0; padding:.2em;
  white-space:nowrap; overflow-wrap:normal; font-variant-numeric:tabular-nums;
}
.bridgeassist-transcript .bridge-math-row :is(.bridge-operation,.bridge-operand,.bridge-quantity,.bridge-side,.learning-factor) {
  display:inline-flex; flex-wrap:nowrap; align-items:center; gap:.32em; font:inherit;
}
.bridgeassist-transcript .bridge-math-row :is(span,s,del),.bridgeassist-transcript .bridge-quantity {
  flex:none; white-space:nowrap; overflow-wrap:normal; max-width:none;
}
.bridgeassist-transcript .learning-fraction {
  display:inline-grid; grid-template-columns:max-content; justify-items:stretch;
  text-align:center; vertical-align:middle; line-height:1.35;
}
.bridgeassist-transcript .learning-fraction > :is(.top,.bottom) { justify-content:center; padding:.25em .35em }
.bridgeassist-transcript .learning-fraction > .bottom { border-top:2px solid #102e56 }
.bridgeassist-transcript .bridge-work-note { display:block; white-space:normal; overflow-wrap:anywhere; margin:.5rem 0 }
.bridgeassist-transcript .bridge-balance { width:100%; table-layout:fixed; text-align:center }
.bridgeassist-transcript .bridge-answer { padding:.75rem; background:#edf6fc }
@media print {
  .bridgeassist-transcript .bridge-math-row { container-type:inline-size; overflow:visible }
  .bridgeassist-transcript .bridge-math-row > * {
    font:normal min(1rem,calc(96cqi / var(--bridge-print-width,48))) / 1.4 monospace;
  }
}
`.replace(/\s+/g,' ');

// The release assembles the original module from the checksummed site overrides.
// Keep the image separate from rich text so ordinary images and links cannot opt in.
export async function installWorksheetTranscript(publish) {
  const path='js/chat-transcript.mjs';
  const file=join(publish,path);
  let source=await readFile(file,'utf8');
  const marker='function validWorksheetImage(src){';
  if(source.includes(marker))return path;
  function edit(anchor,replacement){
    if(source.split(anchor).length!==2)throw Error('BridgeAssist transcript changed. Review the worksheet image integration.');
    source=source.replace(anchor,()=>replacement);
  }
  const snapshot='export function snapshotConversation(log){';
  edit(snapshot,String.raw`function validWorksheetImage(src){
 // Only locally rendered raster previews. Check the MIME type, signature and
 // base64 envelope again when reading a potentially edited saved conversation.
 if(typeof src!=='string'||src.length>1.5*1024*1024)return false;
 if(!/^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)/.test(src))return false;
 const payload=src.slice(src.indexOf(',')+1);
 return payload.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(payload);
}
function worksheetPreview(row){
 if(!row.classList.contains('user'))return {};
 const src=row.querySelector('.bridge-sent-link > img.bridge-sent-image')?.getAttribute('src');
 return validWorksheetImage(src)?{worksheetImage:src}:{};
}

`+`export function snapshotConversation(log,composer){
 const typed=composer?.querySelector('textarea')?.value||'';
 const draft=composer?.bridgeDraft?.();`);
  edit(" if(!rows.some(row=>row.classList.contains('user')))return null;",
    " if(!typed.trim()&&!draft&&!rows.some(row=>row.classList.contains('user')))return null;");
  edit("first.dataset.questionText??first.querySelector('p')?.textContent??'BridgeAssist conversation'",
    "first?.dataset.questionText??first?.querySelector('p')?.textContent??(typed.trim()||draft?.text||'Unsent draft')");
  edit(' const now=new Date();',` if(typed.trim()||draft){
  const content=[typed,draft?.text].filter(value=>value?.trim()).map(value=>({tag:'p',children:[value]}));
  const guide=composer.querySelector('.bridge-guide');
  if(guide)content.push(...contentOf(guide,doc.baseURI));
  messages.push({role:'user',draft:true,content,...(validWorksheetImage(draft?.image)?{worksheetImage:draft.image}:{})});
 }
 const now=new Date();`);
  edit("name.textContent=turn.role==='user'?'You':'BridgeAssist'",
    "name.textContent=turn.role==='user'?(turn.draft?'Unsent draft':'You'):'BridgeAssist'");
  // Only worksheet inputs opt in here. Draft text is handled separately.
  edit("const retainedClasses=new Set('learner-formula",
    "const retainedClasses=new Set('bridge-breakdown bridge-given bridge-find bridge-terms bridge-measure bridge-template bridge-example bridge-answer bridge-math-row bridge-work-note bridge-chain bridge-expression bridge-operation bridge-operand bridge-quantity bridge-unit bridge-balance bridge-skeleton bridge-side bridge-term learner-formula");
  edit(' const name=node.localName;',` const name=node.localName;
 if(name==='input'&&node.closest('.bridge-template')&&node.matches('.bridge-number,.bridge-count,.bridge-coefficient,.bridge-text-entry')){
  const blank=node.matches('.bridge-coefficient')?'__':'_____';
  return [(node.value.trim()||blank)+' '];
 }
 if(node.matches('.bridge-unit-note,.bridge-count-note'))return [];`);
  const render='export function renderTranscript(record,doc){';
  edit(render,'const transcriptMathStyles='+JSON.stringify(mathStyles)+';\n'+render);
  edit('.learning-unit-chain{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}',
    '.learning-unit-chain{display:flex;align-items:center;gap:.4rem;flex-wrap:nowrap}');
  const createPage=" const page=doc.createElement('article');";
  edit(createPage,` if(!doc.getElementById('bridge-transcript-style')){
  const style=doc.createElement('style');
  style.id='bridge-transcript-style';
  style.textContent=transcriptMathStyles;
  doc.head.append(style);
 }
`+createPage);
  edit('style.textContent=exportStyles;', "style.id='bridge-transcript-style';style.textContent=exportStyles+transcriptMathStyles;");
  // Older snapshots did not capture the scroll wrapper. Recreate it without
  // mutating stored data or splitting numerator, denominator and result.
  edit('  parent.append(element);',`  const classes=(element.className||'').split(' ');
  const math=classes.some(name=>['bridge-expression','bridge-chain','learning-unit-chain','bridge-skeleton'].includes(name));
  if(math&&!classes.includes('bridge-work-note')){
   const wrapped=(parent.className||'').split(' ').includes('bridge-math-row');
   const row=wrapped?parent:doc.createElement('div');
   if(!wrapped){row.className='bridge-math-row';parent.append(row);}
   row.tabIndex=0;
   row.setAttribute('role','group');
   row.setAttribute('aria-label',classes.includes('bridge-skeleton')?'Chemical equation':'Calculation');
   // Printed pages cannot scroll. Reserve room for operators and spacing
   // in addition to the text, and shrink only rows wider than the page.
   const width=Math.ceil(element.textContent.length*.68)+10;
   row.style.setProperty('--bridge-print-width',width);
   row.append(element);
  }else parent.append(element);`);
  const skip=" if(node.matches('.study-library-in-chat";
  edit(skip," if(node.matches('.bridge-sent-link'))return [];\n"+skip);
  const role="  role:row.classList.contains('user')?'user':'assistant',";
  edit(role,role+'\n  ...worksheetPreview(row),');
  edit('.filter(row=>row.content.length);','.filter(row=>row.content.length||row.worksheetImage);');
  const content='  for(const node of turn.content)append(section,node,0);';
  edit(content,`  if(turn.role==='user'&&validWorksheetImage(turn.worksheetImage)){
   const image=doc.createElement('img');
   image.className='transcript-worksheet-image';
   image.alt='Worksheet image';
   image.style.cssText='display:block;max-width:100%;height:auto;max-height:75vh;object-fit:contain;margin:.5rem 0;break-inside:avoid';
   image.src=turn.worksheetImage;
   section.append(image);
  }
`+content);
  edit("charset.charset='utf-8';","charset.setAttribute('charset','utf-8');");
  edit("default-src 'none'; style-src","default-src 'none'; img-src data:; style-src");
  edit(" try {w.print();}\n catch(e){finish();throw e;}",` const print=()=>{
  if(!page.isConnected)return;
  try {w.print();}
  catch {
   w.removeEventListener('afterprint',finish);
   finish();
   const status=doc.querySelector('#bridgeassist-chat-menu [role=status]');
   if(status)status.textContent='Print preview could not open. Download the chat and print it from the saved file.';
  }
 };
 const images=[...page.querySelectorAll('img')].filter(img=>!img.complete&&img.decode);
 if(!images.length)return print();
 Promise.allSettled(images.map(img=>img.decode())).then(print);`);
  edit('Saved and downloaded copies include questions, replies, worked steps, and source links.',
    'Copies include questions, replies, worksheet entries, resized images and unsent drafts.');
  edit('Save it in this browser or download a copy to keep it.',
    'Save or download a copy to keep your work, including drafts and worksheet images.');
  edit(' const snapshot=snapshotConversation(log);',` const draft=composer?.bridgeDraft?.();
  if(draft?.pending){report('Wait for the attachment to finish loading before saving.');return;}
  if(draft&&!draft.text.trim()&&!validWorksheetImage(draft.image)){
   report('Enter the worksheet text or remove the unreadable file before saving.');return;
  }
  const snapshot=snapshotConversation(log,composer);`);
  edit("  catch {report('This browser could not complete that action. Your original chat is unchanged.');}",
    `  catch(error){report(error?.name==='QuotaExceededError'
   ?'This browser has no room for another saved chat. Download a copy to keep your conversation.'
   :'This browser could not complete that action. Your original chat is unchanged.');}`);
  // Track edits after saving, even when no new message has been sent. The
  // signature deliberately excludes image bytes and unrelated tool controls.
  edit(" const isDirty=()=>{const turn=lastUserTurn();return Boolean(turn&&turn!==savedTurn);};",` function workMark(){
  const draft=composer?.bridgeDraft?.();
  const typed=composer?.querySelector('textarea')?.value||'';
  const fields=[log,composer].flatMap(root=>root?[...root.querySelectorAll('.bridge-template input')]:[]);
  if(!draft&&!typed.trim()&&!fields.length)return '';
  return JSON.stringify([typed,draft?.id,draft?.text,fields.map(input=>[input.getAttribute('aria-label'),input.value])]);
 }
 let savedMark='';
 const isDirty=()=>lastUserTurn()!==savedTurn||workMark()!==savedMark;`);
  edit('  savedTurn=lastUserTurn();savedId=saved.id;', '  savedTurn=lastUserTurn();savedId=saved.id;savedMark=workMark();');
  edit('  savedTurn=undefined;savedId=undefined;', "  savedTurn=undefined;savedId=undefined;savedMark='';");
  edit(" trigger.addEventListener('click',()=>{",` let warning;
 if(composer)composer.installNewChat=reset=>{
  if(!reset)return;
  for(const root of [log,composer]){
   root.addEventListener('input',guard.refresh);
   root.addEventListener('click',event=>{
    if(event.target.closest('.bridge-flip,.composer-math-tools'))guard.refresh();
   });
  }
  const review=composer.querySelector('.bridge-reader');
  if(review&&w.MutationObserver)new w.MutationObserver(guard.refresh).observe(review,{childList:true,subtree:true});
  row.append(reset);
  warning=add('dialog','',doc.body);
  warning.id='bridge-reset-confirm';
  warning.className='chat-transcript-dialog chat-leave-dialog';
  warning.setAttribute('aria-labelledby','bridge-reset-title');
  warning.setAttribute('aria-describedby','bridge-reset-note');
  add('h2','Save your work before starting a new chat?',warning).id='bridge-reset-title';
  add('p','Starting over clears your chat, draft and worksheet. Save a readable copy in this browser to keep your entries and attached image.',warning).id='bridge-reset-note';
  const choices=add('div','',warning);
  choices.className='chat-transcript-actions';
  const feedback=add('p','',warning);
  feedback.setAttribute('role','status');
  let approved=false;
  function startOver(){
   warning.close();
   approved=true;
   try {reset.click();} finally {approved=false;}
  }
  const cancel=button('Cancel',choices,()=>warning.close());
  button('Save and start over',choices,()=>runCurrent(snapshot=>{
   saveCurrent(snapshot);
   startOver();
  },message=>{feedback.textContent=message;}));
  button('Discard and start over',choices,startOver);
  warning.addEventListener('close',()=>composer.querySelector('textarea')?.focus());
  // Capture before the original reset handlers can clear the log or reader.
  reset.addEventListener('click',event=>{
   if(dialog.open)dialog.close();
   if(!approved&&isDirty()){
    event.preventDefault();
    event.stopImmediatePropagation();
    feedback.textContent='';
    warning.showModal();
    cancel.focus();
    return;
   }
   savedTurn=undefined;savedId=undefined;savedMark='';
   queueMicrotask(guard.refresh);
  },true);
 };
 trigger.addEventListener('click',()=>{`);
  edit(" dialog.addEventListener('close',()=>trigger.focus());",
    " dialog.addEventListener('close',()=>{if(!warning?.open&&!composer?.contains(doc.activeElement))trigger.focus();});");
  await writeFile(file,source);
  return path;
}
