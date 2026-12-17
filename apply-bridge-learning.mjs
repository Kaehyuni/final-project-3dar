import {withPeriodicDock} from './learning-overlay/bridge-dock-build.mjs';
import { prepareStartup } from './learning-overlay/bridge-startup-build.mjs';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function applyBridgeLearning(publish) {
  const source = fileURLToPath(new URL('./learning-overlay/',import.meta.url));
  const destinations = {
    'bridge-message-actions.mjs':'js/bridge-message-actions.mjs',
    'bridge-message-actions.css':'js/bridge-message-actions.css',
    'bridge-handouts.mjs':'js/bridge-handouts.mjs',
    'bridge-handouts.css':'js/bridge-handouts.css',
    'bridge-practice.html':'study/chemistry-setup.html',
    'bridge-learning.mjs':'js/bridge-learning.mjs',
    'bridge-learning-core.mjs':'js/bridge-learning-core.mjs',
    'bridge-learning.css':'js/bridge-learning.css',
    'bridge-practice.json':'data/bridge-practice.json',
    'bridge-reader.mjs':'js/bridge-reader.mjs',
    'bridge-script-editor.mjs':'js/bridge-script-editor.mjs',
    'bridge-attach.mjs':'js/bridge-attach.mjs',
    'bridge-work-check.mjs':'js/bridge-work-check.mjs',
    'bridge-precision.mjs':'js/bridge-precision.mjs',
    'bridge-conversation.mjs':'js/bridge-conversation.mjs',
    'bridge-faculty.mjs':'js/bridge-faculty.mjs',
    'bridge-scan.mjs':'js/bridge-scan.mjs',
    'bridge-scan.css':'js/bridge-scan.css',
    'bridge-image-turn.mjs':'js/bridge-image-turn.mjs',
    'bridge-reader-guard.mjs':'js/bridge-reader-guard.mjs',
    'bridge-molar.mjs':'js/bridge-molar.mjs',
    'bridge-element-data.mjs':'js/bridge-element-data.mjs',
    'bridge-elements.mjs':'js/bridge-elements.mjs',
    'bridge-elements.css':'js/bridge-elements.css',
    'bridge-periodic.mjs':'js/bridge-periodic.mjs',
    'bridge-periodic.css':'js/bridge-periodic.css',
    'bridge-reference.mjs':'js/bridge-reference.mjs',
    'bridge-ions.mjs':'js/bridge-ions.mjs',
    'bridge-calculator.mjs':'js/bridge-calculator.mjs',
    'bridge-calculator.css':'js/bridge-calculator.css',
    'bridge-atoms.mjs':'js/bridge-atoms.mjs',
    'bridge-conversions.mjs':'js/bridge-conversions.mjs',
    'bridge-titration.mjs':'js/bridge-titration.mjs',
    'bridge-cards.mjs':'js/bridge-cards.mjs',
    'bridge-heat.mjs':'js/bridge-heat.mjs',
    'bridge-energy-guides.mjs':'js/bridge-energy-guides.mjs',
    'bridge-physical-guides.mjs':'js/bridge-physical-guides.mjs',
    'bridge-composition-guides.mjs':'js/bridge-composition-guides.mjs',
    'bridge-concept-guides.mjs':'js/bridge-concept-guides.mjs',
    'bridge-stoich-guides.mjs':'js/bridge-stoich-guides.mjs',
    'bridge-analysis-guides.mjs':'js/bridge-analysis-guides.mjs',
    'bridge-quantities.mjs':'js/bridge-quantities.mjs',
    'bridge-bank.mjs':'js/bridge-bank.mjs',
    'bridge-course.mjs':'js/bridge-course.mjs',
    'bridge-extra.mjs':'js/bridge-extra.mjs',
    'bridge-archive.mjs':'js/bridge-archive.mjs',
    'bridge-review.mjs':'js/bridge-review.mjs',
    'bridge-mobile.mjs':'js/bridge-mobile.mjs',
    'bridge-matching.mjs':'js/bridge-matching.mjs',
    'bridge-problem-text.mjs':'js/bridge-problem-text.mjs',
    'bridge-glossary.mjs':'js/bridge-glossary.mjs',
    'bridge-breakdown.mjs':'js/bridge-breakdown.mjs',
    'bridge-formulas.mjs':'js/bridge-formulas.mjs',
    'bridge-worked.mjs':'js/bridge-worked.mjs',
    'bridge-factor-check.mjs':'js/bridge-factor-check.mjs',
    'bridge-reaction.mjs':'js/bridge-reaction.mjs'
  };
  const assistant=join(publish,'assistant.html');
  const html=await readFile(assistant,'utf8');
  const anchor='<div class="workspace-header-tools">';
  if (!html.includes(anchor) || !html.includes('</head>')) throw Error('BridgeAssist header changed; review the practice link before publishing.');
  for(const [file, path] of Object.entries(destinations)){
    const out=join(publish,path);
    await mkdir(dirname(out),{recursive:true});
    await copyFile(join(source,file),out);
  }
  const updated=prepareStartup(html).replace(/\s*<button[^>]*id="bridge-read-question"[^>]*>[^<]*<\/button>/,'');
  if(!updated.includes('id="bridge-chemistry-practice"')) {
    await writeFile(assistant,updated
      .replace('</head>','  <link rel="stylesheet" href="/js/bridge-learning.css">\n  <link rel="stylesheet" href="/js/bridge-calculator.css">\n  <link rel="stylesheet" href="/js/bridge-scan.css">\n  <script type="module" src="/js/bridge-reader.mjs"></script>\n</head>')
      .replace(anchor,anchor+'\n      <a class="bridge-practice-link" id="bridge-chemistry-practice" href="/study/chemistry-setup.html">Chemistry practice</a>'));
  } else if(updated!==html) await writeFile(assistant,updated);
  const files=['assistant.html',...Object.values(destinations)];
  if(html.includes('id="workspace-materials"')){
    const workspace='js/assistant-workspace.js';
    const file=join(publish,workspace);
    await writeFile(file,withPeriodicDock(await readFile(file,'utf8')));
    files.push(workspace);
  }
  return files;
}

