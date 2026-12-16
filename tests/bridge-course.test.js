import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {coursePlan,generatedPlan} from '../learning-overlay/bridge-course.mjs';
import {withBalance} from '../learning-overlay/bridge-worked.mjs';

// The generator modules are published beside bridge-course by the release
// build. Resolve those exact files from the checked-in bundle in memory.
const bundle=JSON.parse(await readFile(new URL('../bridgeassist-site-overrides.json',import.meta.url)));
const modules=new Map(bundle.files.filter(file=>/^js\/(exam-bank|exam-topics-(biology|chemistry)|science-course-practice)\.mjs$/.test(file.path))
  .map(file=>[new URL('../learning-overlay/'+file.path.slice(3),import.meta.url).href,file.content]));
const hooks=registerHooks({
  resolve(name,ctx,next){
    if(ctx.parentURL&&name.startsWith('.')){
      const url=new URL(name,ctx.parentURL).href;
      if(modules.has(url))return {url,shortCircuit:true};
    }
    return next(name,ctx);
  },
  load(url,ctx,next){
    return modules.has(url)?{format:'module',source:modules.get(url),shortCircuit:true}:next(url,ctx);
  }
});
after(()=>hooks.deregister());
const {sciencePractice,sciencePracticeManifest}=await import('../learning-overlay/science-course-practice.mjs');
const {examQuestion,examManifest,parallelExamExample}=await import('../learning-overlay/exam-bank.mjs');
const exam=index=>examQuestion(index,{includeFollowups:false,verify:true});
const practice=index=>sciencePractice(index,{verify:true});
const rows=plan=>plan.steps.flatMap(step=>step.rows);
const numberOrText=value=>{
  const number=value.replaceAll(',','').match(/\d+(?:\.\d+)?/);
  return number?Number(number[0]):value;
};

function checkGuide(item,plan){
  const {id}=item;
  assert.ok(plan?.prompt&&plan.steps.length,id);
  const {question,example,...worksheet}=plan;
  assert.equal(question,item.question,id);
  assert.doesNotMatch(JSON.stringify(worksheet),/\d|"(?:answer|value|result|choices|math|lines|correctIndex)"/,id);
  assert.ok(example.problem&&example.answer&&example.steps.length,id);
  assert.notEqual(example.problem,item.question,id);
  assert.notEqual(numberOrText(example.answer),numberOrText(item.answer??item.choices[item.correctIndex]),id);
  assert.doesNotMatch(JSON.stringify(example),/NaN|undefined|Infinity/,id);
  for(const step of plan.steps){
    assert.ok(step.title&&step.hint&&step.rows.length,id);
    for(const row of step.rows){
      assert.ok(row.label&&(row.end||row.text),id);
      if(row.operands){
        assert.ok(row.operands.every(input=>input.label&&input.unit));
        assert.equal(row.operators.length,row.operands.length-1);
      }
      if(row.start){
        assert.equal(row.bottom,row.start);
        assert.equal(row.top,row.end);
      }
    }
  }
  for(const step of example.steps){
    assert.ok(step.title&&step.hint&&(step.math||step.lines?.length),id);
    for(const [start,top,bottom,result,cancel] of step.lines??[]){
      assert.ok(start.endsWith(cancel)&&bottom.endsWith(cancel)&&top&&result,id);
    }
  }
}

function offsets(count){
  if(process.env.BRIDGE_FULL_COURSE==='1')return Array(count).keys();
  return [0,1,2,100,101,150,151,631,1777,Math.floor(count/2),count-1561,count-2,count-1];
}

test('only exact chemistry IDs enter the generators',async()=>{
  for(const id of [null,{},340000,'','exam-339999','exam-500000','exam-000001','exam-340000 hint',
    'science-practice-300000','science-practice-500001','science-practice-3e+005','science-practice-0300001']){
    assert.equal(await generatedPlan(id),null);
  }
  const first=exam(340000),different=parallelExamExample(first);
  for(const other of [null,first,exam(340001),practice(300000),exam(356000),exam(0),
    {...different,question:first.question},{...different,choices:first.choices,correctIndex:first.correctIndex}]){
    assert.equal(coursePlan(first,other),null);
  }
  assert.equal(coursePlan(practice(0),practice(1)),null);
  checkGuide(first,coursePlan(first,different));
});

