import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {createGunzip} from 'node:zlib';
import {archivePlan} from '../learning-overlay/bridge-archive.mjs';
import {setupFor} from '../learning-overlay/bridge-reader.mjs';

const record=(title,question)=>({
  course:'CHEM 1411',intent:'archived-chat',archiveCase:'CHEM1411-00034',archiveTurn:0,
  title,question,text:'An archived reply containing a direct answer.'
});
test('tare worksheet is blank and its worked example uses independent quantities',async()=>{
  const q='An empty container weighs 79.83 g. With 63.5 mL of liquid it weighs 121.37 g. How do I calculate density?';
  const lesson=await archivePlan(record('density and tare mass',q),setupFor);
  assert.equal(lesson.question,q);
  assert.deepEqual(lesson.steps.map(s=>s.rows[0].operators),[['−'],['÷']]);
  assert.equal(lesson.example.answer,'1.2 g/mL');
  assert.doesNotMatch(JSON.stringify([lesson.prompt,lesson.steps,lesson.example]),/79\.83|63\.5|121\.37|archived reply/);
});

test('menus, unrelated courses, vocabulary and follow-ups keep their original route',async()=>{
  const entry=record('photon frequency and energy','An emission line has wavelength 517 nm. Where do I start?');
  for(const change of [{course:'BIOL 1406'},{intent:'practice'},{archiveTurn:1},{archiveCase:undefined},
    {question:'Why are some atomic masses decimals? Give 3 examples.'},{title:'concept identification'}]){
    assert.equal(await archivePlan({...entry,...change},setupFor),null);
  }
  const demo=await archivePlan({...entry,question:undefined,exampleQuestion:entry.question},setupFor);
  assert.equal(demo.question,entry.question);
  assert.deepEqual(demo.steps.map(s=>s.rows[0].end),['m','Hz']);
});

test('all quantitative CHEM openers have blank fields, including both cases of every paired problem',async()=>{
  const stream=createReadStream(new URL('../tutoring-archive.jsonl.gz',import.meta.url)).pipe(createGunzip());
  let openers=0,paired=0,worksheets=0;
  const conceptual=new Set(['concept identification','evidence comparison','VSEPR geometry and polarity',
    'Hybridization and intermolecular interactions','Which time belongs on top in Graham’s law?']);
  for await(const line of createInterface({input:stream,crlfDelay:Infinity})){
    if(!line.includes('CHEM1411-'))continue;
    const {id,topic,turns}=JSON.parse(line);
    if(!id?.startsWith('CHEM1411-'))continue;
    openers++;
    const q=turns[0][0];
    const plan=await archivePlan({...record(topic,q),archiveCase:id},setupFor);
    if(conceptual.has(topic)||!/\d/.test(q)){
      assert.equal(plan,null,id);
      continue;
    }
    worksheets++;
    assert.ok(plan?.steps?.length&&plan.example?.problem&&plan.example.answer,id);
    assert.equal(plan.question,q,id);
    assert.equal(plan.answer,undefined,id);
    assert.notEqual(plan.example.problem,q,id);
    const two=/\bExample B:/i.test(q);
    if(two)paired++;
    for(const step of plan.steps){
      if(two){
        assert.ok(step.rows.some(row=>row.label.startsWith('Example A')),id);
        assert.ok(step.rows.some(row=>row.label.startsWith('Example B')),id);
      }
      for(const row of step.rows||[step]){
        assert.ok(row.end||row.model,id);
        assert.equal(row.value,undefined,id);
        if(row.operands){
          assert.equal(row.operators.length+1,row.operands.length,id);
          assert.ok(row.operands.every(x=>x.label&&x.unit&&x.value===undefined),id);
        }
      }
    }
  }
  assert.deepEqual({openers,worksheets,paired},{openers:18223,worksheets:17970,paired:5197});
});
