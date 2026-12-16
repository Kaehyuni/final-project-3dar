import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {Readable} from 'node:stream';
import {createInterface} from 'node:readline';
import {bankPlan,bankExample,libraryPlan,sciencePlan} from '../learning-overlay/bridge-bank.mjs';

const root=new URL('../',import.meta.url);
const records=(await readFile(new URL('science-bank.jsonl',root),'utf8')).trim().split('\n').map(JSON.parse);
const chemistry=records.filter(r=>r.course==='CHEM 1411');
const byTopic=Map.groupBy(chemistry,r=>r.topic);
const topic=(key,unit)=>byTopic.get(key).find(r=>!unit||r.steps[0].unit===unit);
const guide=r=>bankPlan(r,bankExample(r,byTopic.get(r.topic)));

function checkPlan(plan,record){
  const {id}=record;
  assert.ok(plan?.prompt&&plan.steps.length,id);
  assert.equal(plan.question,record.question,id);
  assert.ok(plan.example.problem&&plan.example.steps.length&&plan.example.answer,id);
  assert.notEqual(plan.example.problem,record.question,id);
  assert.notEqual(plan.example.answer,record.answer||record.reference_answer,id);
  assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:answer|math|lines|value|result|coefficients)"\s*:/,id);
  for(const s of plan.steps){
    assert.ok(s.title&&s.hint,id);
    if(s.model){
      assert.ok(s.model.left.length&&s.model.right.length&&s.model.elements.length,id);
      continue;
    }
    assert.ok(s.rows.length,id);
    for(const row of s.rows){
      assert.ok(row.label&&row.end,id);
      if(row.start){
        assert.equal(row.bottom,row.start,id);
        assert.equal(row.top,row.end,id);
        assert.notEqual(row.top,row.bottom,id);
      }else if(row.operands){
        assert.equal(row.operators.length,row.operands.length-1,id);
        assert.ok(row.operands.every(o=>o.label&&o.unit),id);
        assert.ok(row.operators.every(o=>['+','−','×','÷'].includes(o)),id);
      }else assert.deepEqual(Object.keys(row).sort(),['end','label'],id);
    }
  }
}

test('all 5,000 CHEM science records have blank worksheets and a different authored example',()=>{
  assert.equal(chemistry.length,5000);
  assert.equal(byTopic.size,25);
  for(const r of chemistry)checkPlan(guide(r),r);
});

test('reverse tasks stay paired with the same unknown and keep unit direction',()=>{
  for(const [name,a,b] of [
    ['Molarity from mass','g','mol'],['Preparing solutions','g','mL'],['Boyle’s law','atm','mL'],
    ['Density and displacement','g','mL'],['Percent yield','%','g'],['Heat capacity','kJ','°C'],
    ['Concentration in ppm','ppm','mg chloride']
  ]){
    const forward=topic(name,a),reverse=topic(name,b);
    assert.equal(bankPlan(forward,reverse),null,name);
    assert.equal(bankPlan(reverse,forward),null,name);
    assert.notDeepEqual(guide(forward).steps,guide(reverse).steps,name);
  }
  const rows=r=>guide(r).steps.flatMap(s=>s.rows).map(row=>row.end);
  assert.deepEqual(rows(topic('Preparing solutions','mL')),['mol','L','mL']);
  assert.deepEqual(rows(topic('Preparing solutions','g')),['L','mol','g']);
  assert.deepEqual(rows(topic('Heat capacity','°C')),['J','J/°C','°C','°C']);
});

test('no original worked fields, implied limiting reagent, or original atom coefficients appear in the worksheet',()=>{
  const original=topic('Limiting reactants');
  const example=bankExample(original,byTopic.get(original.topic));
  const record=structuredClone(original);
  record.answer=record.explanation='private solution';
  for(const s of record.steps){
    s.result=s.label=s.latex='private solution';
    for(const f of s.factors)f[0]=f[2]='private solution';
  }
  record.steps[2].unit='private excess species';
  const plan=bankPlan(record,example);
  assert.doesNotMatch(JSON.stringify(plan),/private/);
  assert.deepEqual(plan.steps[0].model.left,['N₂','H₂']);
  assert.deepEqual(plan.steps[0].model.right,['NH₃']);
  assert.ok(plan.example.equation&&!record.question.includes(plan.example.equation));
  assert.ok(plan.example.steps.some(s=>s.lines?.[0]?.[4]));
  for(const key of ['Balancing and mole ratios','Gravimetric stoichiometry','Titration stoichiometry']){
    assert.ok(guide(topic(key)).steps[0].model,key);
  }
});

