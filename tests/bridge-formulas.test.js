import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cardPlan} from '../learning-overlay/bridge-cards.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';
import {setupFor,planFor,photoSuggestion} from '../learning-overlay/bridge-reader.mjs';

function check(guide){
  assert.ok(guide.example.problem&&guide.example.answer&&guide.example.steps.length);
  const formulas=[];
  for(const step of guide.steps){
    if(step.model){
      assert.ok(step.model.elements.length);
      assert.equal(formulaFor(step),'');
      continue;
    }
    for(const row of step.rows||[step]){
      const formula=formulaFor(step,row);
      if(!row.text)assert.match(formula,/[^ ] [=≈] [^ ]/,step.title);
      assert.doesNotMatch(formula,/undefined|NaN|Infinity/);
      assert.equal(row.value,undefined);
      assert.equal(row.answer,undefined);
      if(formula)formulas.push(formula);
    }
  }
  return formulas;
}

test('all practice cards have a relation for each calculation, independent of the worked answer',async()=>{
  const cards=JSON.parse(await readFile(new URL('../learning-overlay/bridge-practice.json',import.meta.url)));
  for(const card of cards){
    const plan=cardPlan(card);
    const formulas=check(plan);
    assert.ok(formulas.length,card.id);
    plan.example={problem:'unused',answer:'unused',steps:[{}]};
    assert.deepEqual(check(plan),formulas);
  }
});

test('show the requested relationship and units without substituting the student’s values',()=>{
  for(const [question,expected] of [
    ['A 60 mL sample of 2.30 M stock is diluted to 0.480 L. Find the final concentration.',
      ['V(mL) = V(L) × 1000','M₂ = M₁V₁ ÷ V₂']],
    ['Find the density of a 3.2 g object with a volume of 2.3 mL.',['ρ = m ÷ V']],
    ['Convert 0.60 cm² to mm².',['1 cm² = 100 mm²']],
    ['Convert 0.63 mm³ to cm³.',['1000 mm³ = 1 cm³']],
    ['Find n for 2.00 L at 1.00 atm and 300. K.',['PV = P × V','RT = R × T','n = PV ÷ (RT)']],
    ['How many grams of NaCl are needed to prepare 225 mL of a 0.175 M solution?',
      ['V(L) = V(mL) ÷ 1000','n = M × V(L)','Mass = n × molar mass']],
    ['A calorimeter contains 132.5 g water. A 4.60 g salt sample dissolves. The temperature changes from 25.5 °C to 21.8 °C. Use a specific heat of 4.18 J/(g·°C) and molar mass of 80.0 g/mol. Calculate the solution heat in kJ and molar enthalpy of dissolution in kJ/mol.',
      ['m(solution) = m(solute) + m(solvent)','ΔT = final − initial','q(solution) = mcΔT','q(kJ) = q(J) ÷ 1000','q(process) = −q(solution)','n = mass ÷ molar mass','ΔH = q(process) ÷ n']]
  ]){
    const guide=setupFor(question);
    assert.deepEqual(check(guide),expected);
    assert.notEqual(question,guide.example.problem);
  }
});

test('only unedited image readings can suggest a question and it requires confirmation',async()=>{
  const scan='A 22.00 mL sample of HCI needs 16.40 mL of 0.120 M NaOH to reach equivalence. Find the acid molarity.';
  const none=async()=>null;
  const proposed=await photoSuggestion(scan,none);
  assert.deepEqual(proposed,{needsConfirmation:true,question:scan.replace('HCI','HCl')});
  assert.deepEqual(await planFor(scan,none,async()=>proposed),proposed);
  assert.ok(!(await planFor(scan,none))?.needsConfirmation);
  const confirmed=await planFor(proposed.question,none);
  assert.ok(check(confirmed).length);
  assert.doesNotMatch(confirmed.example.problem,/22\.00|16\.40|0\.120/);
  assert.equal(await photoSuggestion('Is HCI or HCl the formula?',none),null);
  const heat='A 40 g sample with specific heat 2.50 J/(g-°C) cools from 34 °C to 22 °C. Find the heat transferred.';
  assert.deepEqual(await photoSuggestion(heat,none),{needsConfirmation:true,question:heat.replace('g-','g·')});
  const exact=async()=>confirmed;
  await planFor(proposed.question,exact,()=>assert.fail('exact matches do not require review'));
});

test('multipart gas review uses different volumes across all letters',()=>{
  const guide=setupFor('A. At constant P and n, volume is 3.00 L at 300. K. What is it at 450. K?\nB. At Pₑₓₜ = 1.00 atm, a gas expands by 2.00 L. Find w.');
  assert.doesNotMatch(guide.example.problem,/3\.00 L|2\.00 L/);
  assert.match(guide.example.answer,/−389 J/);
  check(guide);
});