test('all thirteen science families preserve one-based IDs and leave the next practice problem unsolved',async()=>{
  let start=0,total=0,topics=0;
  for(const {course,count} of sciencePracticeManifest().chapterCoverage){
    if(course==='CHEM 1411'){
      topics++;total+=count;
      for(const offset of offsets(count)){
        const item=practice(start+offset);
        const plan=await generatedPlan(item.id);
        checkGuide(item,plan);
        assert.notEqual(plan.example.problem,sciencePractice(start+(offset+631)%count).question,item.id);
      }
    }
    start+=count;
  }
  assert.equal(topics,13);
  assert.equal(total,200000);
});

test('all ten exam families preserve zero-based IDs and give different worked answers',async()=>{
  const {chapters}=examManifest().courses.find(course=>course.id==='CHEM 1411');
  assert.equal(chapters.length,10);
  assert.equal(chapters.reduce((sum,c)=>sum+c.count,0),160000);
  for(const {start,count} of chapters){
    for(const offset of offsets(count)){
      const item=exam(start+offset);
      checkGuide(item,await generatedPlan(item.id));
    }
  }
});

test('coincident results and measurements are rejected even with different precision or positions',()=>{
  const item=practice(346155),sample=practice(346155+1561);
  assert.equal(coursePlan(item,{...sample,answer:'0.0550 mol/L'}),null);
  const atoms=practice(315385),other=practice(315385+1561);
  assert.equal(coursePlan(atoms,{...other,question:other.question.replace(/\d+\.\d+ u/,'40.1 u')}),null);
  const reaction=exam(388000),example=parallelExamExample(reaction);
  assert.equal(coursePlan(reaction,{...example,choices:['O₂, 402 mol H₂O'],correctIndex:0}),null);
});

test('conversion and arithmetic rows match each variant and the reference has the requested precision',async()=>{
  const units=async id=>rows(await generatedPlan(id)).map(row=>row.end);
  assert.deepEqual(await units('science-practice-300001'),['mL','mL']);
  assert.deepEqual(await units('exam-340000'),['L']);
  assert.deepEqual(await units('exam-340001'),['g/mL']);
  assert.deepEqual(await units('exam-356000'),['%','u','u','u']);
  assert.deepEqual(await units('science-practice-330771'),['L','mol','g']);
  assert.deepEqual(await units('science-practice-346156'),['L','mol/L']);
  assert.deepEqual(await units('exam-404000'),['°C','J','kJ']);
  assert.deepEqual(await units('exam-420000'),['m','J·m','J']);
  assert.deepEqual(await units('exam-452000'),['electrons','unitless']);
  assert.deepEqual(await units('science-practice-469233'),['kJ','mol']);
  assert.deepEqual(await units('exam-484000'),['kJ']);
  for(const id of ['exam-468000','science-practice-484617']){
    const plan=await generatedPlan(id);
    assert.deepEqual(rows(plan)[0].operators,['×','÷']);
    const [start,top,bottom,result]=plan.example.steps[0].lines[0].map(parseFloat);
    assert.ok(Math.abs(start*top/bottom-result)<=0.000501);
  }
  const p=await generatedPlan('science-practice-330771');
  assert.match(p.example.answer,/^\d+\.\d{3} g$/);
  const [mL,concentration,mass]=p.example.problem.match(/\d+(?:\.\d+)?/g).map(Number);
  assert.equal(p.example.answer,(mL/1000*concentration*mass).toFixed(3)+' g');
});

test('the unknown species, net ionic equation and geometry have blank text fields',async()=>{
  for(const id of ['science-practice-361541','exam-388000']){
    const p=await generatedPlan(id);
    assert.equal(p.equation,'H₂ + O₂ → H₂O');
    assert.equal(p.example.equation,'2 Na + Cl₂ → 2 NaCl');
    assert.ok(rows(p).some(row=>row.text&&row.label==='Limiting reactant'));
    assert.deepEqual(withBalance(p,p.question).steps[0].model.left,['H₂','O₂']);
    assert.doesNotMatch(JSON.stringify(p.example),/H₂O/);
  }
  const ionic=await generatedPlan('science-practice-376926');
  assert.ok(rows(ionic)[0].text);
  assert.doesNotMatch(JSON.stringify(ionic.steps),/AgCl|→/);
  assert.match(ionic.example.steps[0].math,/Ca²⁺\(aq\).*CO₃²⁻\(aq\).*→ CaCO₃\(s\)/);
  for(const id of ['exam-436000','exam-436001','science-practice-423081','science-practice-423082']){
    const p=await generatedPlan(id);
    assert.ok(rows(p).at(-1).text);
    assert.doesNotMatch(JSON.stringify(p.steps),/bent|pyramidal/i);
    assert.equal(p.example.answer,p.question.includes('NH₃')?'Bent':'Trigonal pyramidal');
  }
});