test('same identifiers, equivalent numbers, repeated answers, unrelated courses and other topics are rejected',async()=>{
  const r=topic('Photon energy'),e=bankExample(r,byTopic.get(r.topic));
  for(const unsafe of [null,r,{...e,id:r.id},{...e,question:r.question.replace('415 nm','415.0 nm')},
    {...e,answer:r.answer},{...e,course:'BIOL 1406'},topic('Mass percent')]){
    assert.equal(bankPlan(r,unsafe),null);
  }
  assert.equal(await libraryPlan({record_kind:'question',courses:['CHEM 1405']}),null);
  assert.equal(await sciencePlan(records.find(r=>r.course.startsWith('BIOL'))),null);
  assert.equal(await sciencePlan('BA-../../index'),null);
});

test('science ID and record lookup use the course index, cache the topic and retry on failed loads',async()=>{
  const r=topic('Photon energy'),number=Number(r.id.slice(3));
  const files={
    'index.json':{topics:[{course:r.course,topic:r.topic,file:'topic-37.json'},{course:'BIOL 1406',firstId:1}]},
    'questions.json':[[number,0,r.question]],'topic-37.json':byTopic.get(r.topic)
  };
  const requests=[];
  const fetcher=async url=>{
    const file=url.match(/^\/data\/science-bank\/([^?]+)\?v=science-bank-1$/)[1];
    requests.push(file);
    return {ok:requests.length>1,json:async()=>files[file]};
  };
  await assert.rejects(sciencePlan(r.id,fetcher),/unavailable/);
  assert.deepEqual(await sciencePlan(r.id,fetcher),guide(r));
  assert.deepEqual(await sciencePlan(r,fetcher),guide(r));
  assert.equal(await sciencePlan('BA-1',fetcher),null);
  assert.deepEqual(requests,['index.json','index.json','questions.json','topic-37.json']);
});

// Only the start of the practice section is needed to exercise all families.
// Stream the split source archives so this test needs no generated site.
async function sampleLibrary(course){
  const parts=(await readdir(root)).filter(path=>path.startsWith('bridgeassist-chem-'+course+'.jsonl.gz.part')).sort();
  const input=Readable.from((async function*(){
    for(const part of parts)yield*createReadStream(new URL(part,root));
  })());
  const source=input.pipe(createGunzip());
  const sample=[];
  try{
    for await(const line of createInterface({input:source})){
      if(!line.includes('"practice"'))continue;
      const row=JSON.parse(line);
      if(row.record_kind==='practice')sample.push(row);
      if(sample.length===50)break;
    }
  }finally{source.destroy();input.destroy();}
  return sample;
}

test('all 17 original chemistry families and 10 expanded families use full practice records and distinct examples',async()=>{
  const sample=(await Promise.all([1405,1406,1411].map(sampleLibrary))).flat();
  const families=new Set(sample.map(r=>r.family_id));
  assert.equal(families.size,17);
  const expanded=new Set();
  const page=({course,query})=>({results:sample.map((record,position)=>({
    id:record.id,position,family:record.family_id,course:record.courses[0]
  })).filter(r=>r.course===course&&(!query||query===r.family))});
  const providers={
    libraryPage:page,
    expandedPracticePage:args=>{expanded.add(args.query);return page(args);},
    studyRecord:position=>sample[position]
  };
  for(const r of sample){
    const plan=await libraryPlan(r,providers);
    checkPlan(plan,r);
    const original={...r,worked_solution:[{explanation:'private solution'}],reference_answer:'private answer'};
    const example=sample.find(other=>other.question===plan.example.problem);
    if(example)assert.doesNotMatch(JSON.stringify(bankPlan(original,example)),/private/);
    if(r.family_id==='mass-moles'&&plan.example.steps.some(step=>step.hint?.startsWith('Place grams'))){
      const setup=plan.example.steps.find(step=>step.note);
      assert.match(setup.math,/^\d+(?:\.\d+)? g × \(1 mol \/ \d+(?:\.\d+)? g\)$/);
      assert.match(setup.note,/grams divide/);
    }
    if(r.family_id==='reaction-yield')assert.ok(plan.steps[0].model);
    if(r.family_id==='hess-path')assert.deepEqual(plan.steps.at(-1).rows[0].operators,['+','+']);
    if(r.id==='CHEM1411-P006'){
      assert.match(plan.example.problem,/cools/);
      assert.match(plan.example.answer,/releases heat/);
    }
  }
  assert.equal(expanded.size,10);
});
