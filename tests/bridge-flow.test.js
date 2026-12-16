import test from 'node:test';
import assert from 'node:assert/strict';
import {imageRead,scanStages} from '../learning-overlay/bridge-image-turn.mjs';
import {transcriptQuestion} from '../learning-overlay/bridge-reader-guard.mjs';
import {setupFor,worksheetHelp} from '../learning-overlay/bridge-reader.mjs';

test('image stages wait for real decoding and transcription, with monotonic OCR progress',async()=>{
  const job=imageRead({type:'image/png'},new AbortController().signal);
  const stages=[],times=[];
  const done=scanStages(job,(stage,progress)=>stages.push([stage,progress]),false,ms=>times.push(ms));
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  await tick();
  assert.equal(job.type,'PNG');
  assert.deepEqual(stages.map(s=>s[0]),['inspect','decode']);
  job.setDecoded();
  await tick();
  job.progress(.75);job.progress(.6);job.progress(NaN);job.progress(2);
  assert.deepEqual(stages.slice(2),[['transcribe',undefined],['transcribe',.75]]);
  job.done();
  await done;
  assert.deepEqual(times,[230,250,340]);
  assert.equal(job.notify,null);
});

test('completed images respect reduced motion and abort releases both gates',async()=>{
  const controller=new AbortController();
  const job=imageRead({type:'',name:'photo.jpeg'},controller.signal);
  assert.equal(job.type,'JPEG');
  job.done();
  await scanStages(job,()=>{},true,ms=>assert.equal(ms,0));
  const pending=imageRead({type:'image/png'},controller.signal);
  const scan=scanStages(pending,()=>{});
  controller.abort();
  await assert.rejects(scan,{name:'AbortError'});
  await Promise.all([pending.decoded,pending.complete]);
});

test('recognize the first student turn in a printed chat and ignore the old answer',async()=>{
  const opening='BridgeAssist conversation\nBridgeAssist\nWelcome\nYou\nA salt dissolves in 92 g of water';
  assert.equal(await transcriptQuestion('Read only this page',()=>assert.fail()),null);
  assert.equal(await transcriptQuestion(opening),null);
  const text=await transcriptQuestion(opening,async()=>
    'Monday BridgeAssist | BioBridge\nPage 2 of 4 https://example.org\nin a calorimeter.\nBridgeAssist\nOld answer.');
  assert.equal(text,'A salt dissolves in 92 g of water in a calorimeter.');
  assert.equal(await transcriptQuestion(opening+'\nBridgeAssist\nAnswer',()=>assert.fail()),'A salt dissolves in 92 g of water');
});

test('dissolution has a blank worksheet, an independent example and linked follow-up help',()=>{
  const plan=setupFor('A student dissolves 7.5 g of salt in 110 g water in a calorimeter. It cools from 23 °C to 21 °C. Find solution heat and molar enthalpy of dissolution in kJ/mol.');
  assert.equal(plan.steps.length,7);
  assert.doesNotMatch(JSON.stringify(plan.steps),/7\.5|110/);
  assert.doesNotMatch(plan.example.problem,/7\.5 g|110 g/);
  assert.match(worksheetHelp('Can you break it down?',{plan}).prompt,/solution mass/);
  assert.match(worksheetHelp('Next step',{plan,index:1}).prompt,/temperature change/);
  assert.match(worksheetHelp('Show your work',{plan}).prompt,/different numbers/);
  assert.equal(worksheetHelp('Show your work'),null);
  assert.equal(worksheetHelp('How does a cell divide?',{plan}),null);
  assert.equal(setupFor('What is molarity?'),null);
});
