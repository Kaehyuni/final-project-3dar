import test from 'node:test';
import assert from 'node:assert/strict';
import {heatPlan} from '../learning-overlay/bridge-heat.mjs';

const rows=plan=>plan.steps.flatMap(s=>s.rows);
const ends=question=>rows(heatPlan(question)).map(r=>r.end);
function check(plan){
  assert.ok(plan.prompt&&plan.example.problem&&plan.example.answer);
  assert.equal(plan.example.steps.length,plan.steps.length);
  assert.doesNotMatch(JSON.stringify(plan.steps),/\d|"value"|"answer"|NaN/);
  assert.doesNotMatch(JSON.stringify(plan.example),/undefined|NaN|Infinity/);
  for(const row of rows(plan)){
    assert.ok(row.label&&row.end);
    if(row.operands){
      assert.equal(row.operands.length,row.operators.length+1);
      assert.ok(row.operands.every(x=>x.label&&x.unit));
      assert.ok(row.operators.every(x=>['+','−','×','÷'].includes(x)));
    }else assert.ok(row.start===row.bottom&&row.top===row.end);
  }
}

test('multi-part dissolution handles OCR noise without relying on a particular formula or solving student quantities',()=>{
  const text='A calorimeter contains 116.3 g water. Dissolving 8.76 g of a salt causes a change from 27.9°C to 21.6°C. The speciﬁc heat is 3.971 J/(g -° C). Assume no\nPage break\nheat loss. Find heat (gg) for the solution in kilojoules and molar enthalpy of dissolution (AH) in kJ/mol. Molar mass K;Cl = 74.55 g/mol.';
  const plan=heatPlan(text);
  check(plan);
  const [mass,delta,heat,kj,sign,moles,enthalpy]=rows(plan);
  assert.deepEqual(mass.operands.map(x=>x.label),['Solvent','Solute']);
  assert.deepEqual(delta.operators,['−']);
  assert.deepEqual(heat.operators,['×','×']);
  assert.deepEqual([kj.start,kj.end],['J','kJ']);
  assert.deepEqual(sign.operators,['×']);
  assert.deepEqual([moles.start,moles.end],['g','mol']);
  assert.equal(enthalpy.end,'kJ/mol');
  assert.match(plan.example.answer,/Solution heat = −.*kJ.*\+.*kJ\/mol/);
  assert.doesNotMatch(JSON.stringify(plan),/116\.3|8\.76|27\.9|21\.6|3\.971|74\.55|K;Cl/);
  assert.match(plan.example.problem,/NaCl/);
});

test('example uses the combined mass for q and solute mass for moles',()=>{
  const plan=heatPlan('A salt dissolves in water. Find the heat of the solution in kJ and molar enthalpy of dissolution for a 5.20 g sample and a temperature drop.');
  check(plan);
  const [mass,delta,heat,kj,sign,moles,enthalpy]=plan.example.steps;
  assert.equal(mass.math,'94.156 g + 5.844 g = 100.000 g');
  assert.equal(delta.math,'22.50 °C − 23.50 °C = −1.00 °C');
  assert.equal(heat.math,'100.000 g × 4.00 J/(g·°C) × (−1.00 °C) = −4.00 × 10² J');
  assert.deepEqual(kj.lines[0],['−4.00 × 10² J','1 kJ','1000 J','−0.400 kJ','J']);
  assert.equal(sign.math,'−1 × (−0.400 kJ) = 0.400 kJ');
  assert.deepEqual(moles.lines[0].slice(0,4),['5.844 g','1 mol','58.44 g','0.1000 mol']);
  assert.equal(enthalpy.math,'0.400 kJ ÷ 0.1000 mol = 4.00 kJ/mol');
  assert.match(enthalpy.note,/three significant figures/);
  assert.match(plan.example.answer,/−0\.400 kJ.*\+4\.00 kJ\/mol/);
});

test('alternative salt examples carry the unrounded solution heat into the enthalpy calculation',()=>{
  const plan=heatPlan('NaCl dissolves in water at 23.50 °C. Find the molar enthalpy of dissolution.');
  assert.match(plan.example.problem,/KCl/);
  assert.equal(plan.example.steps.at(-1).math,'3.4085 kJ ÷ 0.2000 mol = 17.0425 kJ/mol');
  assert.match(plan.example.answer,/−3\.41 kJ.*\+17\.0 kJ\/mol/);
});

test('solution heat alone stops before sign reversal or molar enthalpy',()=>{
  const plan=heatPlan('Dissolve 6.40 g NaCl in water. Temperature changes by 4 °C. Calculate the heat of the solution in kJ.');
  assert.match(plan.example.problem,/KCl/);
  assert.equal(rows(plan).at(-1).end,'kJ');
  assert.doesNotMatch(plan.example.answer,/enthalpy/);
});

test('calorimetry keeps temperature order, signs and energy unit conversions straight',()=>{
  const q='A 42.4 g solid cools from 63 to 52 °C. Its specific heat is 1.49 J/(g·°C). Find heat transferred in kJ.';
  const plan=heatPlan(q);
  check(plan);
  assert.deepEqual(ends(q),['°C','J','kJ']);
  assert.deepEqual(rows(plan)[0].operands.map(x=>x.label),['Final temperature','Initial temperature']);
  assert.equal(plan.example.answer,'0.96 kJ');
  assert.deepEqual(ends('A 0.25 kg sample warms by 8 °C. Its specific heat is 2 J/g°C. Calculate the heat absorbed.'),['g','J']);
  assert.deepEqual(ends('A sample with heat capacity 22 J/K warms from 302 K to 312 K. Find the heat.'),['K','J']);
});

test('reverse heat questions use the requested target',()=>{
  const start='A metal warms from 22°C to 51°C, absorbing 1230 J of heat. ';
  assert.deepEqual(ends(start+'Find the specific heat of the 6.60 g sample.'),['°C','J/°C','J/(g·°C)']);
  assert.deepEqual(ends(start+'Determine the heat capacity.'),['°C','J/°C']);
  assert.deepEqual(ends(start+'What mass of metal has a specific heat of 0.59 J/(g·°C)?'),['°C','J/°C','g']);
  const reverse='A 21 g sample absorbs 2.40 kJ of heat with c = 0.88 J/(g·°C). ';
  assert.deepEqual(ends(reverse+'Calculate the temperature change.'),['J','J/°C','°C']);
  for(const [target,operator] of [['initial','−'],['final','+']]){
    const plan=heatPlan(reverse+'What is the '+target+' temperature?');
    check(plan);
    assert.deepEqual(rows(plan).at(-1).operators,[operator]);
  }
  assert.deepEqual(ends('Find the heat capacity of 25 g sample with a specific heat of 4 J/(g·°C).'),['J/°C']);
});

test('direct thermochemistry distinguishes heat, molar enthalpy and amount',()=>{
  assert.deepEqual(ends('How much heat is absorbed for 7 mol given a molar enthalpy of 11 kJ/mol?'),['kJ']);
  assert.deepEqual(ends('Find the molar enthalpy for a process that absorbs 27 kJ per 3 mol.'),['kJ/mol']);
  assert.deepEqual(ends('How many moles absorb 40 kJ if the molar enthalpy is 8 kJ/mol?'),['mol']);
});

test('other topics and changes of phase pass through',()=>{
  for(const text of ['What is a calorimeter?', 'Find the molarity of 2.0 mol in 6 L.', 'Find the latent heat of fusion for 33 g of ice.','Hess law and enthalpy of formation at 300 K.']){
    assert.equal(heatPlan(text),null);
  }
});
