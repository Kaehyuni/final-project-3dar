import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extraPlan} from '../learning-overlay/bridge-extra.mjs';

// Run the same two source modules the release publishes, without a build.
const bundle=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
const source=name=>bundle.files.find(file=>file.path==='js/'+name+'.mjs').content;
const moduleURL=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const provider=await import(moduleURL(source('additional-tutor-bank')
  .replace('./additional-tutor-families.mjs',moduleURL(source('additional-tutor-families')))));
const {additionalTutorManifest,additionalTutorScenario,inspectAdditionalTutorScenario}=provider;
const families=additionalTutorManifest().families.filter(f=>f.course.startsWith('CHEM'));
const get=async topic=>extraPlan(additionalTutorScenario(families.find(f=>f.id===topic).start).id,provider);

test('only exact chemistry scenario IDs load the additional tutor',async()=>{
  for(const id of [null,{},200001,'','tutor-extra-000001','tutor-extra-200000','tutor-extra-500001',
    'tutor-extra-200001 followup 7','tutor-extra-2e+005','tutor-extra-200001x','exam-400001']){
    assert.equal(await extraPlan(id),null);
  }
});

test('all 15 chemistry families have blank steps and a separate checked reference across variant boundaries',async()=>{
  assert.equal(families.length,15);
  assert.equal(families.reduce((total,f)=>total+f.count,0),300000);
  for(const {start,count,id:topic} of families){
    for(const offset of [0,1,199,200,777,1117,12008,count-1537,count-1]){
      const index=start+offset;
      const original=additionalTutorScenario(index);
      const {id}=original;
      let reference;
      const plan=await extraPlan(id,{additionalTutorScenario(i){
        if(i===index)return original;
        return reference=additionalTutorScenario(i);
      }});
      assert.ok(plan?.steps.length&&plan.prompt,id);
      assert.equal(plan.question,original.question,id);
      assert.equal(reference.topic,topic,id);
      assert.notEqual(reference.index,start+(offset+1117)%count,id);
      assert.ok(inspectAdditionalTutorScenario(reference.index).verify,id);
      assert.equal(plan.example.problem,reference.question,id);
      assert.equal(plan.example.answer,reference.answer,id);
      assert.notEqual(plan.example.problem,original.question,id);
      assert.notEqual(plan.example.answer,original.answer,id);
      assert.equal(plan.steps.length,plan.example.steps.length,id);
      assert.doesNotMatch(JSON.stringify(plan.steps),/\d|"(?:answer|result|math|lines|value)"/,id);
      assert.doesNotMatch(JSON.stringify(plan.example),/NaN|undefined|Infinity/,id);
      for(const [i,step] of plan.steps.entries()){
        const worked=plan.example.steps[i];
        assert.ok(step.title&&step.hint&&step.rows.length,id);
        assert.equal(step.title,worked.title,id);
        assert.equal(step.hint,worked.hint,id);
        assert.ok(worked.math||worked.lines?.length,id);
        for(const row of step.rows){
          assert.ok(row.end&&row.label,id);
          if(row.start){
            assert.equal(row.start,row.bottom,id);
            assert.equal(row.end,row.top,id);
            assert.notEqual(row.start,row.top,id);
          }else if(row.operands){
            assert.equal(row.operands.length,row.operators.length+1,id);
            assert.ok(row.operands.every(o=>o.unit&&o.label),id);
            assert.ok(row.operators.every(op=>['+','−','×','÷'].includes(op)),id);
          }else assert.deepEqual(Object.keys(row).sort(),['end','label'],id);
        }
      }
    }
  }
});

test('student answers and worked fields never supply worksheet text or example arithmetic',async()=>{
  for(const {start} of families){
    const r=additionalTutorScenario(start);
    const expected=await extraPlan(r.id,provider);
    const result=await extraPlan(r.id,{additionalTutorScenario:i=>i===start?{
      ...r,answer:'Hidden answer',value:-987654,formula:'Hidden formula',steps:['Hidden solution'],text:'Hidden text'
    }:additionalTutorScenario(i)});
    assert.deepEqual(result,expected,r.id);
  }
});

test('candidate selection rejects the same answer, repeated measurements and other topics',async()=>{
  const r=additionalTutorScenario(200000);
  const other=additionalTutorScenario(201537);
  for(const invalid of [r,{...other,answer:r.answer},{...other,question:r.question},additionalTutorScenario(220001)]){
    assert.equal(await extraPlan(r.id,{additionalTutorScenario:i=>i===r.index?r:invalid}),null);
  }
});

test('worksheet operations respect order, units, exponents and atom counting',async()=>{
  const mixture=await get('two-molarities');
  assert.deepEqual(mixture.steps.flatMap(s=>s.rows.map(row=>row.end)),['L','mol','L','mol','mol','L','mol/L']);
  const hydrogen=await get('acid-hydronium-ph');
  assert.match(hydrogen.example.steps[1].math,/^−log₁₀/);
  const concentration=Number(hydrogen.example.steps[0].math.match(/= ([\d.e+-]+) mol/)[1]);
  assert.ok(Math.abs(-Math.log10(concentration)-Number(hydrogen.example.answer.slice(3)))<1e-6);
  const atoms=await get('magnesium-hydroxide-count');
  assert.match(atoms.steps[0].title,/oxygen/);
  assert.equal(atoms.steps.at(-1).rows[0].start,'formula units');
  const thermal=await get('thermal-mix-equilibrium');
  assert.deepEqual(thermal.steps.flatMap(s=>s.rows[0].operators),['×','×','+','+','÷']);
  const trace=await get('trace-mass-ppm');
  assert.deepEqual(trace.example.steps[0].lines[0].slice(1,3),['1 mg','1000 µg']);
});