// The original chat source is a checksummed entry in bridgeassist-site-overrides.json.
// Run guided chemistry before the legacy study solvers for both typed and reviewed
// questions. Leave library, other chat routes and explicit calculator requests intact.
export async function installWorksheetFallback(publish) {
  const path='js/bridgeassist.js';
  const file=join(publish,path);
  const source=await readFile(file,'utf8');
  const capture=`  const clean=text.trim();
  if(busy||!clean)return;
  const requestEpoch=++epoch;`;
  const userTurn="  const question=message('user',presentation);";
  const clearInput=`  input.value='';
  notation?.clear();
  updateMathPreview();
  setWorking(true);`;
  const delay="if(route!=='crisis')await new Promise(resolve=>setTimeout(resolve,420));";
  const submit='if(notation?.check()===false)return;answer(input.value)';
  const study='   const math=calculatorMode?';
  // An image submission owns a single chat turn, including while OCR runs.
  // Reuse its bubble and never erase the next draft when the reply arrives.
  const snapshot=`  const image=typeof text==='string'?null:text.bridgeImage;
  let clean=(image?text.instruction:text).trim();
  if(busy||(!clean&&!image))return;
  const requestEpoch=++epoch;
  let imageTurn,worksheet;
  if(image){
   imageTurn=message('user',clean);
   imageTurn.dataset.questionText=clean;
   input.value='';
   notation?.clear();
   updateMathPreview();
   setWorking(true);
   try {worksheet=await image(imageTurn,working,scroll);}
   finally {
    if(requestEpoch===epoch&&!worksheet){
     imageTurn.remove();
     setWorking(false);
    }
   }
   if(requestEpoch!==epoch||!worksheet)return;
   clean=worksheet.message;
  }else worksheet=form.bridgeWorksheet?.message===clean ? form.bridgeWorksheet :
    !calculatorMode&&!bankQuestion&&libraryPosition===undefined&&!selection&&!coachedAction&&!examItemId
      ? form.bridgeStudy?.(clean) : null;
  const attachmentTurn=Boolean(imageTurn||worksheet?.attachment);
  const searchParams=(q,course)=>new URLSearchParams(attachmentTurn?{course}:{q,course});`;
  if(source.includes(snapshot))return path;
  for(const anchor of [capture,userTurn,clearInput,delay,submit,study]){
    if(source.split(anchor).length!==2)throw Error('BridgeAssist routing changed. Review the worksheet fallback before publishing.');
  }
  const library='  function showLibrary(reply){';
  const examAnswer='await examChat.respond(clean,courseSelect.value';
  // A failed local lookup can still offer study and video links. Keep
  // text extracted from a photo or document out of their URLs and history.
  const studyQuery='new URLSearchParams({q:clean.slice(0,320),course:courseSelect.value})';
  const videoQuery='new URLSearchParams({q:videoRequest.query,course:videoRequest.course||courseSelect.value})';
  if([studyQuery,videoQuery].some(anchor=>source.split(anchor).length!==2)){
    throw Error('Review the attachment privacy integration before publishing.');
  }
  // Even a search routed through the old syllabus tools must not append
  // an instructor's contact details to the conversation or transcript.
  const contact=source.match(/if\(s\.contact\?\.email\).*?(?=links\(el,\[\[publicationStatus)/)?.[0];
  const office=source.match(/el=message\('assistant','Office hours are not included here\..*/)?.[0];
  if(!contact||!office)throw Error('Review the chat faculty privacy integration before publishing.');
  const worked="   const worked=reply.kind===";
  const learning="     longVideoReply=message('assistant',learning.text);";
  const exam="     longVideoReply=message('assistant',exam.text);";
  const calls=['showLibrary(exact);','showLibrary(libraryReply);','showLibrary(related);'];
  for(const anchor of [library,worked,learning,exam,examAnswer,...calls]){
    if(source.split(anchor).length!==2)throw Error('Practice routing changed. Review the guided worksheet integration.');
  }
  // Leave the original coaches active for follow-up hints and new problems.
  const updated=source.replace(capture,snapshot)
    .replace(studyQuery,'searchParams(clean.slice(0,320),courseSelect.value)')
    .replace(videoQuery,'searchParams(videoRequest.query,videoRequest.course||courseSelect.value)')
    .replace(contact,'')
    .replace(office,"el=message('assistant','I can help identify courses and instructors, but I don’t share office hours or personal contact details.');")
    .replace(library,'  async function showLibrary(reply){')
    .replace(examAnswer,'await examChat.respond(worksheet?.choice||clean,courseSelect.value')
    .replace(worked,`   const guide=await form.bridgeRecord?.('library',reply.record,clean);
   if(requestEpoch!==epoch)return;
   if(guide){
    longVideoReply=message('assistant',guide.prompt);
    guide.showSteps?.(longVideoReply);
    return;
   }
`+worked)
    .replace(/showLibrary\((exact|libraryReply|related)\);/g,'await $&')
    .replace(learning,`     const guide=await form.bridgeRecord?.('learning',learning,clean);
     if(requestEpoch!==epoch)return;
     if(guide){
      longVideoReply=message('assistant',guide.prompt);
      guide.showSteps?.(longVideoReply);
      const another=learning.actions?.find(action=>['Try different numbers','Try another version'].includes(action[0]));
      if(another){
       const button=document.createElement('button');
       button.type='button';
       button.className='bridge-jump';
       button.textContent=another[0];
       button.addEventListener('click',()=>answer(another[1]));
       longVideoReply.querySelector('.bridge-guide')?.append(button);
      }
      return;
     }
`+learning)
    .replace(exam,`     const guide=await form.bridgeRecord?.('exam',exam.item,exam.kind);
     if(requestEpoch!==epoch)return;
     if(guide){
      const feedback=exam.kind==='answer'&&exam.text.startsWith('That’s right')?'That’s right. ':
        exam.kind==='answer'&&exam.text.startsWith('Not quite')?'Try again. ':'';
      longVideoReply=message('assistant',feedback+guide.prompt);
      if(exam.kind==='question'){
       renderExamChat(longVideoReply,exam,(prompt,itemId)=>answer(prompt,undefined,undefined,undefined,undefined,undefined,false,itemId),typesetMath,renderDimensionalAnalysis);
       longVideoReply.querySelector('.exam-chat-card .learning-followups')?.remove();
      }
      guide.showSteps?.(longVideoReply);
      return;
     }
`+exam)
    .replace(submit,'if(notation?.check()===false)return;answer(e.bridgeImage?{instruction:input.value,bridgeImage:e.bridgeImage}:input.value)')
    .replace(userTurn,`  const question=imageTurn||message('user',presentation);
  if(imageTurn)question.querySelector('p').textContent=presentation;`)
    .replace(clearInput,`  if(!imageTurn){
   input.value='';
   notation?.clear();
   updateMathPreview();
  }
  setWorking(true);`)
    .replace(delay,delay.replace("route!=='crisis'","!imageTurn&&route!=='crisis'"))
    .replace(study,`   if(worksheet?.resolveProblem&&(route==='study'||(worksheet.attachment||worksheet.faculty)&&!['crisis','counseling'].includes(route))){
    worksheet=await worksheet.resolveProblem();
    if(requestEpoch!==epoch)return;
   }
   if((route==='study'||worksheet?.keepContext&&!['crisis','counseling'].includes(route))&&worksheet?.prompt){
    libraryHandled=true;
    if(!worksheet.keepContext){
     libraryTutor.reset();
     learnerTutor.reset();
     examChat.reset();
     resetCoaches();
    }
    currentLearnerVisual=null;
    offTopic=0;
    lastStudyTopic='dimensional analysis';
    longVideoReply=message('assistant',worksheet.prompt);
    worksheet.showSteps?.(longVideoReply);
    return;
   }
`+study);
  await writeFile(file,updated);
  return path;
}
