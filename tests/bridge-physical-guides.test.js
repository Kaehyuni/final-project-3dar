import test from 'node:test';
import assert from 'node:assert/strict';
import {physicalGuide} from '../learning-overlay/bridge-physical-guides.mjs';
import {formulaFor} from '../learning-overlay/bridge-formulas.mjs';
import {setupFor,planFor} from '../learning-overlay/bridge-reader.mjs';

const dumas='A vapor fills a 250.0 mL Dumas flask at 99.5°C and 748.0 mmHg. The condensate weighs 0.785 g. Find gas density and molar mass.';
const gas='A pure gas has density 1.75 g/L at 25.0°C and 740. mmHg. Calculate molar mass.';
const wet='Potassium chlorate decomposes. 250. mL of O₂ is collected over water at 25.0°C and 752.0 mmHg. Find the mass of KClO₃ that decomposed.';
const heat='A 45.0 g metal alloy at 98.5°C enters an insulated calorimeter with 120.0 g of water at 21.4°C. They reach 24.8°C. Find the heat absorbed by water and the specific heat of the metal.';
const equilibrium='45.0 g of copper (0.385 J/g·°C) at 95.0°C warms 100.0 g water (4.184 J/(g·°C)) at 22.0°C in an insulated cup. Find the final temperature.';
const light='A hydrogen atom emits a photon as it drops from n = 4 to n = 2. Find the energy change and wavelength in nm.';
const effusion='Helium (4.003 g/mol) effuses 4.58 times as fast as an unknown noble gas. Calculate the molar mass and identify the gas.';
const units=p=>p.steps.flatMap(s=>s.rows||[]).map(r=>r.end);

test('physical chemistry prompts select blank worksheets with one matching example step per student step',async()=>{
  for(const q of [dumas,gas,wet,heat,equilibrium,light,effusion]){
    const plan=physicalGuide(q);
    assert.ok(plan?.steps.length&&plan.example.answer,q);
    assert.deepEqual(setupFor(q),plan);
    assert.deepEqual(await planFor(q,async()=>null),plan);
    assert.deepEqual(physicalGuide(q.normalize('NFKC').replaceAll(' ','\n')),plan);
    assert.equal(plan.steps.length,plan.example.steps.length);
    assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:value|answer|math|result|lines)":/);
    assert.doesNotMatch(JSON.stringify(plan.example),/NaN|Infinity|undefined/);
    for(const step of plan.steps){
      assert.ok(step.title&&step.hint);
      if(step.model)continue;
      for(const row of step.rows){
        assert.match(formulaFor(step,row),/ = /);
        if(row.text)continue;
        assert.ok(row.end);
        if(row.operands){
          assert.equal(row.operators.length+1,row.operands.length);
          assert.ok(row.operands.every(op=>op.label&&op.unit));
        }else{
          assert.equal(row.start,row.bottom);
          assert.equal(row.top,row.end);
        }
      }
    }
  }
});

test('molar mass accounts for temperature and pressure, with a density step only when needed',()=>{
  const vapor=physicalGuide(dumas),direct=physicalGuide(gas);
  assert.deepEqual(units(vapor),['L','g/L','atm','K','L·atm/mol','g/mol']);
  assert.deepEqual(units(direct),['atm','K','L·atm/mol','g/mol']);
  const molar=(rho,c)=>(rho*0.082057*(273.15+c)*760/755).toPrecision(3);
  assert.equal(vapor.example.answer,'Density = 1.95 g/L. Molar mass = '+molar(.624/.320,88)+' g/mol.');
  assert.equal(direct.example.answer,'Molar mass = '+molar(1.45,27)+' g/mol.');
  assert.doesNotMatch(vapor.example.problem,/250\.0|99\.5|748\.0|0\.785/);
  assert.doesNotMatch(physicalGuide(gas.replace('1.75','1.45')).example.problem,/1\.45 g\/L/);
});

