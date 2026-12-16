import test from 'node:test';
import assert from 'node:assert/strict';
import {quantityPlan} from '../learning-overlay/bridge-quantities.mjs';

function check(text,ends){
  const plan=quantityPlan(text);
  assert.ok(plan?.prompt&&plan.steps?.length,text);
  const rows=plan.steps.flatMap(s=>s.rows);
  assert.deepEqual(rows.map(r=>r.end),ends,text);
  assert.ok(plan.example.problem&&plan.example.answer);
  assert.equal(plan.example.steps.length,plan.steps.length);
  assert.doesNotMatch(JSON.stringify(plan.example),/NaN|undefined|Infinity/);
  for(const row of rows){
    assert.ok(row.label&&row.end);
    if(row.operands){
      assert.equal(row.operators.length,row.operands.length-1);
      for(const x of row.operands)assert.deepEqual(Object.keys(x),['label','unit']);
    }else assert.deepEqual([row.start,row.top],[row.bottom,row.end]);
  }
  assert.doesNotMatch(JSON.stringify(plan.steps),/\d|answer|value/);
  return plan;
}

test('direct conversions preserve direction and include the area or volume exponent',()=>{
  const area=check('Convert 3.75 cm² to m².',['m²']);
  assert.doesNotMatch(area.example.problem,/3\.75/);
  assert.equal(area.example.steps[0].lines[0][2],'10000 cm²');
  assert.equal(check('Express 0.63 cm^3 in mm³',['mm³']).example.steps[0].lines[0][1],'1000 mm³');
  check('How many milliliters are in 0.85 liters?',['mL']);
  check('Convert 75 mg into g.',['g']);
  check('42 °C to K',['K']);
  check('Convert 0.625 L into cm³.',['cm³']);
});

test('density, displaced volume and reverse density use the role of each measurement',()=>{
  const p=check('A 22.7 g bolt raises the water level from 32.1 mL to 36.7 mL. What is its density?',['mL','g/mL']);
  assert.deepEqual(p.steps.map(s=>s.rows[0].operators),[['−'],['÷']]);
  assert.doesNotMatch(JSON.stringify(p),/22\.7|32\.1|36\.7/);
  check('A submerged object changes the water level from 20 mL to 25 mL. Find its volume.',['mL']);
  check('Find the density in g/cm³ of an object of mass 250 mg and volume 3.5 mL.',['g','cm³','g/cm³']);
  check('What is the mass of 10.7 cm³ at a density of 2.65g/cm³?',['g']);
  check('Find the volume of a 30 g solid with density 4 g/mL.',['mL']);
});

test('dilution keeps the two solution states and mixed units separate',()=>{
  const p=check('A 60 mL sample of 2.30 M stock is diluted to 0.480 L. Find the final concentration.',['mL','M']);
  assert.deepEqual(p.steps[1].rows[0].operands.map(x=>x.label),['Stock concentration','Stock volume','Final volume']);
  check('What volume of 2.00 M stock solution should be diluted to prepare 200 mL of 30 mM solution?',['M','mL']);
  check('Find the final volume when 5 mL of 6 M stock is diluted to 0.50 M.',['mL']);
  assert.match(quantityPlan('A 20 mL sample of 2.20 M stock is diluted with 25 mL of water. Find its new concentration.').prompt,/final total/);
});

test('mass percent uses total solution mass and percent yield uses the theoretical amount',()=>{
  check('Find the mass percent of 12.7 g of sugar in 150 g of water.',['g','%']);
  check('What is the percent by mass for 6 g of solute in 200 g of solution?',['%']);
  const p=check('The theoretical yield is 22.6 g. A student recovered 20.2 g. Calculate percent yield.',['%']);
  assert.deepEqual(p.steps[0].rows[0].operands.map(o=>o.label),['Actual yield','Theoretical yield','Percent scale']);
  check('A theoretical yield of 21 g gives a percent yield of 60%. Find the actual yield.',['g']);
});

test('moles and particle count use opposite factors and require matching entities',()=>{
  check('How many molecules are in 0.85 mol of H₂O?',['molecules']);
  check('How many formula units are in 0.33 mmol NaCl?',['mol','formula units']);
  check('How many moles of iron do 3.20 × 10^22 atoms represent?',['mol']);
  assert.equal(quantityPlan('How many atoms of oxygen are in 2.8 mol of CO2?').steps,undefined);
});

test('ideal gas law solves for each variable and converts temperature to kelvin',()=>{
  check('What volume does 1.20 mol of ideal gas occupy at 1.05 atm and 27°C?',['K','atm·L','L']);
  check('How many moles of ideal gas occupy 760 mL at 99 kPa and 318 K?',['L','kPa·L','kPa·L/mol','mol']);
  check('Calculate the pressure in kPa of 2.5 mol of ideal gas in 6 L at 19 °C.',['K','atm·L','atm','kPa']);
  check('Find the temperature of an ideal gas if 1 mol occupies 18 L at 1.4 atm.',['atm·L','atm·L/K','K']);
});

test('two-state gas questions keep direct and inverse ratios distinct',()=>{
  const boyle=check('A gas occupies 4.6 L at 1.02 atm. If temperature is constant, find the new volume at 3.6 atm.',['L']);
  assert.deepEqual(boyle.steps[0].rows[0].operands.map(o=>o.label),['Initial volume','Initial pressure','Final pressure']);
  const charles=check('A gas occupies 510 mL at 12°C under constant pressure. Find the final volume at 55°C.',['K','K','mL']);
  assert.deepEqual(charles.steps[2].rows[0].operands.map(o=>o.label),['Initial volume','Final temperature','Initial temperature']);
  check('A sealed gas has 2.3 L, 1.75 atm and 296 K initially. It changes to 3.0 L at 308 K. Determine the final pressure.',['atm','atm']);
});

test('unsupported dimensions, bare values, ambiguous and conceptual questions pass through',()=>{
  for(const text of [
    'How does density change when a 5 g sample is compressed from 5 mL to 4 mL?',
    'Explain why 1 L equals 1000 mL.', 'Which of 3 gases is ideal?',
    'Define mass percent. Give 2 examples.', '20 g, 50 mL, density', 'Convert 2.35 kg to L.',
    'How many moles of MgO form from 1.2 mol Mg with excess oxygen?',
    'What pressure will a gas reach if some gas escapes a 2 L flask at 1 atm?',
    'What is density? I found a 28 g block.', 'What is the number of atoms in H2O?',
    'Find molarity of 0.12 mol salt in 10 mL water.', 'What is the mass of a proton?'
  ])assert.equal(quantityPlan(text),null,text);
});
