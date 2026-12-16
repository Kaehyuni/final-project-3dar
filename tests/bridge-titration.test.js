import test from 'node:test';
import assert from 'node:assert/strict';
import {explainTitration} from '../learning-overlay/bridge-titration.mjs';

const prompt='Find the concentration of phosphoric acid (H₃PO₄). Take 20.00 mL of the H₃PO₄ sample with phenolphthalein. For complete neutralization add 15.00 mL of a standardized 0.240 M sodium hydroxide solution.';
test('the student builds the equation and quantities, only the different example has an answer',()=>{
  const {example,...worksheet}=explainTitration(prompt);
  assert.equal(worksheet.equation,'H₃PO₄ + NaOH → Na₃PO₄ + H₂O');
  assert.doesNotMatch(JSON.stringify(worksheet),/answer|20\.00|15\.00|0\.240|3 NaOH/);
  assert.match(example.equation,/H₂SO₄.*KOH/);
  assert.equal(example.steps.length,4);
  assert.doesNotMatch(example.problem,/20\.00|15\.00|0\.240/);
  assert.ok(example.answer);
});

test('units and roles select the needed conversion steps, including mM and L',()=>{
  const lesson=explainTitration('18.50 mL of 125 mM NaOH completely neutralizes 0.02500 L of H3PO4. Calculate the acid molarity.');
  assert.deepEqual(lesson.steps[0].rows.map(row=>row.end),['L','mmol NaOH','mol NaOH']);
  assert.deepEqual(lesson.steps[2].rows.map(row=>row.end),['mol/L']);
  assert.equal(lesson.steps[1].top,'mol H₃PO₄');
});

test('the reference example uses different reagents for every supported acid',()=>{
  for(const name of ['HCl','H₂SO₄','H₃PO₄']){
    const plan=explainTitration('Completely neutralize 20.0 mL '+name+' with 10.0 mL 0.200 M NaOH. Find the acid molarity.');
    assert.ok(plan.equation.includes(name));
    assert.ok(!plan.example.equation.includes(name));
  }
});

test('asks for clarification when a formula, measurement or endpoint is uncertain',()=>{
  for(const ambiguous of [
    prompt.replace('H₃PO₄','H; PO,'),
    prompt.replaceAll('H₃PO₄','H3PO,'),
    prompt.replace('H₃PO₄','H3PO3'),
    prompt.replace('complete neutralization','titration'),
    prompt.replace('complete neutralization','complete neutralization at the second equivalence point'),
    prompt.replace('0.240 M',''),
    prompt.replace('20.00 mL of the H₃PO₄','20.00 mL of the'),
    prompt.replace('20.00','0.00'),
    prompt+' Another volume is 12 mL.'
  ]){
    const lesson=explainTitration(ambiguous);
    assert.ok(lesson?.prompt,ambiguous);
    assert.equal(lesson.answer,undefined,ambiguous);
    assert.equal(lesson.example,undefined,ambiguous);
  }
});

test('passes unrelated questions and unsupported scenarios to other helpers',()=>{
  assert.equal(explainTitration('What is the molarity of 10.0 mL of HCl containing 0.20 mol?'),null);
  assert.equal(explainTitration(prompt.replace('concentration of phosphoric acid','concentration of NaOH')),null);
  assert.equal(explainTitration(prompt+' Then dilute the acid.'),null);
});

test('recover an OCR comma only with a clear repeat and matching acid name, leaving worksheet numbers blank',()=>{
  for(const [name,formula,cut] of [
    ['phosphoric acid','H₃PO₄','H₃PO,'],['phosphoric acid','H3PO4','H3PO,'],['sulfuric acid','H₂SO₄','H₂SO,']
  ]){
    const q='A flask contains '+name+' ('+cut+'). A 22.50 mL sample of '+formula+' requires 31.20 mL of 0.180 M NaOH for complete neutralization. Calculate the molarity of the '+cut+' solution.';
    const plan=explainTitration(q);
    assert.ok(plan.formulaNote.includes(name));
    assert.equal(plan.correctedQuestion.normalize('NFKC'),q.replaceAll(cut,formula).normalize('NFKC'));
    assert.equal(plan.steps.length,3);
    assert.ok(plan.steps.every(step=>step.formula?.includes('=')));
    assert.ok(plan.example.answer);
    assert.doesNotMatch(JSON.stringify([plan.steps,plan.example.problem]),/22\.50|31\.20|0\.180/);
  }
});
test('a conflicting formula, uncertain endpoint or unsupported measurement prevents OCR recovery',()=>{
  const q=prompt.replace('H₃PO₄','H₃PO,');
  for(const bad of [
    q.replace('phosphoric acid','acid'),q.replace('H₃PO₄','H₃PO₃'),q.replace('H₃PO,','H₃PO,3'),
    q.replace('H₃PO₄','H₃PO,')+'\nAnswer key: H₃PO₄',q+' Also compare H₂SO₄.',
    q.replace('H₃PO,','H; PO,'),q.replace('sodium hydroxide','Na0H sodium hydroxide'),
    q.replace('complete neutralization','titration'),q.replace('0.240 M',''),q+' Additional 12 mL.'
  ]){
    const plan=explainTitration(bad);
    assert.equal(plan?.correctedQuestion,undefined,bad);
    assert.equal(plan?.steps,undefined,bad);
  }
});
