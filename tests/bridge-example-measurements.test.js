import test from 'node:test';
import assert from 'node:assert/strict';
import {bankExample,libraryPlan} from '../learning-overlay/bridge-bank.mjs';
import {heatPlan} from '../learning-overlay/bridge-heat.mjs';

const sample=(family_id,question,id)=>({
  record_kind:'practice',courses:['CHEM 1411'],family_id,question,id,
  reference_answer:'test result '+id,worked_solution:[{title:'Test',explanation:'Independent example'}]
});
const values=text=>[...text.matchAll(/(?<![\p{L}\p{N}])\d+(?:\.\d+)?/gu)].map(m=>Number(m[0]));

test('the same measured mass remains a repeat when the substance and its molar mass both change',()=>{
  const original=sample('mass-to-particles','A 7.2 g sample of NaCl has molar mass 58.44 g/mol.','original');
  const repeated=sample('mass-to-particles','A 7.20 g sample of KCl has molar mass 74.55 g/mol.','repeat');
  const fresh=sample('mass-to-particles','A 9.3 g sample of NaCl has molar mass 58.44 g/mol.','new');
  assert.equal(bankExample(original,[repeated]),null);
  assert.equal(bankExample(original,[repeated,fresh]),fresh);
});

test('changing a reaction does not make the same mole amount a different measurement',()=>{
  const record=(id,question)=>({id,question,course:'CHEM 1411',topic:'Balancing and mole ratios',steps:[{}],answer:id});
  const first=record('one','For 2H₂ + O₂ → 2H₂O, find the product from 15 mol O₂.');
  const repeat=record('two','For N₂ + 3H₂ → 2NH₃, find the product from 15.0 mol H₂.');
  const other=record('three','For N₂ + 3H₂ → 2NH₃, find the product from 18 mol H₂.');
  assert.equal(bankExample(first,[repeat]),null);
  assert.equal(bankExample(first,[repeat,other]),other);
});

test('any shared variable rules out a candidate, including one used in a different position',()=>{
  const make=(id,a,b,c)=>sample('displacement-density','Mass '+a+' g and readings '+b+' mL and '+c+' mL.',id);
  const first=make('a',5,15,17),same=make('b',7,15,19),swapped=make('c',18,17,24),fresh=make('d',12,16,20);
  assert.equal(bankExample(first,[same,swapped]),null);
  assert.equal(bankExample(first,[same,swapped,fresh]),fresh);
});

test('intro topics retain blank worksheets and disjoint solved examples when the catalog is sparse',async()=>{
  for(const [family,q,answer] of [
    ['density','A solid is 8 g and occupies 10 mL.','3.00 g/mL'],
    ['molarity','Find the molarity of 0.125 mol in 250.0 mL.','0.400 mol/L'],
    ['charles','A 3 L gas warms from 300 K to 450 K.','1.80 L'],
    ['calorimetry','A 50 g sample with c = 4.184 J/(g·°C) warms from 20 °C to 25 °C.','−1.20 × 10³ J. The sample releases heat.']
  ]){
    const original=sample(family,q,'original');
    const plan=await libraryPlan(original,{libraryPage:()=>({results:[]})});
    assert.ok(plan.steps.length);
    assert.equal(plan.example.answer,answer);
    assert.ok(plan.example.steps.every(step=>step.math?.includes('=')));
    assert.ok(values(plan.example.problem).every(n=>!values(q).includes(n)));
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:value|result|answer|math)":/);
  }
});

test('a derived final temperature also stays out of the original measurements',()=>{
  const question='A 124 g sample warms from 22 °C to 29 °C. Its specific heat is 4.18 J/(g·°C). Find heat transferred in J.';
  const {example}=heatPlan(question);
  assert.ok(values(example.problem).every(n=>!values(question).includes(n)));
  const [mass,c,initial,final]=values(example.problem);
  assert.equal(example.answer,Number((mass*c*(final-initial)).toPrecision(10))+' J');
});