test('a wrapped Dumas question keeps both targets instead of stopping at density',async()=>{
  const question=`A volatile liquid is analyzed using the Dumas method. Vapor fills a vented 275.0
mL flask in a water bath at 98.7 °C and an atmospheric pressure of 744.0 mmHg.
The vapor condenses to give 0.685 g of liquid. Determine the gas density (in g/L)
under these conditions and calculate the molar
mass (in g/mol) of the compound.`;
  const plan=await planFor(question,async()=>null);
  assert.deepEqual(plan,setupFor(question.replaceAll('\n',' ')));
  assert.deepEqual(units(plan),['L','g/L','atm','K','L·atm/mol','g/mol']);
  assert.equal(plan.steps[1].formula,'ρ = m ÷ V');
  assert.equal(plan.steps.at(-1).formula,'M = ρ × RT ÷ P');
  assert.doesNotMatch(JSON.stringify(plan.steps),/"(?:value|answer|math|result|lines)":/);
  assert.doesNotMatch(plan.example.problem,/275\.0|98\.7|744\.0|0\.685/);
  assert.match(plan.example.answer,/Density = .* g\/L\. Molar mass = .* g\/mol\./);
});

test('gas collected over water flags a required table lookup and retains the reverse mole ratio',()=>{
  const plan=physicalGuide(wet);
  assert.match(plan.prompt,/Look up the water vapor pressure/);
  assert.deepEqual(plan.steps[0].model.left,['KClO₃']);
  assert.deepEqual(plan.example.steps.at(-2).lines[0].slice(1,3),['2 mol KClO₃','3 mol O₂']);
  assert.doesNotMatch(JSON.stringify(plan.steps),/23\.8|17\.5/);
  assert.doesNotMatch(physicalGuide(wet+' Water vapor pressure is 23.8 mmHg.').prompt,/Look up/);
});

test('heat balance distinguishes a missing heat capacity from a missing final temperature',()=>{
  const metal=physicalGuide(heat),mixture=physicalGuide(equilibrium);
  assert.deepEqual(units(metal),['°C','J','J','°C','J/°C','J/(g·°C)']);
  assert.equal(metal.example.answer,'Water heat gain = 1.87 × 10³ J. Metal specific heat = '+(93*4.184*4.8/(66*74.2)).toPrecision(3)+' J/(g·°C).');
  const cm=65*.900,cw=92*4.184;
  assert.equal(mixture.example.answer,'Final temperature = '+((cm*98.5+cw*19.5)/(cm+cw)).toFixed(1)+' °C.');
  assert.deepEqual(physicalGuide(equilibrium.replaceAll('·°C',' -° C')),mixture);
});

test('hydrogen emission uses negative atom energy change, positive photon energy and different exact levels',()=>{
  const plan=physicalGuide(light);
  assert.match(plan.example.problem,/n = 3 to n = 1/);
  assert.equal(plan.example.answer,'ΔE(atom) = -1.937 × 10⁻¹⁸ J. Wavelength = 102.6 nm.');
  assert.equal(plan.example.steps.at(-1).lines[0][1],'10⁹ nm');
  assert.deepEqual(physicalGuide(light.replaceAll('n =','m =').replaceAll(/(\d)/g,'$1 energy level')),plan);
  assert.doesNotMatch(physicalGuide(light.replace('4 to n = 2','2 to n = 1')).example.problem,/n = [12]\b/);
});

test('effusion squares the known-to-unknown rate ratio and prompts for element identification',()=>{
  const plan=physicalGuide(effusion);
  assert.equal(plan.example.answer,'Molar mass ≈ '+(20.180*1.407**2).toPrecision(4)+' g/mol, consistent with argon.');
  assert.ok(plan.steps.at(-1).rows[0].text);
  assert.doesNotMatch(plan.example.problem,/4\.58|4\.003/);
});

test('unsupported targets and missing or inconsistent givens do not use these methods',()=>{
  for(const q of [null,'',gas.replace('mmHg','kPa'),gas.replace('1.75','0.00'),wet.replace('over water','dry'),
    light.replace('n = 4','n = 1'),light.replace('hydrogen','helium'),effusion.replace('times','seconds'),
    equilibrium.replace('copper','salt'),heat.replace('98.5°C','an unspecified temperature')]){
    assert.equal(physicalGuide(q),null,q);
  }
});
