import test from 'node:test';
import assert from 'node:assert/strict';
import {stoichGuide} from '../learning-overlay/bridge-stoich-guides.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';
import {countAtoms,parseEquation} from '../learning-overlay/bridge-atoms.mjs';

const azide='A 45.0 g sample of NaN₃ decomposes completely at 25.0°C and 755 mmHg. What volume of N₂ forms in liters?';
const chloride='Dilute 35.0 mL of 0.450 M calcium chloride stock to 250.0 mL. Find the molarity of CaCl₂ and of Cl⁻ after complete dissociation.';
const oxygen='425 mL of O₂ from KClO₃ is collected over water at 25.0 °C and 752.0 mmHg. The vapor pressure is 23.8 mmHg. Find the dry pressure in atm and the mass of KClO₃.';
const aspirin='15.0 g salicylic acid reacts with excess acetic anhydride. A student collects 16.2 g aspirin. Determine theoretical and percent yield. Molar masses 138.12 g/mol and 180.16 g/mol.';

function check(text,ends){
  const plan=stoichGuide(text);
  assert.ok(plan?.prompt&&plan.example.problem&&plan.example.answer,text);
  assert.equal(plan.steps.length,plan.example.steps.length);
  assert.deepEqual(plan.steps.flatMap(s=>s.rows||[]).map(row=>row.end),ends);
  assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:value|result|answer|math|lines)":/);
  for(const [i,step] of plan.steps.entries()){
    const worked=plan.example.steps[i];
    assert.ok(step.title&&step.hint);
    if(step.model){
      const eq=plan.example.equation;
      const coeffs=eq.split('→').map(side=>side.split('+').map(term=>Number(term.trim().match(/^\d+/)?.[0]||1)));
      const counts=countAtoms(parseEquation(eq),...coeffs);
      for(const [left,right] of Object.values(counts))assert.equal(left,right);
      continue;
    }
    const [row]=step.rows;
    assert.match(formulaFor(step,row),/ = /);
    if(row.start){
      assert.equal(row.start,row.bottom);
      assert.equal(row.top,row.end);
      const [[start,top,bottom,result,cancel]]=worked.lines;
      assert.equal(cancel,row.start);
      assert.ok(start.endsWith(cancel)&&bottom.endsWith(cancel)&&top.endsWith(row.end)&&result.endsWith(row.end));
      const computed=parseFloat(start)*parseFloat(top)/parseFloat(bottom);
      assert.ok(Math.abs(parseFloat(result)/computed-1)<2e-6,worked.title);
    }else{
      assert.equal(row.operands.length,row.operators.length+1);
      assert.ok(row.operands.every(q=>q.unit&&q.label));
      assert.match(worked.math,/ = /);
    }
  }
  return plan;
}

test('nitrogen volume converts mass by mole ratio and uses Kelvin and atmosphere units',()=>{
  const plan=check(azide,['mol NaN₃','mol N₂','atm','K','L·atm/mol','L']);
  assert.deepEqual(plan.steps[0].model.elements,['Na','N']);
  assert.deepEqual(plan.steps.at(-1).rows[0].operators,['×','÷']);
  assert.match(plan.example.steps[2].lines[0][1],/^3 mol N₂/);
  assert.match(plan.example.steps[2].lines[0][2],/^2 mol NaN₃/);
  const volume=(26/65.01)*(3/2)*0.082057*(22+273.15)/(742/760);
  assert.equal(plan.example.answer,volume.toPrecision(3)+' L N₂');
  assert.doesNotMatch(JSON.stringify(plan.example),/45\.0 g|25\.0 °C|755 mmHg/);
});

test('oxygen over water uses the dry pressure, reverse mole ratio and mass conversion',()=>{
  const plan=check(oxygen,['mmHg','atm','L','L·atm','K','L·atm/mol','mol O₂','mol KClO₃','g KClO₃']);
  assert.equal(plan.steps[1].rows[0].operators[0],'−');
  const p=(741-17.5)/760;
  const mass=p*0.315/(0.082057*293.15)*(2/3)*122.55;
  assert.equal(plan.example.answer,'Dry O₂ pressure = '+p.toPrecision(4)+' atm. Mass of KClO₃ = '+mass.toPrecision(3)+' g.');
  assert.doesNotMatch(JSON.stringify(plan.example),/425 mL|25\.0 °C|752\.0 mmHg|23\.8 mmHg/);
});

test('chloride molarity follows dilution with an exact ratio and retains significant zeros',()=>{
  const plan=check(chloride,['M CaCl₂','M Cl⁻']);
  assert.deepEqual(plan.steps[0].rows[0].operands.map(q=>q.unit),['M','mL','mL']);
  assert.deepEqual(plan.steps[0].rows[0].operators,['×','÷']);
  assert.match(plan.example.steps[0].math,/0\.0400 M CaCl₂$/);
  assert.equal(plan.example.answer,'Diluted CaCl₂ = 0.0400 M. Chloride ions = 0.0800 M.');
  assert.doesNotMatch(JSON.stringify(plan.example),/35\.0 mL|0\.450 M|250\.0 mL/);
});

test('aspirin yield first obtains theoretical mass, then compares the actual mass to that prediction',()=>{
  const plan=check(aspirin,['mol acid','mol product','g product','%']);
  assert.deepEqual(plan.steps[0].model.left,['C₇H₆O₃','C₄H₆O₃']);
  assert.deepEqual(plan.steps.at(-1).rows[0].operators,['÷','×']);
  const predicted=6/60.05*88.11;
  assert.equal(plan.example.answer,'Theoretical yield = '+predicted.toPrecision(3)+' g ethyl acetate. Percent yield = '+(7.25/predicted*100).toPrecision(3)+'%.');
  assert.doesNotMatch(JSON.stringify(plan.example),/15\.0 g|16\.2 g|138\.12|180\.16/);
});

test('ASCII, printed and line-wrapped notation use the same steps and conflicting sample measurements are replaced',()=>{
  for(const [text,from,to] of [[azide,'45.0','26.0'],[chloride,'35.0','20.0'],[oxygen,'425','315'],[aspirin,'15.0','6.00']]){
    const printed=stoichGuide(text);
    const typed=stoichGuide(text.normalize('NFKC').replace(/ /g,'\n').replace('Cl−','Cl-'));
    assert.deepEqual(typed,printed);
    const variant=stoichGuide(text.replace(from,to));
    assert.deepEqual(variant.steps,printed.steps);
    assert.notEqual(variant.example.problem,printed.example.problem);
  }
});

test('missing quantities, changed units, mixed goals and reversed limiting reagents pass through',()=>{
  for(const text of [
    azide.replace('755 mmHg','2.5 atm'),azide.replace('45.0','0.0'),azide.replace('completely','with 50 percent yield'),
    oxygen.replace('23.8 mmHg','unknown'),oxygen.replace('425 mL','0.425 L'),
    chloride.replace('0.450 M','0.450 mM'),chloride.replace('to 250.0 mL','with 250.0 mL of water'),
    chloride.replace('complete dissociation','partial dissociation'),aspirin.replace('excess acetic anhydride','acetic anhydride'),
    'What is the molar mass of potassium chlorate?', 'Balance 2 NaN₃ → 2 Na + 3 N₂.', null
  ])assert.equal(stoichGuide(text),null,text);
});
