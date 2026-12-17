import assert from 'node:assert/strict';
import test from 'node:test';
import {conceptGuide,quantumHelp} from '../learning-overlay/bridge-concept-guides.mjs';
import {countAtoms} from '../learning-overlay/bridge-atoms.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';

const stems=[
  ['Barium hydroxide and phosphoric acid form a precipitate. Find the sum of coefficients.',/Sum =/,/sulfuric acid/],
  ['Check the electron configuration, quantum numbers and magnetic properties of a free Fe³⁺ ion.',/Electrons =/,/Ti³⁺/],
  ['Predict the electron-domain geometry and polarity of SF₄.',/Groups =/,/BF₃/],
  ['Period 3 ionization energies are given. Rank the isoelectronic ions by increasing ionic radius.',/Jump ratio =/,/Period 4/],
  ['Acrylonitrile has how many sigma and pi bonds? Check the orbital overlap.',/π count =/,/propene/],
  ['Which sets of quantum numbers (n, I, m;, m,) are NOT allowed?',/mₛ = ±½/,/3, 1, \+2/]
];

test('concept worksheets select a method from the stem and leave student entries blank',()=>{
  for(const [stem,formula,example] of stems){
    const plan=conceptGuide(stem);
    assert.ok(plan?.statedGoal&&plan.steps.length>=3,stem);
    assert.deepEqual(conceptGuide(stem.replaceAll(' ','\n')+'\nA) illegible B) 3*+ C) — 2'),plan);
    assert.ok(plan.steps.every(step=>step.model||step.text));
    assert.ok(plan.steps.some(step=>formula.test(formulaFor(step))));
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:answer|value|result|math)":/);
    assert.match(plan.example.problem,example);
    assert.ok(plan.example.answer&&plan.example.steps.length>=2);
  }
});

test('full neutralization permits atom counting and checking both claims in a choice',()=>{
  const plan=conceptGuide(stems[0][0]);
  assert.deepEqual(countAtoms(plan.steps[0].model,[3,2],[1,6]),{Ba:[3,3],O:[14,14],H:[12,12],P:[2,2]});
  assert.match(plan.prompt,/more than one/);
  assert.doesNotMatch(JSON.stringify(plan),/3 Ba\(OH\)₂|sum is 12/);
  assert.equal(conceptGuide('Partial neutralization. '+stems[0][0]),null);
});

test('typos in a quantum-number definition request still lead to all four rules and an example',()=>{
  const answer=quantumHelp('wwhat is a quantumn number');
  assert.deepEqual(answer,quantumHelp('What are the four quantum numbers?'));
  assert.equal(answer.sections[0].lines.length,4);
  assert.match(answer.sections[1].lines[0],/2p/);
  assert.equal(quantumHelp(stems[5][0]),null);
});

test('avoid inferring a skill from distractors or giving free-ion guidance for ligand complexes',()=>{
  for(const question of [
    'Which is false? A) '+stems[5][0],
    'Check a low-spin complex. '+stems[1][0],
    'Compare first ionization energies of Na and Mg.',
    'What is a quantum number?',
    'What is the molarity of phosphoric acid after titration?'
  ])assert.equal(conceptGuide(question),null,question);
});
