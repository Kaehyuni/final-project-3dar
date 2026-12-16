import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {Readable} from 'node:stream';
import {createInterface} from 'node:readline';
import {reviewPlan} from '../learning-overlay/bridge-review.mjs';

const root=new URL('../',import.meta.url);
const mole='Find n for 2.00 L at 1.00 atm and 300. K.';
const gas='Gas A has four times the molar mass of B. What is rate(A)/rate(B)?';
const ionic='How do I name an ionic compound?';
const methane='What is the enthalpy for forming 0.500 mol of CH₄ by this reaction?';
const ammonia='N₂(g) + 3 H₂(g) → 2 NH₃(g). At the same P and T, what H₂ volume reacts with 2.00 L N₂?';

async function* questions(course){
  const parts=(await readdir(root)).filter(s=>s.startsWith('bridgeassist-chem-'+course+'.jsonl.gz.part')).sort();
  const input=Readable.from((async function*(){
    for(const part of parts)yield*createReadStream(new URL(part,root));
  })());
  const stream=input.pipe(createGunzip());
  try{
    for await(const line of createInterface({input:stream})){
      if(!line.includes('"question"'))continue;
      const r=JSON.parse(line);
      if(r.record_kind==='question')yield r;
    }
  }finally{stream.destroy();input.destroy();}
}

test('the original three course libraries retain all letters and route only the quantitative reviews',async()=>{
  const tally=[0,0,0,0],stems=new Set();
  for(const course of [1405,1406,1411]){
    for await(const {question,id} of questions(course)){
      const parts=question.split('\n').slice(1);
      const calculations=parts.filter(s=>/\d+\.\d+|\d+ kJ|ΔH for 2 CO|one mole of CO2|four times the molar mass of B/.test(s));
      tally[calculations.length]++;
      const plan=reviewPlan(question);
      if(!calculations.length){
        assert.equal(plan,null,id);
        continue;
      }
      assert.equal(plan?.question,question,id);
      for(const part of parts){
        const label=part.slice(0,3);
        const rows=plan.steps.filter(s=>s.title.startsWith(label));
        assert.ok(rows.length&&rows.every(s=>s.hint),id);
        const worked=plan.example.steps.filter(s=>s.title.startsWith(label));
        if(calculations.includes(part)){
          assert.equal(worked.length,rows.length,id);
          assert.ok(worked.every(s=>s.math||s.lines?.length),id);
          assert.ok(plan.example.problem.includes(label)&&plan.example.answer.includes(label),id);
          stems.add(part.slice(3));
        }else{
          assert.equal(worked.length,0,id);
          assert.ok(rows[0].rows[0].text,id);
        }
      }
    }
  }
  assert.deepEqual(tally,[35200,4547,244,9]);
  assert.equal(stems.size,14);
  for(const stem of stems){
    const plan=reviewPlan(stem);
    assert.ok(plan?.prompt&&plan.example.answer,stem);
    assert.notEqual(plan.example.problem,stem);
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:math|answer|value|lines|result)"\s*:/);
    for(const s of plan.steps){
      if(s.model)continue;
      for(const row of s.rows){
        assert.ok(row.label&&row.end,stem);
        if(row.start){
          assert.equal(row.start,row.bottom);
          assert.equal(row.end,row.top);
        }
        if(row.operands)assert.equal(row.operators.length,row.operands.length-1);
      }
    }
  }
});

test('letters survive one-line reviews and gas names ending with a period',()=>{
  const single='A. '+gas+' B. '+ionic+' C. '+mole;
  const plan=reviewPlan(single);
  assert.equal(plan.steps.filter(s=>s.title.startsWith('B. ')).length,1);
  assert.ok(plan.steps.find(s=>s.title.startsWith('B. ')).rows[0].text);
  assert.deepEqual(plan.steps,reviewPlan(single.replace(' B. How','\nB. How').replace(' C. Find','\nC. Find')).steps);
  assert.equal(plan.example.answer,'A. 1/3\nC. 0.252 mol');
  assert.doesNotMatch(JSON.stringify(plan),/0\.0812 mol|0\.500 mol/);
  assert.deepEqual(reviewPlan('B) '+gas).example.answer,'B. 1/3');
});

test('counting precedes conversions and examples never provide the student reaction results',()=>{
  const question='A. '+ammonia+'\nB. '+methane+'\nC. What is ΔH for 2 CO(g) → 2 C(graphite) + O₂(g)?';
  const plan=reviewPlan(question);
  assert.deepEqual(plan.steps[0].model.left,['N₂','H₂']);
  assert.equal(plan.steps[1].rows[0].end,'L H₂');
  assert.match(plan.steps[2].hint,/omits the reaction data/);
  assert.deepEqual(plan.steps.find(s=>s.title.startsWith('C. ')).model.right,['C','O₂']);
  assert.doesNotMatch(JSON.stringify(plan),/6\.00 L H₂|37\.4 kJ|221\.0 kJ/);
  assert.deepEqual(reviewPlan(ammonia.normalize('NFKC').replace('→','->')).steps,reviewPlan(ammonia).steps);
  plan.steps[0].model.left.pop();
  assert.equal(reviewPlan(question).steps[0].model.left.length,2);
});

test('concept-only reviews and unrelated numbers fall through',()=>{
  for(const text of [null,{},'',ionic,'A. '+ionic+'\nB. What is a mole?\nC. What shapes do CH4, NH3 and CO2 have?',
    'Why does NaCl have a 1:1 formula?',mole.replace('atm','torr'),'A. '+mole+'\nA. '+ionic]){
    assert.equal(reviewPlan(text),null);
  }
});
