import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {conversionPlan} from '../learning-overlay/bridge-conversions.mjs';
import {explainReaction} from '../learning-overlay/bridge-reaction.mjs';
import {explainSolution} from '../learning-overlay/bridge-molar.mjs';

function checkPlan(plan){
  assert.ok(plan?.prompt&&plan.steps.length&&plan.example?.answer);
  assert.ok(plan.example.problem&&plan.example.steps.length);
  for(const step of plan.example.steps)assert.ok(step.title&&step.math&&step.hint);
  assert.doesNotMatch(JSON.stringify(plan.example),/NaN|undefined|Infinity/);
  assert.doesNotMatch(JSON.stringify([plan.prompt,plan.steps]),/\d|answer|value/);
  for(const step of plan.steps){
    assert.ok(step.title&&step.hint&&step.end);
    if(step.start)assert.ok(step.bottom&&typeof step.top==='string');
  }
}
test('mass conversions leave every quantity blank, including the molar mass',()=>{
  for(const [prompt,start,end] of [
    ['How many moles of Na are in 46 g at 23 g/mol?','g','mol'],
    ['How many grams of Na for 2.00 mol at 23.0 g/mol?','mol','g']
  ]){
    const plan=conversionPlan(prompt);
    checkPlan(plan);
    const step=plan.steps[0];
    assert.deepEqual([step.start,step.top,step.bottom,step.end],[start,end,start,end]);
    assert.doesNotMatch(JSON.stringify(plan.example),/46|23|2\.00/);
  }
  const repeat=conversionPlan('How many moles are in 18.0 g of a compound with a molar mass of 36.0 g/mol?');
  assert.doesNotMatch(repeat.example.problem,/18\.0|36\.0/);
});
test('element contributions and formula-based conversions use a different example compound',()=>{
  const plan=conversionPlan('Calculate the molar mass of H₂O.');
  checkPlan(plan);
  assert.equal(plan.steps.length,3);
  assert.ok(plan.steps.every(s=>s.end==='g/mol'));
  assert.match(plan.example.problem,/CO₂/);
  assert.equal(plan.example.answer,'44.01 g/mol');
  const compound=conversionPlan('Find the number of moles of NaCl in 34.6 g.');
  checkPlan(compound);
  assert.deepEqual(compound.steps.map(x=>x.end),['g/mol','g/mol','g/mol','mol']);
});
test('solution unit conversions are explicit, including the milli- prefix',()=>{
  const setup=unit=>conversionPlan('How many grams of NaCl are needed to prepare 225 mL of a 0.175 '+unit+' solution in a 500 mL flask?');
  const M=setup('M'),mM=setup('mM');
  for(const p of [M,mM]){
    checkPlan(p);
    assert.doesNotMatch(p.example.problem,/225|0\.175|500/);
    assert.equal(p.example.answer,explainSolution(p.example.problem).answer);
  }
  assert.deepEqual(M.steps.map(s=>s.end),['L','mol','g']);
  assert.deepEqual(mM.steps.map(s=>s.end),['L','M','mol','g']);
  assert.equal(mM.steps[1].bottom,'mM');
  assert.match(mM.example.steps[1].math,/1 M \/ 1000 mM/);
  assert.ok(Math.abs(parseFloat(M.example.answer)/parseFloat(mM.example.answer)-1000)<1e-8);
  const molarity=conversionPlan('Find the molarity of 0.120 mol KCl in 0.250 L of solution.');
  checkPlan(molarity);
  assert.deepEqual(molarity.steps.map(s=>s.end),['mol/L']);
  assert.equal(molarity.steps[0].bottom,'L');
});
test('the reaction plan respects starting and requested units with excess reactant',()=>{
  const p=conversionPlan('How many grams of MgO form from 24.305 g Mg and excess oxygen?');
  checkPlan(p);
  assert.deepEqual(p.steps.map(s=>s.end),['mol Mg','mol MgO','g MgO']);
  assert.equal(p.equation,'Mg + O₂ → MgO');
  assert.equal(p.example.equation,'2 Fe + 3 Cl₂ → 2 FeCl₃');
  assert.doesNotMatch(p.example.problem,/24\.305|MgO/);
  assert.equal(p.example.answer,explainReaction(p.example.problem).answer);
});
test('supported handoff questions give blank plans and independent examples, others give no calculation',async()=>{
  const cases=JSON.parse(await readFile(new URL('../chemistry-research/router-holdouts.json',import.meta.url)));
  for(const {id,prompt,expected} of cases){
    const plan=conversionPlan(prompt);
    if(expected.status==='solved'){
      checkPlan(plan);
      const sample=explainReaction(plan.example.problem)||explainSolution(plan.example.problem);
      assert.equal(plan.example.answer,sample.answer,id);
      for(const q of prompt.matchAll(/\d+\.\d+/g))assert.ok(!plan.example.problem.includes(q[0]),id);
    }else{
      assert.equal(plan?.steps,undefined,id);
      assert.equal(plan?.example,undefined,id);
    }
  }
});
test('definition questions stay in chat while incomplete calculations ask for data',()=>{
  assert.equal(conversionPlan('What is molarity?'),null);
  assert.equal(conversionPlan('What is the molarity formula?'),null);
  assert.match(conversionPlan('What is the molarity of 0.10 mol NaCl?').prompt,/solution volume/);
});
test('missing information gives a prompt and unrelated topics are untouched',()=>{
  assert.match(conversionPlan('Find the molarity of 0.120 mol KCl in 0.250 L of water.').prompt,/what is the final total solution volume\?/);
  assert.match(conversionPlan('How many moles are in this sample?').prompt,/starting amount/);
  assert.equal(conversionPlan('What is a chloroplast?'),null);
  assert.equal(conversionPlan('Find the molarity of an acid by titration.'),null);
});
